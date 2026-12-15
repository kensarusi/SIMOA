from contextlib import contextmanager
from pathlib import Path
import os
import queue
import re
from typing import Any, Generator

import pymysql
from pymysql.cursors import DictCursor

from .config import get_settings

_DB_POOL: queue.LifoQueue[Any] = queue.LifoQueue(maxsize=12)
_ALTER_TABLE = re.compile(r"^ALTER TABLE ([`\w]+)\s+", re.IGNORECASE)
_GUARDED_ADD = re.compile(
    r"^ADD (?:(COLUMN|(?:UNIQUE )?(?:KEY|INDEX)|FOREIGN KEY) IF NOT EXISTS ([`\w]+)"
    r"|CONSTRAINT ([`\w]+) FOREIGN KEY IF NOT EXISTS)(?=\s|\()",
    re.IGNORECASE,
)
_INSERT_TABLE = re.compile(r"\bINSERT\s+(?:IGNORE\s+)?INTO\s+[`\"]?(\w+)", re.IGNORECASE)
_ON_DUPLICATE = re.compile(r"\bON\s+DUPLICATE\s+KEY\s+UPDATE\b", re.IGNORECASE)
_PG_PRIMARY_KEYS = {
    "mediciones": "id_medicion",
    "usuarios": "id_usuario",
}
_PG_CONFLICT_TARGETS = {
    "ubicaciones": "ubicacion_id",
    "dispositivos": "id_dispositivo",
    "sensores": "id_sensor",
    "configuracion_variables_sensor": "id_configuracion",
    "preferencias_usuario": "id_usuario",
    "umbrales_alerta": "sensor_id",
    "usuarios_invernaderos": "id_usuario, invernadero_id",
    "alertas": "id_alerta",
    "mantenimientos": "id_mantenimiento",
}

_POSTGRES_ENGINE = os.getenv("DB_ENGINE", "mysql").strip().lower() in {"postgres", "postgresql"}
if _POSTGRES_ENGINE:
    import psycopg2
    from psycopg2.extras import RealDictCursor, execute_batch

    DBIntegrityError = (pymysql.err.IntegrityError, psycopg2.IntegrityError)
    DBOperationalError = (pymysql.err.OperationalError, psycopg2.OperationalError)
    DBConnectionError = (
        pymysql.err.OperationalError,
        pymysql.err.InterfaceError,
        psycopg2.OperationalError,
        psycopg2.InterfaceError,
    )
    DBError = (pymysql.MySQLError, psycopg2.Error)
else:
    DBIntegrityError = pymysql.err.IntegrityError
    DBOperationalError = pymysql.err.OperationalError
    DBConnectionError = (pymysql.err.OperationalError, pymysql.err.InterfaceError)
    DBError = pymysql.MySQLError


def is_postgres() -> bool:
    return get_settings().db_engine in {"postgres", "postgresql"}


def _translate_postgres_sql(statement: str) -> str:
    sql = statement.replace("`", "")
    sql = re.sub(r"\bUTC_TIMESTAMP\s*\(\s*\)", "(CURRENT_TIMESTAMP AT TIME ZONE 'UTC')", sql, flags=re.IGNORECASE)
    sql = re.sub(
        r"\bGET_LOCK\s*\(\s*%s\s*,\s*\d+\s*\)",
        "pg_try_advisory_lock(hashtext(%s))",
        sql,
        flags=re.IGNORECASE,
    )
    sql = re.sub(
        r"\bRELEASE_LOCK\s*\(\s*%s\s*\)",
        "pg_advisory_unlock(hashtext(%s))",
        sql,
        flags=re.IGNORECASE,
    )

    ignored_insert = re.match(r"^\s*INSERT\s+IGNORE\s+INTO\b", sql, re.IGNORECASE)
    if ignored_insert:
        sql = re.sub(r"\bINSERT\s+IGNORE\s+INTO\b", "INSERT INTO", sql, count=1, flags=re.IGNORECASE)

    duplicate = _ON_DUPLICATE.search(sql)
    insert_match = _INSERT_TABLE.search(sql)
    table = insert_match.group(1).lower() if insert_match else ""
    if duplicate:
        targets = _PG_CONFLICT_TARGETS.get(table)
        if not targets:
            raise RuntimeError(f"Falta definir la clave de conflicto PostgreSQL para {table!r}.")
        updates = sql[duplicate.end():].strip().rstrip(";")
        updates = re.sub(r"\bVALUES\s*\(\s*([\w]+)\s*\)", r"EXCLUDED.\1", updates, flags=re.IGNORECASE)
        sql = sql[:duplicate.start()] + f"ON CONFLICT ({targets}) DO UPDATE SET {updates}"
    elif ignored_insert:
        sql = sql.rstrip().rstrip(";") + " ON CONFLICT DO NOTHING"
    return sql


