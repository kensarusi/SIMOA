from datetime import datetime, timezone
import hashlib
import json
from typing import Any, Dict, List
from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
import pymysql

from ..config import get_settings
from ..database import db_cursor
from ..dependencies import get_current_user, require_roles, require_enabled_role
from ..schemas import (
    ActivateAccountRequest,
    CreateUserRequest,
    LoginRequest,
    LoginResponse,
    MessageResponse,
    UpdateUserRequest,
    UpdateUserRoleRequest,
    UpdateUserStatusRequest,
    UserPreferencesResponse,
    UserPreferencesUpdate,
    UserProfile,
)
from ..security import (
    create_access_token,
    generate_csrf_token,
    hash_password,
    login_rate_limiter,
    verify_password,
)
from ..services.tenant_service import ALL_OPERATOR_PERMISSIONS, check_license_quota

router = APIRouter(prefix="/api/auth", tags=["Autenticación y RBAC"])


def _load_operator_greenhouse_perms(cursor: Any, user_id: int, org_id: str | None) -> List[Dict[str, Any]]:
    if not org_id:
        return []
    cursor.execute(
        """
        SELECT ui.*, i.nombre AS invernadero_nombre, i.codigo AS invernadero_codigo
        FROM usuarios_invernaderos ui
        INNER JOIN invernaderos i ON i.invernadero_id = ui.invernadero_id
        WHERE ui.id_usuario = %s AND i.organizacion_id = %s AND i.estado = 'ACTIVO'
        ORDER BY i.nombre ASC
        """,
        (user_id, org_id),
    )
    items: List[Dict[str, Any]] = []
    for r in cursor.fetchall():
        item: Dict[str, Any] = {
            "invernadero_id": r["invernadero_id"],
            "invernadero_nombre": r["invernadero_nombre"],
            "invernadero_codigo": r["invernadero_codigo"],
        }
        for perm in ALL_OPERATOR_PERMISSIONS:
            item[perm] = bool(r.get(perm))
        items.append(item)
    return items


def _serialize_user(row: Dict[str, Any], permisos_invernaderos: List[Dict[str, Any]] | None = None) -> UserProfile:
    fc = row.get("fecha_creacion")
    fa = row.get("fecha_actualizacion")
    return UserProfile(
        id_usuario=int(row["id_usuario"]),
        nombre=row["nombre"],
        correo=row["correo"],
        rol=row["rol"],
        plataforma_activa=get_settings().platform_enabled,
        estado=row["estado"],
        organizacion_id=row.get("organizacion_id"),
        organizacion_nombre=row.get("organizacion_nombre"),
        es_demo=bool(row["es_demo"]) if row.get("es_demo") is not None else None,
        onboarding_completado=(
            bool(row["onboarding_completado"]) if row.get("onboarding_completado") is not None else None
        ),
        permisos_invernaderos=permisos_invernaderos,
        fecha_creacion=fc.isoformat() if hasattr(fc, "isoformat") else (str(fc) if fc else None),
        fecha_actualizacion=fa.isoformat() if hasattr(fa, "isoformat") else (str(fa) if fa else None),
    )


