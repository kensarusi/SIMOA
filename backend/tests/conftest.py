"""Aislamiento obligatorio de base de datos para pruebas automatizadas (pytest).

Garantiza que ninguna prueba ejecute operaciones de escritura o limpieza sobre
la base de datos principal `simoa`, forzando el uso de `simoa_test`.
"""

import os
import sys
from pathlib import Path
import pytest

BACKEND_DIR = str(Path(__file__).resolve().parents[1])
if BACKEND_DIR not in sys.path:
    sys.path.insert(0, BACKEND_DIR)


def _enforce_test_database() -> None:
    current = os.environ.get("DB_NAME", "").strip().lower()
    if not current or current == "simoa":
        os.environ["DB_NAME"] = "simoa_test"

    # Limpia caché de configuración si ya fue cargada antes de pytest
    from app.config import get_settings

    get_settings.cache_clear()
    active_db = get_settings().db_name.strip().lower()
    if active_db == "simoa" or "test" not in active_db:
        pytest.exit(
            f"BLOQUEO DE SEGURIDAD: pytest intentó ejecutarse sobre la BD '{active_db}'. "
            "Solo se permite ejecutar pruebas sobre una base de pruebas (ej. 'simoa_test').",
            returncode=2,
        )


def pytest_configure(config: pytest.Config) -> None:  # noqa: ARG001
    _enforce_test_database()


@pytest.fixture(scope="session", autouse=True)
def ensure_isolated_test_db() -> None:
    _enforce_test_database()
    from app.database import run_migrations

    run_migrations()
