import os
import sys
import uuid
from datetime import date, datetime, timezone
from pathlib import Path

from fastapi.testclient import TestClient

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.database import db_cursor  # noqa: E402
from app.config import get_settings
from app.main import create_app  # noqa: E402
from app.security import hash_password  # noqa: E402
from app.services.alerts_service import alerts_service  # noqa: E402


SUPERADMIN_EMAIL = "elianasanchez6662008@gmail.com"
SUPERADMIN_PASS = os.getenv("SIMOA_TEST_ADMIN_PASSWORD", "SimoaSuper#2026")


def _ensure_superadmin() -> None:
    with db_cursor() as cursor:
        cursor.execute(
            "SELECT id_usuario FROM usuarios WHERE correo = %s LIMIT 1",
            (SUPERADMIN_EMAIL,),
        )
        row = cursor.fetchone()
        if row is None:
            cursor.execute(
                """
                INSERT INTO usuarios (nombre, correo, password_hash, rol, estado)
                VALUES ('Superadministradora SIMOA', %s, %s, 'Superadministrador', 'activo')
                """,
                (SUPERADMIN_EMAIL, hash_password(SUPERADMIN_PASS)),
            )
        else:
            cursor.execute(
                """
                UPDATE usuarios
                SET password_hash = %s, rol = 'Superadministrador', estado = 'activo'
                WHERE id_usuario = %s
                """,
                (hash_password(SUPERADMIN_PASS), row["id_usuario"]),
            )


def _login(client: TestClient, correo: str, password: str) -> dict:
    res = client.post("/api/auth/login", json={"correo": correo, "password": password})
    assert res.status_code == 200, f"Login fallido para {correo}: {res.status_code} {res.text}"
    return res.json()


def _headers(token: str, support_session_id: str | None = None) -> dict:
    h = {"Authorization": f"Bearer {token}"}
    if support_session_id:
        h["X-Support-Session-Id"] = support_session_id
    return h


