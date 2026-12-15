"""Script reutilizable e idempotente de datos de demostración para SIMOA (Invernaderos).

Genera un escenario académico completo, realista y coherente en la base aislada `simoa_demo`
o en una base de destino configurada por variables de entorno (por ejemplo Railway), sin
incluir credenciales privadas ni modificar la base principal `simoa` salvo autorización explícita.

Uso recomendado (base aislada `simoa_demo`):
  backend\\.venv\\Scripts\\python.exe scripts\\demo_invernadero.py seed
  backend\\.venv\\Scripts\\python.exe scripts\\demo_invernadero.py verify
  backend\\.venv\\Scripts\\python.exe scripts\\demo_invernadero.py start-nodered --codigo ESP32-INV-01
  backend\\.venv\\Scripts\\python.exe scripts\\demo_invernadero.py stop-nodered
  backend\\.venv\\Scripts\\python.exe scripts\\demo_invernadero.py cleanup

Uso sobre entorno configurado por variables de entorno (Railway / autorizado):
  backend\\.venv\\Scripts\\python.exe scripts\\demo_invernadero.py seed --target env --confirm-main
  backend\\.venv\\Scripts\\python.exe scripts\\demo_invernadero.py cleanup --target env --confirm-main
"""

import argparse
from datetime import datetime, timedelta, timezone
import json
import math
import os
import sys
import urllib.request
from typing import Any, Dict, List, Optional, Tuple


BACKEND_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "backend"))
if BACKEND_DIR not in sys.path:
    sys.path.insert(0, BACKEND_DIR)


DEMO_PREFIX = "demo-"
DEMO_NOTE_TAG = "[DEMO]"

ZONES_CONFIG: Dict[str, Dict[str, Any]] = {
    "ubi-germ-01": {
        "nombre": "Zona de Germinación y Semilleros",
        "codigo_area": "AREA-01",
        "tipo": "Semillero",
        "descripcion": "Sector controlado para germinación temprana y plántulas de invernadero.",
        "temp_base": 24.0,
        "temp_amp": 2.4,
        "hum_base": 75.0,
        "hum_amp": 5.5,
        "temp_min": 20.0,
        "temp_max": 28.0,
        "temp_crit_min": 17.0,
        "temp_crit_max": 32.0,
        "hum_min": 65.0,
        "hum_max": 85.0,
        "hum_crit_min": 55.0,
        "hum_crit_max": 92.0,
    },
    "ubi-cult-02": {
        "nombre": "Zona de Cultivo Hidropónico",
        "codigo_area": "AREA-02",
        "tipo": "Cultivo",
        "descripcion": "Camas hidropónicas de ciclo productivo con monitoreo continuo.",
        "temp_base": 22.0,
        "temp_amp": 2.8,
        "hum_base": 65.0,
        "hum_amp": 6.0,
        "temp_min": 18.0,
        "temp_max": 26.0,
        "temp_crit_min": 15.0,
        "temp_crit_max": 30.0,
        "hum_min": 55.0,
        "hum_max": 75.0,
        "hum_crit_min": 45.0,
        "hum_crit_max": 85.0,
    },
    "ubi-clim-03": {
        "nombre": "Zona de Ventilación y Nebulización",
        "codigo_area": "AREA-03",
        "tipo": "Climatización",
        "descripcion": "Área de intercambio térmico, extractores y microaspersión.",
        "temp_base": 23.5,
        "temp_amp": 3.4,
        "hum_base": 64.0,
        "hum_amp": 7.5,
        "temp_min": 19.0,
        "temp_max": 29.0,
        "temp_crit_min": 16.0,
        "temp_crit_max": 33.0,
        "hum_min": 50.0,
        "hum_max": 78.0,
        "hum_crit_min": 40.0,
        "hum_crit_max": 88.0,
    },
    "ubi-fert-04": {
        "nombre": "Área de Fertirriego y Nutrientes",
        "codigo_area": "AREA-04",
        "tipo": "Riego",
        "descripcion": "Estación de mezcla de solución nutritiva y control ambiental.",
        "temp_base": 21.0,
        "temp_amp": 2.2,
        "hum_base": 58.0,
        "hum_amp": 5.0,
        "temp_min": 17.0,
        "temp_max": 25.0,
        "temp_crit_min": 14.0,
        "temp_crit_max": 29.0,
        "hum_min": 45.0,
        "hum_max": 70.0,
        "hum_crit_min": 35.0,
        "hum_crit_max": 82.0,
    },
}

DEVICES_SPEC = [
    ("demo-dev-01", "ESP32-INV-01", "Nodo Germinación Norte", "AA:BB:CC:20:01:01", "ubi-germ-01", "v2.5.0", "ONLINE", -58, 8),
    ("demo-dev-02", "ESP32-INV-02", "Nodo Semilleros Sur", "AA:BB:CC:20:01:02", "ubi-germ-01", "v2.4.1", "ONLINE", -64, 14),
    ("demo-dev-03", "ESP32-INV-03", "Nodo Hidropónico Central", "AA:BB:CC:20:02:01", "ubi-cult-02", "v2.5.0", "ONLINE", -61, 10),
    ("demo-dev-04", "ESP32-INV-04", "Nodo Hidropónico Lateral", "AA:BB:CC:20:02:02", "ubi-cult-02", "v2.4.0", "ADVERTENCIA", -84, 38),
    ("demo-dev-05", "ESP32-INV-05", "Nodo Ventilación Este", "AA:BB:CC:20:03:01", "ubi-clim-03", "v2.5.0", "ONLINE", -66, 12),
    ("demo-dev-06", "ESP32-INV-06", "Nodo Nebulización Oeste", "AA:BB:CC:20:03:02", "ubi-clim-03", "v2.4.1", "ADVERTENCIA", -86, 48),
    ("demo-dev-07", "ESP32-INV-07", "Nodo Fertirriego Principal", "AA:BB:CC:20:04:01", "ubi-fert-04", "v2.5.0", "ONLINE", -71, 16),
    ("demo-dev-08", "ESP32-INV-08", "Nodo Fertirriego Auxiliar", "AA:BB:CC:20:04:02", "ubi-fert-04", "v2.4.0", "OFFLINE", -92, 420),
]

