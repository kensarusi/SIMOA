import asyncio
from datetime import datetime, timedelta, timezone
import json
import logging
import math
from pathlib import Path
import sqlite3
import threading
import time
from typing import Any, Dict, List, Optional, Set, Tuple
import uuid

from fastapi import HTTPException, status
import pymysql

from ..database import db_cursor

logger = logging.getLogger("simoa.rf13")

DEBOUNCE_WINDOW_SECONDS = 300
ALERT_BUFFER_DB_PATH = Path(__file__).resolve().parents[2] / "data" / "rf13_pending_alerts.sqlite3"


def _to_utc_naive(dt: Any) -> datetime:
    if isinstance(dt, str):
        parsed = datetime.fromisoformat(dt.replace("Z", "+00:00"))
        dt = parsed
    if not isinstance(dt, datetime):
        return datetime.now(timezone.utc).replace(tzinfo=None)
    if dt.tzinfo is not None:
        return dt.astimezone(timezone.utc).replace(tzinfo=None)
    return dt


def _format_utc_iso(dt: Any) -> str:
    if dt is None:
        return datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")
    if isinstance(dt, str):
        return dt
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc).isoformat().replace("+00:00", "Z")
    return dt.astimezone(timezone.utc).isoformat().replace("+00:00", "Z")


def evaluate_variable_breach(
    variable: str,
    valor: Optional[float],
    limits: Optional[Dict[str, Any]],
) -> Optional[Dict[str, Any]]:
    """Evalúa una magnitud válida contra los umbrales vigentes de RF-12.
    Retorna None si está dentro del rango operacional, si es inválida o si faltan umbrales.
    """
    if valor is None or not math.isfinite(float(valor)):
        return None
    val = round(float(valor), 2)

    if not limits:
        logger.warning("RF-13: Sensor sin configuración de umbrales vigente; no se clasifica alerta para %s.", variable)
        return None

    if variable == "temperatura":
        t_min = limits.get("temp_min")
        t_max = limits.get("temp_max")
        if t_min is None or t_max is None:
            logger.warning("RF-13: Faltan límites temp_min/temp_max; se omite clasificación de temperatura.")
            return None
        t_min_f = float(t_min)
        t_max_f = float(t_max)
        t_cmin = float(limits["temp_critico_min"]) if limits.get("temp_critico_min") is not None else None
        t_cmax = float(limits["temp_critico_max"]) if limits.get("temp_critico_max") is not None else None

        if t_min_f <= val <= t_max_f:
            return None
        if val < t_min_f:
            if t_cmin is not None and val <= t_cmin:
                return {
                    "variable": "temperatura",
                    "condicion": "BAJO_MINIMO",
                    "valor_detectado": val,
                    "umbral_superado": t_cmin,
                    "severidad": "CRITICA",
                    "mensaje": (
                        f"Temperatura crítica baja: se registraron {val:.1f} °C, "
                        f"por debajo del límite crítico inferior de {t_cmin:.1f} °C"
                    ),
                }
            return {
                "variable": "temperatura",
                "condicion": "BAJO_MINIMO",
                "valor_detectado": val,
                "umbral_superado": t_min_f,
                "severidad": "ADVERTENCIA",
                "mensaje": (
                    f"Temperatura baja: se registraron {val:.1f} °C, "
                    f"por debajo del límite mínimo configurado de {t_min_f:.1f} °C"
                ),
            }
        # val > t_max_f
        if t_cmax is not None and val >= t_cmax:
            return {
                "variable": "temperatura",
                "condicion": "SOBRE_MAXIMO",
                "valor_detectado": val,
                "umbral_superado": t_cmax,
                "severidad": "CRITICA",
                "mensaje": (
                    f"Temperatura crítica elevada: se registraron {val:.1f} °C, "
                    f"superando el límite crítico superior de {t_cmax:.1f} °C"
                ),
            }
        return {
            "variable": "temperatura",
            "condicion": "SOBRE_MAXIMO",
            "valor_detectado": val,
            "umbral_superado": t_max_f,
            "severidad": "ADVERTENCIA",
            "mensaje": (
                f"Temperatura elevada: se registraron {val:.1f} °C, "
                f"superando el límite máximo configurado de {t_max_f:.1f} °C"
            ),
        }

    if variable == "humedad":
        if val < 0.0 or val > 100.0:
            logger.warning("RF-13: Humedad fuera de rango físico [0, 100] (%s %%RH); tratada como error de sensor.", val)
            return None
        h_min = limits.get("hum_min")
        h_max = limits.get("hum_max")
        if h_min is None or h_max is None:
            logger.warning("RF-13: Faltan límites hum_min/hum_max; se omite clasificación de humedad.")
            return None
        h_min_f = float(h_min)
        h_max_f = float(h_max)
        h_cmin = float(limits["hum_critico_min"]) if limits.get("hum_critico_min") is not None else None
        h_cmax = float(limits["hum_critico_max"]) if limits.get("hum_critico_max") is not None else None

        if h_min_f <= val <= h_max_f:
            return None
        if val < h_min_f:
            if h_cmin is not None and val <= h_cmin:
                return {
                    "variable": "humedad",
                    "condicion": "BAJO_MINIMO",
                    "valor_detectado": val,
                    "umbral_superado": h_cmin,
                    "severidad": "CRITICA",
                    "mensaje": (
                        f"Humedad relativa crítica baja: se registraron {val:.1f} %RH, "
                        f"por debajo del límite crítico inferior de {h_cmin:.1f} %RH"
                    ),
                }
            return {
                "variable": "humedad",
                "condicion": "BAJO_MINIMO",
                "valor_detectado": val,
                "umbral_superado": h_min_f,
                "severidad": "ADVERTENCIA",
                "mensaje": (
                    f"Humedad relativa baja: se registraron {val:.1f} %RH, "
                    f"por debajo del límite mínimo configurado de {h_min_f:.1f} %RH"
                ),
            }
        if h_cmax is not None and val >= h_cmax:
            return {
                "variable": "humedad",
                "condicion": "SOBRE_MAXIMO",
                "valor_detectado": val,
                "umbral_superado": h_cmax,
                "severidad": "CRITICA",
                "mensaje": (
                    f"Humedad relativa crítica elevada: se registraron {val:.1f} %RH, "
                    f"superando el límite crítico superior de {h_cmax:.1f} %RH"
                ),
            }
        return {
            "variable": "humedad",
            "condicion": "SOBRE_MAXIMO",
            "valor_detectado": val,
            "umbral_superado": h_max_f,
            "severidad": "ADVERTENCIA",
            "mensaje": (
                f"Humedad relativa elevada: se registraron {val:.1f} %RH, "
                f"superando el límite máximo configurado de {h_max_f:.1f} %RH"
            ),
        }

    return None


