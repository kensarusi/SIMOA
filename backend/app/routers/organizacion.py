"""Rutas de gestión de organización, invernaderos, trabajadores/permisos, soporte autorizado y onboarding."""

from datetime import datetime, timedelta, timezone
import hashlib
import secrets
from typing import Any, Dict, List, Literal, Optional
import uuid
from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, EmailStr, Field
import pymysql

from ..config import get_settings
from ..database import db_cursor
from ..dependencies import get_tenant_context
from ..security import hash_password
from ..services.tenant_service import (
    ALL_OPERATOR_PERMISSIONS,
    TenantContext,
    check_license_quota,
    log_platform_audit,
)

router = APIRouter(tags=["Organización, Invernaderos, Trabajadores y Soporte"])


class GreenhouseCreateRequest(BaseModel):
    nombre: str = Field(..., min_length=2, max_length=120)
    codigo: Optional[str] = Field(default=None, min_length=2, max_length=32)
    descripcion: Optional[str] = Field(default=None, max_length=255)


class GreenhouseUpdateRequest(BaseModel):
    nombre: str = Field(..., min_length=2, max_length=120)
    descripcion: Optional[str] = Field(default=None, max_length=255)


class GreenhouseStatusRequest(BaseModel):
    estado: Literal["ACTIVO", "INACTIVO"]


class WorkerCreateRequest(BaseModel):
    nombre: str = Field(..., min_length=2, max_length=120)
    correo: EmailStr
    password: Optional[str] = Field(default=None, min_length=8, max_length=128)
    invernadero_ids: List[str] = Field(default_factory=list)
    permisos: Dict[str, bool] = Field(default_factory=dict)


class WorkerPermissionsUpdateRequest(BaseModel):
    invernadero_id: str = Field(..., min_length=1, max_length=64)
    permisos: Dict[str, bool] = Field(default_factory=dict)
    asignado: bool = True


class SupportAuthorizeRequest(BaseModel):
    motivo: str = Field(..., min_length=4, max_length=255)
    duracion_minutos: int = Field(default=60, ge=15, le=480)
    recursos_autorizados: Literal["lectura_diagnostico", "soporte_completo"] = "lectura_diagnostico"


class OnboardingUpdateRequest(BaseModel):
    onboarding_completado: bool
    onboarding_paso: int = Field(default=5, ge=1, le=6)


@router.get("/api/invernaderos")
def list_invernaderos(ctx: TenantContext = Depends(get_tenant_context)) -> Dict[str, Any]:
    with db_cursor() as cursor:
        if ctx.invernadero_ids is None:
            cursor.execute(
                """
                SELECT i.*,
                  (SELECT COUNT(*) FROM ubicaciones u WHERE u.invernadero_id = i.invernadero_id AND u.estado = 'ACTIVA') AS zonas_activas
                FROM invernaderos i
                WHERE i.organizacion_id = %s
                ORDER BY i.fecha_creacion ASC
                """,
                (ctx.organizacion_id,),
            )
            rows = cursor.fetchall()
        elif not ctx.invernadero_ids:
            rows = []
        else:
            placeholders = ",".join(["%s"] * len(ctx.invernadero_ids))
            cursor.execute(
                f"""
                SELECT i.*,
                  (SELECT COUNT(*) FROM ubicaciones u WHERE u.invernadero_id = i.invernadero_id AND u.estado = 'ACTIVA') AS zonas_activas
                FROM invernaderos i
                WHERE i.organizacion_id = %s AND i.invernadero_id IN ({placeholders})
                ORDER BY i.fecha_creacion ASC
                """,
                (ctx.organizacion_id, *sorted(ctx.invernadero_ids)),
            )
            rows = cursor.fetchall()
            for r in rows:
                r["permisos"] = ctx.permisos_por_invernadero.get(r["invernadero_id"], {})
    return {"items": rows, "total": len(rows)}