SENSORS_SPEC = [
    ("demo-sen-01", "demo-dev-01", "SHT31-GERM-01", "SHT31", "ACTIVO", "2026-09-10", "2026-11-12"),
    ("demo-sen-02", "demo-dev-01", "DHT22-GERM-02", "DHT22", "ACTIVO", "2026-09-10", "2026-11-12"),
    ("demo-sen-03", "demo-dev-02", "BME280-GERM-03", "BME280", "ACTIVO", "2026-09-15", "2026-11-14"),
    ("demo-sen-04", "demo-dev-02", "DHT22-GERM-04", "DHT22", "CALIBRACION", "2026-09-15", "2026-11-28"),
    ("demo-sen-05", "demo-dev-03", "SHT31-HIDR-01", "SHT31", "ACTIVO", "2026-09-20", "2026-11-10"),
    ("demo-sen-06", "demo-dev-03", "BME280-HIDR-02", "BME280", "ACTIVO", "2026-09-20", "2026-11-10"),
    ("demo-sen-07", "demo-dev-04", "DHT22-HIDR-03", "DHT22", "ACTIVO", "2026-09-25", "2026-11-08"),
    ("demo-sen-08", "demo-dev-04", "SHT31-HIDR-04", "SHT31", "ACTIVO", "2026-09-25", "2026-11-08"),
    ("demo-sen-09", "demo-dev-05", "BME280-CLIM-01", "BME280", "ACTIVO", "2026-10-01", "2026-11-15"),
    ("demo-sen-10", "demo-dev-05", "DHT22-CLIM-02", "DHT22", "ACTIVO", "2026-10-01", "2026-11-15"),
    ("demo-sen-11", "demo-dev-06", "SHT31-CLIM-03", "SHT31", "ACTIVO", "2026-10-05", "2026-11-18"),
    ("demo-sen-12", "demo-dev-06", "DHT22-CLIM-04", "DHT22", "CALIBRACION", "2026-10-05", "2026-11-29"),
    ("demo-sen-13", "demo-dev-07", "BME280-FERT-01", "BME280", "ACTIVO", "2026-10-10", "2026-11-20"),
    ("demo-sen-14", "demo-dev-07", "SHT31-FERT-02", "SHT31", "ACTIVO", "2026-10-10", "2026-11-20"),
    ("demo-sen-15", "demo-dev-08", "DHT22-FERT-03", "DHT22", "ACTIVO", "2026-10-12", "2026-11-05"),
    ("demo-sen-16", "demo-dev-08", "DHT22-FERT-04", "DHT22", "FALLA", "2026-10-12", "2026-11-05"),
]


def _configure_db(target: str, confirm_main: bool) -> str:
    from dotenv import load_dotenv
    load_dotenv(".env")
    if target == "demo":
        os.environ["DB_NAME"] = "simoa_demo"
    elif target == "env":
        if not os.getenv("DB_NAME"):
            engine = os.getenv("DB_ENGINE", "mysql").strip().lower()
            os.environ["DB_NAME"] = (
                os.getenv("DATABASE_SCHEMA", "public").strip()
                if engine in {"postgres", "postgresql"}
                else "simoa"
            )
    from app.config import get_settings

    get_settings.cache_clear()
    settings = get_settings()
    db_name = (
        settings.database_schema.strip()
        if settings.db_engine in {"postgres", "postgresql"}
        else settings.db_name.strip()
    )
    if db_name.lower() == "simoa" and not confirm_main:
        raise RuntimeError(
            "BLOQUEO DE SEGURIDAD: Para operar sobre la base principal 'simoa' debes pasar explícitamente --confirm-main."
        )
    return db_name


def _resolve_role_users(cursor: Any) -> Dict[str, Tuple[int, str, str]]:
    """Obtiene los usuarios reales de cada perfil sin alterar cuentas existentes."""
    cursor.execute(
        "SELECT id_usuario, nombre, correo, rol, estado FROM usuarios "
        "WHERE organizacion_id = 'org-simoa-demo' AND estado = 'activo' ORDER BY id_usuario"
    )
    rows = cursor.fetchall()
    by_role: Dict[str, Tuple[int, str, str]] = {}
    for row in rows:
        rol = row["rol"]
        if rol not in by_role:
            by_role[rol] = (int(row["id_usuario"]), row["correo"], row["nombre"])
    return by_role


def demo_series(now_utc, days):
    dev_zone_map = {device[0]: device[4] for device in DEVICES_SPEC}
    total_steps = days * 96
    start_utc = now_utc - timedelta(minutes=15 * (total_steps - 1))
    active_sensors = [(idx, s) for idx, s in enumerate(SENSORS_SPEC) if s[4] == "ACTIVO"]
    for s_idx, (sen_id, dev_id, _ident, modelo, _estado, _fi, _fc) in active_sensors:
        ubi_id = dev_zone_map[dev_id]
        zcfg = ZONES_CONFIG[ubi_id]
        is_offline_dev = dev_id == "demo-dev-08"
        sensor_points: List[Dict[str, Any]] = []

        for step in range(total_steps):
            if is_offline_dev and step >= total_steps - 8:
                continue
            if s_idx % 3 == 1 and step in (420, 421, 1380, 1381, 2150):
                continue

            ts = start_utc + timedelta(minutes=15 * step)
            hour_dec = ts.hour + ts.minute / 60.0
            diurnal = math.sin((hour_dec - 8.5) * math.pi / 12.0)
            micro_wave = math.sin(step * 0.37 + s_idx) * 0.45

            temp = zcfg["temp_base"] + zcfg["temp_amp"] * diurnal + micro_wave + (s_idx % 2) * 0.35
            hum = zcfg["hum_base"] - zcfg["hum_amp"] * diurnal - micro_wave * 1.1

            out_of_threshold = 0
            if step in (total_steps - 60, total_steps - 59) and s_idx in (0, 4):
                temp = zcfg["temp_max"] + 3.6
                out_of_threshold = 1
            elif step in (total_steps - 140, total_steps - 139) and s_idx in (2, 6):
                temp = zcfg["temp_min"] - 3.1
                out_of_threshold = 1
            elif step in (total_steps - 90,) and s_idx in (8, 10):
                hum = zcfg["hum_max"] + 8.5
                out_of_threshold = 1
            elif step in (total_steps - 30,) and s_idx in (12, 14):
                hum = zcfg["hum_min"] - 9.0
                out_of_threshold = 1
            elif step == total_steps - 1 and s_idx == 0:
                temp = zcfg["temp_max"] + 4.2
                hum = zcfg["hum_min"] - 8.0
                out_of_threshold = 1

            temp = round(max(10.0, min(42.0, temp)), 2)
            hum = round(max(20.0, min(98.0, hum)), 2)
            pres = round(1012.5 + math.sin(step * 0.1) * 3.2, 2) if modelo == "BME280" else None

            sensor_points.append({
                "organizacion_id": "org-simoa-demo",
                "es_simulado": True,
                "dispositivo_id": dev_id,
                "sensor_id": sen_id,
                "ubicacion_id": ubi_id,
                "temperatura": temp,
                "humedad": hum,
                "presion": pres,
                "out": out_of_threshold,
                "idem": f"demo-m-{sen_id[-2:]}-{step:04d}",
                "fecha_hora": ts,
            })

        yield sen_id, sensor_points


