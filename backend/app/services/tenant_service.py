"""Servicio de contexto multiempresa (TenantContext), aislamiento, cuotas de licencia y auditoría."""

from dataclasses import dataclass, field
from datetime import datetime, timezone
import json
from typing import Any, Dict, List, Optional, Set
from fastapi import HTTPException, status

from ..config import get_settings
from ..database import db_cursor

ALL_OPERATOR_PERMISSIONS = (
    "puede_consultar_estado",
    "puede_atender_avisos",
    "puede_gestionar_zonas",
    "puede_gestionar_sensores",
    "puede_gestionar_dispositivos",
    "puede_configurar_condiciones",
    "puede_registrar_mantenimientos",
    "puede_consultar_historiales",
    "puede_descargar_informes",
)


@dataclass
class TenantContext:
    user_id: int
    rol: str
    correo: str
    organizacion_id: str
    nombre: str = ""
    organizacion_nombre: str = ""
    es_demo: bool = False
    soporte_sesion_id: Optional[str] = None
    soporte_recursos: Set[str] = field(default_factory=set)
    invernadero_ids: Optional[Set[str]] = None
    permisos_por_invernadero: Dict[str, Dict[str, bool]] = field(default_factory=dict)

    @property
    def is_admin(self) -> bool:
        return self.rol == "Administrador"

    @property
    def is_operator(self) -> bool:
        return self.rol == "Operador"

    @property
    def is_support_session(self) -> bool:
        return self.rol == "Superadministrador" and self.soporte_sesion_id is not None

    @property
    def include_simulated(self) -> bool:
        return self.es_demo

    def can_access_invernadero(self, invernadero_id: Optional[str]) -> bool:
        if self.invernadero_ids is None:
            return True
        if not invernadero_id:
            return False
        return invernadero_id in self.invernadero_ids

    def has_permission(self, permission: str, invernadero_id: Optional[str] = None) -> bool:
        if self.rol == "Administrador":
            return True
        if self.is_support_session:
            if "soporte_completo" in self.soporte_recursos:
                return True
            if "lectura_diagnostico" in self.soporte_recursos:
                return permission in ("puede_consultar_estado", "puede_consultar_historiales")
            return permission in self.soporte_recursos
        if self.rol != "Operador":
            return False
        if not get_settings().platform_enabled and permission not in {
            "puede_consultar_estado", "puede_consultar_historiales",
            "puede_atender_avisos", "puede_descargar_informes",
        }:
            return False
        if not self.permisos_por_invernadero:
            return False
        if invernadero_id is not None:
            perms = self.permisos_por_invernadero.get(invernadero_id)
            return bool(perms and perms.get(permission, False))
        return any(bool(perms.get(permission, False)) for perms in self.permisos_por_invernadero.values())

    def require_permission(self, permission: str, invernadero_id: Optional[str] = None) -> None:
        if invernadero_id is not None and not self.can_access_invernadero(invernadero_id):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="No tienes acceso autorizado a este invernadero.",
            )
        if not self.has_permission(permission, invernadero_id=invernadero_id):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="No cuentas con permiso suficiente para realizar esta acción en tu invernadero.",
            )

    def require_admin_or_support(self) -> None:
        if self.rol == "Administrador":
            return
        if self.is_support_session and "soporte_completo" in self.soporte_recursos:
            return
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Esta operación está reservada para el administrador de la organización.",
        )

    def allowed_greenhouse_list(self) -> Optional[List[str]]:
        if self.invernadero_ids is None:
            return None
        return sorted(self.invernadero_ids)


