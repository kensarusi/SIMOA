"""Load the fixed demonstration scenario into its isolated PostgreSQL schema."""

from importlib.util import module_from_spec, spec_from_file_location
from pathlib import Path


def seed_demo_scenario(days: int = 30) -> None:
    script = Path(__file__).resolve().parents[2] / "scripts" / "demo_invernadero.py"
    if not script.is_file():
        raise RuntimeError("No se encontró el generador del escenario de demostración.")

    spec = spec_from_file_location("simoa_demo_invernadero", script)
    if spec is None or spec.loader is None:
        raise RuntimeError("No se pudo cargar el generador del escenario de demostración.")

    module = module_from_spec(spec)
    spec.loader.exec_module(module)
    module.cmd_seed(target="env", confirm_main=True, days=days)