@router.post("/api/invernaderos", status_code=status.HTTP_201_CREATED)
def create_invernadero(
    payload: GreenhouseCreateRequest,
    ctx: TenantContext = Depends(get_tenant_context),
) -> Dict[str, Any]:
    ctx.require_admin_or_support()
    inv_id = f"inv-{uuid.uuid4().hex[:10]}"
    codigo = (payload.codigo or f"INV-{uuid.uuid4().hex[:6]}").strip().upper()
    try:
        with db_cursor() as cursor:
            check_license_quota(cursor, ctx.organizacion_id, "invernaderos")
            cursor.execute(
                """
                INSERT INTO invernaderos (invernadero_id, organizacion_id, nombre, codigo, descripcion, estado)
                VALUES (%s, %s, %s, %s, %s, 'ACTIVO')
                """,
                (inv_id, ctx.organizacion_id, payload.nombre.strip(), codigo, payload.descripcion),
            )
            cursor.execute("SELECT * FROM invernaderos WHERE invernadero_id = %s LIMIT 1", (inv_id,))
            created = cursor.fetchone()
    except pymysql.err.IntegrityError:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Ya existe un invernadero con ese código en tu organización.",
        )
    return {"invernadero": created, "message": "Invernadero registrado correctamente."}


@router.put("/api/invernaderos/{invernadero_id}")
def update_invernadero(
    invernadero_id: str,
    payload: GreenhouseUpdateRequest,
    ctx: TenantContext = Depends(get_tenant_context),
) -> Dict[str, Any]:
    ctx.require_admin_or_support()
    with db_cursor() as cursor:
        cursor.execute(
            "SELECT invernadero_id FROM invernaderos WHERE invernadero_id = %s AND organizacion_id = %s LIMIT 1",
            (invernadero_id, ctx.organizacion_id),
        )
        if cursor.fetchone() is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Invernadero no encontrado.")
        cursor.execute(
            "UPDATE invernaderos SET nombre = %s, descripcion = %s WHERE invernadero_id = %s AND organizacion_id = %s",
            (payload.nombre.strip(), payload.descripcion, invernadero_id, ctx.organizacion_id),
        )
        cursor.execute("SELECT * FROM invernaderos WHERE invernadero_id = %s LIMIT 1", (invernadero_id,))
        updated = cursor.fetchone()
    return {"invernadero": updated}


@router.patch("/api/invernaderos/{invernadero_id}/estado")
def update_invernadero_status(
    invernadero_id: str,
    payload: GreenhouseStatusRequest,
    ctx: TenantContext = Depends(get_tenant_context),
) -> Dict[str, Any]:
    ctx.require_admin_or_support()
    with db_cursor() as cursor:
        cursor.execute(
            "SELECT invernadero_id FROM invernaderos WHERE invernadero_id = %s AND organizacion_id = %s LIMIT 1",
            (invernadero_id, ctx.organizacion_id),
        )
        if cursor.fetchone() is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Invernadero no encontrado.")
        cursor.execute(
            "UPDATE invernaderos SET estado = %s WHERE invernadero_id = %s AND organizacion_id = %s",
            (payload.estado, invernadero_id, ctx.organizacion_id),
        )
    return {"invernadero_id": invernadero_id, "estado": payload.estado}


@router.get("/api/trabajadores")
def list_workers(ctx: TenantContext = Depends(get_tenant_context)) -> Dict[str, Any]:
    ctx.require_admin_or_support()
    with db_cursor() as cursor:
        cursor.execute(
            """
            SELECT id_usuario, nombre, correo, rol, estado, fecha_creacion
            FROM usuarios
            WHERE organizacion_id = %s AND rol = 'Operador' AND oculto_gestion = 0
            ORDER BY id_usuario ASC
            """,
            (ctx.organizacion_id,),
        )
        workers = cursor.fetchall()
        for w in workers:
            cursor.execute(
                """
                SELECT ui.*, i.nombre AS invernadero_nombre
                FROM usuarios_invernaderos ui
                INNER JOIN invernaderos i ON i.invernadero_id = ui.invernadero_id
                WHERE ui.id_usuario = %s AND i.organizacion_id = %s
                """,
                (w["id_usuario"], ctx.organizacion_id),
            )
            w["invernaderos"] = cursor.fetchall()
    return {"items": workers, "total": len(workers)}