@router.post("/login", response_model=LoginResponse)
def login(payload: LoginRequest, request: Request, response: Response) -> LoginResponse:
    settings = get_settings()
    client_ip = request.client.host if request.client else "unknown"
    rate_key = f"{client_ip}:{payload.correo.lower()}"

    if login_rate_limiter.is_blocked(rate_key):
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Demasiados intentos fallidos. Intente nuevamente en unos minutos.",
        )

    with db_cursor() as cursor:
        cursor.execute(
            """
            SELECT
              u.id_usuario, u.nombre, u.correo, u.password_hash, u.rol, u.organizacion_id,
              u.estado, u.token_version, u.fecha_creacion, u.fecha_actualizacion,
              o.nombre AS organizacion_nombre, o.es_demo, o.onboarding_completado, o.estado AS organizacion_estado
            FROM usuarios u
            LEFT JOIN organizaciones o ON o.organizacion_id = u.organizacion_id
            WHERE u.correo = %s
            LIMIT 1
            """,
            (payload.correo.strip().lower(),),
        )
        user = cursor.fetchone()
        op_perms = (
            _load_operator_greenhouse_perms(cursor, int(user["id_usuario"]), user.get("organizacion_id"))
            if user and user["rol"] == "Operador"
            else None
        )

    if user is None or not verify_password(payload.password, user["password_hash"]):
        login_rate_limiter.record_failure(rate_key)
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Correo o contraseña incorrectos",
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
            detail="La organización se encuentra suspendida o inactiva. Contacte al proveedor de SIMOA.",
        )

    login_rate_limiter.reset(rate_key)

    access_token, _jti, _expires_at = create_access_token(
        user_id=int(user["id_usuario"]),
        rol=user["rol"],
        correo=user["correo"],
        token_version=int(user.get("token_version", 1)),
        organizacion_id=user.get("organizacion_id"),
    )
    max_age = settings.jwt_expire_hours * 3600
    csrf_token = generate_csrf_token()

    # Cookie HttpOnly para proteger el JWT frente a XSS + cookie CSRF legible por el cliente
    response.set_cookie(
        key="simoa_access_token",
        value=access_token,
        httponly=True,
        secure=settings.cookie_secure,
        samesite=settings.cookie_samesite,
        max_age=max_age,
        path="/",
    )
    response.set_cookie(
        key="simoa_csrf",
        value=csrf_token,
        httponly=False,
        secure=settings.cookie_secure,
        samesite=settings.cookie_samesite,
        max_age=max_age,
        path="/",
    )

    return LoginResponse(
        access_token=access_token,
        token_type="bearer",
        expires_in_seconds=max_age,
        user=_serialize_user(user, op_perms),
        message="Autenticación exitosa",
    )


@router.post("/activar-cuenta", response_model=MessageResponse)
def activate_account(payload: ActivateAccountRequest) -> MessageResponse:
    """Completa la activación segura de una cuenta nueva definiendo su contraseña personal."""
    try:
        pw_hash = hash_password(payload.password)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc))

    token_hash = hashlib.sha256(payload.token.strip().encode("utf-8")).hexdigest()
    now_utc = datetime.now(timezone.utc).replace(tzinfo=None)

    with db_cursor() as cursor:
        cursor.execute(
            """
            SELECT id, id_usuario, expira_en, usado_en
            FROM tokens_activacion_cuenta
            WHERE token_hash = %s
            LIMIT 1
            """,
            (token_hash,),
        )
        tok = cursor.fetchone()
        if tok is None or tok["usado_en"] is not None or tok["expira_en"] <= now_utc:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="El enlace o código de activación es inválido o ha expirado.",
            )
        cursor.execute(
            """
            UPDATE usuarios
            SET password_hash = %s, estado = 'activo', token_version = token_version + 1
            WHERE id_usuario = %s
            """,
            (pw_hash, int(tok["id_usuario"])),
        )
        cursor.execute(
            "UPDATE tokens_activacion_cuenta SET usado_en = %s WHERE id = %s",
            (now_utc, int(tok["id"])),
        )

    return MessageResponse(message="Cuenta activada correctamente. Ya puedes iniciar sesión con tu contraseña.")


@router.get("/me", response_model=UserProfile)
def get_me(current_user: Dict[str, Any] = Depends(get_current_user)) -> UserProfile:
    op_perms = None
    if current_user["rol"] == "Operador":
        with db_cursor() as cursor:
            op_perms = _load_operator_greenhouse_perms(
                cursor, int(current_user["id_usuario"]), current_user.get("organizacion_id")
            )
    return _serialize_user(current_user, op_perms)


