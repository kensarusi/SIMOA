from datetime import datetime, timezone
from typing import Any, Dict, List, Literal, Optional
import uuid

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field
import pymysql

from ..database import db_cursor
from ..dependencies import get_tenant_context
from ..services.device_connectivity import utc_now
from ..services.tenant_service import TenantContext

router = APIRouter(prefix="/api/mantenimientos", tags=["Mantenimiento y Calibración Técnica (RF-20 y RN-22)"])

MaintenanceTypeLiteral = Literal[
    "PREVENTIVO",
    "CORRECTIVO",
    "CALIBRACION",
    "REEMPLAZO_BATERIA",
    "LIMPIEZA_SONDA",
    "ACTUALIZACION_FIRMWARE",
    "REVISION_GENERAL",
]

MaintenanceResultLiteral = Literal["EXITOSO", "PENDIENTE", "EN_OBSERVACION"]
MaintenanceStatusLiteral = Literal["COMPLETADO", "PROGRAMADO", "EN_CURSO"]


class MantenimientoCreateRequest(BaseModel):
    dispositivo_id: str = Field(..., min_length=1, max_length=64)
    sensor_id: Optional[str] = Field(default=None, max_length=64)
    tipo_mantenimiento: MaintenanceTypeLiteral = Field(default="PREVENTIVO")
    fecha_intervencion: Optional[datetime] = None
    descripcion: str = Field(..., min_length=3, max_length=1000)
    actividades_realizadas: Optional[str] = Field(default=None, max_length=2000)
    resultado: MaintenanceResultLiteral = Field(default="EXITOSO")
    observaciones: Optional[str] = Field(default=None, max_length=1000)
    proxima_fecha_sugerida: Optional[str] = Field(default=None, max_length=32)
    costo_estimado_usd: Optional[float] = Field(default=0.0, ge=0.0)
    id_alerta_relacionada: Optional[str] = Field(default=None, max_length=64)
    estado: MaintenanceStatusLiteral = Field(default="COMPLETADO")


def serialize_mantenimiento(row: Dict[str, Any]) -> Dict[str, Any]:
    fi = row.get("fecha_intervencion")
    fr = row.get("fecha_registro")
    pf = row.get("proxima_fecha_sugerida")
    return {
        "id_mantenimiento": row["id_mantenimiento"],
        "dispositivo_id": row["dispositivo_id"],
        "sensor_id": row.get("sensor_id"),
        "id_usuario_responsable": row.get("id_usuario_responsable"),
        "tecnico_id": str(row.get("id_usuario_responsable") or ""),
        "tecnico_nombre": row.get("tecnico_nombre") or "Técnico SIMOA",
        "tipo_mantenimiento": row.get("tipo_mantenimiento"),
        "fecha_intervencion": fi.isoformat() if hasattr(fi, "isoformat") else str(fi or ""),
        "fecha_realizacion": fi.isoformat() if hasattr(fi, "isoformat") else str(fi or ""),
        "descripcion": row.get("descripcion") or "",
        "actividades_realizadas": row.get("actividades_realizadas"),
        "resultado": row.get("resultado") or "EXITOSO",
        "observaciones": row.get("observaciones"),
        "proxima_fecha_sugerida": pf.isoformat() if hasattr(pf, "isoformat") else (str(pf) if pf else None),
        "costo_estimado_usd": float(row.get("costo_estimado_usd") or 0.0),
        "id_alerta_relacionada": row.get("id_alerta_relacionada"),
        "estado": row.get("estado") or "COMPLETADO",
        "fecha_registro": fr.isoformat() if hasattr(fr, "isoformat") else (str(fr) if fr else None),
    }


@router.get("")
def list_mantenimientos(
    dispositivo_id: Optional[str] = Query(default=None),
    tipo: Optional[str] = Query(default=None),
    ctx: TenantContext = Depends(get_tenant_context),
) -> Dict[str, Any]:
    """Consulta el historial de intervenciones técnicas en MySQL."""
    if ctx.is_operator and not ctx.has_permission("puede_registrar_mantenimientos"):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="No cuentas con permiso para consultar mantenimientos técnicos.",
        )
    conditions: List[str] = ["m.organizacion_id = %s"]
    params: List[Any] = [ctx.organizacion_id]

    if ctx.invernadero_ids is not None:
        if not ctx.invernadero_ids:
            return {"items": [], "total": 0}
        placeholders = ",".join(["%s"] * len(ctx.invernadero_ids))
        conditions.append(f"u.invernadero_id IN ({placeholders})")
        params.extend(sorted(ctx.invernadero_ids))

    if dispositivo_id and dispositivo_id.strip() and dispositivo_id != "ALL":
        conditions.append("m.dispositivo_id = %s")
        params.append(dispositivo_id.strip())
    if tipo and tipo.strip() and tipo != "ALL":
        conditions.append("m.tipo_mantenimiento = %s")
        params.append(tipo.strip())

    where_clause = f"WHERE {' AND '.join(conditions)}"

    with db_cursor() as cursor:
        cursor.execute(
            f"""
            SELECT m.*, d.nombre AS dispositivo_nombre, d.codigo AS dispositivo_codigo
            FROM mantenimientos m
            LEFT JOIN dispositivos d ON d.id_dispositivo = m.dispositivo_id
            LEFT JOIN ubicaciones u ON u.ubicacion_id = d.ubicacion_id
            {where_clause}
            ORDER BY m.fecha_intervencion DESC, m.fecha_registro DESC
            """,
            tuple(params),
        )
        rows = cursor.fetchall()

    return {
        "items": [
            {
                **serialize_mantenimiento(r),
                "dispositivo_nombre": r.get("dispositivo_nombre"),
                "dispositivo_codigo": r.get("dispositivo_codigo"),
            }
            for r in rows
        ],
        "total": len(rows),
    }


