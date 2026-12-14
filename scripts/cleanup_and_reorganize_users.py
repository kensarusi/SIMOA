"""Depuración controlada de cuentas obsoletas y reorganización de IDs principales (1, 2, 3)."""

from pathlib import Path
import sys

BACKEND_DIR = Path(__file__).resolve().parents[1] / "backend"
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.database import db_cursor, run_migrations  # noqa: E402


TARGET_ACCOUNTS = [
    {
        "old_id": 11,
        "new_id": 1,
        "correo": "elianasanchez6662008@gmail.com",
        "nombre": "Luz Eliana Sánchez Tovar",
        "rol": "Superadministrador",
        "organizacion_id": None,
    },
    {
        "old_id": 973,
        "new_id": 2,
        "correo": "cristianlibardovargasosorio@gmail.com",
        "nombre": "Cristian Libardo Vargas Osorio",
        "rol": "Administrador",
        "organizacion_id": "org-simoa-demo",
    },
    {
        "old_id": 900,
        "new_id": 3,
        "correo": "operador@simoa.org",
        "nombre": "Operador de Monitoreo",
        "rol": "Operador",
        "organizacion_id": "org-simoa-demo",
    },
]

RETIRED_EMAILS = ("admin@simoa.org", "tecnico@simoa.org", "supervisor@simoa.org")

HISTORICAL_CHECKS = [
    ("alertas", "usuario_responsable_id"),
    ("auditoria_plataforma", "usuario_id"),
    ("dispositivos", "id_usuario"),
    ("historial_alertas", "usuario_id"),
    ("historial_ubicaciones", "usuario_responsable_id"),
    ("mantenimientos", "id_usuario_responsable"),
    ("sesiones_soporte", "autorizado_por_admin_id"),
    ("sesiones_soporte", "superadmin_id"),
]


def _count_historical_refs(cursor, user_id: int) -> dict[str, int]:
    refs: dict[str, int] = {}
    for tbl, col in HISTORICAL_CHECKS:
        cursor.execute(f"SELECT COUNT(*) AS cnt FROM {tbl} WHERE {col} = %s", (user_id,))
        cnt = int((cursor.fetchone() or {}).get("cnt") or 0)
        if cnt > 0:
            refs[f"{tbl}.{col}"] = cnt
    return refs


def cleanup_and_reorganize() -> dict:
    run_migrations()
    report: dict = {"retired": {}, "reorganized": [], "auto_increment": None}

    with db_cursor() as cursor:
        # 1. Retirar cuentas obsoletas conservando trazabilidad histórica
        for email in RETIRED_EMAILS:
            cursor.execute("SELECT id_usuario, correo, estado FROM usuarios WHERE LOWER(correo) = %s LIMIT 1", (email,))
            row = cursor.fetchone()
            if row is None:
                report["retired"][email] = {"action": "not_found"}
                continue
            uid = int(row["id_usuario"])
            refs = _count_historical_refs(cursor, uid)
            cursor.execute("DELETE FROM revoked_tokens WHERE id_usuario = %s", (uid,))
            cursor.execute("DELETE FROM usuarios_invernaderos WHERE id_usuario = %s", (uid,))
            cursor.execute("DELETE FROM tokens_activacion_cuenta WHERE id_usuario = %s", (uid,))
            cursor.execute("DELETE FROM preferencias_usuario WHERE id_usuario = %s", (uid,))
            if not refs:
                cursor.execute("DELETE FROM usuarios WHERE id_usuario = %s", (uid,))
                report["retired"][email] = {"old_id": uid, "action": "deleted", "refs": {}}
            else:
                cursor.execute(
                    """
                    UPDATE usuarios
                    SET estado = 'inactivo',
                        oculto_gestion = 1,
                        token_version = token_version + 1
                    WHERE id_usuario = %s
                    """,
                    (uid,),
                )
                report["retired"][email] = {
                    "old_id": uid,
                    "action": "deactivated_and_hidden",
                    "refs": refs,
                }

        # 2. Verificar disponibilidad de IDs 1, 2, 3
        for target in TARGET_ACCOUNTS:
            new_id = target["new_id"]
            cursor.execute("SELECT id_usuario, correo FROM usuarios WHERE id_usuario = %s LIMIT 1", (new_id,))
            occ = cursor.fetchone()
            if occ is not None and occ["correo"].lower() != target["correo"].lower():
                raise RuntimeError(
                    f"El ID {new_id} ya está ocupado por {occ['correo']} ({occ['id_usuario']}). Abortando."
                )

        # 3. Reorganizar IDs principales (11 -> 1, 973 -> 2, 900 -> 3)
        for target in TARGET_ACCOUNTS:
            new_id = target["new_id"]
            cursor.execute(
                "SELECT id_usuario, nombre, correo FROM usuarios WHERE LOWER(correo) = %s LIMIT 1",
                (target["correo"].lower(),),
            )
            u = cursor.fetchone()
            if u is None:
                raise RuntimeError(f"No se encontró la cuenta principal {target['correo']}.")
            current_id = int(u["id_usuario"])

            if current_id != new_id:
                # Limpiar preferencias huérfanas en new_id si existen, y respaldar preferencias actuales
                cursor.execute("SELECT * FROM preferencias_usuario WHERE id_usuario = %s LIMIT 1", (current_id,))
                pref = cursor.fetchone()
                cursor.execute("DELETE FROM preferencias_usuario WHERE id_usuario IN (%s, %s)", (new_id, current_id))

                # Actualizar PK en usuarios (cascada automática a alertas, historial_alertas, mantenimientos, etc.)
                cursor.execute(
                    "UPDATE usuarios SET id_usuario = %s WHERE id_usuario = %s",
                    (new_id, current_id),
                )

                # Actualizar tablas sin FK CASCADE hacia usuarios
                cursor.execute("UPDATE dispositivos SET id_usuario = %s WHERE id_usuario = %s", (new_id, current_id))
                cursor.execute("UPDATE auditoria_plataforma SET usuario_id = %s WHERE usuario_id = %s", (new_id, current_id))
                cursor.execute("DELETE FROM revoked_tokens WHERE id_usuario IN (%s, %s)", (current_id, new_id))

                if pref is not None:
                    cursor.execute(
                        """
                        INSERT INTO preferencias_usuario (id_usuario, tema, zona_preferida_id, preferencias_visualizacion)
                        VALUES (%s, %s, %s, %s)
                        """,
                        (new_id, pref.get("tema") or "light", pref.get("zona_preferida_id"), pref.get("preferencias_visualizacion")),
                    )

            cursor.execute(
                """
                UPDATE usuarios
                SET nombre = %s,
                    rol = %s,
                    organizacion_id = %s,
                    estado = 'activo',
                    oculto_gestion = 0,
                    token_version = token_version + 1
                WHERE id_usuario = %s
                """,
                (target["nombre"], target["rol"], target["organizacion_id"], new_id),
            )
            report["reorganized"].append(
                {"correo": target["correo"], "from_id": current_id, "to_id": new_id, "nombre": target["nombre"]}
            )

        # 4. Intentar configurar AUTO_INCREMENT = 4 (InnoDB lo ajusta a MAX(id_usuario) + 1 si quedan históricos)
        cursor.execute("ALTER TABLE usuarios AUTO_INCREMENT = 4")
        cursor.execute("SELECT AUTO_INCREMENT FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'usuarios'")
        ai_row = cursor.fetchone() or {}
        report["auto_increment"] = ai_row.get("AUTO_INCREMENT")

    return report


if __name__ == "__main__":
    print(cleanup_and_reorganize())
