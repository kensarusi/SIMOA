from typing import Any, Dict
import uuid
from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel
import pymysql

from ..database import db_cursor
from ..dependencies import get_tenant_context, require_permission
from ..services.tenant_service import TenantContext

router = APIRouter(prefix="/api", tags=["Recursos Protegidos SIMOA (RBAC)"])


class DeviceCreatePayload(BaseModel):
    nombre: str
    mac_address: str
    ubicacion_id: str


class DeviceTechnicalUpdatePayload(BaseModel):
    firmware_version: str
    observacion_tecnica: str


class AlertConfigPayload(BaseModel):
    sensor_id: str
    temp_min: float
    temp_max: float


@router.get("/dashboard/summary")
def get_dashboard_summary(
    ctx: TenantContext = Depends(get_tenant_context),
) -> Dict[str, Any]:
    with db_cursor() as cursor:
        sim_filter = "" if ctx.include_simulated else " AND es_virtual = 0"
        cursor.execute(
            f"SELECT COUNT(*) AS total_dispositivos FROM dispositivos WHERE organizacion_id = %s{sim_filter}",
            (ctx.organizacion_id,),
        )
        row = cursor.fetchone()
    return {
        "status": "ok",
        "usuario": ctx.nombre or ctx.correo,
        "rol": ctx.rol,
        "organizacion_id": ctx.organizacion_id,
        "total_dispositivos_mysql": int(row["total_dispositivos"]) if row else 0,
        "modulos_autorizados": {
            "Administrador": ["dashboard", "devices", "locations", "sensors", "alerts", "analytics", "ai", "users", "help"],
            "Operador": ["dashboard", "alerts", "analytics", "help"],
        }.get(ctx.rol, ["dashboard"]),
    }


@router.get("/devices")
def list_devices(
    ctx: TenantContext = Depends(get_tenant_context),
) -> Dict[str, Any]:
    with db_cursor() as cursor:
        sim_filter = "" if ctx.include_simulated else " AND d.es_virtual = 0"
        allowed_gh = ctx.allowed_greenhouse_list()
        params: list[Any] = [ctx.organizacion_id]
        gh_filter = ""
        if allowed_gh is not None:
            if not allowed_gh:
                return {"rol": ctx.rol, "permiso": "lectura_dispositivos", "items": []}
            placeholders = ", ".join(["%s"] * len(allowed_gh))
            gh_filter = f" AND u.invernadero_id IN ({placeholders})"
            params.extend(allowed_gh)
        cursor.execute(
            f"""
            SELECT d.id_dispositivo, d.nombre, d.mac_address, d.ubicacion_id, d.estado,
                   d.firmware_version, d.observacion_tecnica
            FROM dispositivos d
            LEFT JOIN ubicaciones u ON u.ubicacion_id = d.ubicacion_id
            WHERE d.organizacion_id = %s{sim_filter}{gh_filter}
            ORDER BY d.id_dispositivo ASC
            """,
            tuple(params),
        )
        items = cursor.fetchall()
    return {"rol": ctx.rol, "permiso": "lectura_dispositivos", "items": items}


@router.post("/devices", status_code=status.HTTP_201_CREATED)
def create_device(
    payload: DeviceCreatePayload,
    ctx: TenantContext = Depends(require_permission("puede_gestionar_dispositivos")),
) -> Dict[str, Any]:
    device_id = f"dev-{uuid.uuid4().hex[:8]}"
    try:
        with db_cursor() as cursor:
            cursor.execute(
                "SELECT ubicacion_id, invernadero_id FROM ubicaciones WHERE ubicacion_id = %s AND organizacion_id = %s LIMIT 1",
                (payload.ubicacion_id.strip(), ctx.organizacion_id),
            )
            ub = cursor.fetchone()
            if ub is None:
                raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Ubicación no encontrada.")
            ctx.require_permission("puede_gestionar_dispositivos", ub.get("invernadero_id"))
            cursor.execute(
                """
                INSERT INTO dispositivos (id_dispositivo, organizacion_id, nombre, mac_address, ubicacion_id, creado_por)
                VALUES (%s, %s, %s, %s, %s, %s)
                """,
                (
                    device_id,
                    ctx.organizacion_id,
                    payload.nombre.strip(),
                    payload.mac_address.strip().upper(),
                    payload.ubicacion_id.strip(),
                    ctx.correo,
                ),
            )
    except pymysql.err.IntegrityError:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Ya existe un dispositivo registrado con esa dirección MAC.",
        )

    return {
        "message": "Dispositivo registrado en MySQL.",
        "id_dispositivo": device_id,
        "creado_por": ctx.correo,
        "dispositivo": payload.model_dump(),
    }