class DurableAlertPendingBuffer:
    """Cola durable SQLite para tolerancia a fallos temporales de MySQL en RF-13."""

    def __init__(self, db_path: Path = ALERT_BUFFER_DB_PATH) -> None:
        self._db_path = db_path
        self._lock = threading.Lock()
        self._db_path.parent.mkdir(parents=True, exist_ok=True)
        with self._connect() as conn:
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS pending_alerts (
                  id INTEGER PRIMARY KEY AUTOINCREMENT,
                  idem_key TEXT NOT NULL UNIQUE,
                  payload_json TEXT NOT NULL,
                  retries INTEGER NOT NULL DEFAULT 0,
                  created_at TEXT NOT NULL
                )
                """
            )
            conn.commit()

    def _connect(self) -> sqlite3.Connection:
        return sqlite3.connect(str(self._db_path), timeout=5.0, check_same_thread=False)

    def enqueue(self, idem_key: str, payload: Dict[str, Any]) -> bool:
        with self._lock:
            with self._connect() as conn:
                try:
                    conn.execute(
                        "INSERT INTO pending_alerts (idem_key, payload_json, created_at) VALUES (?, ?, ?)",
                        (idem_key, json.dumps(payload, ensure_ascii=False), datetime.now(timezone.utc).isoformat()),
                    )
                    conn.commit()
                    return True
                except sqlite3.IntegrityError:
                    return False

    def peek_batch(self, limit: int = 50) -> List[Tuple[int, str, Dict[str, Any]]]:
        with self._lock:
            with self._connect() as conn:
                cur = conn.execute(
                    "SELECT id, idem_key, payload_json FROM pending_alerts ORDER BY id ASC LIMIT ?",
                    (limit,),
                )
                return [(int(r[0]), str(r[1]), json.loads(r[2])) for r in cur.fetchall()]

    def delete_row(self, row_id: int) -> None:
        with self._lock:
            with self._connect() as conn:
                conn.execute("DELETE FROM pending_alerts WHERE id = ?", (row_id,))
                conn.commit()

    def increment_retry(self, row_id: int) -> None:
        with self._lock:
            with self._connect() as conn:
                conn.execute("UPDATE pending_alerts SET retries = retries + 1 WHERE id = ?", (row_id,))
                conn.commit()

    def count(self) -> int:
        with self._lock:
            with self._connect() as conn:
                cur = conn.execute("SELECT COUNT(*) FROM pending_alerts")
                return int(cur.fetchone()[0])


class AlertStreamBroadcaster:
    """Canal SSE en tiempo real para notificaciones inmediatas de alertas RF-13."""

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._subscribers: Set[Tuple[asyncio.AbstractEventLoop, asyncio.Queue]] = set()

    def subscribe(self, loop: asyncio.AbstractEventLoop) -> asyncio.Queue:
        q: asyncio.Queue = asyncio.Queue(maxsize=100)
        with self._lock:
            self._subscribers.add((loop, q))
        return q

    def unsubscribe(self, loop: asyncio.AbstractEventLoop, q: asyncio.Queue) -> None:
        with self._lock:
            self._subscribers.discard((loop, q))

    def broadcast_alert(self, alert_dto: Dict[str, Any]) -> None:
        with self._lock:
            targets = list(self._subscribers)
        for loop, q in targets:
            try:
                loop.call_soon_threadsafe(self._safe_put, q, alert_dto)
            except RuntimeError:
                pass

    @staticmethod
    def _safe_put(q: asyncio.Queue, item: Dict[str, Any]) -> None:
        if q.full():
            try:
                q.get_nowait()
            except asyncio.QueueEmpty:
                pass
        try:
            q.put_nowait(item)
        except asyncio.QueueFull:
            pass


alert_stream_broadcaster = AlertStreamBroadcaster()


class AlertsService:
    """Servicio RF-13: evaluación, debouncing RN-15 (300 s), persistencia MySQL, buffer y SSE."""

    def __init__(self, buffer: Optional[DurableAlertPendingBuffer] = None) -> None:
        self._buffer = buffer or DurableAlertPendingBuffer()
        self._lock = threading.Lock()
        self._thresholds_cache: Dict[str, Dict[str, Any]] = {}
        self._stop_event = threading.Event()
        self._recovery_thread: Optional[threading.Thread] = None
        self._stats: Dict[str, Any] = {
            "persisted_count": 0,
            "debounced_count": 0,
            "escalated_count": 0,
            "buffered_count": 0,
            "recovered_count": 0,
            "last_latency_ms": None,
            "last_error": None,
        }

    def start(self) -> None:
        if self._recovery_thread and self._recovery_thread.is_alive():
            return
        self._stop_event.clear()
        self._recovery_thread = threading.Thread(target=self._recovery_loop, daemon=True, name="rf13-alert-recovery")
        self._recovery_thread.start()

    def stop(self) -> None:
        self._stop_event.set()
        if self._recovery_thread and self._recovery_thread.is_alive():
            self._recovery_thread.join(timeout=2.0)

    def get_stats(self) -> Dict[str, Any]:
        with self._lock:
            return {**self._stats, "pending_buffer_count": self._buffer.count()}

    def _get_limits_and_context(self, sensor_id: str) -> Tuple[Optional[Dict[str, Any]], Dict[str, Any]]:
        with db_cursor() as cursor:
            cursor.execute(
                """
                SELECT s.id_sensor, s.identificador AS sensor_identificador, s.modelo AS sensor_modelo,
                       d.id_dispositivo, d.nombre AS dispositivo_nombre, d.organizacion_id, d.es_virtual,
                       u.ubicacion_id, u.nombre AS ubicacion_nombre, u.invernadero_id,
                       l.temp_min, l.temp_max, l.temp_critico_min, l.temp_critico_max,
                       l.hum_min, l.hum_max, l.hum_critico_min, l.hum_critico_max
                FROM sensores s
                INNER JOIN dispositivos d ON d.id_dispositivo = s.dispositivo_id
                LEFT JOIN ubicaciones u ON u.ubicacion_id = d.ubicacion_id
                LEFT JOIN umbrales_alerta l ON l.sensor_id = s.id_sensor
                WHERE s.id_sensor = %s
                LIMIT 1
                """,
                (sensor_id,),
            )
            row = cursor.fetchone()
        if not row:
            return None, {}

        limits: Optional[Dict[str, Any]] = None
        if any(row.get(k) is not None for k in ("temp_min", "temp_max", "hum_min", "hum_max")):
            limits = {
                k: float(row[k]) if row.get(k) is not None else None
                for k in (
                    "temp_min",
                    "temp_max",
                    "temp_critico_min",
                    "temp_critico_max",
                    "hum_min",
                    "hum_max",
                    "hum_critico_min",
                    "hum_critico_max",
                )
            }
            with self._lock:
                self._thresholds_cache[sensor_id] = {
                    "limits": limits,
                    "context": {
                        "sensor_identificador": row.get("sensor_identificador"),
                        "sensor_modelo": row.get("sensor_modelo"),
                        "dispositivo_nombre": row.get("dispositivo_nombre"),
                        "ubicacion_nombre": row.get("ubicacion_nombre"),
                        "organizacion_id": row.get("organizacion_id"),
                        "invernadero_id": row.get("invernadero_id"),
                        "es_simulado": 1 if row.get("es_virtual") else 0,
                    },
                }

        ctx = {
            "sensor_identificador": row.get("sensor_identificador"),
            "sensor_modelo": row.get("sensor_modelo"),
            "dispositivo_nombre": row.get("dispositivo_nombre"),
            "ubicacion_nombre": row.get("ubicacion_nombre"),
            "organizacion_id": row.get("organizacion_id"),
            "invernadero_id": row.get("invernadero_id"),
            "es_simulado": 1 if row.get("es_virtual") else 0,
        }
        return limits, ctx

    def _persist_or_debounce_mysql(self, candidate: Dict[str, Any]) -> Tuple[Dict[str, Any], str]:
        """Inserta o aplica debouncing RN-15 en MySQL de forma atómica.
        Retorna (alert_dto, action) donde action in ('created', 'escalated', 'debounced', 'duplicate').
        """
        event_dt = _to_utc_naive(candidate["fecha_hora"])
        window_start = event_dt - timedelta(seconds=DEBOUNCE_WINDOW_SECONDS)

        with db_cursor() as cursor:
            # Serializa la primera alerta de una ventana y conserva el orden de bloqueo de RF-07.
            cursor.execute(
                "SELECT id_dispositivo, organizacion_id, es_virtual FROM dispositivos WHERE id_dispositivo = %s FOR UPDATE",
                (candidate["dispositivo_id"],),
            )
            dev_lock = cursor.fetchone()
            org_id = candidate.get("organizacion_id") or (dev_lock.get("organizacion_id") if dev_lock else None)
            es_sim_db = 1 if (candidate.get("es_simulado") or (dev_lock and dev_lock.get("es_virtual"))) else 0
            cursor.execute(
                """
                SELECT id_alerta, severidad, ocurrencias_en_ventana
                FROM alertas
                WHERE sensor_id = %s
                  AND variable = %s
                  AND condicion = %s
                  AND fecha_hora >= %s
                  AND fecha_hora <= %s
                ORDER BY fecha_hora DESC
                LIMIT 1
                FOR UPDATE
                """,
                (
                    candidate["sensor_id"],
                    candidate["variable"],
                    candidate["condicion"],
                    window_start,
                    event_dt,
                ),
            )
            existing = cursor.fetchone()

            if existing is not None:
                is_escalation = existing["severidad"] == "ADVERTENCIA" and candidate["severidad"] == "CRITICA"
                if not is_escalation:
                    cursor.execute(
                        """
                        UPDATE alertas
                        SET ocurrencias_en_ventana = ocurrencias_en_ventana + 1,
                            ultimo_valor_detectado = %s,
                            ultima_ocurrencia_utc = %s
                        WHERE id_alerta = %s
                        """,
                        (candidate["valor_detectado"], event_dt, existing["id_alerta"]),
                    )
                    return {
                        **candidate,
                        "id_alerta": existing["id_alerta"],
                        "persistida": True,
                        "provisional": False,
                        "debounced": True,
                    }, "debounced"

                action = "escalated"
            else:
                action = "created"

            alert_id = candidate["id_alerta"]
            try:
                cursor.execute(
                    """
                    INSERT INTO alertas (
                      id_alerta, organizacion_id, medicion_id, dispositivo_id, sensor_id, ubicacion_id,
                      tipo, variable, condicion, valor_detectado, umbral_superado,
                      severidad, estado, mensaje, ocurrencias_en_ventana,
                      ultimo_valor_detectado, ultima_ocurrencia_utc,
                      clave_idempotencia, es_simulado, fecha_hora
                    )
                    VALUES (%s, %s, %s, %s, %s, %s, 'LIMITE_SUPERADO', %s, %s, %s, %s, %s, 'PENDIENTE', %s, 1, %s, %s, %s, %s, %s)
                    """,
                    (
                        alert_id,
                        org_id,
                        candidate.get("medicion_id"),
                        candidate["dispositivo_id"],
                        candidate["sensor_id"],
                        candidate["ubicacion_id"],
                        candidate["variable"],
                        candidate["condicion"],
                        candidate["valor_detectado"],
                        candidate["umbral_superado"],
                        candidate["severidad"],
                        candidate["mensaje"],
                        candidate["valor_detectado"],
                        event_dt,
                        candidate["clave_idempotencia"],
                        es_sim_db,
                        event_dt,
                    ),
                )
            except pymysql.err.IntegrityError as exc:
                if exc.args and exc.args[0] == 1062:
                    return {**candidate, "persistida": True, "provisional": False}, "duplicate"
                raise

        return {
            **candidate,
            "id_alerta": alert_id,
            "estado": "PENDIENTE",
            "persistida": True,
            "provisional": False,
            "escalada": action == "escalated",
        }, action

    def process_event(self, event: Any, medicion_id: Optional[int] = None) -> List[Dict[str, Any]]:
        """Evalúa temperatura y humedad de un evento válido y genera/debouncea alertas RF-13."""
        t0 = time.perf_counter()
        if isinstance(event, dict):
            sensor_id = event.get("sensor_id")
            dispositivo_id = event.get("dispositivo_id")
            ubicacion_id = event.get("ubicacion_id")
            magnitudes = event.get("magnitudes") or {}
            fecha_raw = event.get("fecha_hora")
            med_id = medicion_id or event.get("medicion_id")
        else:
            sensor_id = getattr(event, "sensor_id", None)
            dispositivo_id = getattr(event, "dispositivo_id", None)
            ubicacion_id = getattr(event, "ubicacion_id", None)
            magnitudes = getattr(event, "magnitudes", None) or {}
            fecha_raw = getattr(event, "fecha_hora", None)
            med_id = medicion_id or getattr(event, "medicion_id", None)

        if not sensor_id or not dispositivo_id or not ubicacion_id:
            return []

        event_dt = _to_utc_naive(fecha_raw)
        fecha_iso = _format_utc_iso(event_dt)

        limits: Optional[Dict[str, Any]] = None
        ctx: Dict[str, Any] = {}
        mysql_available = True

        try:
            limits, ctx = self._get_limits_and_context(sensor_id)
        except (pymysql.err.OperationalError, pymysql.err.InterfaceError) as exc:
            mysql_available = False
            with self._lock:
                cached = self._thresholds_cache.get(sensor_id)
                self._stats["last_error"] = f"MySQL no disponible en RF-13: {type(exc).__name__}"
            if cached:
                limits = cached["limits"]
                ctx = cached["context"]

        if limits is None:
            return []

        results: List[Dict[str, Any]] = []
        for var_name in ("temperatura", "humedad"):
            if var_name not in magnitudes:
                continue
            breach = evaluate_variable_breach(var_name, magnitudes.get(var_name), limits)
            if breach is None:
                continue

            idem_key = f"{sensor_id}:{var_name}:{breach['condicion']}:{breach['severidad']}:{fecha_iso}"
            candidate = {
                "id_alerta": f"alr-{uuid.uuid4().hex[:12]}",
                "medicion_id": med_id,
                "dispositivo_id": dispositivo_id,
                "sensor_id": sensor_id,
                "ubicacion_id": ubicacion_id,
                "organizacion_id": ctx.get("organizacion_id"),
                "invernadero_id": ctx.get("invernadero_id"),
                "es_simulado": bool(ctx.get("es_simulado")),
                "sensor_identificador": ctx.get("sensor_identificador"),
                "sensor_modelo": ctx.get("sensor_modelo"),
                "dispositivo_nombre": ctx.get("dispositivo_nombre"),
                "ubicacion_nombre": ctx.get("ubicacion_nombre"),
                "tipo": "LIMITE_SUPERADO",
                "variable": breach["variable"],
                "condicion": breach["condicion"],
                "valor_detectado": breach["valor_detectado"],
                "umbral_superado": breach["umbral_superado"],
                "severidad": breach["severidad"],
                "nivel": breach["severidad"],
                "estado": "PENDIENTE",
                "mensaje": breach["mensaje"],
                "clave_idempotencia": idem_key,
                "fecha_hora": fecha_iso,
            }

            if mysql_available:
                try:
                    persisted_dto, action = self._persist_or_debounce_mysql(candidate)
                    with self._lock:
                        if action == "debounced":
                            self._stats["debounced_count"] += 1
                        elif action in ("created", "escalated"):
                            self._stats["persisted_count"] += 1
                            if action == "escalated":
                                self._stats["escalated_count"] += 1
                        self._stats["last_error"] = None
                    if action in ("created", "escalated"):
                        alert_stream_broadcaster.broadcast_alert(persisted_dto)
                        results.append(persisted_dto)
                    continue
                except (pymysql.err.OperationalError, pymysql.err.InterfaceError) as exc:
                    with self._lock:
                        self._stats["last_error"] = f"Fallo MySQL guardando alerta: {type(exc).__name__}"

            # Fallback durable ante caída temporal de MySQL
            if self._buffer.enqueue(idem_key, candidate):
                with self._lock:
                    self._stats["buffered_count"] += 1
            provisional_dto = {
                **candidate,
                "persistida": False,
                "provisional": True,
                "mensaje": f"[Provisional · pendiente de persistencia] {candidate['mensaje']}",
            }
            alert_stream_broadcaster.broadcast_alert(provisional_dto)
            results.append(provisional_dto)

        elapsed_ms = round((time.perf_counter() - t0) * 1000.0, 2)
        with self._lock:
            self._stats["last_latency_ms"] = elapsed_ms
        return results

    def flush_pending_alerts(self) -> int:
        recovered = 0
        for row_id, _key, candidate in self._buffer.peek_batch(limit=50):
            try:
                persisted_dto, action = self._persist_or_debounce_mysql(candidate)
                self._buffer.delete_row(row_id)
                recovered += 1
                with self._lock:
                    self._stats["recovered_count"] += 1
                    if action in ("created", "escalated"):
                        self._stats["persisted_count"] += 1
                if action in ("created", "escalated"):
                    alert_stream_broadcaster.broadcast_alert(persisted_dto)
            except (pymysql.err.OperationalError, pymysql.err.InterfaceError):
                self._buffer.increment_retry(row_id)
                raise
            except Exception as exc:
                logger.error("Alerta irrecuperable en buffer RF-13 (id=%s): %s", row_id, exc)
                self._buffer.delete_row(row_id)
        return recovered

    def _recovery_loop(self) -> None:
        backoff = 1.0
        while not self._stop_event.is_set():
            if self._buffer.count() == 0:
                backoff = 1.0
                self._stop_event.wait(1.0)
                continue
            try:
                drained = self.flush_pending_alerts()
                if drained > 0:
                    backoff = 1.0
                    continue
            except (pymysql.err.OperationalError, pymysql.err.InterfaceError):
                self._stop_event.wait(backoff)
                backoff = min(15.0, backoff * 2.0)
                continue
            self._stop_event.wait(0.5)


_ALERTA_SELECT = """
    SELECT a.id_alerta, a.organizacion_id, a.medicion_id, a.dispositivo_id, a.sensor_id, a.ubicacion_id,
           a.tipo, a.variable, a.condicion, a.valor_detectado, a.umbral_superado,
           a.severidad, a.estado, a.usuario_responsable_id, a.usuario_responsable_correo,
           a.fecha_atencion, a.fecha_resolucion, a.accion_correctiva, a.causa_raiz,
           a.observaciones, a.version, a.mensaje, a.ocurrencias_en_ventana,
           a.ultimo_valor_detectado, a.ultima_ocurrencia_utc, a.es_simulado, a.fecha_hora,
           u.nombre AS ubicacion_nombre, u.invernadero_id,
           d.nombre AS dispositivo_nombre,
           s.identificador AS sensor_identificador,
           COALESCE(NULLIF(s.nombre, ''), s.identificador) AS sensor_nombre,
           s.modelo AS sensor_modelo,
           usr.nombre AS usuario_responsable_nombre
    FROM alertas a
    LEFT JOIN ubicaciones u ON u.ubicacion_id = a.ubicacion_id
    LEFT JOIN dispositivos d ON d.id_dispositivo = a.dispositivo_id
    LEFT JOIN sensores s ON s.id_sensor = a.sensor_id
    LEFT JOIN usuarios usr ON usr.id_usuario = a.usuario_responsable_id
