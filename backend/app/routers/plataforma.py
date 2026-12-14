"""Rutas exclusivas del Superadministrador (proveedor del software SIMOA).

Permite gestionar clientes, organizaciones, licencias, estado general del servicio,
sesiones de soporte autorizado, auditoría de plataforma y catálogo técnico general,
sin acceso automático a los datos privados de los clientes.
"""

from datetime import date, datetime, timedelta, timezone
import hashlib
import secrets
from typing import Any, Dict, List, Literal, Optional
import uuid
from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, EmailStr, Field
import pymysql

from ..database import db_cursor
from ..dependencies import require_roles
from ..security import hash_password
from ..services.mqtt_ingest import mqtt_service
from ..services.tenant_service import log_platform_audit

router = APIRouter(prefix="/api/plataforma", tags=["Plataforma (Superadministrador)"])

_require_superadmin = require_roles("Superadministrador")


class CreateOrganizationRequest(BaseModel):
    nombre: str = Field(..., min_length=2, max_length=120)
    nit_identificacion: Optional[str] = Field(default=None, max_length=40)
    correo_contacto: Optional[EmailStr] = None
    plan: Literal["BASICO", "ESTANDAR", "EMPRESARIAL", "DEMO"] = "BASICO"
    max_invernaderos: Optional[int] = Field(default=3, ge=1)
    max_zonas: Optional[int] = Field(default=12, ge=1)
    max_dispositivos: Optional[int] = Field(default=20, ge=1)
    max_sensores: Optional[int] = Field(default=40, ge=1)
    max_usuarios: Optional[int] = Field(default=10, ge=1)
    fecha_fin: Optional[date] = None
    admin_nombre: str = Field(..., min_length=2, max_length=120)
    admin_correo: EmailStr
    admin_password: Optional[str] = Field(default=None, min_length=8, max_length=128)


class UpdateOrganizationStatusRequest(BaseModel):
    estado: Literal["ACTIVA", "SUSPENDIDA", "PRUEBA", "CANCELADA"]


class UpdateLicenseRequest(BaseModel):
    plan: Literal["BASICO", "ESTANDAR", "EMPRESARIAL", "DEMO"]
    estado: Literal["VIGENTE", "POR_VENCER", "VENCIDA", "SUSPENDIDA"]
    max_invernaderos: Optional[int] = Field(default=None, ge=1)
    max_zonas: Optional[int] = Field(default=None, ge=1)
    max_dispositivos: Optional[int] = Field(default=None, ge=1)
    max_sensores: Optional[int] = Field(default=None, ge=1)
    max_usuarios: Optional[int] = Field(default=None, ge=1)
    fecha_fin: Optional[date] = None


class UpdateHardwareCatalogRequest(BaseModel):
    fabricante: Optional[str] = Field(default=None, max_length=120)
    protocolo: Optional[str] = Field(default=None, max_length=80)
    especificaciones_tecnicas: Optional[str] = Field(default=None, max_length=1000)


@router.get("/organizaciones")
def list_organizations(_sa: Dict[str, Any] = Depends(_require_superadmin)) -> Dict[str, Any]:
    with db_cursor() as cursor:
        cursor.execute(
            """
            SELECT
              o.organizacion_id, o.nombre, o.nit_identificacion, o.correo_contacto,
              o.estado, o.es_demo, o.onboarding_completado, o.fecha_creacion,
              l.licencia_id, l.plan, l.estado AS licencia_estado, l.fecha_fin AS licencia_fin,
              (SELECT COUNT(*) FROM invernaderos i WHERE i.organizacion_id = o.organizacion_id AND i.estado = 'ACTIVO') AS total_invernaderos,
              (SELECT COUNT(*) FROM usuarios u WHERE u.organizacion_id = o.organizacion_id AND u.estado = 'activo') AS total_usuarios
            FROM organizaciones o
            LEFT JOIN licencias_organizacion l ON l.licencia_id = (
              SELECT l2.licencia_id FROM licencias_organizacion l2
              WHERE l2.organizacion_id = o.organizacion_id
              ORDER BY l2.fecha_creacion DESC LIMIT 1
            )
            ORDER BY o.es_demo DESC, o.fecha_creacion DESC
            """
        )
        rows = cursor.fetchall()
    return {"items": rows, "total": len(rows)}


