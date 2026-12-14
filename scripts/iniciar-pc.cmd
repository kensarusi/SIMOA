@echo off
setlocal
cd /d "%~dp0.."
docker info >nul 2>&1
if errorlevel 1 (
    echo Abre Docker Desktop y espera a que el motor este listo.
    exit /b 1
)
if not exist ".env.pc" (
    docker run --rm -i python:3.11-slim python - < scripts\crear_env_pc.py > ".env.pc.tmp"
    if errorlevel 1 exit /b 1
    ren ".env.pc.tmp" ".env.pc" || exit /b 1
)
set "compose=docker compose -p simoa-pc --env-file .env.pc"
%compose% config --quiet || exit /b 1
docker volume create simoa-pc-mysql >nul || exit /b 1
%compose% build || exit /b 1
%compose% up -d --wait db mosquitto || exit /b 1
%compose% run --rm --no-deps -T backend python /workspace/scripts/preparar_pc.py || exit /b 1
%compose% up -d --wait --wait-timeout 240 || exit /b 1
echo SIMOA listo en http://localhost:3000
echo Correo y clave de acceso en .env.pc: ADMIN_INIT_EMAIL y ADMIN_INIT_PASSWORD.
start "" "http://localhost:3000"
