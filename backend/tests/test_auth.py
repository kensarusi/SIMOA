from datetime import datetime, timedelta, timezone
import os
import sys
from pathlib import Path

import jwt
import pytest
from fastapi.testclient import TestClient

# Asegurar que backend/ esté en sys.path y configurar entorno de pruebas
BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

os.environ.setdefault("DB_HOST", "127.0.0.1")
os.environ.setdefault("DB_PORT", "3306")
os.environ.setdefault("DB_USER", "root")
os.environ.setdefault("DB_PASSWORD", "")
os.environ.setdefault("DB_NAME", "simoa")
os.environ.setdefault("JWT_SECRET_KEY", "simoa_test_secret_key_for_pytest_hs256_32bytes_min")
os.environ.setdefault("JWT_ALGORITHM", "HS256")
os.environ.setdefault("JWT_EXPIRE_HOURS", "8")
os.environ.setdefault("COOKIE_SECURE", "false")

from app.config import get_settings  # noqa: E402
from app.database import db_cursor, run_migrations  # noqa: E402
from app.main import app  # noqa: E402
from app.security import hash_password, login_rate_limiter  # noqa: E402


TEST_USERS = [
    ("Admin Test", "admin.test@simoa-ejemplo.org", "AdminPass123!", "Administrador", "activo"),
    ("Operador Test", "operador.test@simoa-ejemplo.org", "OperadorPass123!", "Operador", "activo"),
    ("Inactivo Test", "inactivo.test@simoa-ejemplo.org", "InactivoPass123!", "Operador", "inactivo"),
]


@pytest.fixture(scope="module", autouse=True)
def setup_mysql_test_users():
    run_migrations()
    emails = [u[1] for u in TEST_USERS]
    with db_cursor() as cursor:
        placeholders = ",".join(["%s"] * len(emails))
        cursor.execute(f"DELETE FROM usuarios WHERE correo IN ({placeholders})", tuple(emails))
        for nombre, correo, plain_pw, rol, estado in TEST_USERS:
            cursor.execute(
                """
                INSERT INTO usuarios (nombre, correo, password_hash, rol, organizacion_id, estado)
                VALUES (%s, %s, %s, %s, 'org-simoa-demo', %s)
                """,
                (nombre, correo, hash_password(plain_pw), rol, estado),
            )
            uid = cursor.lastrowid
            if rol == "Operador":
                cursor.execute(
                    """
                    INSERT IGNORE INTO usuarios_invernaderos (
                      id_usuario, invernadero_id, puede_consultar_estado, puede_consultar_historiales, puede_descargar_informes
                    )
                    VALUES (%s, 'inv-simoa-demo-01', 1, 1, 1)
                    """,
                    (uid,),
                )
    yield
    with db_cursor() as cursor:
        placeholders = ",".join(["%s"] * len(emails))
        cursor.execute(f"DELETE FROM usuarios WHERE correo IN ({placeholders})", tuple(emails))
        cursor.execute("DELETE FROM dispositivos WHERE mac_address IN ('AA:BB:CC:11:22:33', 'AA:BB:CC:11:22:99')")


@pytest.fixture(autouse=True)
def reset_rate_limiter():
    login_rate_limiter.clear_all()
    yield
    login_rate_limiter.clear_all()


def test_rn01_rechaza_password_menor_8_caracteres():
    with pytest.raises(ValueError):
        hash_password("1234567")


def test_login_exitoso_emite_jwt_8h_y_cookie_httponly():
    with TestClient(app) as client:
        res = client.post(
            "/api/auth/login",
            json={"correo": "admin.test@simoa-ejemplo.org", "password": "AdminPass123!"},
        )
        assert res.status_code == 200
        body = res.json()
        assert body["token_type"] == "bearer"
        assert body["expires_in_seconds"] == 8 * 3600
        assert body["user"]["correo"] == "admin.test@simoa-ejemplo.org"
        assert body["user"]["rol"] == "Administrador"
        assert "password_hash" not in body["user"]

        # Verificar payload del JWT HS256
        settings = get_settings()
        decoded = jwt.decode(body["access_token"], settings.jwt_secret_key, algorithms=["HS256"])
        assert decoded["rol"] == "Administrador"
        assert decoded["sub"] == str(body["user"]["id_usuario"])
        assert decoded["exp"] - decoded["iat"] == 8 * 3600

        # Verificar cookie HttpOnly emitida
        assert "simoa_access_token" in res.cookies


def test_login_contrasena_incorrecta():
    with TestClient(app) as client:
        res = client.post(
            "/api/auth/login",
            json={"correo": "admin.test@simoa-ejemplo.org", "password": "WrongPassword!"},
        )
        assert res.status_code == 401
        assert res.json()["detail"] == "Correo o contraseña incorrectos"