@router.post("/organizaciones", status_code=status.HTTP_201_CREATED)
def create_organization(
    payload: CreateOrganizationRequest,
    sa: Dict[str, Any] = Depends(_require_superadmin),
) -> Dict[str, Any]:
    org_id = f"org-{uuid.uuid4().hex[:10]}"
    lic_id = f"lic-{uuid.uuid4().hex[:10]}"
    raw_activation_token: Optional[str] = None

    if payload.admin_password:
        pw_hash = hash_password(payload.admin_password)
    else:
        pw_hash = hash_password(secrets.token_urlsafe(32))
        raw_activation_token = secrets.token_urlsafe(32)

    today_utc = datetime.now(timezone.utc).date()

    try:
        with db_cursor() as cursor:
            cursor.execute(
                """
                INSERT INTO organizaciones (
                  organizacion_id, nombre, nit_identificacion, correo_contacto,
                  estado, es_demo, onboarding_completado, onboarding_paso
                )
                VALUES (%s, %s, %s, %s, 'ACTIVA', 0, 0, 1)
                """,
                (
                    org_id,
                    payload.nombre.strip(),
                    payload.nit_identificacion.strip() if payload.nit_identificacion else None,
                    str(payload.correo_contacto or payload.admin_correo).strip().lower(),
                ),
            )
            cursor.execute(
                """
                INSERT INTO licencias_organizacion (
                  licencia_id, organizacion_id, plan, estado,
                  max_invernaderos, max_zonas, max_dispositivos, max_sensores, max_usuarios,
                  fecha_inicio, fecha_fin
                )
                VALUES (%s, %s, %s, 'VIGENTE', %s, %s, %s, %s, %s, %s, %s)
                """,
                (
                    lic_id,
                    org_id,
                    payload.plan,
                    payload.max_invernaderos,
                    payload.max_zonas,
                    payload.max_dispositivos,
                    payload.max_sensores,
                    payload.max_usuarios,
                    today_utc,
                    payload.fecha_fin,
                ),
            )
            cursor.execute(
                """
                INSERT INTO usuarios (nombre, correo, password_hash, rol, organizacion_id, estado)
                VALUES (%s, %s, %s, 'Administrador', %s, 'activo')
                """,
                (
                    payload.admin_nombre.strip(),
                    payload.admin_correo.strip().lower(),
                    pw_hash,
                    org_id,
                ),
            )
            admin_id = cursor.lastrowid
            if raw_activation_token is not None:
                token_hash = hashlib.sha256(raw_activation_token.encode("utf-8")).hexdigest()
                expira = (datetime.now(timezone.utc) + timedelta(hours=72)).replace(tzinfo=None)
                cursor.execute(
                    "INSERT INTO tokens_activacion_cuenta (id_usuario, token_hash, expira_en) VALUES (%s, %s, %s)",
                    (admin_id, token_hash, expira),
                )
            log_platform_audit(
                cursor,
                accion="CREAR_ORGANIZACION",
                recurso=f"organizaciones/{org_id}",
                organizacion_id=org_id,
                usuario_id=int(sa["id_usuario"]),
                detalle={"plan": payload.plan, "admin_correo": payload.admin_correo.strip().lower()},
            )
    except pymysql.err.IntegrityError as exc:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Conflicto creando la organización o el correo del propietario ya existe ({exc.args[0]}).",
        )

    return {
        "organizacion_id": org_id,
        "licencia_id": lic_id,
        "admin_id_usuario": admin_id,
        "activation_token": raw_activation_token,
        "message": "Organización y propietario inicial registrados correctamente.",
    }