def demo_alerts(admin_user, tech_user, sup_user):
    return [
        # (id, dev, sen, ubi, tipo, var, cond, val, umb, sev, est, msg, horas_atras, resp, accion, causa)
        ("demo-alt-01", "demo-dev-01", "demo-sen-01", "ubi-germ-01", "LIMITE_SUPERADO", "temperatura", "MAYOR_QUE", 32.2, 28.0, "CRITICA", "PENDIENTE", "[DEMO] Temperatura elevada en Zona de Germinación Norte (32.2 °C > 28.0 °C).", 1, None, None, None),
        ("demo-alt-02", "demo-dev-01", "demo-sen-02", "ubi-germ-01", "LIMITE_SUPERADO", "humedad", "MENOR_QUE", 57.0, 65.0, "ADVERTENCIA", "PENDIENTE", "[DEMO] Humedad insuficiente para semilleros en Germinación (57.0 % < 65.0 %).", 2, None, None, None),
        ("demo-alt-03", "demo-dev-08", "demo-sen-15", "ubi-fert-04", "DISPOSITIVO_OFFLINE", "conectividad", "SIN_PING", 420.0, 120.0, "CRITICA", "PENDIENTE", "[DEMO] Dispositivo Nodo Fertirriego Auxiliar desconectado sin respuesta reciente.", 2, None, None, None),
        ("demo-alt-04", "demo-dev-04", "demo-sen-07", "ubi-cult-02", "SENAL_DEBIL", "rssi", "MENOR_QUE", -84.0, -80.0, "ADVERTENCIA", "PENDIENTE", "[DEMO] Señal WiFi débil (-84 dBm) en Nodo Hidropónico Lateral.", 4, None, None, None),
        ("demo-alt-05", "demo-dev-06", "demo-sen-11", "ubi-clim-03", "SENAL_DEBIL", "rssi", "MENOR_QUE", -86.0, -80.0, "ADVERTENCIA", "PENDIENTE", "[DEMO] Cobertura inalámbrica baja (-86 dBm) en Nodo Nebulización Oeste.", 5, None, None, None),
        ("demo-alt-06", "demo-dev-05", "demo-sen-09", "ubi-clim-03", "ANOMALIA_IA", "temperatura", "CAMBIO_BRUSCO", 31.8, 29.0, "CRITICA", "PENDIENTE", "[DEMO] Cambio térmico inesperado detectado por análisis inteligente en Ventilación.", 6, None, None, None),
        ("demo-alt-07", "demo-dev-03", "demo-sen-05", "ubi-cult-02", "LIMITE_SUPERADO", "temperatura", "MAYOR_QUE", 29.4, 26.0, "ADVERTENCIA", "PENDIENTE", "[DEMO] Temperatura sobre el rango ideal en Cultivo Hidropónico Central.", 8, None, None, None),
        ("demo-alt-08", "demo-dev-07", "demo-sen-13", "ubi-fert-04", "LIMITE_SUPERADO", "humedad", "MENOR_QUE", 36.0, 45.0, "ADVERTENCIA", "PENDIENTE", "[DEMO] Humedad por debajo del mínimo en Área de Fertirriego.", 10, None, None, None),

        ("demo-alt-09", "demo-dev-02", "demo-sen-03", "ubi-germ-01", "LIMITE_SUPERADO", "temperatura", "MENOR_QUE", 16.9, 20.0, "CRITICA", "ATENDIDA", "[DEMO] Descenso térmico nocturno en Semilleros Sur (16.9 °C < 20.0 °C).", 18, tech_user, "Activación de cortina térmica en revisión por técnico de turno.", "Apertura accidental de compuerta lateral"),
        ("demo-alt-10", "demo-dev-05", "demo-sen-10", "ubi-clim-03", "LIMITE_SUPERADO", "humedad", "MAYOR_QUE", 86.5, 78.0, "ADVERTENCIA", "ATENDIDA", "[DEMO] Humedad elevada tras ciclo de nebulización en Zona de Ventilación.", 22, tech_user, "Se incrementó extracción de aire; en monitoreo de estabilización.", "Exceso de tiempo en aspersores"),
        ("demo-alt-11", "demo-dev-03", "demo-sen-06", "ubi-cult-02", "LIMITE_SUPERADO", "temperatura", "MENOR_QUE", 14.9, 18.0, "CRITICA", "ATENDIDA", "[DEMO] Baja temperatura de madrugada en Cultivo Hidropónico.", 26, sup_user, "Verificación de recirculación de agua templada en curso.", "Baja temperatura ambiental externa"),
        ("demo-alt-12", "demo-dev-06", "demo-sen-11", "ubi-clim-03", "ANOMALIA_IA", "humedad", "CAMBIO_BRUSCO", 85.2, 78.0, "ADVERTENCIA", "ATENDIDA", "[DEMO] Variación rápida de humedad reportada por análisis inteligente.", 30, tech_user, "Inspección de válvula solenoide de nebulización en proceso.", "Presión irregular en línea de riego"),
        ("demo-alt-13", "demo-dev-04", "demo-sen-08", "ubi-cult-02", "LIMITE_SUPERADO", "humedad", "MENOR_QUE", 48.5, 55.0, "ADVERTENCIA", "ATENDIDA", "[DEMO] Humedad baja en sector lateral de cultivo hidropónico.", 34, sup_user, "Ajuste de frecuencia de riego y ventilación en evaluación.", "Corriente de aire seco"),
        ("demo-alt-14", "demo-dev-07", "demo-sen-14", "ubi-fert-04", "LIMITE_SUPERADO", "temperatura", "MAYOR_QUE", 27.6, 25.0, "ADVERTENCIA", "ATENDIDA", "[DEMO] Aumento térmico en caseta de fertirriego durante mediodía.", 40, tech_user, "Revisión de sombreado en techo de caseta.", "Radiación solar directa"),

        ("demo-alt-15", "demo-dev-01", "demo-sen-01", "ubi-germ-01", "LIMITE_SUPERADO", "temperatura", "MAYOR_QUE", 31.6, 28.0, "CRITICA", "RESUELTA", "[DEMO] Pico de calor en Germinación Norte controlado exitosamente.", 72, tech_user, "Se activó ventilación forzada y malla polisombra al 50%.", "Alta radiación solar vespertina"),
        ("demo-alt-16", "demo-dev-03", "demo-sen-05", "ubi-cult-02", "LIMITE_SUPERADO", "humedad", "MAYOR_QUE", 84.0, 75.0, "ADVERTENCIA", "RESUELTA", "[DEMO] Exceso de humedad en Cultivo Hidropónico estabilizado.", 96, tech_user, "Se programaron ciclos cortos de extracción cada 30 minutos.", "Condensación tras riego nocturno"),
        ("demo-alt-17", "demo-dev-05", "demo-sen-09", "ubi-clim-03", "DISPOSITIVO_OFFLINE", "conectividad", "SIN_PING", 310.0, 120.0, "CRITICA", "RESUELTA", "[DEMO] Pérdida temporal de enlace WiFi en Nodo Ventilación Este.", 120, tech_user, "Reinicio de punto de acceso y reconexión estable a red local.", "Microcorte eléctrico en router sectorial"),
        ("demo-alt-18", "demo-dev-02", "demo-sen-03", "ubi-germ-01", "LIMITE_SUPERADO", "humedad", "MENOR_QUE", 58.2, 65.0, "ADVERTENCIA", "RESUELTA", "[DEMO] Descenso de humedad en semilleros corregido.", 144, sup_user, "Se activó ciclo adicional de microaspersión de 4 minutos.", "Baja humedad relativa exterior"),
        ("demo-alt-19", "demo-dev-07", "demo-sen-13", "ubi-fert-04", "LIMITE_SUPERADO", "temperatura", "MENOR_QUE", 15.1, 17.0, "CRITICA", "RESUELTA", "[DEMO] Temperatura mínima en área de nutrientes restablecida.", 168, tech_user, "Cierre de compuerta norte y verificación térmica.", "Madrugada fría"),
        ("demo-alt-20", "demo-dev-04", "demo-sen-07", "ubi-cult-02", "SENAL_DEBIL", "rssi", "MENOR_QUE", -85.0, -80.0, "ADVERTENCIA", "RESUELTA", "[DEMO] Atenuación temporal de señal en Hidropónico Lateral.", 192, tech_user, "Reorientación de antena externa del ESP32.", "Obstrucción metálica cercana"),
        ("demo-alt-21", "demo-dev-06", "demo-sen-11", "ubi-clim-03", "ANOMALIA_IA", "temperatura", "CAMBIO_BRUSCO", 32.1, 29.0, "CRITICA", "RESUELTA", "[DEMO] Anomalía térmica detectada por Isolation Forest atendida.", 240, admin_user, "Revisión de sensor y normalización de flujo de aire.", "Falla temporal de relé en extractor"),
        ("demo-alt-22", "demo-dev-01", "demo-sen-02", "ubi-germ-01", "LIMITE_SUPERADO", "humedad", "MAYOR_QUE", 89.5, 85.0, "ADVERTENCIA", "RESUELTA", "[DEMO] Saturación de humedad en semilleros controlada.", 288, sup_user, "Apertura parcial de ventanas cenitales por 20 minutos.", "Riego manual adicional"),
        ("demo-alt-23", "demo-dev-07", "demo-sen-14", "ubi-fert-04", "LIMITE_SUPERADO", "humedad", "MAYOR_QUE", 77.4, 70.0, "ADVERTENCIA", "RESUELTA", "[DEMO] Humedad alta en estación de fertirriego corregida.", 336, tech_user, "Limpieza de drenaje y ventilación natural.", "Fuga menor en acople de tanque"),
        ("demo-alt-24", "demo-dev-03", "demo-sen-06", "ubi-cult-02", "LIMITE_SUPERADO", "temperatura", "MAYOR_QUE", 29.8, 26.0, "CRITICA", "RESUELTA", "[DEMO] Alerta de calor en Cultivo Hidropónico resuelta.", 400, admin_user, "Activación automática de nebulizadores y monitoreo continuo.", "Onda cálida diurna"),
    ]

