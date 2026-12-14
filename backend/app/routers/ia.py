from datetime import datetime, timezone
import json
import logging
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field

from app.database import db_cursor
from app.dependencies import get_tenant_context
from app.services.anomaly_detector import anomaly_service
from app.services.tenant_service import TenantContext

logger = logging.getLogger("simoa.router.ia")

router = APIRouter(prefix="/api/ia", tags=["Inteligencia Artificial (RF-18)"])


class EvaluateManualRequest(BaseModel):
    sensor_id: str = Field(..., min_length=1, max_length=64)
    temperatura: Optional[float] = Field(None, ge=-50.0, le=100.0)
    humedad: Optional[float] = Field(None, ge=0.0, le=100.0)


@router.get("/diagnostico")
def get_diagnostico_ia(
    sensor_id: Optional[str] = Query(None, max_length=64),
    ubicacion_id: Optional[str] = Query(None, max_length=64),
    ctx: TenantContext = Depends(get_tenant_context),
) -> Dict[str, Any]:
    """RF-18: Obtiene el diagnóstico de IA más reciente para un sensor o ubicación."""
    with db_cursor() as cursor:
        target_sensor_id = sensor_id
        sim_filter = "" if ctx.include_simulated else " AND d.es_virtual = 0"
        allowed_gh = ctx.allowed_greenhouse_list()

        if target_sensor_id:
            cursor.execute(
                """
                SELECT s.id_sensor, d.organizacion_id, d.es_virtual, u.invernadero_id
                FROM sensores s
                INNER JOIN dispositivos d ON d.id_dispositivo = s.dispositivo_id
                LEFT JOIN ubicaciones u ON u.ubicacion_id = d.ubicacion_id
                WHERE s.id_sensor = %s AND d.organizacion_id = %s
                LIMIT 1
                """,
                (target_sensor_id, ctx.organizacion_id),
            )
            s_check = cursor.fetchone()
            if s_check is None or (not ctx.include_simulated and bool(s_check.get("es_virtual"))):
                raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Sensor no encontrado.")
            if not ctx.can_access_invernadero(s_check.get("invernadero_id")):
                raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Sin acceso al invernadero de este sensor.")

        if not target_sensor_id and ubicacion_id:
            cursor.execute(
                "SELECT ubicacion_id, invernadero_id FROM ubicaciones WHERE ubicacion_id = %s AND organizacion_id = %s LIMIT 1",
                (ubicacion_id, ctx.organizacion_id),
            )
            ub_check = cursor.fetchone()
            if ub_check is None:
                raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Ubicación no encontrada.")
            if not ctx.can_access_invernadero(ub_check.get("invernadero_id")):
                raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Sin acceso al invernadero de esta ubicación.")
            cursor.execute(
                f"""
                SELECT s.id_sensor
                FROM sensores s
                INNER JOIN dispositivos d ON d.id_dispositivo = s.dispositivo_id
                WHERE d.ubicacion_id = %s AND d.organizacion_id = %s AND s.estado = 'ACTIVO'{sim_filter}
                LIMIT 1
                """,
                (ubicacion_id, ctx.organizacion_id),
            )
            s_row = cursor.fetchone()
            if s_row:
                target_sensor_id = s_row["id_sensor"]

        if not target_sensor_id:
            gh_clause = ""
            params: List[Any] = [ctx.organizacion_id]
            if allowed_gh is not None:
                if not allowed_gh:
                    raise HTTPException(
                        status_code=status.HTTP_404_NOT_FOUND,
                        detail="No se encontró ningún sensor activo disponible para diagnóstico.",
                    )
                placeholders = ", ".join(["%s"] * len(allowed_gh))
                gh_clause = f" AND u.invernadero_id IN ({placeholders})"
                params.extend(allowed_gh)
            cursor.execute(
                f"""
                SELECT s.id_sensor
                FROM sensores s
                INNER JOIN dispositivos d ON d.id_dispositivo = s.dispositivo_id
                LEFT JOIN ubicaciones u ON u.ubicacion_id = d.ubicacion_id
                WHERE d.organizacion_id = %s AND s.estado = 'ACTIVO'{sim_filter}{gh_clause}
                LIMIT 1
                """,
                tuple(params),
            )
            s_row = cursor.fetchone()
            if s_row:
                target_sensor_id = s_row["id_sensor"]

        if not target_sensor_id:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="No se encontró ningún sensor activo disponible para diagnóstico.",
            )

        eval_sim = "" if ctx.include_simulated else " AND e.es_simulado = 0"
        cursor.execute(
            f"""
            SELECT
              e.id_evaluacion, e.medicion_id, e.sensor_id, e.dispositivo_id, e.ubicacion_id,
              e.temperatura, e.humedad, e.es_anomalia, e.score_ia,
              e.z_score_temp, e.z_score_hum, e.metodo, e.modelo_version,
              e.tipo_anomalia, e.explicacion, e.posibles_causas, e.recomendaciones,
              e.tiempo_inferencia_ms, e.fecha_hora,
              u.nombre AS ubicacion_nombre,
              s.identificador AS sensor_identificador,
              COALESCE(NULLIF(s.nombre, ''), s.identificador) AS sensor_nombre
            FROM evaluaciones_ia e
            LEFT JOIN ubicaciones u ON u.ubicacion_id = e.ubicacion_id
            LEFT JOIN sensores s ON s.id_sensor = e.sensor_id
            WHERE e.sensor_id = %s AND e.organizacion_id = %s{eval_sim}
            ORDER BY e.fecha_hora DESC, e.id_evaluacion DESC
            LIMIT 1
            """,
            (target_sensor_id, ctx.organizacion_id),
        )
        eval_row = cursor.fetchone()

        if eval_row:
            posibles_causas = []
            if eval_row.get("posibles_causas"):
                try:
                    posibles_causas = json.loads(eval_row["posibles_causas"])
                except Exception:
                    posibles_causas = [eval_row["posibles_causas"]]

            recomendaciones = []
            if eval_row.get("recomendaciones"):
                try:
                    recomendaciones = json.loads(eval_row["recomendaciones"])
                except Exception:
                    recomendaciones = [eval_row["recomendaciones"]]

            fh = eval_row["fecha_hora"]
            fecha_iso = (
                fh.replace(tzinfo=timezone.utc).isoformat().replace("+00:00", "Z")
                if hasattr(fh, "isoformat")
                else str(fh)
            )

            return {
                "sensor_id": eval_row["sensor_id"],
                "sensor_identificador": eval_row.get("sensor_identificador") or eval_row["sensor_id"],
                "sensor_nombre": eval_row.get("sensor_nombre") or eval_row.get("sensor_identificador") or eval_row["sensor_id"],
                "ubicacion_id": eval_row.get("ubicacion_id"),
                "ubicacion_nombre": eval_row.get("ubicacion_nombre") or "Recinto Monitoreado",
                "dispositivo_id": eval_row.get("dispositivo_id"),
                "temperatura": float(eval_row["temperatura"]) if eval_row.get("temperatura") is not None else None,
                "humedad": float(eval_row["humedad"]) if eval_row.get("humedad") is not None else None,
                "es_anomalia": bool(eval_row["es_anomalia"]),
                "score_ia": float(eval_row["score_ia"]) if eval_row.get("score_ia") is not None else None,
                "z_score_temp": float(eval_row["z_score_temp"]) if eval_row.get("z_score_temp") is not None else None,
                "z_score_hum": float(eval_row["z_score_hum"]) if eval_row.get("z_score_hum") is not None else None,
                "metodo": eval_row["metodo"],
                "modelo_version": eval_row["modelo_version"],
                "tipo_anomalia": eval_row["tipo_anomalia"],
                "explicacion": eval_row["explicacion"],
                "posibles_causas": posibles_causas,
                "recomendaciones": recomendaciones,
                "tiempo_inferencia_ms": float(eval_row["tiempo_inferencia_ms"]),
                "fecha_hora": fecha_iso,
            }

        # 3. Si no hay evaluación persistida todavía, evaluar la última medición del sensor
        med_sim = "" if ctx.include_simulated else " AND m.es_simulado = 0"
        cursor.execute(
            f"""
            SELECT m.id_medicion, m.organizacion_id, m.sensor_id, m.dispositivo_id, m.ubicacion_id,
                   m.temperatura, m.humedad, m.es_simulado, m.fecha_hora,
                   u.nombre AS ubicacion_nombre, s.identificador AS sensor_identificador
            FROM mediciones m
            LEFT JOIN ubicaciones u ON u.ubicacion_id = m.ubicacion_id
            LEFT JOIN sensores s ON s.id_sensor = m.sensor_id
            WHERE m.sensor_id = %s AND m.organizacion_id = %s{med_sim}
            ORDER BY m.fecha_hora DESC, m.id_medicion DESC
            LIMIT 1
            """,
            (target_sensor_id, ctx.organizacion_id),
        )
        last_med = cursor.fetchone()

        if not last_med:
            # Sensor sin mediciones todavía
            return {
                "sensor_id": target_sensor_id,
                "sensor_identificador": target_sensor_id,
                "ubicacion_id": ubicacion_id,
                "ubicacion_nombre": "Sin ubicación",
                "dispositivo_id": None,
                "temperatura": None,
                "humedad": None,
                "es_anomalia": False,
                "score_ia": None,
                "z_score_temp": None,
                "z_score_hum": None,
                "metodo": "DATOS_INSUFICIENTES",
                "modelo_version": anomaly_service.MODEL_VERSION,
                "tipo_anomalia": "NO_EVALUADO",
                "explicacion": "No hay mediciones registradas para este sensor todavía.",
                "posibles_causas": ["Sensor recién instalado sin telemetría activa."],
                "recomendaciones": ["Esperar el envío de lecturas periódicas del nodo IoT."],
                "tiempo_inferencia_ms": 0.0,
                "fecha_hora": datetime.now(timezone.utc).isoformat().replace("+00:00", "Z"),
            }

        eval_res = anomaly_service.evaluate_measurement(
            sensor_id=target_sensor_id,
            target_medicion=last_med,
        )

        anomaly_service.record_evaluation(
            medicion_id=last_med["id_medicion"],
            sensor_id=target_sensor_id,
            target_medicion=last_med,
            eval_result=eval_res,
            cursor=cursor,
        )

        fh = last_med["fecha_hora"]
        fecha_iso = (
            fh.replace(tzinfo=timezone.utc).isoformat().replace("+00:00", "Z")
            if hasattr(fh, "isoformat")
            else str(fh)
        )

        return {
            "sensor_id": target_sensor_id,
            "sensor_identificador": last_med.get("sensor_identificador") or target_sensor_id,
            "ubicacion_id": last_med.get("ubicacion_id"),
            "ubicacion_nombre": last_med.get("ubicacion_nombre") or "Recinto Monitoreado",
            "dispositivo_id": last_med.get("dispositivo_id"),
            "temperatura": float(last_med["temperatura"]) if last_med.get("temperatura") is not None else None,
            "humedad": float(last_med["humedad"]) if last_med.get("humedad") is not None else None,
            "es_anomalia": bool(eval_res.is_anomaly),
            "score_ia": eval_res.score,
            "z_score_temp": eval_res.z_score_temp,
            "z_score_hum": eval_res.z_score_hum,
            "metodo": eval_res.method,
            "modelo_version": eval_res.model_version,
            "tipo_anomalia": eval_res.pattern_type,
            "explicacion": eval_res.explanation,
            "posibles_causas": eval_res.possible_causes,
            "recomendaciones": eval_res.recommendations,
            "tiempo_inferencia_ms": eval_res.inference_time_ms,
            "fecha_hora": fecha_iso,
        }