@router.patch("/organizaciones/{org_id}/estado")
def update_organization_status(
    org_id: str,
    payload: UpdateOrganizationStatusRequest,
    sa: Dict[str, Any] = Depends(_require_superadmin),
) -> Dict[str, Any]:
    with db_cursor() as cursor:
        cursor.execute("SELECT organizacion_id, estado FROM organizaciones WHERE organizacion_id = %s LIMIT 1", (org_id,))
        org = cursor.fetchone()
        if org is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Organización no encontrada.")
        cursor.execute(
            "UPDATE organizaciones SET estado = %s WHERE organizacion_id = %s",
            (payload.estado, org_id),
        )
        if payload.estado in ("SUSPENDIDA", "CANCELADA"):
            cursor.execute(
                "UPDATE usuarios SET token_version = token_version + 1 WHERE organizacion_id = %s",
                (org_id,),
            )
        log_platform_audit(
            cursor,
            accion="CAMBIAR_ESTADO_ORGANIZACION",
            recurso=f"organizaciones/{org_id}",
            organizacion_id=org_id,
            usuario_id=int(sa["id_usuario"]),
            detalle={"estado_anterior": org["estado"], "estado_nuevo": payload.estado},
        )
    return {"organizacion_id": org_id, "estado": payload.estado}


@router.put("/licencias/{org_id}")
def update_organization_license(
    org_id: str,
    payload: UpdateLicenseRequest,
    sa: Dict[str, Any] = Depends(_require_superadmin),
) -> Dict[str, Any]:
    with db_cursor() as cursor:
        cursor.execute("SELECT organizacion_id FROM organizaciones WHERE organizacion_id = %s LIMIT 1", (org_id,))
        if cursor.fetchone() is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Organización no encontrada.")
        cursor.execute(
            """
            SELECT licencia_id FROM licencias_organizacion
            WHERE organizacion_id = %s
            ORDER BY fecha_creacion DESC LIMIT 1
            """,
            (org_id,),
        )
        existing = cursor.fetchone()
        if existing:
            cursor.execute(
                """
                UPDATE licencias_organizacion
                SET plan = %s, estado = %s,
                    max_invernaderos = %s, max_zonas = %s, max_dispositivos = %s,
                    max_sensores = %s, max_usuarios = %s, fecha_fin = %s
                WHERE licencia_id = %s
                """,
                (
                    payload.plan,
                    payload.estado,
                    payload.max_invernaderos,
                    payload.max_zonas,
                    payload.max_dispositivos,
                    payload.max_sensores,
                    payload.max_usuarios,
                    payload.fecha_fin,
                    existing["licencia_id"],
                ),
            )
            lic_id = existing["licencia_id"]
        else:
            lic_id = f"lic-{uuid.uuid4().hex[:10]}"
            cursor.execute(
                """
                INSERT INTO licencias_organizacion (
                  licencia_id, organizacion_id, plan, estado,
                  max_invernaderos, max_zonas, max_dispositivos, max_sensores, max_usuarios,
                  fecha_inicio, fecha_fin
                )
                VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
                """,
                (
                    lic_id,
                    org_id,
                    payload.plan,
                    payload.estado,
                    payload.max_invernaderos,
                    payload.max_zonas,
                    payload.max_dispositivos,
                    payload.max_sensores,
                    payload.max_usuarios,
                    datetime.now(timezone.utc).date(),
                    payload.fecha_fin,
                ),
            )
        log_platform_audit(
            cursor,
            accion="ACTUALIZAR_LICENCIA",
            recurso=f"licencias/{lic_id}",
            organizacion_id=org_id,
            usuario_id=int(sa["id_usuario"]),
            detalle={"plan": payload.plan, "estado": payload.estado},
        )
    return {"licencia_id": lic_id, "organizacion_id": org_id, "plan": payload.plan, "estado": payload.estado}