@router.post("/logout", response_model=MessageResponse)
def logout(
    response: Response,
    current_user: Dict[str, Any] = Depends(get_current_user),
) -> MessageResponse:
    jti = current_user["token_jti"]
    exp_ts = current_user.get("token_exp")
    expires_dt = (
        datetime.fromtimestamp(int(exp_ts), tz=timezone.utc).replace(tzinfo=None)
        if exp_ts
        else datetime.now(timezone.utc).replace(tzinfo=None)
    )

    with db_cursor() as cursor:
        cursor.execute(
            """
            INSERT IGNORE INTO revoked_tokens (jti, id_usuario, expires_at)
            VALUES (%s, %s, %s)
            """,
            (jti, int(current_user["id_usuario"]), expires_dt),
        )

    response.delete_cookie(key="simoa_access_token", path="/")
    response.delete_cookie(key="simoa_csrf", path="/")
    return MessageResponse(message="Sesión cerrada y token revocado correctamente.")


@router.get("/users", response_model=List[UserProfile])
def list_users(
    _admin: Dict[str, Any] = Depends(require_roles("Administrador")),
) -> List[UserProfile]:
    org_id = _admin.get("organizacion_id")
    if not org_id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Administrador sin organización asignada.")
    with db_cursor() as cursor:
        cursor.execute(
            """
            SELECT u.id_usuario, u.nombre, u.correo, u.rol, u.organizacion_id, u.estado,
                   u.fecha_creacion, u.fecha_actualizacion, o.nombre AS organizacion_nombre
            FROM usuarios u
            LEFT JOIN organizaciones o ON o.organizacion_id = u.organizacion_id
            WHERE u.organizacion_id = %s AND u.rol IN ('Administrador', 'Operador') AND u.oculto_gestion = 0
            ORDER BY u.id_usuario ASC
            """,
            (org_id,),
        )
        rows = cursor.fetchall()
    return [_serialize_user(r) for r in rows]


@router.post("/users", response_model=UserProfile, status_code=status.HTTP_201_CREATED)
def create_user(
    payload: CreateUserRequest,
    _admin: Dict[str, Any] = Depends(require_roles("Administrador")),
) -> UserProfile:
    org_id = _admin.get("organizacion_id")
    if not org_id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Administrador sin organización asignada.")
    try:
        pw_hash = hash_password(payload.password)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc))

    try:
        with db_cursor() as cursor:
            check_license_quota(cursor, org_id, "usuarios")
            cursor.execute(
                """
                INSERT INTO usuarios (nombre, correo, password_hash, rol, organizacion_id, estado)
                VALUES (%s, %s, %s, %s, %s, %s)
                """,
                (
                    payload.nombre.strip(),
                    payload.correo.strip().lower(),
                    pw_hash,
                    payload.rol,
                    org_id,
                    payload.estado,
                ),
            )
            new_id = cursor.lastrowid
            if payload.rol == "Operador":
                # Permisos mínimos predeterminados en el invernadero principal de la organización
                cursor.execute(
                    """
                    SELECT invernadero_id FROM invernaderos
                    WHERE organizacion_id = %s AND estado = 'ACTIVO'
                    ORDER BY fecha_creacion ASC LIMIT 1
                    """,
                    (org_id,),
                )
                inv = cursor.fetchone()
                if inv:
                    cursor.execute(
                        """
                        INSERT IGNORE INTO usuarios_invernaderos (
                          id_usuario, invernadero_id,
                          puede_consultar_estado, puede_atender_avisos,
                          puede_gestionar_zonas, puede_gestionar_sensores, puede_gestionar_dispositivos,
                          puede_configurar_condiciones, puede_registrar_mantenimientos,
                          puede_consultar_historiales, puede_descargar_informes
                        )
                        VALUES (%s, %s, 1, 1, 0, 0, 0, 0, 0, 1, 1)
                        """,
                        (new_id, inv["invernadero_id"]),
                    )
            cursor.execute(
                """
                SELECT u.id_usuario, u.nombre, u.correo, u.rol, u.organizacion_id, u.estado,
                       u.fecha_creacion, u.fecha_actualizacion, o.nombre AS organizacion_nombre
                FROM usuarios u
                LEFT JOIN organizaciones o ON o.organizacion_id = u.organizacion_id
                WHERE u.id_usuario = %s
                """,
                (new_id,),
            )
            created = cursor.fetchone()
    except pymysql.err.IntegrityError:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Ya existe un usuario registrado con ese correo electrónico.",
        )

    return _serialize_user(created)