@router.post("", status_code=status.HTTP_201_CREATED)
def create_mantenimiento(
    payload: MantenimientoCreateRequest,
    ctx: TenantContext = Depends(get_tenant_context),
) -> Dict[str, Any]:
    """RN-22: Solo Administrador o Operador autorizado puede registrar mantenimientos."""
    now = utc_now()
    fecha_int = payload.fecha_intervencion or now
    mnt_id = f"mnt-{uuid.uuid4().hex[:8]}"

    with db_cursor() as cursor:
        cursor.execute(
            """
            SELECT d.id_dispositivo, u.invernadero_id
            FROM dispositivos d
            LEFT JOIN ubicaciones u ON u.ubicacion_id = d.ubicacion_id
            WHERE d.id_dispositivo = %s AND d.organizacion_id = %s
            LIMIT 1
            """,
            (payload.dispositivo_id, ctx.organizacion_id),
        )
        dev_row = cursor.fetchone()
        if not dev_row:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Dispositivo '{payload.dispositivo_id}' no encontrado.",
            )
        ctx.require_permission("puede_registrar_mantenimientos", dev_row.get("invernadero_id"))

        if payload.sensor_id:
            cursor.execute(
                "SELECT id_sensor FROM sensores WHERE id_sensor = %s AND dispositivo_id = %s AND organizacion_id = %s",
                (payload.sensor_id, payload.dispositivo_id, ctx.organizacion_id),
            )
            if not cursor.fetchone():
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="El sensor especificado no pertenece a este dispositivo.",
                )

        if payload.id_alerta_relacionada:
            cursor.execute(
                "SELECT id_alerta FROM alertas WHERE id_alerta = %s AND organizacion_id = %s",
                (payload.id_alerta_relacionada, ctx.organizacion_id),
            )
            if not cursor.fetchone():
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="La alerta especificada no existe.",
                )

        cursor.execute(
            """
            INSERT INTO mantenimientos (
                id_mantenimiento, organizacion_id, dispositivo_id, sensor_id, id_usuario_responsable,
                tecnico_nombre, tipo_mantenimiento, fecha_intervencion, descripcion,
                actividades_realizadas, resultado, observaciones, proxima_fecha_sugerida,
                costo_estimado_usd, id_alerta_relacionada, estado, fecha_registro
            ) VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
            """,
            (
                mnt_id,
                ctx.organizacion_id,
                payload.dispositivo_id,
                payload.sensor_id,
                ctx.user_id,
                ctx.nombre or ctx.correo,
                payload.tipo_mantenimiento,
                fecha_int,
                payload.descripcion.strip(),
                payload.actividades_realizadas.strip() if payload.actividades_realizadas else None,
                payload.resultado,
                payload.observaciones.strip() if payload.observaciones else None,
                payload.proxima_fecha_sugerida,
                payload.costo_estimado_usd or 0.0,
                payload.id_alerta_relacionada,
                payload.estado,
                now,
            ),
        )

        cursor.execute("SELECT * FROM mantenimientos WHERE id_mantenimiento = %s", (mnt_id,))
        created = cursor.fetchone()

    return {
        "message": "Intervención técnica registrada exitosamente en MySQL.",
        "mantenimiento": serialize_mantenimiento(created),
    }


@router.get("/{id_mantenimiento}")
def get_mantenimiento(
    id_mantenimiento: str,
    ctx: TenantContext = Depends(get_tenant_context),
) -> Dict[str, Any]:
    if ctx.is_operator and not ctx.has_permission("puede_registrar_mantenimientos"):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Sin permiso.")
    with db_cursor() as cursor:
        cursor.execute(
            """
            SELECT m.*, d.nombre AS dispositivo_nombre, d.codigo AS dispositivo_codigo, u.invernadero_id
            FROM mantenimientos m
            LEFT JOIN dispositivos d ON d.id_dispositivo = m.dispositivo_id
            LEFT JOIN ubicaciones u ON u.ubicacion_id = d.ubicacion_id
            WHERE m.id_mantenimiento = %s AND m.organizacion_id = %s
            LIMIT 1
            """,
            (id_mantenimiento, ctx.organizacion_id),
        )
        row = cursor.fetchone()
    if not row or not ctx.can_access_invernadero(row.get("invernadero_id")):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Mantenimiento no encontrado.")

    if not row:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Mantenimiento no encontrado.",
        )

    return {"mantenimiento": serialize_mantenimiento(row)}