"""


def _serialize_alerta_row(r: Dict[str, Any]) -> Dict[str, Any]:
    estado = "ATENDIDA" if r["estado"] == "EN_ATENCION" else r["estado"]
    return {
        "id_alerta": r["id_alerta"],
        "organizacion_id": r.get("organizacion_id"),
        "invernadero_id": r.get("invernadero_id"),
        "es_simulado": bool(r.get("es_simulado")),
        "medicion_id": r.get("medicion_id"),
        "dispositivo_id": r["dispositivo_id"],
        "sensor_id": r["sensor_id"],
        "ubicacion_id": r["ubicacion_id"],
        "ubicacion_nombre": r.get("ubicacion_nombre"),
        "dispositivo_nombre": r.get("dispositivo_nombre"),
        "sensor_identificador": r.get("sensor_identificador"),
        "sensor_nombre": r.get("sensor_nombre") or r.get("sensor_identificador"),
        "sensor_modelo": r.get("sensor_modelo"),
        "tipo": r["tipo"],
        "variable": r["variable"],
        "variable_alterada": r["variable"],
        "condicion": r["condicion"],
        "valor_detectado": float(r["valor_detectado"]),
        "valor_registrado": float(r["valor_detectado"]),
        "umbral_superado": float(r["umbral_superado"]),
        "valor_limite": float(r["umbral_superado"]),
        "severidad": r["severidad"],
        "nivel": r["severidad"],
        "estado": estado,
        "usuario_responsable_id": r.get("usuario_responsable_id"),
        "usuario_responsable_correo": r.get("usuario_responsable_correo"),
        "usuario_responsable_nombre": r.get("usuario_responsable_nombre"),
        "atendido_por": r.get("usuario_responsable_nombre") or r.get("usuario_responsable_correo"),
        "fecha_atencion": _format_utc_iso(r["fecha_atencion"]) if r.get("fecha_atencion") else None,
        "fecha_resolucion": _format_utc_iso(r["fecha_resolucion"]) if r.get("fecha_resolucion") else None,
        "accion_correctiva": r.get("accion_correctiva"),
        "causa_raiz": r.get("causa_raiz"),
        "motivo_resolucion": r.get("causa_raiz"),
        "observaciones": r.get("observaciones"),
        "notas_resolucion": r.get("observaciones"),
        "version": int(r.get("version") or 1),
        "mensaje": r["mensaje"],
        "ocurrencias_en_ventana": int(r.get("ocurrencias_en_ventana") or 1),
        "ultimo_valor_detectado": (
            float(r["ultimo_valor_detectado"]) if r.get("ultimo_valor_detectado") is not None else None
        ),
        "ultima_ocurrencia_utc": _format_utc_iso(r["ultima_ocurrencia_utc"])
        if r.get("ultima_ocurrencia_utc")
        else None,
        "fecha_hora": _format_utc_iso(r["fecha_hora"]),
        "persistida": True,
        "provisional": False,
    }


def _parse_filter_date(val: Optional[str], end_of_day: bool, tz_offset_minutes: int) -> Optional[datetime]:
    if not val or not val.strip():
        return None
    raw = val.strip()
    if len(raw) == 10:
        dt = datetime.strptime(raw, "%Y-%m-%d")
        if end_of_day:
            dt = dt.replace(hour=23, minute=59, second=59, microsecond=999999)
        return dt + timedelta(minutes=tz_offset_minutes)
    return _to_utc_naive(raw)


def list_alertas_paginated(
    estado: Optional[str] = None,
    severidad: Optional[str] = None,
    ubicacion_id: Optional[str] = None,
    dispositivo_id: Optional[str] = None,
    sensor_id: Optional[str] = None,
    fecha_inicio: Optional[str] = None,
    fecha_fin: Optional[str] = None,
    tz_offset_minutes: int = 0,
    search: Optional[str] = None,
    page: int = 1,
    page_size: int = 10,
    organizacion_id: Optional[str] = None,
    invernadero_ids: Optional[List[str]] = None,
    include_simulated: bool = True,
) -> Dict[str, Any]:
    scope_clauses: List[str] = []
    scope_params: List[Any] = []
    if organizacion_id:
        scope_clauses.append("a.organizacion_id = %s")
        scope_params.append(organizacion_id)
    if not include_simulated:
        scope_clauses.append("a.es_simulado = 0")
    if invernadero_ids is not None:
        if not invernadero_ids:
            return {
                "alertas": [],
                "page": page,
                "page_size": page_size,
                "total": 0,
                "total_records": 0,
                "total_pages": 0,
                "resumen": {"total": 0, "pendientes": 0, "atendidas": 0, "resueltas": 0, "criticas": 0, "criticas_activas": 0, "activas": 0},
            }
        placeholders = ", ".join(["%s"] * len(invernadero_ids))
        scope_clauses.append(f"u.invernadero_id IN ({placeholders})")
        scope_params.extend(invernadero_ids)

    clauses: List[str] = list(scope_clauses)
    params: List[Any] = list(scope_params)
    if estado:
        norm_estado = "ATENDIDA" if estado == "EN_ATENCION" else estado
        clauses.append("a.estado = %s")
        params.append(norm_estado)
    if severidad:
        clauses.append("a.severidad = %s")
        params.append(severidad)
    if ubicacion_id:
        clauses.append("a.ubicacion_id = %s")
        params.append(ubicacion_id)
    if dispositivo_id:
        clauses.append("a.dispositivo_id = %s")
        params.append(dispositivo_id)
    if sensor_id:
        clauses.append("a.sensor_id = %s")
        params.append(sensor_id)

    dt_start = _parse_filter_date(fecha_inicio, end_of_day=False, tz_offset_minutes=tz_offset_minutes)
    dt_end = _parse_filter_date(fecha_fin, end_of_day=True, tz_offset_minutes=tz_offset_minutes)
    if dt_start and dt_end and dt_start > dt_end:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="La fecha inicial no puede ser mayor a la final",
        )
    if dt_start:
        clauses.append("a.fecha_hora >= %s")
        params.append(dt_start)
    if dt_end:
        clauses.append("a.fecha_hora <= %s")
        params.append(dt_end)

    if search and search.strip():
        like = f"%{search.strip()}%"
        clauses.append(
            "(a.id_alerta LIKE %s OR a.mensaje LIKE %s OR u.nombre LIKE %s OR s.identificador LIKE %s OR d.nombre LIKE %s)"
        )
        params.extend([like, like, like, like, like])

    where_sql = f"WHERE {' AND '.join(clauses)}" if clauses else ""
    offset = (page - 1) * page_size

    with db_cursor() as cursor:
        cursor.execute(
            f"""
            SELECT COUNT(*) AS total_records
            FROM alertas a
            LEFT JOIN ubicaciones u ON u.ubicacion_id = a.ubicacion_id
            LEFT JOIN dispositivos d ON d.id_dispositivo = a.dispositivo_id
            LEFT JOIN sensores s ON s.id_sensor = a.sensor_id
            {where_sql}
            """,
            tuple(params),
        )
        total_records = int((cursor.fetchone() or {}).get("total_records") or 0)
        total_pages = math.ceil(total_records / page_size) if total_records > 0 else 0

        rows: List[Dict[str, Any]] = []
        if total_records > 0 and offset < total_records:
            cursor.execute(
                f"""
                {_ALERTA_SELECT}
                {where_sql}
                ORDER BY a.fecha_hora DESC, a.id_alerta DESC
                LIMIT %s OFFSET %s
                """,
                tuple(params + [page_size, offset]),
            )
            rows = cursor.fetchall()

        scope_where = f"WHERE {' AND '.join(scope_clauses)}" if scope_clauses else ""
        cursor.execute(
            f"""
            SELECT
              COUNT(*) AS total,
              SUM(CASE WHEN a.estado = 'PENDIENTE' THEN 1 ELSE 0 END) AS pendientes,
              SUM(CASE WHEN a.estado = 'ATENDIDA' THEN 1 ELSE 0 END) AS atendidas,
              SUM(CASE WHEN a.estado = 'RESUELTA' THEN 1 ELSE 0 END) AS resueltas,
              SUM(CASE WHEN a.severidad = 'CRITICA' AND a.estado <> 'RESUELTA' THEN 1 ELSE 0 END) AS criticas_activas,
              SUM(CASE WHEN a.severidad = 'CRITICA' THEN 1 ELSE 0 END) AS criticas,
              SUM(CASE WHEN a.estado IN ('PENDIENTE', 'ATENDIDA') THEN 1 ELSE 0 END) AS activas
            FROM alertas a
            LEFT JOIN ubicaciones u ON u.ubicacion_id = a.ubicacion_id
            {scope_where}
            """,
            tuple(scope_params),
        )
        agg = cursor.fetchone() or {}

    return {
        "alertas": [_serialize_alerta_row(r) for r in rows],
        "page": page,
        "page_size": page_size,
        "total": total_records,
        "total_records": total_records,
        "total_pages": total_pages,
        "resumen": {
            "total": int(agg.get("total") or 0),
            "pendientes": int(agg.get("pendientes") or 0),
            "atendidas": int(agg.get("atendidas") or 0),
            "resueltas": int(agg.get("resueltas") or 0),
            "criticas": int(agg.get("criticas") or 0),
            "criticas_activas": int(agg.get("criticas_activas") or 0),
            "activas": int(agg.get("activas") or 0),
        },
    }


def list_alertas(
    estado: Optional[str] = None,
    severidad: Optional[str] = None,
    ubicacion_id: Optional[str] = None,
    limit: int = 100,
    organizacion_id: Optional[str] = None,
    invernadero_ids: Optional[List[str]] = None,
    include_simulated: bool = True,
) -> List[Dict[str, Any]]:
    res = list_alertas_paginated(
        estado=estado,
        severidad=severidad,
        ubicacion_id=ubicacion_id,
        page=1,
        page_size=limit,
        organizacion_id=organizacion_id,
        invernadero_ids=invernadero_ids,
        include_simulated=include_simulated,
    )
    return res["alertas"]


def get_alerta_by_id(
    alerta_id: str,
    organizacion_id: Optional[str] = None,
    invernadero_ids: Optional[List[str]] = None,
    include_simulated: bool = True,
) -> Dict[str, Any]:
    with db_cursor() as cursor:
        cursor.execute(f"{_ALERTA_SELECT} WHERE a.id_alerta = %s LIMIT 1", (alerta_id,))
        row = cursor.fetchone()
    if row is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Alerta no encontrada.")
    if organizacion_id and row.get("organizacion_id") != organizacion_id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Alerta no encontrada.")
    if not include_simulated and bool(row.get("es_simulado")):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Alerta no encontrada.")
    if invernadero_ids is not None:
        gh_id = row.get("invernadero_id")
        if not gh_id or gh_id not in set(invernadero_ids):
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Sin acceso al invernadero de esta alerta.")
    return _serialize_alerta_row(row)


def get_alerta_historial(
    alerta_id: str,
    organizacion_id: Optional[str] = None,
    invernadero_ids: Optional[List[str]] = None,
    include_simulated: bool = True,
) -> List[Dict[str, Any]]:
    get_alerta_by_id(
        alerta_id,
        organizacion_id=organizacion_id,
        invernadero_ids=invernadero_ids,
        include_simulated=include_simulated,
    )
    with db_cursor() as cursor:
        cursor.execute(
            """
            SELECT id_historial, alerta_id, usuario_id, usuario_correo, usuario_nombre,
                   estado_anterior, estado_nuevo, accion_correctiva, causa_raiz,
                   observaciones, fecha_hora_utc
            FROM historial_alertas
            WHERE alerta_id = %s
            ORDER BY fecha_hora_utc ASC,
              CASE estado_nuevo WHEN 'ATENDIDA' THEN 1 WHEN 'RESUELTA' THEN 2 ELSE 3 END ASC,
              id_historial ASC
            """,
            (alerta_id,),
        )
        rows = cursor.fetchall()

    return [
        {
            "id_historial": r["id_historial"],
            "alerta_id": r["alerta_id"],
            "usuario_id": r["usuario_id"],
            "usuario_correo": r["usuario_correo"],
            "usuario_nombre": r["usuario_nombre"],
            "estado_anterior": r["estado_anterior"],
            "estado_nuevo": r["estado_nuevo"],
            "accion_correctiva": r.get("accion_correctiva"),
            "causa_raiz": r.get("causa_raiz"),
            "observaciones": r.get("observaciones"),
            "fecha_hora_utc": _format_utc_iso(r["fecha_hora_utc"]),
        }
        for r in rows
    ]


def transition_alerta_estado(
    alerta_id: str,
    estado_nuevo_raw: str,
    current_user: Dict[str, Any],
    accion_correctiva: Optional[str] = None,
    causa_raiz: Optional[str] = None,
    observaciones: Optional[str] = None,
    expected_version: Optional[int] = None,
    organizacion_id: Optional[str] = None,
) -> Dict[str, Any]:
    estado_nuevo = "ATENDIDA" if estado_nuevo_raw == "EN_ATENCION" else estado_nuevo_raw
    if estado_nuevo not in ("ATENDIDA", "RESUELTA"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Estado destino inválido. Valores permitidos: ATENDIDA, RESUELTA.",
        )

    accion_clean = (accion_correctiva or "").strip() or None
    causa_clean = (causa_raiz or "").strip() or None
    obs_clean = (observaciones or "").strip() or None
    now_utc = datetime.now(timezone.utc).replace(tzinfo=None)
    now_tag = now_utc.strftime("%Y-%m-%d %H:%M:%S UTC")

    with db_cursor() as cursor:
        cursor.execute(
            """
            SELECT id_alerta, organizacion_id, severidad, estado, fecha_atencion, fecha_resolucion,
                   accion_correctiva, causa_raiz, observaciones, version
            FROM alertas
            WHERE id_alerta = %s
            LIMIT 1
            FOR UPDATE
            """,
            (alerta_id,),
        )
        existing = cursor.fetchone()
        if existing is None or (organizacion_id and existing.get("organizacion_id") != organizacion_id):
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Alerta no encontrada.")

        estado_anterior = "ATENDIDA" if existing["estado"] == "EN_ATENCION" else existing["estado"]
        current_version = int(existing.get("version") or 1)

        if expected_version is not None and int(expected_version) != current_version:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Conflicto de concurrencia: la alerta fue modificada por otro usuario. Recarga antes de guardar.",
            )

        if estado_anterior == "RESUELTA":
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Una alerta RESUELTA no puede modificarse ni reabrirse.",
            )

        if estado_anterior == estado_nuevo:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"La alerta ya se encuentra en estado {estado_nuevo}.",
            )

        if existing["severidad"] == "CRITICA" and estado_nuevo == "RESUELTA":
            effective_action = accion_clean or (existing.get("accion_correctiva") or "").strip()
            if not effective_action:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Las alertas críticas no pueden pasar a RESUELTA sin describir la acción correctiva.",
                )

        # Conservar observaciones previas sin sobrescribirlas
        prev_obs = (existing.get("observaciones") or "").strip()
        if obs_clean:
            merged_obs = f"{prev_obs}\n[{now_tag}] {obs_clean}" if prev_obs else f"[{now_tag}] {obs_clean}"
        else:
            merged_obs = prev_obs or None

        merged_action = accion_clean or existing.get("accion_correctiva")
        merged_causa = causa_clean or existing.get("causa_raiz")
        fecha_atencion = existing.get("fecha_atencion") or now_utc
        fecha_resolucion = now_utc if estado_nuevo == "RESUELTA" else existing.get("fecha_resolucion")
        new_version = current_version + 1

        cursor.execute(
            """
            UPDATE alertas
            SET estado = %s,
                usuario_responsable_id = %s,
                usuario_responsable_correo = %s,
                fecha_atencion = %s,
                fecha_resolucion = %s,
                accion_correctiva = %s,
                causa_raiz = %s,
                observaciones = %s,
                version = %s
            WHERE id_alerta = %s
            """,
            (
                estado_nuevo,
                current_user["id_usuario"],
                current_user["correo"],
                fecha_atencion,
                fecha_resolucion,
                merged_action,
                merged_causa,
                merged_obs,
                new_version,
                alerta_id,
            ),
        )

        cursor.execute(
            """
            INSERT INTO historial_alertas (
              id_historial, alerta_id, usuario_id, usuario_correo, usuario_nombre,
              estado_anterior, estado_nuevo, accion_correctiva, causa_raiz,
              observaciones, fecha_hora_utc
            )
            VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
            """,
            (
                f"ha-{uuid.uuid4().hex[:12]}",
                alerta_id,
                current_user["id_usuario"],
                current_user["correo"],
                current_user["nombre"],
                estado_anterior,
                estado_nuevo,
                accion_clean,
                causa_clean,
                obs_clean,
                now_utc,
            ),
        )

    updated = get_alerta_by_id(alerta_id)
    alert_stream_broadcaster.broadcast_alert({**updated, "event_type": "alerta_actualizada"})
    return updated


alerts_service = AlertsService()