@router.post("/api/trabajadores", status_code=status.HTTP_201_CREATED)
def create_worker(
    payload: WorkerCreateRequest,
    ctx: TenantContext = Depends(get_tenant_context),
) -> Dict[str, Any]:
    ctx.require_admin_or_support()
    raw_token: Optional[str] = None
    if payload.password:
        pw_hash = hash_password(payload.password)
    else:
        pw_hash = hash_password(secrets.token_urlsafe(32))
        raw_token = secrets.token_urlsafe(32)

    # Permisos mínimos predeterminados para nuevos trabajadores
    defaults = {
        "puede_consultar_estado": 1,
        "puede_atender_avisos": 1,
        "puede_gestionar_zonas": 0,
        "puede_gestionar_sensores": 0,
        "puede_gestionar_dispositivos": 0,
        "puede_configurar_condiciones": 0,
        "puede_registrar_mantenimientos": 0,
        "puede_consultar_historiales": 1,
        "puede_descargar_informes": 1,
    }
    for k in ALL_OPERATOR_PERMISSIONS:
        if k in payload.permisos:
            defaults[k] = 1 if payload.permisos[k] else 0

    try:
        with db_cursor() as cursor:
            check_license_quota(cursor, ctx.organizacion_id, "usuarios")
            cursor.execute(
                """
                INSERT INTO usuarios (nombre, correo, password_hash, rol, organizacion_id, estado)
                VALUES (%s, %s, %s, 'Operador', %s, 'activo')
                """,
                (payload.nombre.strip(), payload.correo.strip().lower(), pw_hash, ctx.organizacion_id),
            )
            uid = cursor.lastrowid
            if raw_token is not None:
                token_hash = hashlib.sha256(raw_token.encode("utf-8")).hexdigest()
                expira = (datetime.now(timezone.utc) + timedelta(hours=72)).replace(tzinfo=None)
                cursor.execute(
                    "INSERT INTO tokens_activacion_cuenta (id_usuario, token_hash, expira_en) VALUES (%s, %s, %s)",
                    (uid, token_hash, expira),
                )

            target_invs = list(payload.invernadero_ids)
            if not target_invs:
                cursor.execute(
                    "SELECT invernadero_id FROM invernaderos WHERE organizacion_id = %s AND estado = 'ACTIVO' ORDER BY fecha_creacion ASC LIMIT 1",
                    (ctx.organizacion_id,),
                )
                first_inv = cursor.fetchone()
                if first_inv:
                    target_invs = [first_inv["invernadero_id"]]

            for inv_id in target_invs:
                cursor.execute(
                    "SELECT invernadero_id FROM invernaderos WHERE invernadero_id = %s AND organizacion_id = %s LIMIT 1",
                    (inv_id, ctx.organizacion_id),
                )
                if cursor.fetchone() is None:
                    raise HTTPException(
                        status_code=status.HTTP_404_NOT_FOUND,
                        detail=f"El invernadero {inv_id} no pertenece a tu organización.",
                    )
                cursor.execute(
                    """
                    INSERT INTO usuarios_invernaderos (
                      id_usuario, invernadero_id,
                      puede_consultar_estado, puede_atender_avisos,
                      puede_gestionar_zonas, puede_gestionar_sensores, puede_gestionar_dispositivos,
                      puede_configurar_condiciones, puede_registrar_mantenimientos,
                      puede_consultar_historiales, puede_descargar_informes
                    )
                    VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
                    """,
                    (uid, inv_id, *(defaults[p] for p in ALL_OPERATOR_PERMISSIONS)),
                )
    except pymysql.err.IntegrityError:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Ya existe un usuario con ese correo.")

    return {
        "id_usuario": uid,
        "correo": payload.correo.strip().lower(),
        "activation_token": raw_token,
        "message": "Trabajador registrado correctamente.",
    }