def cmd_seed(target: str, confirm_main: bool, days: int) -> None:
    db_name = _configure_db(target, confirm_main)
    from app.database import db_cursor, run_migrations
    from app.security import hash_password
    from app.services.anomaly_detector import anomaly_service

    run_migrations()
    now_utc = datetime.now(timezone.utc).replace(tzinfo=None, microsecond=0)

    with db_cursor() as cursor:
        cursor.execute(
            """
            SELECT
              (SELECT COUNT(*) FROM dispositivos WHERE id_dispositivo LIKE 'demo-dev-%') AS devices,
              (SELECT COUNT(*) FROM sensores WHERE id_sensor LIKE 'demo-sen-%') AS sensors,
              (SELECT COUNT(*) FROM mediciones WHERE dispositivo_id LIKE 'demo-dev-%' AND es_simulado = 1) AS readings,
              (SELECT COUNT(*) FROM alertas WHERE id_alerta LIKE 'demo-alt-%') AS alerts,
              (SELECT COUNT(*) FROM mantenimientos WHERE id_mantenimiento LIKE 'demo-mnt-%') AS maintenance
            """
        )
        existing = cursor.fetchone()
        if (
            existing["devices"] >= 8
            and existing["sensors"] >= 16
            and existing["readings"] >= 10000
            and existing["alerts"] >= 24
            and existing["maintenance"] >= 12
        ):
            print("El escenario académico ya está cargado; se conserva sin duplicarlo.")
            return

        # 1. Conservar las 4 zonas existentes (crear solo si faltan en simoa_demo)
        database_zone_ids: Dict[str, str] = {}
        for ubi_id, cfg in ZONES_CONFIG.items():
            cursor.execute(
                "SELECT ubicacion_id FROM ubicaciones WHERE ubicacion_id = %s LIMIT 1",
                (ubi_id,),
            )
            zone = cursor.fetchone()
            if zone is None:
                cursor.execute(
                    """
                    SELECT ubicacion_id FROM ubicaciones
                    WHERE codigo_area = %s OR nombre = %s
                    ORDER BY ubicacion_id
                    LIMIT 1
                    """,
                    (cfg["codigo_area"], cfg["nombre"]),
                )
                zone = cursor.fetchone()

            if zone:
                database_zone_id = str(zone["ubicacion_id"])
                cursor.execute(
                    "UPDATE ubicaciones SET estado = 'ACTIVA' WHERE ubicacion_id = %s",
                    (database_zone_id,),
                )
            else:
                database_zone_id = ubi_id
                cursor.execute(
                    """
                    INSERT INTO ubicaciones (ubicacion_id, nombre, codigo_area, tipo, descripcion, estado)
                    VALUES (%s, %s, %s, %s, %s, 'ACTIVA')
                    ON DUPLICATE KEY UPDATE estado = VALUES(estado)
                    """,
                    (database_zone_id, cfg["nombre"], cfg["codigo_area"], cfg["tipo"], cfg["descripcion"]),
                )
            database_zone_ids[ubi_id] = database_zone_id

        # Conservar cuentas y permisos. Nunca instalar contraseñas públicas.
        role_users = _resolve_role_users(cursor)
        if "Administrador" not in role_users:
            raise RuntimeError("Primero crea el administrador de la demo con python -m app.seed_admin.")
        admin_user = role_users["Administrador"]
        op_password = os.getenv("SIMOA_DEMO_OPERATOR_PASSWORD")
        if db_name == "simoa_demo" and op_password and "Operador" not in role_users:
            cursor.execute(
                """INSERT INTO usuarios (nombre, correo, password_hash, rol, organizacion_id, estado)
                   VALUES ('Operador de Monitoreo', 'operador@simoa.org', %s, 'Operador', 'org-simoa-demo', 'activo')""",
                (hash_password(op_password),),
            )
            cursor.execute(
                """INSERT INTO usuarios_invernaderos
                   (id_usuario, invernadero_id, puede_consultar_estado, puede_atender_avisos,
                    puede_consultar_historiales, puede_descargar_informes)
                   VALUES (%s, 'inv-simoa-demo-01', 1, 1, 1, 1)""", (cursor.lastrowid,),
            )
            role_users = _resolve_role_users(cursor)
        tech_user = role_users.get("Operador") or admin_user
        sup_user = admin_user

        # 3. Registrar 8 dispositivos ESP32 simulados distribuidos en las 4 zonas
        dev_zone_map: Dict[str, str] = {}
        for dev_id, codigo, nombre, mac, ubi_id, fw, conn_state, rssi, silence_sec in DEVICES_SPEC:
            dev_zone_map[dev_id] = ubi_id
            ping = now_utc - timedelta(seconds=silence_sec)
            reg_date = now_utc - timedelta(days=35)
            ubi_nombre = ZONES_CONFIG[ubi_id]["nombre"]
            obs = f"{DEMO_NOTE_TAG} Nodo ESP32 simulado para sustentación en {ubi_nombre}."
            cursor.execute(
                """
                INSERT INTO dispositivos (
                    id_dispositivo, id_usuario, codigo, nombre, mac_address, tipo,
                    ubicacion_id, ubicacion, estado, estado_conectividad, firmware_version,
                    observacion_tecnica, mqtt_client_id, mqtt_topic, creado_por,
                    fecha_registro, ultimo_ping, rssi_dbm, ultima_evidencia_origen,
                    fecha_cambio_conectividad, lecturas_desde_utc, activo_administrativamente, es_virtual
                ) VALUES (
                    %s, %s, %s, %s, %s, 'ESP32',
                    %s, %s, %s, %s, %s,
                    %s, %s, %s, %s,
                    %s, %s, %s, %s,
                    %s, %s, 1, 1
                )
                ON DUPLICATE KEY UPDATE
                    ubicacion_id = VALUES(ubicacion_id),
                    ubicacion = VALUES(ubicacion),
                    estado = VALUES(estado),
                    estado_conectividad = VALUES(estado_conectividad),
                    firmware_version = VALUES(firmware_version),
                    observacion_tecnica = VALUES(observacion_tecnica),
                    ultimo_ping = VALUES(ultimo_ping),
                    rssi_dbm = VALUES(rssi_dbm),
                    es_virtual = 1
                """,
                (
                    dev_id, admin_user[0], codigo, nombre, mac,
                    database_zone_ids[ubi_id], ubi_nombre, conn_state, conn_state, fw,
                    obs, f"simoa-{codigo}", f"simoa/dispositivos/{codigo}/telemetria", admin_user[1],
                    reg_date, ping, rssi, ping,
                    ping, reg_date,
                ),
            )

        # 4. Registrar 16 sensores ambientales (DHT22, BME280, SHT31) con configuraciones y umbrales
        sensor_info: Dict[str, Tuple[str, str, str, str]] = {}
        for sen_id, dev_id, ident, modelo, estado, f_inst, f_cal in SENSORS_SPEC:
            ubi_id = dev_zone_map[dev_id]
            sensor_info[sen_id] = (dev_id, ubi_id, modelo, estado)
            variables = [
                {"variable": "temperatura", "unidad": "°C"},
                {"variable": "humedad", "unidad": "%RH"},
            ]
            if modelo == "BME280":
                variables.append({"variable": "presion", "unidad": "hPa"})

            cursor.execute(
                """
                INSERT INTO sensores (
                    id_sensor, dispositivo_id, identificador, modelo, variables_medidas,
                    fecha_instalacion, ultima_calibracion, estado, es_virtual, descripcion
                ) VALUES (%s, %s, %s, %s, %s, %s, %s, %s, 1, %s)
                ON DUPLICATE KEY UPDATE
                    estado = VALUES(estado),
                    es_virtual = 1,
                    ultima_calibracion = VALUES(ultima_calibracion),
                    descripcion = VALUES(descripcion)
                """,
                (
                    sen_id, dev_id, ident, modelo, json.dumps(variables, ensure_ascii=False),
                    f_inst, f_cal, estado,
                    f"{DEMO_NOTE_TAG} Sensor {modelo} en {ZONES_CONFIG[ubi_id]['nombre']}",
                ),
            )

            cursor.execute(
                """
                INSERT INTO configuracion_variables_sensor (
                    id_configuracion, sensor_id, temperatura_habilitada, humedad_habilitada,
                    presion_habilitada, unidad_temperatura, unidad_humedad, unidad_presion, actualizado_por
                ) VALUES (%s, %s, 1, 1, %s, '°C', '%%RH', %s, %s)
                ON DUPLICATE KEY UPDATE
                    presion_habilitada = VALUES(presion_habilitada)
                """,
                (
                    f"demo-cfg-{sen_id[-2:]}", sen_id,
                    1 if modelo == "BME280" else 0,
                    "hPa" if modelo == "BME280" else None,
                    admin_user[1],
                ),
            )

            zcfg = ZONES_CONFIG[ubi_id]
            cursor.execute(
                """
                INSERT INTO umbrales_alerta (
                    sensor_id, temp_min, temp_max, temp_critico_min, temp_critico_max,
                    hum_min, hum_max, hum_critico_min, hum_critico_max,
                    presion_min, presion_max, actualizado_por
                ) VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
                ON DUPLICATE KEY UPDATE
                    temp_min = VALUES(temp_min), temp_max = VALUES(temp_max),
                    hum_min = VALUES(hum_min), hum_max = VALUES(hum_max)
                """,
                (
                    sen_id,
                    zcfg["temp_min"], zcfg["temp_max"], zcfg["temp_crit_min"], zcfg["temp_crit_max"],
                    zcfg["hum_min"], zcfg["hum_max"], zcfg["hum_crit_min"], zcfg["hum_crit_max"],
                    980.0 if modelo == "BME280" else None,
                    1030.0 if modelo == "BME280" else None,
                    admin_user[1],
                ),
            )

        # 5. Mediciones históricas (últimos `days` días, cada 15 minutos) para sensores ACTIVOS
        tail_by_sensor: Dict[str, List[Dict[str, Any]]] = {}
        for sen_id, sensor_points in demo_series(now_utc, days):
            tail_by_sensor[sen_id] = sensor_points[-6:]
            # PyMySQL reconoce el lote si VALUES solo contiene parámetros.
            cursor.executemany(
                """
                INSERT IGNORE INTO mediciones (
                    dispositivo_id, sensor_id, ubicacion_id, temperatura, humedad, presion,
                    es_simulada, es_simulado, origen_dato, es_fuera_de_umbral, alerta_generada,
                    clave_idempotencia, fecha_hora
                ) VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
                """,
                [
                    (
                        pt["dispositivo_id"], sen_id, database_zone_ids[pt["ubicacion_id"]],
                        pt["temperatura"], pt["humedad"], pt["presion"],
                        1, 1, "SIMULACION_HISTORICA", pt["out"], pt["out"], pt["idem"], pt["fecha_hora"],
                    )
                    for pt in sensor_points[:-6]
                ],
            )

    # 6. Procesar evaluaciones reales de IA (Isolation Forest + Z-Score)
    anomaly_service.clear_cache()
    with db_cursor() as cursor:
        for sen_id, recent_points in tail_by_sensor.items():
            for pt in recent_points:
                cursor.execute(
                    """SELECT id_medicion, fecha_hora, temperatura, humedad, presion FROM mediciones
                       WHERE clave_idempotencia = %s AND organizacion_id = 'org-simoa-demo'""", (pt["idem"],)
                )
                existing_med = cursor.fetchone()
                if existing_med:
                    med_id = existing_med["id_medicion"]
                    pt.update(existing_med)
                    pt["temperatura"] = float(pt["temperatura"])
                    pt["humedad"] = float(pt["humedad"])
                    point_for_db = {
                        **pt,
                        "ubicacion_id": database_zone_ids[pt["ubicacion_id"]],
                    }
                    cursor.execute("SELECT COUNT(*) AS cnt FROM evaluaciones_ia WHERE medicion_id = %s", (med_id,))
                    if cursor.fetchone()["cnt"] == 0:
                        eval_res = anomaly_service.evaluate_measurement(sen_id, point_for_db)
                        if eval_res.method != "DATOS_INSUFICIENTES":
                            anomaly_service.record_evaluation(med_id, sen_id, point_for_db, eval_res, cursor)
                    continue
                point_for_db = {
                    **pt,
                    "ubicacion_id": database_zone_ids[pt["ubicacion_id"]],
                }
                eval_res = anomaly_service.evaluate_measurement(sen_id, point_for_db)
                score_ia = eval_res.score if eval_res.method != "DATOS_INSUFICIENTES" else None
                val_anom = (1 if eval_res.is_anomaly else 0) if eval_res.method != "DATOS_INSUFICIENTES" else None
                cursor.execute(
                    """
                    INSERT INTO mediciones (
                        dispositivo_id, sensor_id, ubicacion_id, temperatura, humedad, presion,
                        es_simulada, es_simulado, origen_dato, es_fuera_de_umbral, alerta_generada,
                        valor_anomalo, score_anomalia_ia, clave_idempotencia, fecha_hora
                    ) VALUES (%s, %s, %s, %s, %s, %s, 1, 1, 'SIMULACION_HISTORICA', %s, %s, %s, %s, %s, %s)
                    """,
                    (
                        point_for_db["dispositivo_id"], point_for_db["sensor_id"], point_for_db["ubicacion_id"],
                        point_for_db["temperatura"], point_for_db["humedad"], point_for_db["presion"],
                        point_for_db["out"], point_for_db["out"], val_anom, score_ia,
                        point_for_db["idem"], point_for_db["fecha_hora"],
                    ),
                )
                med_id = cursor.lastrowid
                if eval_res.method != "DATOS_INSUFICIENTES":
                    anomaly_service.record_evaluation(med_id, sen_id, point_for_db, eval_res, cursor)

        # 7. Generar 24 alertas coherentes distribuidas en PENDIENTE, ATENDIDA y RESUELTA
        alerts_spec = demo_alerts(admin_user, tech_user, sup_user)
        for (aid, dev_id, sen_id, ubi_id, tipo, var, cond, val, umb, sev, est, msg, hrs, resp, accion, causa) in alerts_spec:
            f_alt = now_utc - timedelta(hours=hrs)
            f_ate = f_alt + timedelta(minutes=25) if est in ("ATENDIDA", "RESUELTA") else None
            f_res = f_alt + timedelta(hours=1, minutes=15) if est == "RESUELTA" else None
            cursor.execute(
                """
                INSERT INTO alertas (
                    id_alerta, dispositivo_id, sensor_id, ubicacion_id, tipo, variable, condicion,
                    valor_detectado, umbral_superado, severidad, estado,
                    usuario_responsable_id, usuario_responsable_correo,
                    fecha_atencion, fecha_resolucion, accion_correctiva, causa_raiz,
                    observaciones, mensaje, clave_idempotencia, fecha_hora
                ) VALUES (
                    %s, %s, %s, %s, %s, %s, %s,
                    %s, %s, %s, %s,
                    %s, %s,
                    %s, %s, %s, %s,
                    %s, %s, %s, %s
                )
                ON DUPLICATE KEY UPDATE
                    estado = VALUES(estado),
                    mensaje = VALUES(mensaje)
                """,
                (
                    aid, dev_id, sen_id, database_zone_ids[ubi_id], tipo, var, cond,
                    val, umb, sev, est,
                    resp[0] if resp else None, resp[1] if resp else None,
                    f_ate, f_res, accion, causa,
                    f"{DEMO_NOTE_TAG} Registro de demostración." if resp else None,
                    msg, f"idem-{aid}", f_alt,
                ),
            )
            if resp and est in ("ATENDIDA", "RESUELTA"):
                cursor.execute(
                    """
                    INSERT IGNORE INTO historial_alertas (
                        id_historial, alerta_id, usuario_id, usuario_correo, usuario_nombre,
                        estado_anterior, estado_nuevo, accion_correctiva, causa_raiz,
                        observaciones, fecha_hora_utc
                    ) VALUES (%s, %s, %s, %s, %s, 'PENDIENTE', %s, %s, %s, %s, %s)
                    """,
                    (
                        f"demo-halt-{aid[-2:]}", aid, resp[0], resp[1], resp[2],
                        est, accion, causa, f"{DEMO_NOTE_TAG} Atención registrada.", f_res or f_ate,
                    ),
                )

        # 8. Generar 12 registros de mantenimiento técnico
        maint_spec = [
            ("demo-mnt-01", "demo-dev-01", "demo-sen-01", "CALIBRACION", 19, "[DEMO] Calibración multipunto de sonda SHT31 en Germinación Norte.", "EXITOSO", "COMPLETADO", 25.00),
            ("demo-mnt-02", "demo-dev-02", "demo-sen-04", "CALIBRACION", 3, "[DEMO] Calibración en curso de sensor DHT22 en Semilleros Sur.", "PENDIENTE", "EN_CURSO", 18.00),
            ("demo-mnt-03", "demo-dev-03", "demo-sen-05", "PREVENTIVO", 15, "[DEMO] Mantenimiento preventivo de caja estanca y conectores en Hidropónico Central.", "EXITOSO", "COMPLETADO", 30.00),
            ("demo-mnt-04", "demo-dev-04", "demo-sen-07", "REVISION_GENERAL", 11, "[DEMO] Revisión de antena WiFi y potencia de transmisión en Hidropónico Lateral.", "EN_OBSERVACION", "COMPLETADO", 15.00),
            ("demo-mnt-05", "demo-dev-05", "demo-sen-09", "ACTUALIZACION_FIRMWARE", 16, "[DEMO] Actualización de firmware a v2.5.0 con reconexión MQTT mejorada.", "EXITOSO", "COMPLETADO", 0.00),
            ("demo-mnt-06", "demo-dev-06", "demo-sen-12", "CALIBRACION", 2, "[DEMO] Verificación de calibración de humedad en Nebulización Oeste.", "PENDIENTE", "EN_CURSO", 20.00),
            ("demo-mnt-07", "demo-dev-07", "demo-sen-13", "LIMPIEZA_SONDA", 11, "[DEMO] Limpieza de filtro microporoso de sonda BME280 en Fertirriego.", "EXITOSO", "COMPLETADO", 12.00),
            ("demo-mnt-08", "demo-dev-08", "demo-sen-16", "CORRECTIVO", 1, "[DEMO] Diagnóstico por falla de lectura en sonda auxiliar de Fertirriego.", "PENDIENTE", "EN_CURSO", 40.00),
            ("demo-mnt-09", "demo-dev-01", "demo-sen-02", "LIMPIEZA_SONDA", 26, "[DEMO] Limpieza preventiva de polvo y humedad superficial en Semilleros.", "EXITOSO", "COMPLETADO", 10.00),
            ("demo-mnt-10", "demo-dev-03", "demo-sen-06", "PREVENTIVO", 21, "[DEMO] Revisión de alimentación eléctrica 5V y protecciones en Hidropónico.", "EXITOSO", "COMPLETADO", 22.00),
            ("demo-mnt-11", "demo-dev-05", "demo-sen-10", "CORRECTIVO", 5, "[DEMO] Ajuste de sellado térmico en módulo de Ventilación Este.", "EXITOSO", "COMPLETADO", 35.00),
            ("demo-mnt-12", "demo-dev-07", "demo-sen-14", "PREVENTIVO", -7, "[DEMO] Programación de inspección trimestral preventiva en Fertirriego Principal.", "PENDIENTE", "PROGRAMADO", 20.00),
        ]

        for (mid, dev_id, sen_id, mtype, days_ago, desc, res_state, est, cost) in maint_spec:
            f_int = now_utc - timedelta(days=days_ago)
            f_prox = (now_utc + timedelta(days=90)).date()
            cursor.execute(
                """
                INSERT INTO mantenimientos (
                    id_mantenimiento, dispositivo_id, sensor_id, id_usuario_responsable,
                    tecnico_nombre, tipo_mantenimiento, fecha_intervencion, descripcion,
                    actividades_realizadas, resultado, observaciones, proxima_fecha_sugerida,
                    costo_estimado_usd, estado, fecha_registro
                ) VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
                ON DUPLICATE KEY UPDATE
                    estado = VALUES(estado),
                    resultado = VALUES(resultado)
                """,
                (
                    mid, dev_id, sen_id, tech_user[0],
                    tech_user[2], mtype, f_int, desc,
                    f"{DEMO_NOTE_TAG} Procedimiento ejecutado conforme a protocolo de invernadero.",
                    res_state, f"{DEMO_NOTE_TAG} Seguimiento registrado.", f_prox,
                    cost, est, now_utc,
                ),
            )

    print(f"Escenario académico sembrado correctamente en '{db_name}'.")
    cmd_verify(target, confirm_main)


