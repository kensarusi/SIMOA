from typing import Any, Dict, Literal, Optional

from fastapi import APIRouter, Depends, HTTPException, Request, status
from pydantic import BaseModel, Field

from ..dependencies import get_tenant_context
from ..services.tenant_service import TenantContext
from ..services.virtual_simulator import (
    DEMO_ORGANIZATION_ID,
    SimulationStorageError,
    virtual_simulator_service,
)

router = APIRouter(prefix="/api/simulador", tags=["Simulador IoT y Metadatos"])


class SimulatorControlRequest(BaseModel):
    action: Literal["start", "pause", "stop", "reset", "configure"]
    scope: Optional[Literal["ALL", "ZONE", "DEVICE", "SENSOR"]] = None
    ubicacion_id: Optional[str] = None
    dispositivo_id: Optional[str] = None
    sensor_id: Optional[str] = None
    intervalo_segundos: Optional[int] = Field(default=None, ge=2, le=300)
    escenario: Optional[str] = None
    semilla: Optional[int] = None


@router.get(
    "/metadatos",
    summary="Catálogo oficial de metadatos técnicos de sensores y ESP32",
)
def get_hardware_metadata(
    _ctx: TenantContext = Depends(get_tenant_context),
):
    return {"items": virtual_simulator_service.get_hardware_metadata()}


@router.get(
    "/estado",
    summary="Estado del simulador de sensores virtuales y escenarios disponibles",
)
def get_simulator_status(
    ctx: TenantContext = Depends(get_tenant_context),
):
    if not ctx.es_demo or ctx.organizacion_id != DEMO_ORGANIZATION_ID:
        return {"enabled": False, "status": "unavailable", "message": "El simulador virtual solo está habilitado en organizaciones de demostración."}
    return virtual_simulator_service.get_status()


@router.post(
    "/control",
    summary="Iniciar, pausar, detener o configurar los simuladores virtuales (Administrador de demo)",
)
def control_simulator(
    payload: SimulatorControlRequest,
    ctx: TenantContext = Depends(get_tenant_context),
):
    ctx.require_admin_or_support()
    if not ctx.es_demo or ctx.organizacion_id != DEMO_ORGANIZATION_ID:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="El simulador virtual solo está disponible en organizaciones de demostración.",
        )
    try:
        return virtual_simulator_service.control(
            action=payload.action,
            scope=payload.scope,
            ubicacion_id=payload.ubicacion_id,
            dispositivo_id=payload.dispositivo_id,
            sensor_id=payload.sensor_id,
            intervalo_segundos=payload.intervalo_segundos,
            escenario=payload.escenario,
            semilla=payload.semilla,
        )
    except SimulationStorageError as exc:
        raise HTTPException(status_code=status.HTTP_507_INSUFFICIENT_STORAGE, detail=str(exc)) from exc


def _authorize_nodered_request(request: Request) -> None:
    import os
    expected_token = os.getenv("SIMOA_SIMULATOR_TOKEN", "").strip()
    provided_token = (request.headers.get("X-Simulator-Token") or "").strip()
    if expected_token and provided_token == expected_token:
        return
    client_host = request.client.host if request.client else ""
    if client_host not in ("127.0.0.1", "::1", "::ffff:127.0.0.1", "localhost", "testclient"):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=f"Acceso restringido al entorno local o token de simulador válido ({client_host}).",
        )


@router.get(
    "/tick-payload",
    summary="Endpoint local/autenticado para obtener la siguiente lectura virtual",
)
def get_nodered_tick_payload(request: Request):
    _authorize_nodered_request(request)
    return virtual_simulator_service.generate_tick(batch=False)


@router.get(
    "/tick-batch",
    summary="Endpoint local/autenticado para obtener lecturas simultáneas según alcance (ALL/ZONE/DEVICE/SENSOR)",
)
def get_nodered_tick_batch(request: Request):
    _authorize_nodered_request(request)
    return virtual_simulator_service.generate_tick(batch=True)