class _PostgresCursor:
    def __init__(self, cursor: Any) -> None:
        self._cursor = cursor
        self.lastrowid: int | None = None

    def execute(self, statement: str, args: Any = None) -> Any:
        sql = _translate_postgres_sql(statement)
        self.lastrowid = None
        insert_match = _INSERT_TABLE.search(sql)
        pk = _PG_PRIMARY_KEYS.get(insert_match.group(1).lower()) if insert_match else None
        adds_returning = bool(pk and not re.search(r"\bRETURNING\b", sql, re.IGNORECASE))
        if adds_returning:
            sql = sql.rstrip().rstrip(";") + f" RETURNING {pk}"
        result = self._cursor.execute(sql, args)
        if adds_returning:
            row = self._cursor.fetchone()
            self.lastrowid = int(row[pk]) if row and row.get(pk) is not None else None
        return result

    def executemany(self, statement: str, args: Any) -> Any:
        self.lastrowid = None
        return execute_batch(
            self._cursor,
            _translate_postgres_sql(statement),
            args,
            page_size=500,
        )

    def __getattr__(self, name: str) -> Any:
        return getattr(self._cursor, name)

    def __enter__(self) -> "_PostgresCursor":
        return self

    def __exit__(self, exc_type: Any, exc: Any, traceback: Any) -> None:
        self._cursor.close()


def _open_new_connection(use_database: bool = True) -> Any:
    settings = get_settings()
    if is_postgres():
        if not settings.database_url:
            raise RuntimeError("DATABASE_URL es obligatorio cuando DB_ENGINE=postgres.")
        sslrootcert = settings.database_sslrootcert or str(
            Path(__file__).resolve().parents[1] / "certs" / "supabase-prod-ca-2021.crt"
        )
        if not Path(sslrootcert).is_file():
            raise RuntimeError("No se encontró el certificado raíz TLS de PostgreSQL.")
        return psycopg2.connect(
            settings.database_url,
            sslmode="verify-full",
            sslrootcert=sslrootcert,
            options=f"-c search_path={settings.database_schema},public",
            connect_timeout=15,
            application_name="simoa-api",
        )

    kwargs = {
        "host": settings.db_host,
        "port": settings.db_port,
        "user": settings.db_user,
        "password": settings.db_password,
        "charset": "utf8mb4",
        "cursorclass": DictCursor,
        "autocommit": False,
    }
    if use_database:
        kwargs["database"] = settings.db_name
    return pymysql.connect(**kwargs)


def get_connection(use_database: bool = True) -> Any:
    if not use_database:
        return _open_new_connection(use_database=False)

    while True:
        try:
            conn = _DB_POOL.get_nowait()
        except queue.Empty:
            return _open_new_connection(use_database=True)
        try:
            if is_postgres():
                if conn.closed:
                    raise RuntimeError("Conexión PostgreSQL cerrada.")
                with conn.cursor() as cursor:
                    cursor.execute("SELECT 1")
                conn.rollback()
            else:
                conn.ping(reconnect=False)
            return conn
        except Exception:
            try:
                conn.close()
            except Exception:
                pass


def release_connection(conn: Any, broken: bool = False) -> None:
    if broken:
        try:
            conn.close()
        except Exception:
            pass
        return
    try:
        _DB_POOL.put_nowait(conn)
    except queue.Full:
        try:
            conn.close()
        except Exception:
            pass


