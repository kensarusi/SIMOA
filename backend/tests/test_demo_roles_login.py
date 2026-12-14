"""
Prueba de inicio de sesión y permisos para los 2 perfiles definitivos de SIMOA:
- Administrador: gestión integral del sistema.
- Operador: monitoreo, alertas, historial y reportes (sin gestión administrativa).
"""

from pathlib import Path
import sys
import uuid
import pytest
from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.database import db_cursor
from app.main import app
from app.security import hash_password
from app.seed_demo_users import DEMO_USERS, seed_demo_users


@pytest.fixture(scope="module", autouse=True)
def setup_roles():
    seed_demo_users()


def test_login_demo_roles():
    assert {user["rol"] for user in DEMO_USERS} == {"Operador"}

    admin_email = f"admin.roles.{uuid.uuid4().hex[:6]}@simoa-ejemplo.org"
    admin_password = "AdminPassword123!"
    with db_cursor() as cursor:
        cursor.execute("SHOW COLUMNS FROM usuarios LIKE 'rol'")
        col_info = cursor.fetchone()
        assert col_info is not None
        assert "Administrador" in col_info["Type"]
        assert "Operador" in col_info["Type"]
        assert "Técnico" not in col_info["Type"]
        assert "Supervisor" not in col_info["Type"]

        cursor.execute(
            """
            INSERT INTO usuarios (nombre, correo, password_hash, rol, organizacion_id, estado)
            VALUES (%s, %s, %s, 'Administrador', 'org-simoa-demo', 'activo')
            """,
            ("Admin Demo Roles", admin_email, hash_password(admin_password)),
        )

    try:
        with TestClient(app) as client:
            for u in DEMO_USERS:
                res = client.post(
                    "/api/auth/login",
                    json={"correo": u["correo"], "password": u["password"]},
                )
                assert res.status_code == 200, f"Error iniciando sesión para {u['rol']}: {res.text}"
                data = res.json()
                assert "access_token" in data
                assert data["user"]["rol"] == "Operador"
                assert data["user"]["correo"] == u["correo"]
                assert data["user"]["estado"] == "activo"

                # Operador puede consultar monitoreo/alertas/historial, pero NO administrar usuarios ni dispositivos
                op_headers = {"Authorization": f"Bearer {data['access_token']}"}
                assert client.get("/api/ubicaciones", headers=op_headers).status_code == 200
                assert client.get("/api/sensores", headers=op_headers).status_code == 200
                assert client.get("/api/alertas", headers=op_headers).status_code == 200
                assert client.get("/api/auth/users", headers=op_headers).status_code == 403
                assert client.post("/api/dispositivos", headers=op_headers, json={}).status_code in (403, 422)
                assert client.post("/api/simulador/control", headers=op_headers, json={"action": "start"}).status_code == 403

            admin_res = client.post(
                "/api/auth/login",
                json={"correo": admin_email, "password": admin_password},
            )
            assert admin_res.status_code == 200
            admin_data = admin_res.json()
            assert admin_data["user"]["rol"] == "Administrador"
            admin_headers = {"Authorization": f"Bearer {admin_data['access_token']}"}
            assert client.get("/api/auth/users", headers=admin_headers).status_code == 200
    finally:
        with db_cursor() as cursor:
            cursor.execute("DELETE FROM usuarios WHERE correo = %s", (admin_email,))
