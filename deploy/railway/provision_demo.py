"""Initialize the demo schema during the first Railway release."""
from os import environ

import pymysql

from app.database import run_migrations
from bootstrap_demo import ACCOUNTS, create_demo

DATABASE = "simoa_demo_railway"
USERNAME = "simoa_demo_app"


def main() -> None:
    admin_password = environ.get("SIMOA_DB_PROVISION_PASSWORD")
    if not admin_password:
        return
    if (environ.get("DB_NAME"), environ.get("DB_USER")) != (DATABASE, USERNAME):
        raise SystemExit("La inicialización solo admite la base y el usuario de demostración.")

    params = {"host": environ["DB_HOST"], "port": int(environ["DB_PORT"]), "connect_timeout": 10}
    with pymysql.connect(
        **params, user="root", password=admin_password, autocommit=True
    ) as connection, connection.cursor() as cursor:
        cursor.execute(
            "CREATE DATABASE IF NOT EXISTS simoa_demo_railway "
            "CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci"
        )
        cursor.execute(
            "CREATE USER IF NOT EXISTS 'simoa_demo_app'@'%%' IDENTIFIED BY %s", (environ["DB_PASSWORD"],)
        )
        cursor.execute("GRANT ALL PRIVILEGES ON simoa_demo_railway.* TO 'simoa_demo_app'@'%'")

    run_migrations()
    keys = ("SIMOA_DEMO_PASSWORD_SUPERADMIN", "SIMOA_DEMO_PASSWORD_ADMIN", "SIMOA_DEMO_PASSWORD_OPERADOR")
    passwords = [environ[key] for key in keys]
    if len(passwords) == len(ACCOUNTS):
        create_demo(passwords, allow_existing=True)


if __name__ == "__main__":
    main()
