import uuid

from fastapi.testclient import TestClient

from app.database import db_cursor
from app.main import create_app
from app.security import hash_password


def _create_user_and_login(client: TestClient, correo: str, rol: str) -> None:
    password = f"Simoa!{uuid.uuid4().hex[:8]}"
    with db_cursor() as cursor:
        cursor.execute(
            """
            INSERT INTO usuarios (nombre, correo, password_hash, rol, organizacion_id, estado)
            VALUES (%s, %s, %s, %s, 'org-simoa-demo', 'activo')
            ON DUPLICATE KEY UPDATE
              password_hash = VALUES(password_hash),
              rol = VALUES(rol),
              organizacion_id = VALUES(organizacion_id),
              estado = 'activo'
            """,
            (f"Test {rol}", correo, hash_password(password), rol),
        )
    res = client.post("/api/auth/login", json={"correo": correo, "password": password})
    assert res.status_code == 200, res.text


def test_hardware_metadata_and_simulator_rbac_and_scenarios():
    app = create_app()
    with TestClient(app) as client:
        # 1. Administrador puede consultar metadatos oficiales (DHT22, BME280, SHT31, ESP32)
        _create_user_and_login(client, "sim.admin@simoa.org", "Administrador")
        meta_res = client.get("/api/simulador/metadatos")
        assert meta_res.status_code == 200
        models = {item["modelo"] for item in meta_res.json()["items"]}
        assert {"DHT22", "BME280", "SHT31", "ESP32"}.issubset(models)

        # 2. Administrador puede configurar, iniciar, pausar, detener y restablecer escenarios
        for scen in (
            "NORMAL",
            "TEMP_ALTA",
            "TEMP_BAJA",
            "HUM_ALTA",
            "HUM_BAJA",
            "PERDIDA_SENAL",
            "FALLO_SENSOR",
            "RECUPERACION",
            "ANOMALIA_IA",
            "DESCONEXION",
        ):
            ctrl = client.post(
                "/api/simulador/control",
                headers={"X-CSRF-Token": client.cookies.get("simoa_csrf", "")},
                json={"action": "configure", "escenario": scen, "semilla": 2026, "intervalo_segundos": 5},
            )
            assert ctrl.status_code == 200
            assert ctrl.json()["escenario"] == scen

        reset_res = client.post(
            "/api/simulador/control",
            headers={"X-CSRF-Token": client.cookies.get("simoa_csrf", "")},
            json={"action": "reset"},
        )
        assert reset_res.status_code == 200
        assert reset_res.json()["escenario"] == "NORMAL"

        # 3. Operador puede consultar estado pero NO controlar (403)
        _create_user_and_login(client, "sim.operador@simoa.org", "Operador")
        st_res = client.get("/api/simulador/estado")
        assert st_res.status_code == 200
        assert len(st_res.json()["scenarios"]) == 10

        deny_res = client.post(
            "/api/simulador/control",
            headers={"X-CSRF-Token": client.cookies.get("simoa_csrf", "")},
            json={"action": "start"},
        )
        assert deny_res.status_code == 403