def test_multitenant_isolation_superadmin_support_and_operator_permissions(monkeypatch):
    monkeypatch.setattr(get_settings(), "platform_enabled", True)
    app = create_app()
    _ensure_superadmin()
    uid = uuid.uuid4().hex[:6]
    owner_a_email = f"owner.a.{uid}@simoa-test.org"
    owner_b_email = f"owner.b.{uid}@simoa-test.org"
    op_a_email = f"oper.a.{uid}@simoa-test.org"
    owner_pass = "GreenHouse#2026"
    op_pass = "Operador#2026"

    created_org_ids: list[str] = []
    created_user_emails = [owner_a_email, owner_b_email, op_a_email]

    with TestClient(app) as client:
        try:
            # 1. Superadministradora inicia sesión y crea dos organizaciones independientes con sus propietarios
            sa_login = _login(client, SUPERADMIN_EMAIL, SUPERADMIN_PASS)
            assert sa_login["user"]["rol"] == "Superadministrador"
            sa_token = sa_login["access_token"]

            # Sin sesión de soporte autorizada, Superadministradora recibe 403 en datos privados de clientes
            for private_path in (
                "/api/invernaderos",
                "/api/ubicaciones",
                "/api/dispositivos",
                "/api/sensores",
                "/api/mediciones",
                "/api/alertas",
                "/api/ia/diagnostico",
                "/api/reportes/ambientales",
            ):
                blocked = client.get(private_path, headers=_headers(sa_token))
                assert blocked.status_code == 403, f"Esperado 403 en {private_path}, fue {blocked.status_code}"

            # Crear organización A y B (con propietario inicial + token de activación)
            o_a = client.post(
                "/api/plataforma/organizaciones",
                headers=_headers(sa_token),
                json={
                    "nombre": f"Invernaderos Alfa {uid}",
                    "correo_contacto": owner_a_email,
                    "plan": "ESTANDAR",
                    "admin_nombre": f"Propietario Alfa {uid}",
                    "admin_correo": owner_a_email,
                },
            )
            assert o_a.status_code == 201, o_a.text
            org_a_id = o_a.json()["organizacion_id"]
            token_act_a = o_a.json()["activation_token"]
            created_org_ids.append(org_a_id)

            o_b = client.post(
                "/api/plataforma/organizaciones",
                headers=_headers(sa_token),
                json={
                    "nombre": f"Invernaderos Beta {uid}",
                    "correo_contacto": owner_b_email,
                    "plan": "BASICO",
                    "admin_nombre": f"Propietario Beta {uid}",
                    "admin_correo": owner_b_email,
                },
            )
            assert o_b.status_code == 201, o_b.text
            org_b_id = o_b.json()["organizacion_id"]
            token_act_b = o_b.json()["activation_token"]
            created_org_ids.append(org_b_id)

            # Token inválido rechazado
            bad_act = client.post(
                "/api/auth/activar-cuenta",
                json={"token": "token-invalido-1234567890", "password": owner_pass},
            )
            assert bad_act.status_code in (400, 404)

            # Activación válida Org A y Org B
            act_a = client.post(
                "/api/auth/activar-cuenta",
                json={"token": token_act_a, "password": owner_pass},
            )
            assert act_a.status_code == 200, act_a.text
            assert "message" in act_a.json()

            # Token no reutilizable
            reuse_a = client.post(
                "/api/auth/activar-cuenta",
                json={"token": token_act_a, "password": owner_pass},
            )
            assert reuse_a.status_code == 400

            act_b = client.post(
                "/api/auth/activar-cuenta",
                json={"token": token_act_b, "password": owner_pass},
            )
            assert act_b.status_code == 200, act_b.text

            # 2. Login de Propietario A y Propietario B + separación de datos simulados vs reales
            auth_a = _login(client, owner_a_email, owner_pass)
            auth_b = _login(client, owner_b_email, owner_pass)
            tok_a = auth_a["access_token"]
            tok_b = auth_b["access_token"]
            assert auth_a["user"]["organizacion_id"] == org_a_id
            assert auth_b["user"]["organizacion_id"] == org_b_id

            # Ninguna org nueva ve los datos simulados de org-simoa-demo
            assert client.get("/api/ubicaciones", headers=_headers(tok_a)).json()["items"] == []
            assert client.get("/api/dispositivos", headers=_headers(tok_a)).json()["items"] == []
            assert client.get("/api/sensores", headers=_headers(tok_a)).json()["items"] == []
            assert client.get("/api/alertas", headers=_headers(tok_a)).json()["alertas"] == []
            assert client.get("/api/simulador/estado", headers=_headers(tok_a)).json()["enabled"] is False
            assert client.post(
                "/api/simulador/control",
                headers=_headers(tok_a),
                json={"action": "start"},
            ).status_code == 403

            # 3. Org A crea 2 invernaderos, zona, dispositivo real, sensor, umbral, medición y alerta
            gh1_res = client.post(
                "/api/invernaderos",
                headers=_headers(tok_a),
                json={"nombre": f"Invernadero Norte {uid}", "descripcion": "Cultivo de tomate"},
            )
            assert gh1_res.status_code == 201, gh1_res.text
            gh1_id = gh1_res.json()["invernadero"]["invernadero_id"]

            gh2_res = client.post(
                "/api/invernaderos",
                headers=_headers(tok_a),
                json={"nombre": f"Invernadero Sur {uid}", "descripcion": "Cultivo de lechuga"},
            )
            assert gh2_res.status_code == 201, gh2_res.text
            gh2_id = gh2_res.json()["invernadero"]["invernadero_id"]

            z1_res = client.post(
                "/api/ubicaciones",
                headers=_headers(tok_a),
                json={
                    "invernadero_id": gh1_id,
                    "nombre": f"Nave 1 {uid}",
                    "codigo_area": f"N1-{uid}".upper(),
                    "tipo": "INVERNADERO",
                    "capacidad_maxima_dispositivos": 5,
                    "temp_min": 18.0,
                    "temp_max": 26.0,
                },
            )
            assert z1_res.status_code == 201, z1_res.text
            z1_id = z1_res.json()["ubicacion"]["ubicacion_id"]

            z2_res = client.post(
                "/api/ubicaciones",
                headers=_headers(tok_a),
                json={
                    "invernadero_id": gh2_id,
                    "nombre": f"Nave 2 {uid}",
                    "codigo_area": f"N2-{uid}".upper(),
                    "tipo": "INVERNADERO",
                    "capacidad_maxima_dispositivos": 5,
                },
            )
            assert z2_res.status_code == 201, z2_res.text
            z2_id = z2_res.json()["ubicacion"]["ubicacion_id"]

            mac_hex = uid.ljust(6, "0")[:6].upper()
            dev_res = client.post(
                "/api/dispositivos",
                headers=_headers(tok_a),
                json={
                    "nombre": f"Nodo Alfa {uid}",
                    "codigo": f"DEV-A-{uid}".upper(),
                    "tipo": "ESP32",
                    "firmware_version": "1.0.0",
                    "mac_address": f"AA:11:22:{mac_hex[0:2]}:{mac_hex[2:4]}:{mac_hex[4:6]}",
                    "ubicacion_id": z1_id,
                },
            )
            assert dev_res.status_code == 201, dev_res.text
            dev_a_id = dev_res.json()["dispositivo"]["id_dispositivo"]

            sen_res = client.post(
                "/api/sensores",
                headers=_headers(tok_a),
                json={
                    "dispositivo_id": dev_a_id,
                    "identificador": f"SEN-A-{uid}".upper(),
                    "nombre": "Sensor Tomate Nave 1",
                    "modelo": "SHT31",
                    "variables": ["temperatura", "humedad"],
                    "fecha_instalacion": str(date.today()),
                    "ultima_calibracion": str(date.today()),
                },
            )
            assert sen_res.status_code == 201, sen_res.text
            sen_a_id = sen_res.json()["sensor"]["id_sensor"]

            tel_res = client.post(
                "/api/sensores/telemetria",
                headers=_headers(tok_a),
                json={"dispositivo_id": dev_a_id, "sensor_id": sen_a_id, "temperatura": 34.5, "humedad": 55.0},
            )
            assert tel_res.status_code == 200, tel_res.text
            med_a_id = tel_res.json()["id_medicion"]

            # Generar alerta real para Org A
            created_alerts = alerts_service.process_event(
                {
                    "sensor_id": sen_a_id,
                    "dispositivo_id": dev_a_id,
                    "ubicacion_id": z1_id,
                    "magnitudes": {"temperatura": 34.5, "humedad": 55.0},
                    "fecha_hora": datetime.now(timezone.utc),
                    "medicion_id": med_a_id,
                },
                medicion_id=med_a_id,
            )
            assert len(created_alerts) >= 1
            alerta_a_id = created_alerts[0]["id_alerta"]

            # 4. Aislamiento estricto Org B vs Org A (anti-IDOR)
            assert client.put(
                f"/api/invernaderos/{gh1_id}",
                headers=_headers(tok_b),
                json={"nombre": "Intento IDOR"},
            ).status_code == 404
            assert client.get(f"/api/ubicaciones/{z1_id}", headers=_headers(tok_b)).status_code == 404
            assert client.get(f"/api/dispositivos/{dev_a_id}", headers=_headers(tok_b)).status_code == 404
            assert client.get(f"/api/sensores/{sen_a_id}", headers=_headers(tok_b)).status_code == 404
            assert client.get(f"/api/mediciones/{med_a_id}", headers=_headers(tok_b)).status_code == 404
            assert client.get(f"/api/alertas/{alerta_a_id}", headers=_headers(tok_b)).status_code == 404
            assert client.patch(
                f"/api/alertas/{alerta_a_id}/estado",
                headers=_headers(tok_b),
                json={"estado_nuevo": "ATENDIDA"},
            ).status_code == 404
            assert client.get(
                f"/api/ia/diagnostico?sensor_id={sen_a_id}",
                headers=_headers(tok_b),
            ).status_code == 404
            assert client.post(
                "/api/reportes/ambientales",
                headers=_headers(tok_b),
                json={"formato": "pdf", "sensor_id": sen_a_id},
            ).status_code == 404
            assert client.get(
                f"/api/mediciones/exportar/csv?sensor_id={sen_a_id}",
                headers=_headers(tok_b),
            ).status_code == 404

            # Org A sí puede descargar CSV y diagnóstico IA
            assert client.get(
                f"/api/mediciones/exportar/csv?sensor_id={sen_a_id}",
                headers=_headers(tok_a),
            ).status_code == 200
            assert client.get(
                f"/api/ia/diagnostico?sensor_id={sen_a_id}",
                headers=_headers(tok_a),
            ).status_code == 200

            # 5. Operador con permisos granulares e invernadero único (gh1_id, sin gh2_id)
            op_create = client.post(
                "/api/trabajadores",
                headers=_headers(tok_a),
                json={
                    "nombre": f"Operador Alfa {uid}",
                    "correo": op_a_email,
                    "password": op_pass,
                    "invernadero_ids": [gh1_id],
                    "permisos": {
                        "puede_consultar_estado": True,
                        "puede_atender_avisos": True,
                        "puede_gestionar_zonas": False,
                        "puede_gestionar_dispositivos": False,
                        "puede_gestionar_sensores": False,
                        "puede_configurar_condiciones": False,
                        "puede_registrar_mantenimientos": False,
                        "puede_consultar_historiales": True,
                        "puede_descargar_informes": False,
                    },
                },
            )
            assert op_create.status_code == 201, op_create.text
            op_tok = _login(client, op_a_email, op_pass)["access_token"]

            # Operador ve z1_id (gh1) pero NO ve z2_id (gh2)
            op_locs = client.get("/api/ubicaciones", headers=_headers(op_tok)).json()["items"]
            assert [u["ubicacion_id"] for u in op_locs] == [z1_id]
            assert client.get(f"/api/ubicaciones/{z2_id}", headers=_headers(op_tok)).status_code in (403, 404)

            # Operador sin permisos de zonas ni exportación recibe 403
            assert client.post(
                "/api/ubicaciones",
                headers=_headers(op_tok),
                json={"invernadero_id": gh1_id, "nombre": "No Autorizada", "codigo_area": f"NO-{uid}", "tipo": "INVERNADERO"},
            ).status_code == 403
            assert client.get(
                f"/api/mediciones/exportar/csv?sensor_id={sen_a_id}",
                headers=_headers(op_tok),
            ).status_code == 403

            # Operador SÍ puede atender alerta de gh1
            attend_res = client.patch(
                f"/api/alertas/{alerta_a_id}/estado",
                headers=_headers(op_tok),
                json={"estado_nuevo": "ATENDIDA", "observaciones": "Ventilación activada"},
            )
            assert attend_res.status_code == 200, attend_res.text

            # 6. Soporte autorizado temporal para Superadministradora + revocación + auditoría
            sup_res = client.post(
                "/api/soporte/sesiones",
                headers=_headers(tok_a),
                json={"motivo": "Revisión de configuración de alertas", "duracion_minutos": 30},
            )
            assert sup_res.status_code == 201, sup_res.text
            support_id = sup_res.json()["id_sesion"]

            # Con soporte activo en Org A, Superadministradora puede leer Org A pero sigue 403 en Org B
            sa_org_a_locs = client.get("/api/ubicaciones", headers=_headers(sa_token, support_id))
            assert sa_org_a_locs.status_code == 200, sa_org_a_locs.text
            assert len(sa_org_a_locs.json()["items"]) == 2
            assert client.get("/api/invernaderos", headers=_headers(sa_token, support_id)).status_code == 200

            # Revocar soporte -> Superadministradora vuelve a 403 inmediatamente
            rev_res = client.patch(
                f"/api/soporte/sesiones/{support_id}/revocar",
                headers=_headers(tok_a),
            )
            assert rev_res.status_code == 200, rev_res.text
            assert client.get("/api/ubicaciones", headers=_headers(sa_token, support_id)).status_code == 403

            # Auditoría registra acciones de plataforma
            audit_res = client.get("/api/plataforma/auditoria?limit=20", headers=_headers(sa_token))
            assert audit_res.status_code == 200
            assert len(audit_res.json()["items"]) >= 3

            # 7. Suspensión y reactivación de organización
            susp_res = client.patch(
                f"/api/plataforma/organizaciones/{org_b_id}/estado",
                headers=_headers(sa_token),
                json={"estado": "SUSPENDIDA"},
            )
            assert susp_res.status_code == 200
            assert client.post("/api/auth/login", json={"correo": owner_b_email, "password": owner_pass}).status_code == 403
            assert client.get("/api/ubicaciones", headers=_headers(tok_b)).status_code in (401, 403)

            react_res = client.patch(
                f"/api/plataforma/organizaciones/{org_b_id}/estado",
                headers=_headers(sa_token),
                json={"estado": "ACTIVA"},
            )
            assert react_res.status_code == 200
            assert client.post("/api/auth/login", json={"correo": owner_b_email, "password": owner_pass}).status_code == 200
        finally:
            with db_cursor() as cursor:
                def _safe_exec(sql: str, params: tuple) -> None:
                    try:
                        cursor.execute(sql, params)
                    except Exception:
                        pass

                for org_id in created_org_ids:
                    _safe_exec("DELETE FROM auditoria_plataforma WHERE organizacion_id = %s", (org_id,))
                    _safe_exec("DELETE FROM sesiones_soporte WHERE organizacion_id = %s", (org_id,))
                    _safe_exec("DELETE FROM usuarios_invernaderos WHERE invernadero_id IN (SELECT invernadero_id FROM invernaderos WHERE organizacion_id = %s)", (org_id,))
                for email in created_user_emails:
                    _safe_exec("DELETE FROM tokens_activacion_cuenta WHERE id_usuario IN (SELECT id_usuario FROM usuarios WHERE correo = %s)", (email,))
                    _safe_exec("DELETE FROM usuarios WHERE correo = %s", (email,))