@router.post("/evaluar")
def evaluar_medicion_manual(
    req: EvaluateManualRequest,
    ctx: TenantContext = Depends(get_tenant_context),
) -> Dict[str, Any]:
    """RF-18: Evaluación analítica en tiempo real de una lectura puntual (Inferencia < 200 ms)."""
    with db_cursor() as cursor:
        cursor.execute(
            """
            SELECT s.id_sensor, d.organizacion_id, d.es_virtual, u.invernadero_id
            FROM sensores s
            INNER JOIN dispositivos d ON d.id_dispositivo = s.dispositivo_id
            LEFT JOIN ubicaciones u ON u.ubicacion_id = d.ubicacion_id
            WHERE s.id_sensor = %s AND d.organizacion_id = %s
            LIMIT 1
            """,
            (req.sensor_id, ctx.organizacion_id),
        )
        s_row = cursor.fetchone()
    if s_row is None or (not ctx.include_simulated and bool(s_row.get("es_virtual"))):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Sensor no encontrado.")
    if not ctx.can_access_invernadero(s_row.get("invernadero_id")):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Sin acceso al invernadero de este sensor.")

    target = {
        "temperatura": req.temperatura,
        "humedad": req.humedad,
        "fecha_hora": datetime.now(timezone.utc),
    }
    res = anomaly_service.evaluate_measurement(
        sensor_id=req.sensor_id,
        target_medicion=target,
    )
    return {
        "sensor_id": req.sensor_id,
        "temperatura": req.temperatura,
        "humedad": req.humedad,
        "es_anomalia": res.is_anomaly,
        "score_ia": res.score,
        "z_score_temp": res.z_score_temp,
        "z_score_hum": res.z_score_hum,
        "metodo": res.method,
        "modelo_version": res.model_version,
        "tipo_anomalia": res.pattern_type,
        "explicacion": res.explanation,
        "posibles_causas": res.possible_causes,
        "recomendaciones": res.recommendations,
        "tiempo_inferencia_ms": res.inference_time_ms,
        "muestras_entrenamiento": res.training_sample_count,
    }