@router.patch("/devices/{device_id}/technical")
def update_device_technical(
    device_id: str,
    payload: DeviceTechnicalUpdatePayload,
    ctx: TenantContext = Depends(require_permission("puede_gestionar_dispositivos")),
) -> Dict[str, Any]:
    with db_cursor() as cursor:
        cursor.execute(
            """
            SELECT d.id_dispositivo, u.invernadero_id
            FROM dispositivos d
            LEFT JOIN ubicaciones u ON u.ubicacion_id = d.ubicacion_id
            WHERE d.id_dispositivo = %s AND d.organizacion_id = %s
            LIMIT 1
            """,
            (device_id, ctx.organizacion_id),
        )
        dev = cursor.fetchone()
        if dev is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Dispositivo no encontrado.")
        ctx.require_permission("puede_gestionar_dispositivos", dev.get("invernadero_id"))
        cursor.execute(
            """
            UPDATE dispositivos
            SET firmware_version = %s, observacion_tecnica = %s
            WHERE id_dispositivo = %s AND organizacion_id = %s
            """,
            (payload.firmware_version.strip(), payload.observacion_tecnica.strip(), device_id, ctx.organizacion_id),
        )
    return {
        "message": "Información técnica actualizada.",
        "device_id": device_id,
        "actualizado_por": ctx.correo,
        "rol": ctx.rol,
        "datos": payload.model_dump(),
    }


@router.get("/measurements")
def list_measurements(
    ctx: TenantContext = Depends(get_tenant_context),
) -> Dict[str, Any]:
    return {"rol": ctx.rol, "permiso": "consulta_mediciones"}


@router.get("/alerts")
def list_alerts(
    ctx: TenantContext = Depends(get_tenant_context),
) -> Dict[str, Any]:
    return {"rol": ctx.rol, "permiso": "consulta_alertas"}


@router.put("/alerts/config")
def configure_alerts(
    payload: AlertConfigPayload,
    ctx: TenantContext = Depends(require_permission("puede_configurar_condiciones")),
) -> Dict[str, Any]:
    if payload.temp_min >= payload.temp_max:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="El límite mínimo debe ser estrictamente menor que el límite máximo.",
        )
    with db_cursor() as cursor:
        cursor.execute(
            """
            SELECT s.id_sensor, u.invernadero_id
            FROM sensores s
            INNER JOIN dispositivos d ON d.id_dispositivo = s.dispositivo_id
            LEFT JOIN ubicaciones u ON u.ubicacion_id = d.ubicacion_id
            WHERE s.id_sensor = %s AND d.organizacion_id = %s
            LIMIT 1
            """,
            (payload.sensor_id, ctx.organizacion_id),
        )
        sen = cursor.fetchone()
        if sen is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Sensor no encontrado.")
        ctx.require_permission("puede_configurar_condiciones", sen.get("invernadero_id"))
        cursor.execute(
            """
            INSERT INTO umbrales_alerta (sensor_id, temp_min, temp_max, actualizado_por)
            VALUES (%s, %s, %s, %s)
            ON DUPLICATE KEY UPDATE
              temp_min = VALUES(temp_min),
              temp_max = VALUES(temp_max),
              actualizado_por = VALUES(actualizado_por)
            """,
            (payload.sensor_id, payload.temp_min, payload.temp_max, ctx.correo),
        )
    return {
        "message": "Umbrales de alerta guardados en MySQL.",
        "configurado_por": ctx.correo,
        "config": payload.model_dump(),
    }


@router.get("/reports/summary")
def get_reports_summary(
    ctx: TenantContext = Depends(get_tenant_context),
) -> Dict[str, Any]:
    ctx.require_admin_or_support()
    return {
        "rol": ctx.rol,
        "permiso": "consulta_reportes_e_indicadores",
    }