def _fetch_user_or_404(cursor: Any, id_usuario: int, org_id: str | None = None) -> Dict[str, Any]:
    sql = """
        SELECT u.id_usuario, u.nombre, u.correo, u.rol, u.organizacion_id, u.estado,
               u.fecha_creacion, u.fecha_actualizacion, o.nombre AS organizacion_nombre
        FROM usuarios u
        LEFT JOIN organizaciones o ON o.organizacion_id = u.organizacion_id
        WHERE u.id_usuario = %s
    """
    params: List[Any] = [id_usuario]
    if org_id is not None:
        sql += " AND u.organizacion_id = %s AND u.rol IN ('Administrador', 'Operador')"
        params.append(org_id)
    sql += " LIMIT 1"
    cursor.execute(sql, tuple(params))
    row = cursor.fetchone()
    if row is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Usuario no encontrado.",
        )
    return row


def _ensure_not_last_active_admin(
    cursor: Any,
    existing_user: Dict[str, Any],
    next_rol: str,
    next_estado: str,
) -> None:
    if (
        existing_user["rol"] == "Administrador"
        and existing_user["estado"] == "activo"
        and (next_rol != "Administrador" or next_estado != "activo")
    ):
        cursor.execute(
            """
            SELECT COUNT(*) AS total
            FROM usuarios
            WHERE rol = 'Administrador' AND estado = 'activo'
              AND organizacion_id = %s AND id_usuario <> %s
            """,
            (existing_user.get("organizacion_id"), int(existing_user["id_usuario"])),
        )
        row = cursor.fetchone()
        remaining = int(row["total"]) if row else 0
        if remaining == 0:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="No es posible desactivar o cambiar el rol del último administrador activo de la organización.",
            )


@router.put("/users/{id_usuario}", response_model=UserProfile)
def update_user(
    id_usuario: int,
    payload: UpdateUserRequest,
    _admin: Dict[str, Any] = Depends(require_roles("Administrador")),
) -> UserProfile:
    pw_hash: str | None = None
    if payload.password is not None:
        try:
            pw_hash = hash_password(payload.password)
        except ValueError as exc:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc))

    try:
        with db_cursor() as cursor:
            org_id = _admin.get("organizacion_id")
            existing = _fetch_user_or_404(cursor, id_usuario, org_id)
            _ensure_not_last_active_admin(cursor, existing, payload.rol, payload.estado)

            permissions_changed = existing["rol"] != payload.rol or existing["estado"] != payload.estado
            version_bump = ", token_version = token_version + 1" if permissions_changed else ""

            if pw_hash is not None:
                cursor.execute(
                    f"""
                    UPDATE usuarios
                    SET nombre = %s, correo = %s, password_hash = %s, rol = %s, estado = %s{version_bump}
                    WHERE id_usuario = %s
                    """,
                    (
                        payload.nombre.strip(),
                        payload.correo.strip().lower(),
                        pw_hash,
                        payload.rol,
                        payload.estado,
                        id_usuario,
                    ),
                )
            else:
                cursor.execute(
                    f"""
                    UPDATE usuarios
                    SET nombre = %s, correo = %s, rol = %s, estado = %s{version_bump}
                    WHERE id_usuario = %s
                    """,
                    (
                        payload.nombre.strip(),
                        payload.correo.strip().lower(),
                        payload.rol,
                        payload.estado,
                        id_usuario,
                    ),
                )
            updated = _fetch_user_or_404(cursor, id_usuario, org_id)
    except pymysql.err.IntegrityError:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Ya existe un usuario registrado con ese correo electrónico.",
        )

    return _serialize_user(updated)


@router.patch("/users/{id_usuario}/rol", response_model=UserProfile)
def update_user_role(
    id_usuario: int,
    payload: UpdateUserRoleRequest,
    _admin: Dict[str, Any] = Depends(require_roles("Administrador")),
) -> UserProfile:
    with db_cursor() as cursor:
        org_id = _admin.get("organizacion_id")
        existing = _fetch_user_or_404(cursor, id_usuario, org_id)
        _ensure_not_last_active_admin(cursor, existing, payload.rol, existing["estado"])
        cursor.execute(
            "UPDATE usuarios SET rol = %s, token_version = token_version + 1 WHERE id_usuario = %s AND organizacion_id = %s",
            (payload.rol, id_usuario, org_id),
        )
        updated = _fetch_user_or_404(cursor, id_usuario, org_id)
    return _serialize_user(updated)