def cmd_verify(target: str, confirm_main: bool) -> None:
    db_name = _configure_db(target, confirm_main)
    from app.database import db_cursor

    tables = [
        "ubicaciones",
        "usuarios",
        "dispositivos",
        "sensores",
        "umbrales_alerta",
        "mediciones",
        "evaluaciones_ia",
        "alertas",
        "mantenimientos",
    ]
    print(f"--- Resumen de registros en '{db_name}' ---")
    with db_cursor() as cursor:
        for tbl in tables:
            cursor.execute(f"SELECT COUNT(*) AS cnt FROM {tbl}")
            print(f"  {tbl}: {cursor.fetchone()['cnt']}")
        cursor.execute("SELECT MIN(fecha_hora) AS min_f, MAX(fecha_hora) AS max_f FROM mediciones")
        span = cursor.fetchone()
        print(f"  Periodo mediciones: {span['min_f']} .. {span['max_f']}")


def cmd_nodered(start: bool, codigo: str) -> None:
    action = "iniciar" if start else "detener"
    req = urllib.request.Request(
        f"http://127.0.0.1:1880/simoa/simulacion/{action}",
        data=json.dumps({"codigo": codigo}).encode("utf-8"),
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=5) as res:
        print(res.read().decode("utf-8"))


def cmd_cleanup(target: str, confirm_main: bool, drop_db: bool) -> None:
    db_name = _configure_db(target, confirm_main)
    if target == "demo" and drop_db:
        import pymysql

        conn = pymysql.connect(
            host=os.getenv("DB_HOST", "127.0.0.1"),
            port=int(os.getenv("DB_PORT", 3306)),
            user=os.getenv("DB_USER", "root"),
            password=os.getenv("DB_PASSWORD", ""),
        )
        with conn.cursor() as cur:
            cur.execute("DROP DATABASE IF EXISTS simoa_demo")
        conn.commit()
        conn.close()
        print("Base aislada 'simoa_demo' eliminada. Base principal 'simoa' intacta.")
        return

    from app.database import db_cursor

    with db_cursor() as cursor:
        cursor.execute("DELETE FROM historial_alertas WHERE alerta_id LIKE 'demo-alt-%'")
        cursor.execute("DELETE FROM alertas WHERE id_alerta LIKE 'demo-alt-%'")
        cursor.execute("DELETE FROM mantenimientos WHERE id_mantenimiento LIKE 'demo-mnt-%'")
        cursor.execute("DELETE FROM evaluaciones_ia WHERE sensor_id LIKE 'demo-sen-%'")
        cursor.execute("DELETE FROM mediciones WHERE dispositivo_id LIKE 'demo-dev-%'")
        cursor.execute("DELETE FROM umbrales_alerta WHERE sensor_id LIKE 'demo-sen-%'")
        cursor.execute("DELETE FROM configuracion_variables_sensor WHERE sensor_id LIKE 'demo-sen-%'")
        cursor.execute("DELETE FROM sensores WHERE id_sensor LIKE 'demo-sen-%'")
        cursor.execute("DELETE FROM dispositivos WHERE id_dispositivo LIKE 'demo-dev-%'")
    print(f"Datos simulados [DEMO] eliminados de '{db_name}', conservando zonas y usuarios originales.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Gestor de demostración académica SIMOA")
    parser.add_argument("action", choices=["seed", "verify", "start-nodered", "stop-nodered", "cleanup"])
    parser.add_argument("--target", choices=["demo", "env"], default="demo")
    parser.add_argument("--confirm-main", action="store_true", help="Requerido si DB_NAME es 'simoa'")
    parser.add_argument("--days", type=int, default=30, help="Días de historial a generar (por defecto 30)")
    parser.add_argument("--codigo", default="ESP32-INV-01")
    parser.add_argument("--drop-db", action="store_true", help="Elimina simoa_demo completa al hacer cleanup")
    args = parser.parse_args()

    if args.action == "seed":
        cmd_seed(args.target, args.confirm_main, args.days)
    elif args.action == "verify":
        cmd_verify(args.target, args.confirm_main)
    elif args.action == "start-nodered":
        cmd_nodered(True, args.codigo)
    elif args.action == "stop-nodered":
        cmd_nodered(False, args.codigo)
    elif args.action == "cleanup":
        cmd_cleanup(args.target, args.confirm_main, args.drop_db)
