"""Sustituye mediciones hipotéticas anteriores por un historial de 30 días generado con `virtual_simulator.py`.

Conserva intactos:
- Las 4 zonas (`ubicaciones`)
- Los 5 usuarios (`usuarios`)
- Los 8 dispositivos virtuales (`dispositivos`) y 16 sensores virtuales (`sensores`)
- Los metadatos técnicos (`catalogo_hardware_metadatos`)
- Las configuraciones y umbrales (`configuracion_variables_sensor`, `umbrales_alerta`)
- Las mediciones válidas recientes de Node-RED (`origen_dato = 'sensor_virtual_nodered'`)
"""

import argparse
from datetime import datetime, timedelta, timezone
import json
import os
import sys
import uuid

from dotenv import load_dotenv

BACKEND_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "backend"))
if BACKEND_DIR not in sys.path:
    sys.path.insert(0, BACKEND_DIR)


def main() -> None:
    parser = argparse.ArgumentParser(description="Reemplazo histórico con motor virtual_simulator.py")
    parser.add_argument("--db", default="simoa", help="Base destino (por defecto simoa)")
    parser.add_argument("--days", type=int, default=30)
    args = parser.parse_args()

    load_dotenv(".env")
    os.environ["DB_NAME"] = args.db

    from app.config import get_settings
    get_settings.cache_clear()

    from app.database import db_cursor, run_migrations
    from app.services.anomaly_detector import anomaly_service
    from app.services.measurement_persistence import measurement_persister
    from app.services.virtual_simulator import virtual_simulator_service

    run_migrations()

    with db_cursor() as cursor:
        # 1. Asegurar bandera es_virtual = 1 en los 8 dispositivos y 16 sensores virtuales
        cursor.execute("UPDATE dispositivos SET es_virtual = 1 WHERE id_dispositivo LIKE 'demo-dev-%'")
        cursor.execute("UPDATE sensores SET es_virtual = 1 WHERE id_sensor LIKE 'demo-sen-%'")

        # 2. Eliminar exclusivamente mediciones hipotéticas anteriores y la lectura previa sin etiqueta virtual
        cursor.execute(
            "DELETE FROM mediciones WHERE clave_idempotencia LIKE 'demo-m-%' OR (es_simulada = 0 AND dispositivo_id LIKE 'demo-dev-%')"
        )
        deleted_meds = cursor.rowcount

        # 3. Limpiar evaluaciones IA huérfanas de mediciones eliminadas
        cursor.execute(
            "DELETE FROM evaluaciones_ia WHERE medicion_id IS NULL OR medicion_id NOT IN (SELECT id_medicion FROM mediciones)"
        )
        deleted_ia = cursor.rowcount

        # 4. Limpiar alertas demo pendientes sin bitácora inmutable asociada
        cursor.execute(
            "DELETE FROM alertas WHERE id_alerta LIKE 'demo-alt-%' AND id_alerta NOT IN (SELECT alerta_id FROM historial_alertas)"
        )
        deleted_alerts = cursor.rowcount

    print(f"Limpieza previa en '{args.db}': mediciones={deleted_meds}, evaluaciones_ia={deleted_ia}, alertas={deleted_alerts}")

    # 5. Generar historial de 30 días usando virtual_simulator_service + reglas reales
    virtual_simulator_service.control(action="configure", scope="ALL", escenario="NORMAL", semilla=2026)
    targets = virtual_simulator_service._resolve_targets_for_scope()

    now_utc = datetime.now(timezone.utc).replace(tzinfo=None, microsecond=0)
    total_steps = args.days * 96
    start_utc = now_utc - timedelta(minutes=15 * total_steps)

    batch_rows = []
    tail_points = []
    generated_alerts = 0
    last_alert_window = {}

    for s_idx, tgt in enumerate(targets):
        sen_id = tgt["id_sensor"]
        dev_id = tgt["id_dispositivo"]
        ubi_id = tgt["ubicacion_id"]
        t_min = float(tgt["temp_min"]) if tgt.get("temp_min") is not None else 18.0
        t_max = float(tgt["temp_max"]) if tgt.get("temp_max") is not None else 28.0
        h_min = float(tgt["hum_min"]) if tgt.get("hum_min") is not None else 50.0
        h_max = float(tgt["hum_max"]) if tgt.get("hum_max") is not None else 80.0

        for step in range(total_steps):
            ts = start_utc + timedelta(minutes=15 * step)
            # Cambiar temporalmente el escenario para inyectar eventos históricos realistas
            scen = "NORMAL"
            if step in (total_steps - 96, total_steps - 95) and s_idx in (0, 4):
                scen = "TEMP_ALTA"
            elif step in (total_steps - 180,) and s_idx in (2, 6):
                scen = "TEMP_BAJA"
            elif step in (total_steps - 130,) and s_idx in (8, 10):
                scen = "HUM_ALTA"
            elif step in (total_steps - 50,) and s_idx in (11, 12):
                scen = "HUM_BAJA"
            elif step == total_steps - 2 and s_idx == 0:
                scen = "ANOMALIA_IA"

            virtual_simulator_service._state.escenario = scen
            reading = virtual_simulator_service.generate_reading(target=tgt, at_utc=ts.replace(tzinfo=timezone.utc))
            if reading.get("skip"):
                continue

            magnitudes = {"temperatura": reading["temperatura"], "humedad": reading["humedad"]}
            if "presion" in reading:
                magnitudes["presion"] = reading["presion"]

            rec = measurement_persister._build_record({
                "sensor_id": sen_id,
                "dispositivo_id": dev_id,
                "ubicacion_id": ubi_id,
                "magnitudes": magnitudes,
                "captured_at": ts,
                "simulado": True,
                "origen": "SIMULACION_HISTORICA",
                "message_id": f"vsim-{sen_id[-2:]}-{step:04d}",
            })

            out_of_range = (
                rec["temperatura"] < t_min or rec["temperatura"] > t_max
                or rec["humedad"] < h_min or rec["humedad"] > h_max
            )

            # Guardar los últimos 6 puntos por sensor para evaluación real con Isolation Forest
            if step >= total_steps - 6:
                tail_points.append((rec, ts, out_of_range, t_min, t_max, h_min, h_max))
            else:
                batch_rows.append((
                    rec["dispositivo_id"], rec["sensor_id"], rec["ubicacion_id"],
                    rec["temperatura"], rec["humedad"], rec["presion"],
                    1 if out_of_range else 0,
                    1 if out_of_range else 0,
                    rec["variables_activas_snapshot"],
                    rec["clave_idempotencia"],
                    ts,
                ))

            if len(batch_rows) >= 2000:
                with db_cursor() as cursor:
                    cursor.executemany(
                        """
                        INSERT IGNORE INTO mediciones (
                            dispositivo_id, sensor_id, ubicacion_id, temperatura, humedad, presion,
                            es_simulada, origen_dato, es_fuera_de_umbral, alerta_generada,
                            variables_activas_snapshot, clave_idempotencia, fecha_hora
                        ) VALUES (%s, %s, %s, %s, %s, %s, 1, 'SIMULACION_HISTORICA', %s, %s, %s, %s, %s)
                        """,
                        batch_rows,
                    )
                batch_rows.clear()

    if batch_rows:
        with db_cursor() as cursor:
            cursor.executemany(
                """
                INSERT IGNORE INTO mediciones (
                    dispositivo_id, sensor_id, ubicacion_id, temperatura, humedad, presion,
                    es_simulada, origen_dato, es_fuera_de_umbral, alerta_generada,
                    variables_activas_snapshot, clave_idempotencia, fecha_hora
                ) VALUES (%s, %s, %s, %s, %s, %s, 1, 'SIMULACION_HISTORICA', %s, %s, %s, %s, %s)
                """,
                batch_rows,
            )

    # 6. Evaluar últimos puntos con Isolation Forest / Z-Score real y generar alertas reales si exceden umbrales
    anomaly_service.clear_cache()
    virtual_simulator_service._state.escenario = "NORMAL"
    with db_cursor() as cursor:
        for (rec, ts, out_of_range, t_min, t_max, h_min, h_max) in tail_points:
            ai_eval = anomaly_service.evaluate_measurement(
                sensor_id=rec["sensor_id"],
                target_medicion={
                    "temperatura": rec["temperatura"],
                    "humedad": rec["humedad"],
                    "fecha_hora": ts,
                    "dispositivo_id": rec["dispositivo_id"],
                    "ubicacion_id": rec["ubicacion_id"],
                },
            )
            val_anom = 1 if ai_eval.is_anomaly else 0 if ai_eval.is_anomaly is not None else None
            score_ia = ai_eval.score if ai_eval.is_anomaly is not None else None

            cursor.execute(
                """
                INSERT IGNORE INTO mediciones (
                    dispositivo_id, sensor_id, ubicacion_id, temperatura, humedad, presion,
                    es_simulada, origen_dato, es_fuera_de_umbral, alerta_generada,
                    valor_anomalo, score_anomalia_ia, variables_activas_snapshot,
                    clave_idempotencia, fecha_hora
                ) VALUES (%s, %s, %s, %s, %s, %s, 1, 'SIMULACION_HISTORICA', %s, %s, %s, %s, %s, %s, %s)
                """,
                (
                    rec["dispositivo_id"], rec["sensor_id"], rec["ubicacion_id"],
                    rec["temperatura"], rec["humedad"], rec["presion"],
                    1 if out_of_range else 0,
                    1 if out_of_range else 0,
                    val_anom, score_ia,
                    rec["variables_activas_snapshot"],
                    rec["clave_idempotencia"], ts,
                ),
            )
            med_id = cursor.lastrowid
            if med_id and ai_eval.method != "DATOS_INSUFICIENTES":
                anomaly_service.record_evaluation(
                    med_id,
                    rec["sensor_id"],
                    {
                        "temperatura": rec["temperatura"],
                        "humedad": rec["humedad"],
                        "fecha_hora": ts,
                        "dispositivo_id": rec["dispositivo_id"],
                        "ubicacion_id": rec["ubicacion_id"],
                    },
                    ai_eval,
                    cursor,
                )

            if out_of_range:
                key = (rec["sensor_id"], "TEMP" if (rec["temperatura"] < t_min or rec["temperatura"] > t_max) else "HUM")
                prev_ts = last_alert_window.get(key)
                if prev_ts is None or (ts - prev_ts).total_seconds() >= 300:
                    last_alert_window[key] = ts
                    if rec["temperatura"] > t_max:
                        var, cond, val, umb, sev = "temperatura", "MAYOR_QUE", rec["temperatura"], t_max, "CRITICA" if rec["temperatura"] > t_max + 3 else "ADVERTENCIA"
                        msg = f"Temperatura elevada detectada por sensor virtual ({val:.1f} °C > {umb:.1f} °C)."
                    elif rec["temperatura"] < t_min:
                        var, cond, val, umb, sev = "temperatura", "MENOR_QUE", rec["temperatura"], t_min, "ADVERTENCIA"
                        msg = f"Temperatura baja detectada por sensor virtual ({val:.1f} °C < {umb:.1f} °C)."
                    elif rec["humedad"] > h_max:
                        var, cond, val, umb, sev = "humedad", "MAYOR_QUE", rec["humedad"], h_max, "ADVERTENCIA"
                        msg = f"Humedad elevada detectada por sensor virtual ({val:.1f} % > {umb:.1f} %)."
                    else:
                        var, cond, val, umb, sev = "humedad", "MENOR_QUE", rec["humedad"], h_min, "ADVERTENCIA"
                        msg = f"Humedad insuficiente detectada por sensor virtual ({val:.1f} % < {umb:.1f} %)."

                    aid = f"vsim-alt-{uuid.uuid4().hex[:12]}"
                    cursor.execute(
                        """
                        INSERT INTO alertas (
                            id_alerta, medicion_id, dispositivo_id, sensor_id, ubicacion_id,
                            tipo, variable, condicion, valor_detectado, umbral_superado,
                            severidad, estado, mensaje, clave_idempotencia, fecha_hora
                        ) VALUES (%s, %s, %s, %s, %s, 'LIMITE_SUPERADO', %s, %s, %s, %s, %s, 'PENDIENTE', %s, %s, %s)
                        """,
                        (
                            aid, med_id or None, rec["dispositivo_id"], rec["sensor_id"], rec["ubicacion_id"],
                            var, cond, val, umb, sev, msg, f"idem-{aid}", ts,
                        ),
                    )
                    generated_alerts += 1

    print(f"Historial de {args.days} días generado con motor virtual_simulator.py. Alertas nuevas: {generated_alerts}")


if __name__ == "__main__":
    main()
