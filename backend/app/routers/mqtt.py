from typing import Any, Dict, Optional
from fastapi import APIRouter, Depends, Query

from ..database import db_cursor
from ..dependencies import get_tenant_context
from ..services.mqtt_ingest import mqtt_service
from ..services.tenant_service import TenantContext

router = APIRouter(prefix="/api/mqtt", tags=["Ingestión MQTT (RF-06)"])


@router.get("/status")
def get_mqtt_status(
    ctx: TenantContext = Depends(get_tenant_context),
) -> Dict[str, Any]:
    ctx.require_admin_or_support()
    return mqtt_service.get_status()


@router.get("/enrutados")
def get_recent_routed_events(
    ctx: TenantContext = Depends(get_tenant_context),
) -> Dict[str, Any]:
    ctx.require_admin_or_support()
    items = [
        item for item in mqtt_service.get_recent_routed()
        if item.get("organizacion_id") in (None, ctx.organizacion_id) and item.get("organizacion_id") == ctx.organizacion_id
    ]
    return {"items": items, "total": len(items)}


@router.get("/rechazos")
def list_rejected_mqtt_messages(
    motivo: Optional[str] = Query(default=None),
    limit: int = Query(default=50, ge=1, le=200),
    ctx: TenantContext = Depends(get_tenant_context),
) -> Dict[str, Any]:
    ctx.require_admin_or_support()
    conditions = ["(d.organizacion_id = %s OR (%s = 1 AND d.organizacion_id IS NULL))"]
    params: list[Any] = [ctx.organizacion_id, 1 if ctx.es_demo else 0]
    if motivo and motivo.strip():
        conditions.append("r.motivo = %s")
        params.append(motivo.strip())

    where_clause = f"WHERE {' AND '.join(conditions)}"

    with db_cursor() as cursor:
        cursor.execute(
            f"""
            SELECT r.id_rechazo, r.topico, r.codigo_dispositivo, r.motivo, r.detalle, r.payload_resumido, r.fecha_hora
            FROM mqtt_mensajes_rechazados r
            LEFT JOIN dispositivos d ON d.codigo = r.codigo_dispositivo
            {where_clause}
            ORDER BY r.id_rechazo DESC
            LIMIT %s
            """,
            tuple(params + [limit]),
        )
        rows = cursor.fetchall()

    for row in rows:
        fh = row.get("fecha_hora")
        row["fecha_hora"] = fh.isoformat() if hasattr(fh, "isoformat") else str(fh)

    return {"items": rows, "total": len(rows)}


@router.post("/cache/invalidate")
def invalidate_mqtt_metadata_cache(
    ctx: TenantContext = Depends(get_tenant_context),
) -> Dict[str, Any]:
    ctx.require_admin_or_support()
    mqtt_service.invalidate_cache()
    return {"message": "Caché de metadatos MQTT invalidada."}
