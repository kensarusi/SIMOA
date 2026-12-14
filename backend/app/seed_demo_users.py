"""Registra la cuenta de demostración del perfil Operador."""

from pathlib import Path
import os
import sys

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.database import db_cursor, run_migrations
from app.security import hash_password

DEMO_USERS = [
    {
        "nombre": "Operador de Monitoreo",
        "correo": "operador@simoa.org",
        "password": os.getenv("SIMOA_DEMO_OPERATOR_PASSWORD", ""),
        "rol": "Operador",
    },
]


def seed_demo_users() -> None:
    if not DEMO_USERS[0]["password"]:
        raise RuntimeError(
            "Define SIMOA_DEMO_OPERATOR_PASSWORD antes de crear el usuario de demostración."
        )

    run_migrations()
    print("[SEED] Comprobando usuario demo Operador...")

    with db_cursor() as cursor:
        for u in DEMO_USERS:
            cursor.execute(
                "SELECT id_usuario, rol, organizacion_id FROM usuarios WHERE correo = %s",
                (u["correo"],),
            )
            row = cursor.fetchone()

            if row is None:
                pw_hash = hash_password(u["password"])
                cursor.execute(
                    """
                    INSERT INTO usuarios (nombre, correo, password_hash, rol, organizacion_id, estado)
                    VALUES (%s, %s, %s, %s, 'org-simoa-demo', 'activo')
                    """,
                    (u["nombre"], u["correo"], pw_hash, u["rol"]),
                )
                print(f" [+] Creado: {u['rol']:13} -> {u['correo']}")
            elif row["rol"] != u["rol"] or row["organizacion_id"] != "org-simoa-demo":
                raise RuntimeError(
                    "El correo reservado para el Operador demo ya pertenece a otra cuenta. "
                    "No se modificó el registro existente."
                )
            else:
                print(f" [=] Ya existe: {u['rol']:13} -> {u['correo']}; no se cambió su cuenta")

    print("[SEED] Sembrado completado exitosamente.")


if __name__ == "__main__":
    seed_demo_users()
