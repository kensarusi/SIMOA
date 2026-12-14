"""Prueba de integración end-to-end del Tercer Sprint (RF-01 al RF-20).

Se ejecuta exclusivamente sobre `simoa_test` (protegida por `conftest.py`) y un
tópico/servicio MQTT aislado en memoria/Mosquitto de pruebas para no contaminar `simoa`.
"""

from datetime import datetime, timedelta, timezone
import json
import os
import uuid

from fastapi.testclient import TestClient

import paho.mqtt.client as mqtt

from app.database import db_cursor
from app.main import app
from app.security import hash_password
from app.services.mqtt_ingest import mqtt_service


def _publish_local_msg(topic: str, raw_payload: bytes, retained: bool = False) -> None:
    msg = mqtt.MQTTMessage(topic=topic.encode("utf-8"))
    msg.payload = raw_payload
    msg.retain = retained
    mqtt_service._on_message(None, None, msg)


def _create_user_and_login(client: TestClient, correo: str, rol: str) -> str:
    password = f"Simoa!{uuid.uuid4().hex[:8]}"
    with db_cursor() as cursor:
        cursor.execute(
            """
            INSERT INTO usuarios (nombre, correo, password_hash, rol, organizacion_id, estado)
            VALUES (%s, %s, %s, %s, 'org-simoa-demo', 'activo')
            ON DUPLICATE KEY UPDATE
              password_hash = VALUES(password_hash),
              rol = VALUES(rol),
              organizacion_id = 'org-simoa-demo',
              estado = 'activo'
            """,
            (f"E2E {rol}", correo, hash_password(password), rol),
        )
        if rol == "Operador":
            cursor.execute("SELECT id_usuario FROM usuarios WHERE correo = %s LIMIT 1", (correo,))
            u_row = cursor.fetchone()
            if u_row:
                cursor.execute(
                    """
                    INSERT IGNORE INTO usuarios_invernaderos (
                      id_usuario, invernadero_id, puede_consultar_estado, puede_atender_avisos, puede_consultar_historiales
                    )
                    VALUES (%s, 'inv-simoa-demo-01', 1, 1, 1)
                    """,
                    (u_row["id_usuario"],),
                )
    res = client.post("/api/auth/login", json={"correo": correo, "password": password})
    assert res.status_code == 200, res.text
    return res.json()["access_token"]