@router.put("/api/trabajadores/{id_usuario}/permisos")
def update_worker_permissions(
    id_usuario: int,
    payload: WorkerPermissionsUpdateRequest,
    ctx: TenantContext = Depends(get_tenant_context),
) -> Dict[str, Any]:
    ctx.require_admin_or_support()
    with db_cursor() as cursor:
        cursor.execute(
            "SELECT id_usuario FROM usuarios WHERE id_usuario = %s AND organizacion_id = %s AND rol = 'Operador' LIMIT 1",
            (id_usuario, ctx.organizacion_id),
        )
        if cursor.fetchone() is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Trabajador no encontrado en tu organización.")
        cursor.execute(
            "SELECT invernadero_id FROM invernaderos WHERE invernadero_id = %s AND organizacion_id = %s LIMIT 1",
            (payload.invernadero_id, ctx.organizacion_id),
        )
        if cursor.fetchone() is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Invernadero no encontrado en tu organización.")

        if not payload.asignado:
            cursor.execute(
                "DELETE FROM usuarios_invernaderos WHERE id_usuario = %s AND invernadero_id = %s",
                (id_usuario, payload.invernadero_id),
            )
        else:
            vals = {p: (1 if payload.permisos.get(p, p in ("puede_consultar_estado", "puede_atender_avisos", "puede_consultar_historiales", "puede_descargar_informes")) else 0) for p in ALL_OPERATOR_PERMISSIONS}
            cursor.execute(
                """
                INSERT INTO usuarios_invernaderos (
                  id_usuario, invernadero_id,
                  puede_consultar_estado, puede_atender_avisos,
                  puede_gestionar_zonas, puede_gestionar_sensores, puede_gestionar_dispositivos,
                  puede_configurar_condiciones, puede_registrar_mantenimientos,
                  puede_consultar_historiales, puede_descargar_informes
                )
                VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
                ON DUPLICATE KEY UPDATE
                  puede_consultar_estado = VALUES(puede_consultar_estado),
                  puede_atender_avisos = VALUES(puede_atender_avisos),
                  puede_gestionar_zonas = VALUES(puede_gestionar_zonas),
                  puede_gestionar_sensores = VALUES(puede_gestionar_sensores),
                  puede_gestionar_dispositivos = VALUES(puede_gestionar_dispositivos),
                  puede_configurar_condiciones = VALUES(puede_configurar_condiciones),
                  puede_registrar_mantenimientos = VALUES(puede_registrar_mantenimientos),
                  puede_consultar_historiales = VALUES(puede_consultar_historiales),
                  puede_descargar_informes = VALUES(puede_descargar_informes)
                """,
                (id_usuario, payload.invernadero_id, *(vals[p] for p in ALL_OPERATOR_PERMISSIONS)),
            )
        cursor.execute(
            "UPDATE usuarios SET token_version = token_version + 1 WHERE id_usuario = %s",
            (id_usuario,),
        )
    return {"id_usuario": id_usuario, "invernadero_id": payload.invernadero_id, "asignado": payload.asignado}


@router.get("/api/soporte/sesiones")
def list_org_support_sessions(ctx: TenantContext = Depends(get_tenant_context)) -> Dict[str, Any]:
    ctx.require_admin_or_support()
    with db_cursor() as cursor:
        cursor.execute(
            """
            SELECT s.*, u_adm.correo AS autorizado_por_correo, u_sa.correo AS superadmin_correo
            FROM sesiones_soporte s
            INNER JOIN usuarios u_adm ON u_adm.id_usuario = s.autorizado_por_admin_id
            LEFT JOIN usuarios u_sa ON u_sa.id_usuario = s.superadmin_id
            WHERE s.organizacion_id = %s
            ORDER BY s.fecha_creacion DESC
            LIMIT 50
            """,
            (ctx.organizacion_id,),
        )
        sessions = cursor.fetchall()
        for sess in sessions:
            cursor.execute(
                """
                SELECT accion, recurso, fecha_hora
                FROM auditoria_plataforma
                WHERE sesion_soporte_id = %s
                ORDER BY fecha_hora DESC
                LIMIT 50
                """,
                (sess["id_sesion"],),
            )
            sess["acciones_registradas"] = cursor.fetchall()
    return {"items": sessions, "total": len(sessions)}


