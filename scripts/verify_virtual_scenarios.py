"""Verificación funcional de los 10 escenarios de simulación virtual sobre `simoa_demo`."""

import json
import os
import sys
from datetime import datetime, timedelta, timezone

from dotenv import load_dotenv
import paho.mqtt.client as mqtt

BACKEND_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "backend"))
if BACKEND_DIR not in sys.path:
    sys.path.insert(0, BACKEND_DIR)

load_dotenv(".env")
os.environ["DB_NAME"] = "simoa_demo"

from app.config import get_settings
get_settings.cache_clear()

from app.database import db_cursor, run_migrations
from app.services.alerts_service import alerts_service
from app.services.device_connectivity import connectivity_monitor
from app.services.measurement_persistence import measurement_persister
from app.services.mqtt_ingest import mqtt_service
from app.services.virtual_simulator import virtual_simulator_service

run_migrations()


def _counts():
    with db_cursor() as cursor:
        cursor.execute("SELECT COUNT(*) AS c FROM mediciones")
        meds = cursor.fetchone()["c"]
        cursor.execute("SELECT COUNT(*) AS c FROM mqtt_mensajes_rechazados")
        dlq = cursor.fetchone()["c"]
        cursor.execute("SELECT COUNT(*) AS c FROM alertas")
        alerts = cursor.fetchone()["c"]
        cursor.execute("SELECT COUNT(*) AS c FROM evaluaciones_ia")
        ia = cursor.fetchone()["c"]
        cursor.execute("SELECT estado, rssi_dbm FROM dispositivos WHERE id_dispositivo = 'demo-dev-01'")
        dev = cursor.fetchone()
    return {
        "mediciones": meds,
        "dlq": dlq,
        "alertas": alerts,
        "evaluaciones_ia": ia,
        "dev_estado": dev["estado"] if dev else None,
        "dev_rssi": dev["rssi_dbm"] if dev else None,
    }


def _publish_virtual_payload(payload: dict) -> None:
    topic = f"simoa/dispositivos/{payload['codigo']}/telemetria"
    msg = mqtt.MQTTMessage(topic=topic.encode("utf-8"))
    msg.payload = json.dumps(payload).encode("utf-8")
    msg.retain = False
    mqtt_service._on_message(None, None, msg)


def main():
    # Preparar servicios reales en segundo plano
    measurement_persister.start()
    alerts_service.start()
    mqtt_service.start(wait_connect_seconds=0.0)
    mqtt_service._cache.refresh_now()

    try:
        # 1. Prueba simultánea ALL (todos los sensores activos)
        virtual_simulator_service.control(action="configure", scope="ALL", escenario="NORMAL", semilla=2026)
        batch = virtual_simulator_service.generate_batch_readings()
        print(f"[BATCH_ALL] count={batch.get('count', 0)}")

        # 2. Probar los 10 escenarios sobre demo-dev-01 / demo-sen-01
        scenarios = [
            "NORMAL",
            "TEMP_ALTA",
            "TEMP_BAJA",
            "HUM_ALTA",
            "HUM_BAJA",
            "PERDIDA_SENAL",
            "FALLO_SENSOR",
            "DESCONEXION",
            "RECUPERACION",
            "ANOMALIA_IA",
        ]

        results = []
        import time
        for idx, scen in enumerate(scenarios):
            before = _counts()
            virtual_simulator_service.control(
                action="configure",
                scope="SENSOR",
                ubicacion_id="ubi-germ-01",
                dispositivo_id="demo-dev-01",
                sensor_id="demo-sen-01",
                escenario=scen,
                semilla=2026 + idx,
            )

            if scen == "DESCONEXION":
                # Simular silencio > 120s para que connectivity_monitor marque OFFLINE
                with db_cursor() as cursor:
                    old_ping = (datetime.now(timezone.utc) - timedelta(seconds=240)).replace(tzinfo=None)
                    cursor.execute(
                        "UPDATE dispositivos SET ultimo_ping = %s, estado = 'ONLINE', estado_conectividad = 'ONLINE' WHERE id_dispositivo = 'demo-dev-01'",
                        (old_ping,),
                    )
                connectivity_monitor.scan()
                transmitted = 0
            else:
                # Limpiar debouncing previo de alerta si aplica en pruebas consecutivas
                alerts_service._last_alert_ts.clear() if hasattr(alerts_service, "_last_alert_ts") else None
                payload = virtual_simulator_service.generate_reading()
                transmitted = 0 if payload.get("skip") else 1
                if not payload.get("skip"):
                    _publish_virtual_payload(payload)
                    time.sleep(0.8)

            after = _counts()
            results.append({
                "escenario": scen,
                "transmitidas": transmitted,
                "mediciones_delta": after["mediciones"] - before["mediciones"],
                "dlq_delta": after["dlq"] - before["dlq"],
                "alertas_delta": after["alertas"] - before["alertas"],
                "ia_delta": after["evaluaciones_ia"] - before["evaluaciones_ia"],
                "dev_estado": after["dev_estado"],
                "dev_rssi": after["dev_rssi"],
            })

        print(json.dumps(results, indent=2, ensure_ascii=False))
    finally:
        virtual_simulator_service.control(action="stop")
        mqtt_service.stop()
        alerts_service.stop()
        measurement_persister.stop()


if __name__ == "__main__":
    main()
