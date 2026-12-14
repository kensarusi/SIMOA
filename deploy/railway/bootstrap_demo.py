"""Create fresh SIMOA demo accounts from an interactive Railway SSH session."""
from getpass import getpass
from os import getenv

from app.database import db_cursor
from app.security import hash_password

ORGANIZATION = "org-simoa-demo"
GREENHOUSE = "inv-simoa-demo-01"
ACCOUNTS = (
    ("Superadministrador", "demo-superadmin@example.org", None),
    ("Administrador", "demo-admin@example.org", ORGANIZATION),
    ("Operador", "demo-operador@example.org", ORGANIZATION),
)


def seed_equipment(cursor, administrator_id: int) -> None:
    cursor.execute(
        """
        SELECT ubicacion_id, nombre FROM ubicaciones
        WHERE organizacion_id = %s AND invernadero_id = %s AND estado = 'ACTIVA'
        ORDER BY ubicacion_id
        """,
        (ORGANIZATION, GREENHOUSE),
    )
    zones = cursor.fetchall()
    if not zones:
        raise RuntimeError("Las migraciones no crearon las zonas de demostración.")

    for zone_index, zone in enumerate(zones, start=1):
        for device_offset in range(2):
            number = (zone_index - 1) * 2 + device_offset + 1
            code = f"ESP32-DEMO-{number:02d}"
            device_id = f"demo-dev-{number:02d}"
            cursor.execute(
                """
                INSERT INTO dispositivos (
                    id_dispositivo, id_usuario, codigo, nombre, mac_address, tipo, ubicacion_id, ubicacion,
                    mqtt_client_id, mqtt_topic, organizacion_id, es_virtual
                ) VALUES (%s, %s, %s, %s, %s, 'ESP32', %s, %s, %s, %s, %s, 1)
                """,
                (
                    device_id, administrator_id, code, f"Nodo virtual {number:02d}",
                    f"02:00:00:00:00:{number:02X}", zone["ubicacion_id"], zone["nombre"],
                    code, f"simoa/dispositivos/{code}/telemetria", ORGANIZATION,
                ),
            )
            for sensor_offset, model in enumerate(("DHT22", "SHT31"), start=1):
                sensor_number = (number - 1) * 2 + sensor_offset
                sensor_id = f"demo-sen-{sensor_number:02d}"
                cursor.execute(
                    """
                    INSERT INTO sensores (
                        id_sensor, dispositivo_id, identificador, nombre, modelo, variables_medidas,
                        fecha_instalacion, ultima_calibracion, organizacion_id, es_virtual
                    ) VALUES (%s, %s, %s, %s, %s, %s, CURRENT_DATE, CURRENT_DATE, %s, 1)
                    """,
                    (
                        sensor_id, device_id, f"SIMOA-DEMO-{sensor_number:02d}",
                        f"{model} virtual {sensor_number:02d}", model,
                        '[{"variable":"temperatura","unidad":"°C"},{"variable":"humedad","unidad":"%RH"}]',
                        ORGANIZATION,
                    ),
                )
                cursor.execute(
                    """
                    INSERT INTO configuracion_variables_sensor (
                        id_configuracion, sensor_id, temperatura_habilitada, humedad_habilitada,
                        presion_habilitada, unidad_temperatura, unidad_humedad
                    ) VALUES (%s, %s, 1, 1, 0, '°C', '%%RH')
                    """,
                    (f"demo-cfg-{sensor_number:02d}", sensor_id),
                )
                cursor.execute(
                    """
                    INSERT INTO umbrales_alerta (sensor_id, temp_min, temp_max, hum_min, hum_max)
                    VALUES (%s, 18, 28, 50, 80)
                    """,
                    (sensor_id,),
                )


def create_demo(passwords: list[str], *, allow_existing: bool = False) -> None:
    if getenv("DB_NAME") != "simoa_demo_railway":
        raise SystemExit("Este comando requiere DB_NAME=simoa_demo_railway.")

    if len(set(passwords)) != len(ACCOUNTS) or any(
        len(password) < 16 or len(password.encode()) > 72 for password in passwords
    ):
        raise SystemExit("Usa tres contraseñas distintas de 16 caracteres o más y hasta 72 bytes.")

    with db_cursor() as cursor:
        cursor.execute("SELECT es_demo FROM organizaciones WHERE organizacion_id = %s", (ORGANIZATION,))
        organization = cursor.fetchone()
        if not organization or not organization["es_demo"]:
            raise SystemExit("No se encontró la organización sintética de demostración.")

        cursor.execute("SELECT id_usuario FROM usuarios LIMIT 1")
        if cursor.fetchone():
            if allow_existing:
                return
            raise SystemExit("La base ya tiene usuarios. Se conservaron las cuentas existentes.")

        for (role, email, organization_id), password in zip(ACCOUNTS, passwords, strict=True):
            cursor.execute(
                """
                INSERT INTO usuarios (nombre, correo, password_hash, rol, estado, organizacion_id)
                VALUES (%s, %s, %s, %s, 'activo', %s)
                """,
                (f"{role} de demostración", email, hash_password(password), role, organization_id),
            )
            if role == "Administrador":
                seed_equipment(cursor, cursor.lastrowid)
            if role == "Operador":
                cursor.execute(
                    """
                    INSERT INTO usuarios_invernaderos (
                        id_usuario, invernadero_id, puede_consultar_estado, puede_atender_avisos,
                        puede_consultar_historiales, puede_descargar_informes
                    ) VALUES (%s, %s, 1, 1, 1, 1)
                    """,
                    (cursor.lastrowid, GREENHOUSE),
                )

    print("Se crearon las tres cuentas y el catálogo de equipos de demostración.")


if __name__ == "__main__":
    create_demo([getpass(f"Contraseña nueva para {email}: ") for _, email, _ in ACCOUNTS])
