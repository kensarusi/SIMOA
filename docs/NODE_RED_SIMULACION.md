# Integración Node-RED + Mosquitto MQTT para SIMOA (Invernaderos)

## Alcance y Limitación Documentada

- Este flujo implementa una **simulación controlada** de nodos ambientales de invernadero (`ESP32` + `DHT22` / `BME280`) para validar el pipeline completo `Node-RED -> Mosquitto (1883) -> FastAPI (RF-06/RF-07/RF-13/RF-18) -> MariaDB -> React UI`.
- **Limitación:** No se utilizaron sensores físicos ni microcontroladores ESP32 conectados físicamente durante esta etapa; todas las lecturas generadas por este flujo se identifican explícitamente con `"simulado": true` y `"origen": "simulacion_nodered"`.
- El flujo inicia **detenido por defecto** (`sim_activo = false`) para no generar datos ficticios automáticamente en la base principal `simoa`.

## Archivo Exportado

- Flujo importable: [flows_simoa_invernaderos.json](file:///c:/Users/Aprendiz/SISTEMA-IOT-DE-MONITOREO-AMBIENTAL/node-red/flows_simoa_invernaderos.json)

## Cómo Ejecutar e Importar

1. Asegurar que **MariaDB (3306)**, **Mosquitto (1883)** y **FastAPI (8000)** estén activos.
2. Iniciar Node-RED apuntando al flujo del proyecto:
   ```bat
   npx --yes node-red -p 1880 -u node-red\.data node-red\flows_simoa_invernaderos.json
   ```
3. Abrir el editor en `http://127.0.0.1:1880`.
4. Registrar previamente el dispositivo y su sensor en SIMOA (por ejemplo código `ESP32-INV-01`).
5. Para **iniciar o detener** la simulación:
   - Desde la interfaz de Node-RED: pulsar **Iniciar Simulación** / **Detener Simulación**.
   - Por HTTP:
     - Iniciar: `POST http://127.0.0.1:1880/simoa/simulacion/iniciar` con `{"codigo":"ESP32-INV-01"}`
     - Detener: `POST http://127.0.0.1:1880/simoa/simulacion/detener`
6. Pruebas disponibles en el flujo:
   - **Ciclo Telemetría (5s):** publica temperatura (`22–27 °C`) y humedad (`58–72 %RH`) con `QoS 1`.
   - **Simular Alerta Térmica (39.5°C):** publica lectura fuera de umbral para validar `RF-13`.
   - **Simular Mensaje Inválido (DLQ):** publica JSON truncado para validar el rechazo y registro en `mqtt_mensajes_rechazados`.