@router.post("/api/soporte/sesiones", status_code=status.HTTP_201_CREATED)
def authorize_support_session(
    payload: SupportAuthorizeRequest,
    ctx: TenantContext = Depends(get_tenant_context),
) -> Dict[str, Any]:
    if not get_settings().platform_enabled:
        raise HTTPException(status_code=403, detail="El soporte de plataforma está desactivado.")
    if not ctx.is_admin:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Solo el Administrador propietario puede autorizar acceso de soporte técnico.",
        )
    sid = f"sop-{uuid.uuid4().hex[:12]}"
    now_utc = datetime.now(timezone.utc).replace(tzinfo=None)
    expira = now_utc + timedelta(minutes=payload.duracion_minutos)
    with db_cursor() as cursor:
        cursor.execute(
            """
            INSERT INTO sesiones_soporte (
              id_sesion, organizacion_id, autorizado_por_admin_id,
              motivo, recursos_autorizados, estado, inicia_en, expira_en
            )
            VALUES (%s, %s, %s, %s, %s, 'ACTIVA', %s, %s)
            """,
            (
                sid,
                ctx.organizacion_id,
                ctx.user_id,
                payload.motivo.strip(),
                payload.recursos_autorizados,
                now_utc,
                expira,
            ),
        )
        log_platform_audit(
            cursor,
            accion="AUTORIZAR_SOPORTE",
            recurso=f"sesiones_soporte/{sid}",
            organizacion_id=ctx.organizacion_id,
            usuario_id=ctx.user_id,
            sesion_soporte_id=sid,
            detalle={"motivo": payload.motivo.strip(), "duracion_minutos": payload.duracion_minutos},
        )
    return {
        "id_sesion": sid,
        "organizacion_id": ctx.organizacion_id,
        "estado": "ACTIVA",
        "recursos_autorizados": payload.recursos_autorizados,
        "expira_en": expira.isoformat() + "Z",
    }


@router.patch("/api/soporte/sesiones/{id_sesion}/revocar")
def revoke_support_session(
    id_sesion: str,
    ctx: TenantContext = Depends(get_tenant_context),
) -> Dict[str, Any]:
    if not ctx.is_admin:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Solo el Administrador propietario puede revocar una sesión de soporte.",
        )
    now_utc = datetime.now(timezone.utc).replace(tzinfo=None)
    with db_cursor() as cursor:
        cursor.execute(
            "SELECT id_sesion FROM sesiones_soporte WHERE id_sesion = %s AND organizacion_id = %s LIMIT 1",
            (id_sesion, ctx.organizacion_id),
        )
        if cursor.fetchone() is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Sesión de soporte no encontrada.")
        cursor.execute(
            "UPDATE sesiones_soporte SET estado = 'REVOCADA', finalizada_en = %s WHERE id_sesion = %s",
            (now_utc, id_sesion),
        )
        log_platform_audit(
            cursor,
            accion="REVOCAR_SOPORTE",
            recurso=f"sesiones_soporte/{id_sesion}",
            organizacion_id=ctx.organizacion_id,
            usuario_id=ctx.user_id,
            sesion_soporte_id=id_sesion,
        )
    return {"id_sesion": id_sesion, "estado": "REVOCADA"}


@router.get("/api/organizacion/resumen")
def get_organization_summary(ctx: TenantContext = Depends(get_tenant_context)) -> Dict[str, Any]:
    with db_cursor() as cursor:
        cursor.execute("SELECT * FROM organizaciones WHERE organizacion_id = %s LIMIT 1", (ctx.organizacion_id,))
        org = cursor.fetchone()
        cursor.execute(
            """
            SELECT * FROM licencias_organizacion
            WHERE organizacion_id = %s
            ORDER BY fecha_creacion DESC LIMIT 1
            """,
            (ctx.organizacion_id,),
        )
        lic = cursor.fetchone()
    return {"organizacion": org, "licencia": lic}


@router.patch("/api/organizacion/onboarding")
def update_onboarding_progress(
    payload: OnboardingUpdateRequest,
    ctx: TenantContext = Depends(get_tenant_context),
) -> Dict[str, Any]:
    ctx.require_admin_or_support()
    with db_cursor() as cursor:
        cursor.execute(
            """
            UPDATE organizaciones
            SET onboarding_completado = %s, onboarding_paso = %s
            WHERE organizacion_id = %s
            """,
            (1 if payload.onboarding_completado else 0, payload.onboarding_paso, ctx.organizacion_id),
        )
    return {
        "organizacion_id": ctx.organizacion_id,
        "onboarding_completado": payload.onboarding_completado,
        "onboarding_paso": payload.onboarding_paso,
    }
