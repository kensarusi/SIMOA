from contextlib import asynccontextmanager
import hashlib
import hmac
import logging
import os
from pathlib import Path
import threading
import time

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from fastapi.responses import JSONResponse

from .config import get_settings
from .database import db_cursor, run_migrations
from .routers import (
    alertas,
    auth,
    cambios,
    configuraciones,
    dispositivos,
    ia,
    mantenimientos,
    mediciones,
    mqtt,
    organizacion,
    plataforma,
    protected_simoa,
    reportes,
    sensores,
    simulator,
    ubicaciones,
)
from .services.alerts_service import alerts_service
from .services.device_connectivity import connectivity_monitor
from .services.mqtt_ingest import mqtt_service
from .services.virtual_simulator import virtual_simulator_service

_logger = logging.getLogger("simoa.main")


def _auto_start_virtual_simulation(stop_event: threading.Event) -> None:
    # Emit readings often enough to keep the live cards fresh in every demo zone.
    interval = 20
    while not stop_event.is_set():
        try:
            res = virtual_simulator_service.control(
                action="start",
                scope="ALL",
                intervalo_segundos=interval,
                escenario="NORMAL",
                semilla=2026,
            )
            if res.get("status") == "RUNNING":
                _logger.info(
                    "Simulación virtual de demo activa (%ss); sincronización Node-RED=%s.",
                    interval,
                    res.get("nodered_synced"),
                )
                break
            _logger.warning("Simulación demo no inició; se reintentará en 5 segundos.")
        except Exception as exc:
            _logger.warning("Esperando disponibilidad de base para iniciar la simulación demo (%s).", type(exc).__name__)
        if stop_event.wait(5.0):
            return

    while not stop_event.is_set():
        try:
            batch = virtual_simulator_service.generate_tick(batch=True)
            for reading in batch.get("readings", []):
                mqtt_service.ingest_simulated_payload(reading)
        except Exception:
            _logger.exception("Error generando lecturas virtuales de demo.")
        if stop_event.wait(interval):
            return


@asynccontextmanager
async def lifespan(_app: FastAPI):
    settings = get_settings()
    if os.getenv("SIMOA_RUN_MIGRATIONS_ON_STARTUP", "true").lower() == "false":
        # The production schema has already been verified. Check it without applying DDL.
        with db_cursor() as cursor:
            cursor.execute("SELECT 1 FROM organizaciones LIMIT 0")
        _logger.info("Esquema verificado en modo de arranque sin migraciones.")
    else:
        run_migrations()

    if settings.db_engine in {"postgres", "postgresql"} and settings.database_schema == "simoa_demo":
        from .seed_demo_data import seed_demo_scenario

        seed_demo_scenario(days=30)

    auto_stop = threading.Event()
    try:
        connectivity_monitor.start()
        alerts_service.start()
        mqtt_service.start(wait_connect_seconds=0.0)
        if settings.database_schema == "simoa_demo":
            _logger.info("Iniciando alimentación virtual automática para la demo SIMOA.")
            threading.Thread(
                target=_auto_start_virtual_simulation,
                args=(auto_stop,),
                daemon=True,
                name="simoa-auto-sim",
            ).start()
        yield
    finally:
        auto_stop.set()
        mqtt_service.stop()
        alerts_service.stop()
        connectivity_monitor.stop()


def create_app() -> FastAPI:
    settings = get_settings()
    app = FastAPI(
        title="SIMOA API · Monitoreo ambiental",
        version="1.0.0",
        description="API de autenticación, inventario IoT, telemetría, alertas y reportes. "
        "Las operaciones privadas aceptan el JWT de inicio de sesión.",
        lifespan=lifespan,
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=[settings.frontend_origin, "http://localhost:3000", "http://localhost:3005"],
        allow_origin_regex=r"^http://(localhost|127\.0\.0\.1|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+)(:\d+)?$",
        allow_credentials=True,
        allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
        allow_headers=["Authorization", "Content-Type", "X-CSRF-Token"],
    )

    app.include_router(auth.router)
    if settings.platform_enabled:
        app.include_router(plataforma.router)
    app.include_router(organizacion.router)
    app.include_router(cambios.router)
    app.include_router(ubicaciones.router)
    app.include_router(dispositivos.router)
    app.include_router(sensores.router)
    app.include_router(mantenimientos.router)
    app.include_router(configuraciones.router)
    app.include_router(mediciones.router)
    app.include_router(ia.router)
    app.include_router(alertas.router)
    app.include_router(reportes.router)
    app.include_router(mqtt.router)
    app.include_router(simulator.router)
    app.include_router(protected_simoa.router)

    @app.get(
        "/api/health",
        tags=["Diagnóstico del Sistema"],
        summary="Verificación de estado de salud del backend",
        description="Comprueba que el servicio FastAPI esté activo y respondiendo solicitudes.",
    )
    def health_check():
        return {"status": "ok", "service": "simoa-auth-backend"}

    @app.get("/", include_in_schema=False)
    def root_health_check():
        return {"status": "ok", "service": "simoa-auth-backend"}

    @app.middleware("http")
    async def require_private_proxy_key(request: Request, call_next):
        if settings.proxy_key_sha256 and request.url.path.startswith("/api/"):
            supplied = request.headers.get("x-simoa-proxy-key", "")
            supplied_hash = hashlib.sha256(supplied.encode("utf-8")).hexdigest()
            if not hmac.compare_digest(supplied_hash, settings.proxy_key_sha256):
                return JSONResponse({"detail": "Acceso de proxy no autorizado"}, status_code=403)
        return await call_next(request)

    @app.middleware("http")
    async def prevent_api_cache(request: Request, call_next):
        response = await call_next(request)
        if request.url.path.startswith("/api/"):
            response.headers["Cache-Control"] = "no-store"
        return response

    frontend_dir = Path(os.getenv("SIMOA_FRONTEND_DIR") or Path(__file__).resolve().parents[2] / "dist")
    if (frontend_dir / "index.html").is_file():
        app.mount("/", StaticFiles(directory=frontend_dir, html=True), name="frontend")

    return app


app = create_app()