@contextmanager
def db_cursor(use_database: bool = True) -> Generator[Any, None, None]:
    conn = get_connection(use_database=use_database)
    broken = False
    try:
        if is_postgres():
            with conn.cursor(cursor_factory=RealDictCursor) as raw_cursor:
                yield _PostgresCursor(raw_cursor)
        else:
            with conn.cursor() as cursor:
                yield cursor
        conn.commit()
    except Exception:
        try:
            conn.rollback()
        except Exception:
            broken = True
        raise
    finally:
        if not use_database:
            try:
                conn.close()
            except Exception:
                pass
        else:
            release_connection(conn, broken=broken)


def _execute_mysql_alter(cursor: DictCursor, statement: str) -> None:
    header = _ALTER_TABLE.match(statement)
    if header is None or "IF NOT EXISTS" not in statement.upper():
        cursor.execute(statement)
        return

    table = header[1].strip("`")
    clauses = re.split(r",(?=\s*\n\s*(?:ADD|MODIFY)\s)", statement[header.end():], flags=re.IGNORECASE)
    for raw_clause in clauses:
        clause = raw_clause.strip()
        guarded = _GUARDED_ADD.match(clause)
        if guarded:
            kind, name, constraint = guarded.groups()
            if constraint or kind.upper() == "FOREIGN KEY":
                metadata, identifier = "TABLE_CONSTRAINTS", "CONSTRAINT_NAME"
            elif kind.upper() == "COLUMN":
                metadata, identifier = "COLUMNS", "COLUMN_NAME"
            else:
                metadata, identifier = "STATISTICS", "INDEX_NAME"
            cursor.execute(
                f"SELECT 1 FROM information_schema.{metadata} "
                f"WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = %s AND {identifier} = %s LIMIT 1",
                (table, (constraint or name).strip("`")),
            )
            if cursor.fetchone():
                continue
            if kind and kind.upper() == "FOREIGN KEY":
                clause = f"ADD CONSTRAINT {name} FOREIGN KEY{clause[guarded.end():]}"
            else:
                clause = re.sub(r" IF NOT EXISTS", "", clause, count=1, flags=re.IGNORECASE)
        cursor.execute(f"ALTER TABLE `{table}` {clause}")


def run_migrations() -> None:
    if is_postgres():
        migrations_dir = Path(__file__).resolve().parents[1] / "migrations" / "postgres"
        sql_files = sorted(migrations_dir.glob("*.sql"))
        if not sql_files:
            raise RuntimeError("No hay migraciones PostgreSQL preparadas para este proyecto.")
        with db_cursor() as cursor:
            for sql_file in sql_files:
                raw_sql = sql_file.read_text(encoding="utf-8")
                if raw_sql.strip():
                    cursor.execute(raw_sql)
        return

    migrations_dir = Path(__file__).resolve().parents[1] / "migrations"
    sql_files = sorted(migrations_dir.glob("*.sql"))
    if not sql_files:
        return

    db_name = get_settings().db_name.strip()
    if not re.fullmatch(r"[A-Za-z0-9_]+", db_name):
        raise ValueError(f"Nombre de base de datos inválido para migraciones: {db_name!r}")

    with db_cursor(use_database=False) as cursor:
        cursor.execute("SELECT VERSION() AS version")
        is_mysql = "mariadb" not in cursor.fetchone()["version"].lower()
        if is_mysql:
            lock_name = f"{db_name[:53]}.migrations"
            cursor.execute("SELECT GET_LOCK(%s, 60) AS acquired", (lock_name,))
            if cursor.fetchone()["acquired"] != 1:
                raise RuntimeError("No se pudo obtener el bloqueo de migraciones de MySQL.")
        cursor.execute(
            f"CREATE DATABASE IF NOT EXISTS `{db_name}` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci"
        )
        cursor.execute(f"USE `{db_name}`")
        for sql_file in sql_files:
            raw_sql = sql_file.read_text(encoding="utf-8")
            raw_sql = "\n".join(line for line in raw_sql.splitlines() if not line.lstrip().startswith("--"))
            statements = [stmt.strip() for stmt in raw_sql.split(";") if stmt.strip()]
            for stmt in statements:
                if re.match(r"^(?:CREATE\s+DATABASE|USE)\b", stmt, re.IGNORECASE):
                    continue
                if is_mysql:
                    _execute_mysql_alter(cursor, stmt)
                else:
                    cursor.execute(stmt)