def log_platform_audit(
    cursor: Any,
    *,
    accion: str,
    recurso: str,
    organizacion_id: Optional[str] = None,
    usuario_id: Optional[int] = None,
    sesion_soporte_id: Optional[str] = None,
    detalle: Optional[Dict[str, Any]] = None,
) -> None:
    cursor.execute(
        """
        INSERT INTO auditoria_plataforma (
          organizacion_id, usuario_id, sesion_soporte_id, accion, recurso, detalle_json
        )
        VALUES (%s, %s, %s, %s, %s, %s)
        """,
        (
            organizacion_id,
            usuario_id,
            sesion_soporte_id,
            accion[:80],
            recurso[:120],
            json.dumps(detalle, ensure_ascii=False) if detalle is not None else None,
        ),
    )


def resolve_tenant_context(
    user: Dict[str, Any],
    *,
    support_session_id: Optional[str] = None,
    request_path: str = "",
    request_method: str = "GET",
) -> TenantContext:
    rol = user["rol"]
    user_id = int(user["id_usuario"])
    correo = user["correo"]

    if rol == "Superadministrador":
        if not support_session_id or not support_session_id.strip():
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="El Superadministrador no tiene acceso automático a datos privados de clientes. "
                "Solicita una autorización temporal de soporte al propietario.",
            )
        sid = support_session_id.strip()
        now_utc = datetime.now(timezone.utc).replace(tzinfo=None)
        with db_cursor() as cursor:
            cursor.execute(
                """
                SELECT s.*, o.nombre AS organizacion_nombre, o.es_demo, o.estado AS org_estado
                FROM sesiones_soporte s
                INNER JOIN organizaciones o ON o.organizacion_id = s.organizacion_id
                WHERE s.id_sesion = %s
                LIMIT 1
                """,
                (sid,),
            )
            sess = cursor.fetchone()
            if sess is None:
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail="Sesión de soporte no encontrada.",
                )
            if sess["estado"] == "REVOCADA":
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail="La sesión de soporte fue revocada por el propietario.",
                )
            if sess["expira_en"] <= now_utc or sess["estado"] == "EXPIRADA":
                if sess["estado"] == "ACTIVA":
                    cursor.execute(
                        "UPDATE sesiones_soporte SET estado = 'EXPIRADA', finalizada_en = %s WHERE id_sesion = %s",
                        (now_utc, sid),
                    )
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail="La autorización temporal de soporte ha expirado.",
                )
            if sess["estado"] != "ACTIVA":
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail="La sesión de soporte no se encuentra activa.",
                )
            if sess.get("superadmin_id") is not None and int(sess["superadmin_id"]) != user_id:
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail="La sesión de soporte pertenece a otro superadministrador.",
                )
            if sess.get("superadmin_id") is None:
                cursor.execute(
                    "UPDATE sesiones_soporte SET superadmin_id = %s WHERE id_sesion = %s",
                    (user_id, sid),
                )
            recursos = {r.strip() for r in str(sess.get("recursos_autorizados") or "lectura_diagnostico").split(",") if r.strip()}
            if request_method.upper() != "GET" and "soporte_completo" not in recursos:
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail="La sesión de soporte autorizada es de solo lectura/diagnóstico.",
                )
            log_platform_audit(
                cursor,
                accion=f"SOPORTE_{request_method.upper()}",
                recurso=request_path[:120] or "/api",
                organizacion_id=sess["organizacion_id"],
                usuario_id=user_id,
                sesion_soporte_id=sid,
                detalle={"motivo": sess.get("motivo"), "recursos": sorted(recursos)},
            )
            return TenantContext(
                user_id=user_id,
                rol=rol,
                correo=correo,
                organizacion_id=sess["organizacion_id"],
                organizacion_nombre=sess.get("organizacion_nombre") or "",
                es_demo=bool(sess.get("es_demo")),
                soporte_sesion_id=sid,
                soporte_recursos=recursos,
                invernadero_ids=None,
            )

    org_id = user.get("organizacion_id")
    if not org_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="El usuario no tiene una organización asignada.",
        )

    with db_cursor() as cursor:
        cursor.execute(
            """
            SELECT organizacion_id, nombre, estado, es_demo
            FROM organizaciones
            WHERE organizacion_id = %s
            LIMIT 1
            """,
            (org_id,),
        )
        org = cursor.fetchone()
        if org is None:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Organización no encontrada.",
            )
        if org["estado"] in ("SUSPENDIDA", "CANCELADA"):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="La organización se encuentra suspendida o inactiva. Contacte al proveedor de SIMOA.",
            )

        if rol == "Administrador":
            return TenantContext(
                user_id=user_id,
                rol=rol,
                correo=correo,
                nombre=user.get("nombre") or correo,
                organizacion_id=org["organizacion_id"],
                organizacion_nombre=org["nombre"],
                es_demo=bool(org["es_demo"]),
                invernadero_ids=None,
            )

        cursor.execute(
            """
            SELECT ui.*
            FROM usuarios_invernaderos ui
            INNER JOIN invernaderos i ON i.invernadero_id = ui.invernadero_id
            WHERE ui.id_usuario = %s
              AND i.organizacion_id = %s
              AND i.estado = 'ACTIVO'
            """,
            (user_id, org_id),
        )
        rows = cursor.fetchall()

    inv_ids: Set[str] = set()
    perms_map: Dict[str, Dict[str, bool]] = {}
    for r in rows:
        inv_id = r["invernadero_id"]
        inv_ids.add(inv_id)
        perms_map[inv_id] = {perm: bool(r.get(perm)) for perm in ALL_OPERATOR_PERMISSIONS}

    return TenantContext(
        user_id=user_id,
        rol=rol,
        correo=correo,
        nombre=user.get("nombre") or correo,
        organizacion_id=org["organizacion_id"],
        organizacion_nombre=org["nombre"],
        es_demo=bool(org["es_demo"]),
        invernadero_ids=inv_ids,
        permisos_por_invernadero=perms_map,
    )