@router.patch("/users/{id_usuario}/estado", response_model=UserProfile)
def update_user_status(
    id_usuario: int,
    payload: UpdateUserStatusRequest,
    _admin: Dict[str, Any] = Depends(require_roles("Administrador")),
) -> UserProfile:
    with db_cursor() as cursor:
        org_id = _admin.get("organizacion_id")
        existing = _fetch_user_or_404(cursor, id_usuario, org_id)
        _ensure_not_last_active_admin(cursor, existing, existing["rol"], payload.estado)
        cursor.execute(
            "UPDATE usuarios SET estado = %s, token_version = token_version + 1 WHERE id_usuario = %s AND organizacion_id = %s",
            (payload.estado, id_usuario, org_id),
        )
        updated = _fetch_user_or_404(cursor, id_usuario, org_id)
    return _serialize_user(updated)


def _serialize_preferences(row: Dict[str, Any] | None) -> UserPreferencesResponse:
    if not row:
        return UserPreferencesResponse(tema="light", zona_preferida_id=None, preferencias_visualizacion={})
    raw_vis = row.get("preferencias_visualizacion")
    if isinstance(raw_vis, str):
        try:
            vis = json.loads(raw_vis)
        except Exception:
            vis = {}
    elif isinstance(raw_vis, dict):
        vis = raw_vis
    else:
        vis = {}
    fa = row.get("fecha_actualizacion")
    return UserPreferencesResponse(
        tema=row.get("tema") or "light",
        zona_preferida_id=row.get("zona_preferida_id"),
        preferencias_visualizacion=vis,
        fecha_actualizacion=fa.isoformat() if hasattr(fa, "isoformat") else (str(fa) if fa else None),
    )


@router.get("/preferences", response_model=UserPreferencesResponse)
def get_my_preferences(
    current_user: Dict[str, Any] = Depends(get_current_user),
) -> UserPreferencesResponse:
    with db_cursor() as cursor:
        cursor.execute(
            """
            SELECT tema, zona_preferida_id, preferencias_visualizacion, fecha_actualizacion
            FROM preferencias_usuario
            WHERE id_usuario = %s
            LIMIT 1
            """,
            (int(current_user["id_usuario"]),),
        )
        row = cursor.fetchone()
    return _serialize_preferences(row)


@router.put("/preferences", response_model=UserPreferencesResponse)
def update_my_preferences(
    payload: UserPreferencesUpdate,
    current_user: Dict[str, Any] = Depends(get_current_user),
) -> UserPreferencesResponse:
    user_id = int(current_user["id_usuario"])
    vis_json = json.dumps(payload.preferencias_visualizacion or {}, ensure_ascii=False)
    zona_id = payload.zona_preferida_id.strip() if payload.zona_preferida_id else None

    with db_cursor() as cursor:
        cursor.execute(
            """
            INSERT INTO preferencias_usuario (id_usuario, tema, zona_preferida_id, preferencias_visualizacion)
            VALUES (%s, %s, %s, %s)
            ON DUPLICATE KEY UPDATE
              tema = VALUES(tema),
              zona_preferida_id = VALUES(zona_preferida_id),
              preferencias_visualizacion = VALUES(preferencias_visualizacion),
              fecha_actualizacion = CURRENT_TIMESTAMP
            """,
            (user_id, payload.tema, zona_id, vis_json),
        )
        cursor.execute(
            """
            SELECT tema, zona_preferida_id, preferencias_visualizacion, fecha_actualizacion
            FROM preferencias_usuario
            WHERE id_usuario = %s
            LIMIT 1
            """,
            (user_id,),
        )
        row = cursor.fetchone()
    return _serialize_preferences(row)
