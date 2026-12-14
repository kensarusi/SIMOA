import os
import re
from functools import lru_cache
from pathlib import Path
from dotenv import load_dotenv

# Cargar .env desde la raíz del proyecto o backend/.env sin sobrescribir variables del entorno
_ROOT_DIR = Path(__file__).resolve().parents[2]
_BACKEND_DIR = Path(__file__).resolve().parents[1]
load_dotenv(_ROOT_DIR / ".env", override=False)
load_dotenv(_BACKEND_DIR / ".env", override=False)


class Settings:
    def __init__(self) -> None:
        self.platform_enabled = os.getenv("SIMOA_PLATFORM_ENABLED", "false").lower() == "true"
        self.db_engine: str = os.getenv("DB_ENGINE", "mysql").strip().lower()
        if self.db_engine not in {"mysql", "postgres", "postgresql"}:
            raise ValueError("DB_ENGINE debe ser mysql o postgres.")
        self.database_url: str = os.getenv("DATABASE_URL", os.getenv("SUPABASE_DB_URL", "")).strip()
        self.database_schema: str = os.getenv("DATABASE_SCHEMA", "public").strip()
        if not re.fullmatch(r"[A-Za-z_][A-Za-z0-9_]*", self.database_schema):
            raise ValueError("DATABASE_SCHEMA debe ser un nombre de esquema PostgreSQL válido.")
        self.database_sslrootcert: str = os.getenv("DB_SSLROOTCERT", "").strip()
        self.db_host: str = os.getenv("DB_HOST", "127.0.0.1")
        self.db_port: int = int(os.getenv("DB_PORT", "3306"))
        self.db_user: str = os.getenv("DB_USER", "root")
        self.db_password: str = os.getenv("DB_PASSWORD", "")
        self.db_name: str = os.getenv("DB_NAME", "simoa")

        self.jwt_secret_key: str = os.getenv("JWT_SECRET_KEY", "")
        if not self.jwt_secret_key:
            raise RuntimeError(
                "La variable de entorno JWT_SECRET_KEY es obligatoria para iniciar el backend de SIMOA."
            )

        self.jwt_algorithm: str = os.getenv("JWT_ALGORITHM", "HS256")
        self.jwt_expire_hours: int = int(os.getenv("JWT_EXPIRE_HOURS", "8"))

        self.cookie_secure: bool = os.getenv("COOKIE_SECURE", "false").lower() == "true"
        self.cookie_samesite: str = os.getenv("COOKIE_SAMESITE", "lax")
        self.frontend_origin: str = os.getenv("FRONTEND_ORIGIN", "http://localhost:3000")
        self.proxy_key_sha256: str = os.getenv("SIMOA_PROXY_KEY_SHA256", "").strip().lower()
        if self.proxy_key_sha256 and not re.fullmatch(r"[a-f0-9]{64}", self.proxy_key_sha256):
            raise ValueError("SIMOA_PROXY_KEY_SHA256 debe contener un SHA-256 hexadecimal de 64 caracteres.")
        self.rate_limit_max_attempts: int = int(os.getenv("LOGIN_MAX_ATTEMPTS", "5"))
        self.rate_limit_window_seconds: int = int(os.getenv("LOGIN_WINDOW_SECONDS", "60"))

        self.mqtt_enabled: bool = os.getenv("MQTT_ENABLED", "true").lower() == "true"
        self.mqtt_broker_host: str = os.getenv("MQTT_BROKER_HOST", "127.0.0.1")
        self.mqtt_broker_port: int = int(os.getenv("MQTT_BROKER_PORT", "1883"))
        self.mqtt_username: str = os.getenv("MQTT_USERNAME", "")
        self.mqtt_password: str = os.getenv("MQTT_PASSWORD", "")
        self.mqtt_tls_ca_file = os.getenv("MQTT_TLS_CA_FILE", "")
        self.mqtt_client_id: str = os.getenv("MQTT_CLIENT_ID", "simoa-backend-ingest")
        self.mqtt_qos: int = int(os.getenv("MQTT_QOS", "1"))
        self.mqtt_keepalive_seconds: int = int(os.getenv("MQTT_KEEPALIVE_SECONDS", "60"))
        self.mqtt_connect_timeout_seconds: int = int(os.getenv("MQTT_CONNECT_TIMEOUT_SECONDS", "10"))
        self.mqtt_reconnect_min_delay: int = int(os.getenv("MQTT_RECONNECT_MIN_DELAY", "1"))
        self.mqtt_reconnect_max_delay: int = int(os.getenv("MQTT_RECONNECT_MAX_DELAY", "60"))
        self.mqtt_queue_maxsize: int = int(os.getenv("MQTT_QUEUE_MAXSIZE", "2000"))
        self.mqtt_cache_ttl_seconds: int = int(os.getenv("MQTT_CACHE_TTL_SECONDS", "15"))
        self.auto_simulation_interval_seconds = max(
            5, min(60, int(os.getenv("SIMOA_AUTO_INTERVAL_SECONDS", "5")))
        )

        # Solo habilitar con autenticación de nodos y ACL de publicación por dispositivo.
        self.rf15_mqtt_acl_enforced = os.getenv("RF15_MQTT_ACL_ENFORCED", "false").lower() == "true"
        self.rf15_normal_seconds = int(os.getenv("RF15_NORMAL_SECONDS", "10"))
        self.rf15_max_silence_seconds = int(os.getenv("RF15_MAX_SILENCE_SECONDS", "60"))
        self.rf15_scan_seconds = float(os.getenv("RF15_SCAN_SECONDS", "2.5"))
        self.rf15_evidence_max_age_seconds = int(os.getenv("RF15_EVIDENCE_MAX_AGE_SECONDS", "10"))
        if not (
            0 < self.rf15_scan_seconds <= self.rf15_normal_seconds < self.rf15_max_silence_seconds
            and 0 < self.rf15_evidence_max_age_seconds <= self.rf15_max_silence_seconds
        ):
            raise ValueError("Ventanas de conectividad RF-15 inválidas.")


@lru_cache
def get_settings() -> Settings:
    return Settings()
