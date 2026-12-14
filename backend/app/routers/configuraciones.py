from typing import Any, Dict, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field

from ..database import db_cursor
from ..dependencies import get_tenant_context, require_permission
from ..services.tenant_service import TenantContext
from ..services.thresholds_service import (
    get_effective_sensor_thresholds,
    get_sensor_threshold_history,
    list_all_threshold_configs,
    upsert_sensor_thresholds,
)

router = APIRouter(prefix="/api/configuraciones", tags=["configuraciones-rf12"])


class ThresholdUpsertBody(BaseModel):
    sensor_id: Optional[str] = Field(default=None, min_length=1, max_length=64)
    temp_min: Optional[Any] = None
    temp_max: Optional[Any] = None
    temp_critico_min: Optional[Any] = None
    temp_critico_max: Optional[Any] = None
    hum_min: Optional[Any] = None
    hum_max: Optional[Any] = None
    hum_critico_min: Optional[Any] = None
    hum_critico_max: Optional[Any] = None
    presion_min: Optional[Any] = None
    presion_max: Optional[Any] = None
    expected_version: Optional[int] = None
    motivo: Optional[str] = Field(default=None, max_length=255)


class ThresholdPostBody(ThresholdUpsertBody):
    sensor_id: str = Field(..., min_length=1, max_length=64)


def _assert_sensor_access(sensor_id: str, ctx: TenantContext, require_manage: bool = False) -> None:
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
            (sensor_id, ctx.organizacion_id),
        )
        row = cursor.fetchone()
    if row is None or (not ctx.include_simulated and bool(row.get("es_virtual"))):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Sensor no encontrado.")
    if require_manage:
        ctx.require_permission("puede_configurar_condiciones", row.get("invernadero_id"))
    elif not ctx.can_access_invernadero(row.get("invernadero_id")):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Sin acceso al invernadero de este sensor.")


@router.get("")
def list_configuraciones(
    ctx: TenantContext = Depends(get_tenant_context),
) -> Dict[str, Any]:
    items = list_all_threshold_configs(
        organizacion_id=ctx.organizacion_id,
        invernadero_ids=ctx.allowed_greenhouse_list(),
        include_simulated=ctx.include_simulated,
    )
    return {"configuraciones": items, "total": len(items)}


@router.get("/{sensor_id}")
def get_configuracion_sensor(
    sensor_id: str,
    ctx: TenantContext = Depends(get_tenant_context),
) -> Dict[str, Any]:
    _assert_sensor_access(sensor_id, ctx, require_manage=False)
    return get_effective_sensor_thresholds(sensor_id)


@router.get("/{sensor_id}/efectiva")
def get_configuracion_efectiva_sensor(
    sensor_id: str,
    ctx: TenantContext = Depends(get_tenant_context),
) -> Dict[str, Any]:
    _assert_sensor_access(sensor_id, ctx, require_manage=False)
    return get_effective_sensor_thresholds(sensor_id)


@router.get("/{sensor_id}/historial")
def get_historial_umbrales_sensor(
    sensor_id: str,
    limit: int = Query(default=50, ge=1, le=200),
    ctx: TenantContext = Depends(get_tenant_context),
) -> Dict[str, Any]:
    _assert_sensor_access(sensor_id, ctx, require_manage=False)
    items = get_sensor_threshold_history(sensor_id, limit=limit)
    return {"sensor_id": sensor_id, "historial": items, "total": len(items)}


@router.post("")
def create_or_save_configuracion(
    payload: ThresholdPostBody,
    ctx: TenantContext = Depends(require_permission("puede_configurar_condiciones")),
) -> Dict[str, Any]:
    _assert_sensor_access(payload.sensor_id, ctx, require_manage=True)
    return upsert_sensor_thresholds(
        payload.sensor_id,
        payload.model_dump(),
        ctx.correo,
    )


@router.put("/{sensor_id}")
def update_configuracion_sensor(
    sensor_id: str,
    payload: ThresholdUpsertBody,
    ctx: TenantContext = Depends(require_permission("puede_configurar_condiciones")),
) -> Dict[str, Any]:
    _assert_sensor_access(sensor_id, ctx, require_manage=True)
    return upsert_sensor_thresholds(
        sensor_id,
        payload.model_dump(),
        ctx.correo,
    )