def test_sprint3_full_e2e_and_negative_scenarios():
    tag = uuid.uuid4().hex[:6]
    admin_mail = f"e2e.admin.{tag}@simoa-test.org"
    op_mail = f"e2e.op.{tag}@simoa-test.org"
    tec_mail = f"e2e.tec.{tag}@simoa-test.org"
    sup_mail = f"e2e.sup.{tag}@simoa-test.org"

    dev_code = f"E2E-ESP32-{tag}"
    mac = f"A2:B4:{tag[0:2].upper()}:{tag[2:4].upper()}:{tag[4:6].upper()}:01"

    with TestClient(app) as client:
        # 1. Iniciar sesión como Administrador y Operador (2 perfiles definitivos)
        tok_admin = _create_user_and_login(client, admin_mail, "Administrador")
        tok_op = _create_user_and_login(client, op_mail, "Operador")

        h_adm = {"Authorization": f"Bearer {tok_admin}"}
        h_op = {"Authorization": f"Bearer {tok_op}"}

        # 2 y 3. Registrar dispositivo IoT vinculado a una zona del invernadero (ubi-germ-01)
        dev_res = client.post(
            "/api/dispositivos",
            json={
                "codigo": dev_code,
                "nombre": f"Nodo Invernadero {tag}",
                "mac_address": mac,
                "ip_address": "192.168.50.25",
                "tipo": "ESP32",
                "ubicacion_id": "ubi-germ-01",
                "firmware_version": "v2.4.0",
            },
            headers=h_adm,
        )
        assert dev_res.status_code == 201, dev_res.text
        dev_id = dev_res.json()["dispositivo"]["id_dispositivo"]
        dev_code = dev_res.json()["dispositivo"]["codigo"]

        # 4. Registrar sensor de temperatura y humedad (DHT22)
        sen_res = client.post(
            "/api/sensores",
            json={
                "dispositivo_id": dev_id,
                "identificador": f"DHT22-{tag}",
                "modelo": "DHT22",
                "variables": ["temperatura", "humedad"],
                "fecha_instalacion": "2026-11-01",
                "ultima_calibracion": "2026-11-15",
            },
            headers=h_adm,
        )
        assert sen_res.status_code == 201, sen_res.text
        sen_id = sen_res.json()["sensor"]["id_sensor"]

        # 5. Configurar magnitudes y umbrales
        var_res = client.put(
            f"/api/sensores/{sen_id}/variables",
            json={"temperatura_habilitada": True, "humedad_habilitada": True},
            headers=h_adm,
        )
        assert var_res.status_code == 200, var_res.text

        umb_res = client.put(
            f"/api/configuraciones/{sen_id}",
            json={
                "temp_min": 18.0,
                "temp_max": 30.0,
                "hum_min": 45.0,
                "hum_max": 80.0,
            },
            headers=h_adm,
        )
        assert umb_res.status_code == 200, umb_res.text

        # 6 y 7. Enviar mediciones simuladas (estilo Node-RED) mediante pipeline MQTT RF-06 y verificar persistencia
        mqtt_service.invalidate_cache()
        dev_ns = os.environ.get("SIMOA_MQTT_DEVICE_NS", "dispositivos")
        topic = f"simoa/{dev_ns}/{dev_code}/telemetria"

        # Sembrar 55 muestras nominales para habilitar Isolation Forest (>= 50) + enviar lecturas recientes vía MQTT
        now_utc = datetime.now(timezone.utc)
        for i in range(55):
            ts = (now_utc - timedelta(minutes=56 - i)).isoformat().replace("+00:00", "Z")
            payload = {
                "codigo": dev_code,
                "temperatura": round(23.5 + (i % 4) * 0.3, 2),
                "humedad": round(62.0 + (i % 5) * 0.6, 2),
                "rssi": -65,
                "timestamp": ts,
                "simulado": True,
                "origen": "simulacion_nodered",
            }
            _publish_local_msg(topic, json.dumps(payload).encode("utf-8"), retained=False)

        mqtt_service.telemetry_queue.join()
        mqtt_service.dlq_queue.join()

        with db_cursor() as cursor:
            cursor.execute(
                "SELECT COUNT(*) AS cnt FROM mediciones WHERE dispositivo_id = %s",
                (dev_id,),
            )
            assert cursor.fetchone()["cnt"] >= 55

        # 8. Comprobar indicadores en tiempo real (RF-08 y RF-09)
        t_live = client.get(f"/api/mediciones/ubicacion/ubi-germ-01/temperatura-actual?dispositivo_id={dev_id}", headers=h_op)
        h_live = client.get(f"/api/mediciones/ubicacion/ubi-germ-01/humedad-actual?dispositivo_id={dev_id}", headers=h_op)
        assert t_live.status_code == 200, t_live.text
        assert h_live.status_code == 200, h_live.text

        # 9. Consultar históricos y gráficas (RF-10 y RF-11)
        hist = client.get(f"/api/mediciones/historico?dispositivo_id={dev_id}&page=1&page_size=20", headers=h_op)
        trends = client.get(f"/api/mediciones/tendencias?dispositivo_id={dev_id}", headers=h_op)
        assert hist.status_code == 200 and hist.json()["total_records"] >= 55
        assert trends.status_code == 200 and len(trends.json()["series"]) >= 55

        # 10 y 11. Generar medición fuera de umbral y comprobar generación de alertas (RF-13)
        breach_payload = {
            "codigo": dev_code,
            "temperatura": 39.5,
            "humedad": 89.2,
            "rssi": -68,
            "timestamp": now_utc.isoformat().replace("+00:00", "Z"),
            "simulado": True,
            "origen": "simulacion_nodered",
        }
        _publish_local_msg(topic, json.dumps(breach_payload).encode("utf-8"), retained=False)
        mqtt_service.telemetry_queue.join()

        alerts_res = client.get(f"/api/alertas?dispositivo_id={dev_id}", headers=h_op)
        assert alerts_res.status_code == 200, alerts_res.text
        alerts = alerts_res.json()["alertas"]
        assert len(alerts) >= 1
        alert_id = alerts[0]["id_alerta"]

        # 12. Evaluar detección de anomalías mediante IA con datos suficientes (RF-18)
        ia_res = client.post(
            "/api/ia/evaluar",
            json={
                "ubicacion_id": "ubi-germ-01",
                "dispositivo_id": dev_id,
                "sensor_id": sen_id,
                "temperatura": 41.0,
                "humedad": 92.0,
            },
            headers=h_adm,
        )
        assert ia_res.status_code == 200, ia_res.text
        assert ia_res.json()["es_anomalia"] is True

        # 13. Gestionar alerta (RF-14)
        att_res = client.patch(
            f"/api/alertas/{alert_id}/estado",
            json={"estado_nuevo": "ATENDIDA", "observaciones": "Revisión de ventilación en invernadero"},
            headers=h_op,
        )
        assert att_res.status_code == 200, att_res.text

        # 14 y 15. Simular desconexión y verificar conectividad (RF-15 y RF-19)
        with db_cursor() as cursor:
            cursor.execute(
                "UPDATE dispositivos SET ultimo_ping = %s, estado_conectividad = 'OFFLINE', estado = 'OFFLINE' WHERE id_dispositivo = %s",
                ((now_utc - timedelta(minutes=10)).strftime("%Y-%m-%d %H:%M:%S"), dev_id),
            )
        conn_res = client.get("/api/dispositivos/resumen-conectividad", headers=h_adm)
        assert conn_res.status_code == 200 and conn_res.json()["offline"] >= 1
        devs_res = client.get("/api/dispositivos", headers=h_adm)
        assert devs_res.status_code == 200
        assert any(d["id_dispositivo"] == dev_id and d["estado"] == "OFFLINE" for d in devs_res.json()["items"])

        # 16 y 17. Consultar ficha técnica (solo Admin) y registrar mantenimiento (RF-20)
        ficha_op = client.get(f"/api/dispositivos/{dev_id}/ficha-tecnica", headers=h_op)
        assert ficha_op.status_code == 403
        ficha_adm = client.get(f"/api/dispositivos/{dev_id}/ficha-tecnica", headers=h_adm)
        assert ficha_adm.status_code == 200

        mnt_adm = client.post(
            "/api/mantenimientos",
            json={
                "dispositivo_id": dev_id,
                "sensor_id": sen_id,
                "tipo_mantenimiento": "PREVENTIVO",
                "descripcion": "Calibración e inspección tras alerta térmica simulada",
                "resultado": "EXITOSO",
            },
            headers=h_adm,
        )
        assert mnt_adm.status_code == 201, mnt_adm.text

        # Operador recibe 403 al consultar o crear mantenimientos (gestión exclusiva de Administrador)
        assert client.get(f"/api/mantenimientos?dispositivo_id={dev_id}", headers=h_op).status_code == 403
        assert client.get(f"/api/mantenimientos?dispositivo_id={dev_id}", headers=h_adm).status_code == 200
        assert (
            client.post(
                "/api/mantenimientos",
                json={"dispositivo_id": dev_id, "tipo_mantenimiento": "PREVENTIVO", "descripcion": "No autorizado"},
                headers=h_op,
            ).status_code
            == 403
        )

        # 18 y 19. Reportes y permisos de los 2 perfiles definitivos (RF-16, RF-17, RF-01)
        assert client.get(f"/api/mediciones/exportar/csv?dispositivo_id={dev_id}", headers=h_op).status_code == 200
        assert client.get(f"/api/reportes/ambientales?formato=pdf&dispositivo_id={dev_id}", headers=h_op).status_code == 200
        assert client.get(f"/api/reportes/ambientales?formato=excel&dispositivo_id={dev_id}", headers=h_op).status_code == 200
        assert client.get("/api/auth/users", headers=h_adm).status_code == 200
        assert client.get("/api/auth/users", headers=h_op).status_code == 403

        # Pruebas negativas: mensajes MQTT inválidos -> DLQ en MariaDB
        _publish_local_msg(topic, b'{"codigo":"' + dev_code.encode() + b'","temperatura":"BAD"', retained=False)
        _publish_local_msg(f"simoa/{dev_ns}/NO-EXISTE-999/telemetria", b'{"codigo":"NO-EXISTE-999","temperatura":22.0}', retained=False)
        _publish_local_msg(
            topic,
            json.dumps({
                "codigo": dev_code,
                "temperatura": 24.0,
                "humedad": 150.0,
                "timestamp": datetime.now(timezone.utc).isoformat().replace("+00:00", "Z"),
            }).encode("utf-8"),
            retained=False,
        )
        mqtt_service.dlq_queue.join()

        dlq_res = client.get("/api/mqtt/rechazos?limit=50", headers=h_adm)
        assert dlq_res.status_code == 200
        motivos = {item["motivo"] for item in dlq_res.json()["items"]}
        assert "JSON_MALFORMADO" in motivos
        assert "DISPOSITIVO_DESCONOCIDO" in motivos
        assert "LECTURA_FISICA_INVALIDA" in motivos

        # Operador no puede ver estado interno ni rechazos MQTT DLQ (403); Administrador sí (200)
        assert client.get("/api/mqtt/status", headers=h_adm).status_code == 200
        assert client.get("/api/mqtt/status", headers=h_op).status_code == 403
        assert client.get("/api/mqtt/rechazos", headers=h_op).status_code == 403