@router.post("/reentrenar")
def reentrenar_modelo(
    sensor_id: Optional[str] = Query(None, max_length=64),
    ctx: TenantContext = Depends(get_tenant_context),
) -> Dict[str, Any]:
    """RF-18: Reentrenamiento controlado del modelo Isolation Forest."""
    ctx.require_admin_or_support()
    if sensor_id:
        with db_cursor() as cursor:
            cursor.execute(
                """
                SELECT s.id_sensor
                FROM sensores s
                INNER JOIN dispositivos d ON d.id_dispositivo = s.dispositivo_id
                WHERE s.id_sensor = %s AND d.organizacion_id = %s
                LIMIT 1
                """,
                (sensor_id, ctx.organizacion_id),
            )
            if cursor.fetchone() is None:
                raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Sensor no encontrado.")
    anomaly_service.clear_cache()
    return {
        "status": "ok",
        "mensaje": f"Caché de modelos reiniciada con éxito para reentrenamiento ({sensor_id or 'todos los sensores'}).",
        "modelo_version": anomaly_service.MODEL_VERSION,
    }


@router.get("/metricas")
def get_metricas_ia(
    ctx: TenantContext = Depends(get_tenant_context),
) -> Dict[str, Any]:
    """RF-18: Métricas de desempeño y cumplimiento de latencia (< 200 ms)."""
    ctx.require_admin_or_support()
    sim_filter = "" if ctx.include_simulated else " AND es_simulado = 0"
    with db_cursor() as cursor:
        cursor.execute(
            f"""
            SELECT
              COUNT(*) AS total_evaluaciones,
              SUM(CASE WHEN es_anomalia = 1 THEN 1 ELSE 0 END) AS total_anomalias,
              AVG(tiempo_inferencia_ms) AS avg_inferencia_ms,
              MAX(tiempo_inferencia_ms) AS max_inferencia_ms
            FROM evaluaciones_ia
            WHERE organizacion_id = %s{sim_filter}
            """,
            (ctx.organizacion_id,),
        )
        stats = cursor.fetchone() or {}

    return {
        "meta_latencia_ms": 200.0,
        "total_evaluaciones": int(stats.get("total_evaluaciones") or 0),
        "total_anomalias": int(stats.get("total_anomalias") or 0),
        "avg_inferencia_ms": round(float(stats.get("avg_inferencia_ms") or 0.0), 2),
        "max_inferencia_ms": round(float(stats.get("max_inferencia_ms") or 0.0), 2),
        "modelo_version": anomaly_service.MODEL_VERSION,
        "algoritmo": "Isolation Forest (scikit-learn) + Z-Score (3.0σ)",
    }