def test_login_correo_inexistente():
    with TestClient(app) as client:
        res = client.post(
            "/api/auth/login",
            json={"correo": "noexiste@simoa-ejemplo.org", "password": "AdminPass123!"},
        )
        assert res.status_code == 401
        assert res.json()["detail"] == "Correo o contraseña incorrectos"


def test_login_usuario_inactivo():
    with TestClient(app) as client:
        res = client.post(
            "/api/auth/login",
            json={"correo": "inactivo.test@simoa-ejemplo.org", "password": "InactivoPass123!"},
        )
        assert res.status_code == 403
        assert res.json()["detail"] == "Cuenta deshabilitada. Contacte al administrador"


def test_acceso_sin_token_rechazado():
    with TestClient(app) as client:
        res = client.get("/api/auth/me")
        assert res.status_code == 401


def test_token_invalido_rechazado():
    with TestClient(app) as client:
        res = client.get(
            "/api/auth/me",
            headers={"Authorization": "Bearer token.invalido.firma"},
        )
        assert res.status_code == 401


def test_token_vencido_rechazado():
    settings = get_settings()
    expired_payload = {
        "sub": "1",
        "rol": "Administrador",
        "jti": "expired-jti-test",
        "exp": int((datetime.now(timezone.utc) - timedelta(minutes=5)).timestamp()),
    }
    expired_token = jwt.encode(expired_payload, settings.jwt_secret_key, algorithm="HS256")
    with TestClient(app) as client:
        res = client.get(
            "/api/auth/me",
            headers={"Authorization": f"Bearer {expired_token}"},
        )
        assert res.status_code == 401


def test_consulta_perfil_con_token_valido():
    with TestClient(app) as client:
        login_res = client.post(
            "/api/auth/login",
            json={"correo": "operador.test@simoa-ejemplo.org", "password": "OperadorPass123!"},
        )
        token = login_res.json()["access_token"]

        me_res = client.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"})
        assert me_res.status_code == 200
        assert me_res.json()["correo"] == "operador.test@simoa-ejemplo.org"
        assert me_res.json()["rol"] == "Operador"


def test_rbac_permisos_por_rol_en_backend():
    with TestClient(app) as client:
        op_token = client.post(
            "/api/auth/login",
            json={"correo": "operador.test@simoa-ejemplo.org", "password": "OperadorPass123!"},
        ).json()["access_token"]
        adm_token = client.post(
            "/api/auth/login",
            json={"correo": "admin.test@simoa-ejemplo.org", "password": "AdminPass123!"},
        ).json()["access_token"]

        # Operador NO puede crear dispositivos ni configurar alertas ni consultar resumen legado de admin
        assert (
            client.post(
                "/api/devices",
                json={"nombre": "ESP32-X", "mac_address": "AA:BB:CC:11:22:33", "ubicacion_id": "loc-1"},
                headers={"Authorization": f"Bearer {op_token}"},
            ).status_code
            == 403
        )
        assert (
            client.put(
                "/api/alerts/config",
                json={"sensor_id": "sen-1", "temp_min": 18.0, "temp_max": 26.0},
                headers={"Authorization": f"Bearer {op_token}"},
            ).status_code
            == 403
        )
        assert (
            client.get("/api/reports/summary", headers={"Authorization": f"Bearer {op_token}"}).status_code
            == 403
        )
        # Operador SÍ puede consultar mediciones y reportes ambientales
        assert (
            client.get("/api/measurements", headers={"Authorization": f"Bearer {op_token}"}).status_code
            == 200
        )
        assert (
            client.get("/api/reportes/ambientales", headers={"Authorization": f"Bearer {op_token}"}).status_code
            in (200, 404)
        )

        # Administrador SÍ puede actualizar info técnica, consultar reportes y crear dispositivos
        with db_cursor() as cursor:
            cursor.execute("SELECT ubicacion_id FROM ubicaciones WHERE organizacion_id = 'org-simoa-demo' AND estado = 'ACTIVA' LIMIT 1")
            target_ubi_id = cursor.fetchone()["ubicacion_id"]
        created = client.post(
            "/api/devices",
            json={"nombre": "ESP32-Admin", "mac_address": "AA:BB:CC:11:22:99", "ubicacion_id": target_ubi_id},
            headers={"Authorization": f"Bearer {adm_token}"},
        )
        assert created.status_code == 201
        target_dev_id = created.json()["id_dispositivo"]
        assert (
            client.patch(
                f"/api/devices/{target_dev_id}/technical",
                json={"firmware_version": "v2.5", "observacion_tecnica": "Antena calibrada"},
                headers={"Authorization": f"Bearer {adm_token}"},
            ).status_code
            == 200
        )
        assert (
            client.get("/api/reports/summary", headers={"Authorization": f"Bearer {adm_token}"}).status_code
            == 200
        )
        with db_cursor() as cursor:
            cursor.execute("DELETE FROM dispositivos WHERE id_dispositivo = %s", (target_dev_id,))


