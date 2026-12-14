"""Genera el archivo privado .env.pc en el primer arranque desde Windows."""
import secrets


def settings():
    return {
        "SIMOA_DOCKER_ENV_FILE": ".env.pc",
        "SIMOA_MYSQL_VOLUME": "simoa-pc-mysql",
        "SIMOA_API_PORT": "8100",
        "SIMOA_WEB_PORT": "3000",
        "SIMOA_DB_EXTERNAL_PORT": "3317",
        "DB_NAME": "simoa_demo",
        "DB_USER": "root",
        "DB_PASSWORD": secrets.token_hex(24),
        "JWT_SECRET_KEY": secrets.token_hex(48),
        "MQTT_ENABLED": "true",
        "MQTT_USERNAME": "backend-ingest",
        "MQTT_PASSWORD": secrets.token_hex(24),
        "NODERED_MQTT_USER": "nodered-sim",
        "NODERED_MQTT_PASS": secrets.token_hex(24),
        "SIMOA_SIMULATOR_TOKEN": secrets.token_hex(32),
        "ADMIN_INIT_NAME": "Administrador SIMOA",
        "ADMIN_INIT_EMAIL": "admin@simoa-ejemplo.org",
        "ADMIN_INIT_PASSWORD": "A1a!" + secrets.token_hex(10),
        "SIMOA_DEMO_OPERATOR_PASSWORD": "O2p!" + secrets.token_hex(10),
        "SIMOA_PLATFORM_ENABLED": "false",
        "FRONTEND_ORIGIN": "http://localhost:3000",
    }


if __name__ == "__main__":
    for key, value in settings().items():
        print(f"{key}={value}")