@router.get("/estado-servicio")
def get_service_status(_sa: Dict[str, Any] = Depends(_require_superadmin)) -> Dict[str, Any]:
    with db_cursor() as cursor:
        cursor.execute("SELECT COUNT(*) AS total, SUM(estado = 'ACTIVA') AS activas FROM organizaciones")
        orgs = cursor.fetchone() or {}
        cursor.execute("SELECT COUNT(*) AS activas FROM sesiones_soporte WHERE estado = 'ACTIVA' AND expira_en > UTC_TIMESTAMP()")
        soporte = cursor.fetchone() or {}
    mqtt_st = mqtt_service.get_status()
    return {
        "backend": "ok",
        "database": "ok",
        "mqtt_connected": bool(mqtt_st.get("connected")),
        "organizaciones_total": int(orgs.get("total") or 0),
        "organizaciones_activas": int(orgs.get("activas") or 0),
        "sesiones_soporte_activas": int(soporte.get("activas") or 0),
    }


@router.get("/soporte")
def list_platform_support_sessions(_sa: Dict[str, Any] = Depends(_require_superadmin)) -> Dict[str, Any]:
    with db_cursor() as cursor:
        cursor.execute(
            """
            SELECT
              s.id_sesion, s.organizacion_id, o.nombre AS organizacion_nombre,
              s.motivo, s.recursos_autorizados, s.estado,
              s.inicia_en, s.expira_en, s.finalizada_en,
              u_adm.correo AS autorizado_por_correo
            FROM sesiones_soporte s
            INNER JOIN organizaciones o ON o.organizacion_id = s.organizacion_id
            INNER JOIN usuarios u_adm ON u_adm.id_usuario = s.autorizado_por_admin_id
            ORDER BY s.fecha_creacion DESC
            LIMIT 100
            """
        )
        rows = cursor.fetchall()
    return {"items": rows, "total": len(rows)}


@router.post("/soporte/{id_sesion}/finalizar")
def finish_support_session(
    id_sesion: str,
    sa: Dict[str, Any] = Depends(_require_superadmin),
) -> Dict[str, Any]:
    now_utc = datetime.now(timezone.utc).replace(tzinfo=None)
    with db_cursor() as cursor:
        cursor.execute("SELECT organizacion_id, estado FROM sesiones_soporte WHERE id_sesion = %s LIMIT 1", (id_sesion,))
        sess = cursor.fetchone()
        if sess is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Sesión de soporte no encontrada.")
        cursor.execute(
            "UPDATE sesiones_soporte SET estado = 'EXPIRADA', finalizada_en = %s WHERE id_sesion = %s",
            (now_utc, id_sesion),
        )
        log_platform_audit(
            cursor,
            accion="FINALIZAR_SOPORTE",
            recurso=f"sesiones_soporte/{id_sesion}",
            organizacion_id=sess["organizacion_id"],
            usuario_id=int(sa["id_usuario"]),
            sesion_soporte_id=id_sesion,
        )
    return {"id_sesion": id_sesion, "estado": "EXPIRADA"}


@router.get("/auditoria")
def list_platform_audit(_sa: Dict[str, Any] = Depends(_require_superadmin)) -> Dict[str, Any]:
    with db_cursor() as cursor:
        cursor.execute(
            """
            SELECT a.*, u.correo AS usuario_correo
            FROM auditoria_plataforma a
            LEFT JOIN usuarios u ON u.id_usuario = a.usuario_id
            ORDER BY a.fecha_hora DESC, a.id_auditoria DESC
            LIMIT 200
            """
        )
        rows = cursor.fetchall()
    return {"items": rows, "total": len(rows)}


@router.get("/catalogo-hardware")
def list_hardware_catalog(_sa: Dict[str, Any] = Depends(_require_superadmin)) -> Dict[str, Any]:
    with db_cursor() as cursor:
        cursor.execute(
            """
            SELECT modelo, categoria, categoria AS tipo, fabricante,
                   protocolo_comunicacion AS protocolo,
                   descripcion_tecnica AS especificaciones_tecnicas,
                   interfaz_conexion, voltaje_operacion, frecuencia_muestreo
            FROM catalogo_hardware_metadatos
            ORDER BY categoria, modelo
            """
        )
        rows = cursor.fetchall()
    return {"items": rows, "total": len(rows)}