def test_logout_revoca_token_en_mysql():
    with TestClient(app) as client:
        login_res = client.post(
            "/api/auth/login",
            json={"correo": "operador.test@simoa-ejemplo.org", "password": "OperadorPass123!"},
        )
        token = login_res.json()["access_token"]

        # Token válido antes del logout
        assert (
            client.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"}).status_code
            == 200
        )

        # Logout revoca el jti en MySQL
        logout_res = client.post(
            "/api/auth/logout",
            headers={"Authorization": f"Bearer {token}"},
        )
        assert logout_res.status_code == 200

        # Token revocado ya no es aceptado
        after_res = client.get(
            "/api/auth/me",
            headers={"Authorization": f"Bearer {token}"},
        )
        assert after_res.status_code == 401


def test_rf01_gestion_usuarios_crud_rbac_y_ultimo_admin():
    with TestClient(app) as client:
        adm_token = client.post(
            "/api/auth/login",
            json={"correo": "admin.test@simoa-ejemplo.org", "password": "AdminPass123!"},
        ).json()["access_token"]
        op_token = client.post(
            "/api/auth/login",
            json={"correo": "operador.test@simoa-ejemplo.org", "password": "OperadorPass123!"},
        ).json()["access_token"]

        # 1. Perfiles no autorizados bloqueados en todos los endpoints de usuarios (403)
        for non_admin in (op_token,):
            assert client.get("/api/auth/users", headers={"Authorization": f"Bearer {non_admin}"}).status_code == 403
            assert (
                client.post(
                    "/api/auth/users",
                    json={
                        "nombre": "Intento",
                        "correo": "intento@simoa-ejemplo.org",
                        "password": "Password123!",
                        "rol": "Operador",
                        "estado": "activo",
                    },
                    headers={"Authorization": f"Bearer {non_admin}"},
                ).status_code
                == 403
            )

        # 2. Administrador lista usuarios existentes y no se expone password_hash
        list_res = client.get("/api/auth/users", headers={"Authorization": f"Bearer {adm_token}"})
        assert list_res.status_code == 200
        users_list = list_res.json()
        assert {row[1] for row in TEST_USERS} <= {user["correo"] for user in users_list}
        assert all(user["rol"] in ("Administrador", "Operador") for user in users_list)
        assert all("password_hash" not in u and "password" not in u for u in users_list)

        # 3. Registro exitoso de usuario nuevo y rechazo de correo duplicado
        new_email = "nuevo.rf01@simoa-ejemplo.org"
        with db_cursor() as cursor:
            cursor.execute("DELETE FROM usuarios WHERE correo = %s", (new_email,))

        create_res = client.post(
            "/api/auth/users",
            json={
                "nombre": "Nuevo Operador RF01",
                "correo": new_email,
                "password": "NuevoUser123!",
                "rol": "Operador",
                "estado": "activo",
            },
            headers={"Authorization": f"Bearer {adm_token}"},
        )
        assert create_res.status_code == 201
        created = create_res.json()
        created_id = created["id_usuario"]
        assert "password_hash" not in created

        dup_res = client.post(
            "/api/auth/users",
            json={
                "nombre": "Duplicado",
                "correo": new_email,
                "password": "NuevoUser123!",
                "rol": "Operador",
                "estado": "activo",
            },
            headers={"Authorization": f"Bearer {adm_token}"},
        )
        assert dup_res.status_code == 409

        # 4. Inicio de sesión con usuario recién registrado
        user_login = client.post(
            "/api/auth/login",
            json={"correo": new_email, "password": "NuevoUser123!"},
        )
        assert user_login.status_code == 200
        new_user_token = user_login.json()["access_token"]

        # 5. Actualización de información (PUT)
        upd_res = client.put(
            f"/api/auth/users/{created_id}",
            json={
                "nombre": "Operador Actualizado RF01",
                "correo": new_email,
                "rol": "Operador",
                "estado": "activo",
            },
            headers={"Authorization": f"Bearer {adm_token}"},
        )
        assert upd_res.status_code == 200
        assert upd_res.json()["nombre"] == "Operador Actualizado RF01"

        # 6. Cambio de rol (PATCH /rol): revoca token anterior y actualiza permisos al reautenticar
        assert client.get("/api/auth/users", headers={"Authorization": f"Bearer {new_user_token}"}).status_code == 403
        role_res = client.patch(
            f"/api/auth/users/{created_id}/rol",
            json={"rol": "Administrador"},
            headers={"Authorization": f"Bearer {adm_token}"},
        )
        assert role_res.status_code == 200
        assert role_res.json()["rol"] == "Administrador"
        # Token previo queda invalidado al cambiar permisos; al iniciar sesión de nuevo obtiene acceso de Administrador
        assert client.get("/api/auth/me", headers={"Authorization": f"Bearer {new_user_token}"}).status_code == 401
        new_user_token = client.post(
            "/api/auth/login",
            json={"correo": new_email, "password": "NuevoUser123!"},
        ).json()["access_token"]
        assert client.get("/api/auth/users", headers={"Authorization": f"Bearer {new_user_token}"}).status_code == 200

        # Regresar a Operador antes de continuar con la prueba de desactivación
        client.patch(
            f"/api/auth/users/{created_id}/rol",
            json={"rol": "Operador"},
            headers={"Authorization": f"Bearer {adm_token}"},
        )
        new_user_token = client.post(
            "/api/auth/login",
            json={"correo": new_email, "password": "NuevoUser123!"},
        ).json()["access_token"]

        # 7. Desactivación de cuenta (PATCH /estado) bloquea inmediatamente el token activo y nuevos logins
        deact_res = client.patch(
            f"/api/auth/users/{created_id}/estado",
            json={"estado": "inactivo"},
            headers={"Authorization": f"Bearer {adm_token}"},
        )
        assert deact_res.status_code == 200
        assert deact_res.json()["estado"] == "inactivo"
        assert client.get("/api/auth/me", headers={"Authorization": f"Bearer {new_user_token}"}).status_code in (401, 403)
        assert client.post("/api/auth/login", json={"correo": new_email, "password": "NuevoUser123!"}).status_code == 403

        # Reactivación permite iniciar sesión y acceder nuevamente
        react_res = client.patch(
            f"/api/auth/users/{created_id}/estado",
            json={"estado": "activo"},
            headers={"Authorization": f"Bearer {adm_token}"},
        )
        assert react_res.status_code == 200
        new_user_token = client.post(
            "/api/auth/login",
            json={"correo": new_email, "password": "NuevoUser123!"},
        ).json()["access_token"]
        assert client.get("/api/auth/me", headers={"Authorization": f"Bearer {new_user_token}"}).status_code == 200

        # 8. Protección del último administrador activo (simulado aislando otros admins si hubiera)
        with db_cursor() as cursor:
            cursor.execute(
                "SELECT id_usuario FROM usuarios WHERE rol = 'Administrador' AND estado = 'activo' AND correo <> 'admin.test@simoa-ejemplo.org'"
            )
            other_admins = [r["id_usuario"] for r in cursor.fetchall()]
            if other_admins:
                placeholders = ",".join(["%s"] * len(other_admins))
                cursor.execute(f"UPDATE usuarios SET estado = 'inactivo' WHERE id_usuario IN ({placeholders})", tuple(other_admins))

        admin_row = next(u for u in users_list if u["correo"] == "admin.test@simoa-ejemplo.org")
        last_admin_deact = client.patch(
            f"/api/auth/users/{admin_row['id_usuario']}/estado",
            json={"estado": "inactivo"},
            headers={"Authorization": f"Bearer {adm_token}"},
        )
        assert last_admin_deact.status_code == 409

        last_admin_role = client.patch(
            f"/api/auth/users/{admin_row['id_usuario']}/rol",
            json={"rol": "Operador"},
            headers={"Authorization": f"Bearer {adm_token}"},
        )
        assert last_admin_role.status_code == 409

        with db_cursor() as cursor:
            if other_admins:
                placeholders = ",".join(["%s"] * len(other_admins))
                cursor.execute(f"UPDATE usuarios SET estado = 'activo' WHERE id_usuario IN ({placeholders})", tuple(other_admins))
            cursor.execute("DELETE FROM usuarios WHERE correo = %s", (new_email,))


def test_proyecto_24_perfiles(monkeypatch):
    from app.config import get_settings
    from app.dependencies import require_enabled_role
    from fastapi import HTTPException
    from app.schemas import UpdateUserRoleRequest
    from pydantic import ValidationError

    monkeypatch.setattr(get_settings(), "platform_enabled", False)
    for role in ("Administrador", "Operador"):
        require_enabled_role(role)
        assert UpdateUserRoleRequest(rol=role).rol == role
    for role in ("Técnico", "Supervisor", "Superadministrador"):
        with pytest.raises(ValidationError):
            UpdateUserRoleRequest(rol=role)
    with pytest.raises(HTTPException) as denied:
        require_enabled_role("Superadministrador")
    assert denied.value.status_code == 403