def check_license_quota(cursor: Any, organizacion_id: str, resource: str) -> None:
    """Verifica la cuota vigente en `licencias_organizacion` sin imponer límites fijos arbitrarios."""
    cursor.execute(
        """
        SELECT estado, fecha_fin, max_invernaderos, max_zonas, max_dispositivos, max_sensores, max_usuarios
        FROM licencias_organizacion
        WHERE organizacion_id = %s
        ORDER BY fecha_creacion DESC
        LIMIT 1
        """,
        (organizacion_id,),
    )
    lic = cursor.fetchone()
    if not lic:
        return
    if lic["estado"] in ("VENCIDA", "SUSPENDIDA"):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="La licencia de la organización no está vigente para registrar nuevos recursos.",
        )

    limit_col = f"max_{resource}"
    limit_val = lic.get(limit_col)
    if limit_val is None:
        return

    count_queries = {
        "invernaderos": ("SELECT COUNT(*) AS cnt FROM invernaderos WHERE organizacion_id = %s AND estado = 'ACTIVO'", (organizacion_id,)),
        "zonas": ("SELECT COUNT(*) AS cnt FROM ubicaciones WHERE organizacion_id = %s AND estado = 'ACTIVA'", (organizacion_id,)),
        "dispositivos": ("SELECT COUNT(*) AS cnt FROM dispositivos WHERE organizacion_id = %s AND activo_administrativamente = 1", (organizacion_id,)),
        "sensores": ("SELECT COUNT(*) AS cnt FROM sensores WHERE organizacion_id = %s AND estado <> 'INACTIVO'", (organizacion_id,)),
        "usuarios": ("SELECT COUNT(*) AS cnt FROM usuarios WHERE organizacion_id = %s AND estado = 'activo'", (organizacion_id,)),
    }
    sql, params = count_queries[resource]
    cursor.execute(sql, params)
    current_cnt = int((cursor.fetchone() or {}).get("cnt") or 0)
    if current_cnt >= int(limit_val):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=f"Se alcanzó el límite de {resource} ({limit_val}) permitido por el plan actual.",
        )
