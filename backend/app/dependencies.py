from typing import Any, Callable, Dict, Tuple
from fastapi import Depends, HTTPException, Request, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
import jwt

from .config import get_settings
from .database import db_cursor
from .security import decode_access_token
from .services.tenant_service import TenantContext, resolve_tenant_context

SAFE_MUTATING_METHODS = {"POST", "PUT", "PATCH", "DELETE"}
_BEARER_SCHEME = HTTPBearer(
    scheme_name="SIMOA Bearer",
    description="JWT devuelto por POST /api/auth/login.",
    bearerFormat="JWT",
    auto_error=False,
)


def _extract_token_and_source(
    request: Request, credentials: HTTPAuthorizationCredentials | None
) -> Tuple[str, str]:
    if credentials and credentials.credentials.strip():
        return credentials.credentials.strip(), "bearer"

    # Conserva el tratamiento de encabezados malformados antes de usar la cookie.
    auth_header = request.headers.get("Authorization", "").strip()
    if auth_header:
        parts = auth_header.split(" ", 1)
        if len(parts) != 2 or parts[0].lower() != "bearer" or not parts[1].strip():
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Esquema de autorización Bearer inválido.",
                headers={"WWW-Authenticate": "Bearer"},
            )
        return parts[1].strip(), "bearer"

    cookie_token = request.cookies.get("simoa_access_token", "").strip()
    if cookie_token:
        return cookie_token, "cookie"

    raise HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="No autenticado. Se requiere token de acceso.",
        headers={"WWW-Authenticate": "Bearer"},
    )


def get_current_user(
    request: Request,
    credentials: HTTPAuthorizationCredentials | None = Depends(_BEARER_SCHEME),
) -> Dict[str, Any]:
    token, source = _extract_token_and_source(request, credentials)

    # Protección CSRF Double-Submit cuando la sesión viaja en cookie HttpOnly en métodos mutantes
    if source == "cookie" and request.method.upper() in SAFE_MUTATING_METHODS:
        csrf_cookie = request.cookies.get("simoa_csrf", "")
        csrf_header = request.headers.get("X-CSRF-Token", "")
        if not csrf_cookie or not csrf_header or csrf_cookie != csrf_header:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Token CSRF inválido o ausente.",
            )

    try:
        payload = decode_access_token(token)
    except jwt.ExpiredSignatureError:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="El token de sesión ha expirado.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    except jwt.InvalidTokenError:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Token de acceso inválido.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    jti = payload.get("jti")
    sub = payload.get("sub")
    if not jti or not sub:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Token de acceso malformado.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    try:
        user_id = int(sub)
    except ValueError:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Identificador de usuario inválido en token.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    with db_cursor() as cursor:
        cursor.execute("SELECT 1 FROM revoked_tokens WHERE jti = %s LIMIT 1", (jti,))
        if cursor.fetchone() is not None:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="La sesión fue cerrada o el token fue revocado.",
                headers={"WWW-Authenticate": "Bearer"},
            )

        cursor.execute(
            """
            SELECT
              u.id_usuario,
              u.nombre,
              u.correo,
              u.rol,
              u.organizacion_id,
              u.estado,
              u.token_version,
              u.fecha_creacion,
              u.fecha_actualizacion,
              o.nombre AS organizacion_nombre,
              o.es_demo,
              o.onboarding_completado,
              o.estado AS organizacion_estado
            FROM usuarios u
            LEFT JOIN organizaciones o ON o.organizacion_id = u.organizacion_id
            WHERE u.id_usuario = %s
            LIMIT 1
            """,
            (user_id,),
        )
        user = cursor.fetchone()

    # El identificador podría pertenecer a otra cuenta después de una renumeración.
    if user is None or payload.get("correo") != user["correo"]:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Usuario no encontrado.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    if (
        int(payload.get("ver", 1)) != int(user.get("token_version", 1))
        or payload.get("rol") != user["rol"]
        or payload.get("org_id") != user.get("organizacion_id")
    ):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="La sesión fue invalidada por un cambio de rol, organización o permisos. Inicia sesión nuevamente.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    require_enabled_role(user["rol"])
    if user["estado"] != "activo":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Cuenta deshabilitada. Contacte al administrador",
        )

    if user["rol"] != "Superadministrador" and user.get("organizacion_estado") in ("SUSPENDIDA", "CANCELADA"):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="La organización se encuentra suspendida o inactiva.",
        )

    user["token_jti"] = jti
    user["token_exp"] = payload.get("exp")
    return user


def require_enabled_role(role: str) -> None:
    if role == "Superadministrador" and not get_settings().platform_enabled:
        raise HTTPException(status_code=403, detail="La consola de plataforma está desactivada.")


def require_roles(*allowed_roles: str) -> Callable[[Dict[str, Any]], Dict[str, Any]]:
    """Dependencia RBAC aplicada en el backend para restringir operaciones por rol."""

    def _role_checker(current_user: Dict[str, Any] = Depends(get_current_user)) -> Dict[str, Any]:
        if current_user["rol"] not in allowed_roles:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="No tiene permisos suficientes para realizar esta operación.",
            )
        return current_user

    return _role_checker


def get_tenant_context(
    request: Request,
    current_user: Dict[str, Any] = Depends(get_current_user),
) -> TenantContext:
    """Resuelve el contexto multiempresa verificado en BD (nunca confía en IDs enviados por el frontend)."""
    support_sid = request.headers.get("X-Support-Session-Id")
    return resolve_tenant_context(
        current_user,
        support_session_id=support_sid,
        request_path=request.url.path,
        request_method=request.method,
    )


def require_permission(permission: str) -> Callable[[TenantContext], TenantContext]:
    """Valida el permiso granular antes de la validación del cuerpo o búsqueda de recursos."""

    def _perm_checker(ctx: TenantContext = Depends(get_tenant_context)) -> TenantContext:
        ctx.require_permission(permission)
        return ctx

    return _perm_checker
