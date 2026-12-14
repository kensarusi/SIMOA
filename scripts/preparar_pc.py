"""Inicializa exclusivamente el escenario de desarrollo de SIMOA en Docker."""
import os
from demo_invernadero import cmd_seed
from app.database import db_cursor
from app.seed_admin import seed_initial_admin


def main():
    if os.environ.get("DB_NAME") != "simoa_demo":
        raise RuntimeError("El inicio local requiere la base de demostración simoa_demo.")
    seed_initial_admin()
    with db_cursor() as cursor:
        cursor.execute("SELECT 1 FROM dispositivos LIMIT 1")
        if cursor.fetchone():
            print("SIMOA ya tiene dispositivos. Se conserva el inventario y el historial.")
            return
    cmd_seed("demo", False, 30)


if __name__ == "__main__":
    main()
