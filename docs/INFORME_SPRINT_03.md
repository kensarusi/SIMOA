# Informe de Cierre del Tercer Sprint — SIMOA (Invernaderos)

## 1. Objetivo del Sprint

Entregar una aplicación web IoT integrada, validada y demostrable para el monitoreo ambiental exclusivo de **invernaderos**, articulando el frontend en **React + TypeScript**, el backend en **FastAPI**, la base de datos local **MariaDB 10.4.32**, el broker **Eclipse Mosquitto (MQTT)**, la orquestación de simulación en **Node-RED** y el motor de detección de anomalías (**Isolation Forest + Z-Score**).

---

## 2. Actividades Realizadas

1. **Estabilización y aislamiento de entorno:**
   - Dependencias Python (`numpy`, `scikit-learn`, `paho-mqtt`, `fastapi`, `pymysql`, etc.) verificadas en `backend/.venv`.
   - Aislamiento obligatorio de `pytest` sobre `simoa_test` mediante [conftest.py](file:///c:/Users/Aprendiz/SISTEMA-IOT-DE-MONITOREO-AMBIENTAL/backend/tests/conftest.py).
2. **Enfoque exclusivo a Invernaderos:**
   - Actualización integral de [SRS_SIMOA.md](file:///c:/Users/Aprendiz/SISTEMA-IOT-DE-MONITOREO-AMBIENTAL/docs/SRS_SIMOA.md) (17 RF conservados, 3 adaptados: `RF-03`, `RF-12`, `RF-18`, 0 eliminados).
   - Depuración controlada de `simoa` ([017_depuracion_invernaderos_rf03.sql](file:///c:/Users/Aprendiz/SISTEMA-IOT-DE-MONITOREO-AMBIENTAL/backend/migrations/manual/017_depuracion_invernaderos_rf03.sql), [018_normalizar_ids_zonas_invernadero.sql](file:///c:/Users/Aprendiz/SISTEMA-IOT-DE-MONITOREO-AMBIENTAL/backend/migrations/018_normalizar_ids_zonas_invernadero.sql), [019_limpieza_datos_prueba.sql](file:///c:/Users/Aprendiz/SISTEMA-IOT-DE-MONITOREO-AMBIENTAL/backend/migrations/manual/019_limpieza_datos_prueba.sql)), conservando exactamente las **4 zonas operativas** y las **5 cuentas legítimas**.
3. **Módulo de Gestión de Usuarios (RF-01) y RBAC definitivo:**
   - Implementación completa de [UserManagementView.tsx](file:///c:/Users/Aprendiz/SISTEMA-IOT-DE-MONITOREO-AMBIENTAL/src/components/users/UserManagementView.tsx) con endpoints CRUD en [auth.py](file:///c:/Users/Aprendiz/SISTEMA-IOT-DE-MONITOREO-AMBIENTAL/backend/app/routers/auth.py) y protección del último administrador activo.
   - Matriz RBAC definitiva para `Administrador`, `Operador`, `Técnico` y `Supervisor`.
4. **Integración RF-06 (MQTT + DLQ) y Node-RED:**
   - Implementación de [mqttService.ts](file:///c:/Users/Aprendiz/SISTEMA-IOT-DE-MONITOREO-AMBIENTAL/src/services/mqttService.ts) y [MqttMonitorPanel.tsx](file:///c:/Users/Aprendiz/SISTEMA-IOT-DE-MONITOREO-AMBIENTAL/src/components/devices/MqttMonitorPanel.tsx) conectados a MariaDB/Mosquitto.
   - Instalación local de **Node-RED** (`127.0.0.1:1880`) y flujo exportado en [flows_simoa_invernaderos.json](file:///c:/Users/Aprendiz/SISTEMA-IOT-DE-MONITOREO-AMBIENTAL/node-red/flows_simoa_invernaderos.json).
5. **Despliegue local, red local (LAN) y Docker Compose:**
   - Acceso multi-dispositivo en red local mediante rutas relativas `/api` y CORS habilitado para subredes privadas.
   - Restricción de puertos sensibles (`MariaDB 3306`, `Mosquitto 1883`, `Node-RED 1880`) a `127.0.0.1`.

---

## 3. Interfaces Construidas e Integración Frontend–API

- **Portada e Inicio de Sesión:** Identidad visual verde de invernaderos, login con JWT en cookie HttpOnly + protección CSRF.
- **Monitoreo en Vivo:** Indicadores de temperatura (`°C`) y humedad (`%RH`), selector de zonas sin recorte, estado diferenciado de telemetría y lecturas recientes desde MariaDB.
- **Dispositivos y Monitor MQTT/DLQ:** Inventario, ficha técnica consolidada, conectividad en tiempo real (`ONLINE` / `ADVERTENCIA` / `OFFLINE`), RSSI y monitor MQTT/DLQ real.
- **Zonas, Sensores y Umbrales:** Catálogo exclusivo de zonas productivas, vinculación de sondas y rangos mínimos/máximos por cultivo.
- **Alertas, Analítica Histórica, IA, Mantenimientos y Usuarios:** Bitácora auditable, gráficos SVG, exportación `PDF`/`XLSX`/`CSV`, diagnóstico Isolation Forest/Z-Score y administración de cuentas.

---

## 4. Validaciones Implementadas

- **Autenticación y RBAC:** Hash `bcrypt`, JWT HS256, revocación en cierre de sesión, bloqueo de cuentas inactivas y protección del último administrador activo.
- **Integridad de datos e ingesta IoT:** Validación de código de dispositivo, sensor vinculado operativo, magnitudes habilitadas, rango físico de humedad `[0, 100] %RH`, marca temporal UTC (`RNF-12`), idempotencia de mediciones y envío de tramas inválidas a `mqtt_mensajes_rechazados` (DLQ).

---

## 5. Matriz de los 20 Requerimientos Funcionales

| RF | Nombre | Estado |
| :--- | :--- | :--- |
| **RF-01** | Autenticación, Gestión de Usuarios y RBAC | Completado |
| **RF-02** | Registro y Administración de Dispositivos IoT | Completado |
| **RF-03** | Catálogo Exclusivo de Zonas de Invernadero | Completado |
| **RF-04** | Registro y Vinculación de Sensores Ambientales | Completado |
| **RF-05** | Configuración de Magnitudes y Unidades | Completado |
| **RF-06** | Ingestión Continua MQTT y Cola DLQ | Completado |
| **RF-07** | Almacenamiento Inmutable en MariaDB | Completado |
| **RF-08** | Indicador en Tiempo Real de Temperatura (°C) | Completado |
| **RF-09** | Indicador en Tiempo Real de Humedad (%RH) | Completado |
| **RF-10** | Consulta Histórica Paginada | Completado |
| **RF-11** | Gráficos Dinámicos de Tendencia (SVG) | Completado |
| **RF-12** | Configuración de Umbrales por Zona/Cultivo | Completado |
| **RF-13** | Generación Automática de Alertas (Debouncing 5 min) | Completado |
| **RF-14** | Bitácora Auditable y Gestión de Alertas | Completado |
| **RF-15** | Detección de Desconexión de Nodos IoT | Completado |
| **RF-16** | Reportes Estadísticos (PDF y XLSX) | Completado |
| **RF-17** | Exportación Tabular CSV | Completado |
| **RF-18** | Detección de Anomalías IA (Isolation Forest / Z-Score) | Completado |
| **RF-19** | Monitoreo Visual de Conectividad y RSSI | Completado |
| **RF-20** | Ficha Técnica Consolidada y Mantenimientos | Completado |

---

## 6. Arquitectura Final

```
[Sensores Simulados / Node-RED (127.0.0.1:1880)]
        │ MQTT QoS 1 (127.0.0.1:1883)
        ▼
[Eclipse Mosquitto Broker] ──► [FastAPI Backend (0.0.0.0:8000)] ──► [MariaDB 10.4.32 (127.0.0.1:3306)]
                                      │                                      ▲
                                      │ REST JSON + SSE (/api/*)             │ SQL / PyMySQL
                                      ▼                                      │
                        [React + Vite SPA (0.0.0.0:3000)] ◄──────────────────┘
                                      ▲
                                      │ HTTP Red Local (LAN)
                        [PC / Tablet / Celular]
```

---

## 7. Instrucciones de Instalación, Ejecución y Acceso LAN

### Modalidad A: Ejecución Local mediante CMD
1. **MariaDB (CMD):** `start "" /B C:\xampp\mysql\bin\mysqld.exe --defaults-file=C:\xampp\mysql\bin\my.ini --standalone`
2. **Mosquitto MQTT:** `C:\Users\Aprendiz\mosquitto\mosquitto.exe -c mosquitto\config\mosquitto.conf`
3. **FastAPI Backend:** `backend\.venv\Scripts\python.exe -m uvicorn app.main:app --host 0.0.0.0 --port 8000 --app-dir backend`
4. **Frontend React:** `npm run dev`
5. **Node-RED (simulación controlada):** `npx node-red -s node-red\settings.cjs -u node-red\.data node-red\flows_simoa_invernaderos.json`

### Modalidad B: Docker Compose (proyecto oficial `sistema_oit_de_monitoreo_ambiental`)
- Solo base de datos: `docker compose -p sistema_oit_de_monitoreo_ambiental up -d --wait db`
- Stack completo (5 servicios): `docker compose -p sistema_oit_de_monitoreo_ambiental up -d --wait`

### Acceso desde Otros Dispositivos en la Red Local (LAN)
- **URL desde el equipo anfitrión:** `http://localhost:3000`
- **URL desde celulares, tabletas u otros PCs en la misma red Wi-Fi:** `http://10.3.233.48:3000`
- *(El acceso configurado corresponde exclusivamente a la red local, no a un despliegue público en Internet).*

### Demostración Controlada (Aislada en `simoa_demo`)
- Sembrar escenario demo: `backend\.venv\Scripts\python.exe scripts\demo_invernadero.py seed`
- Iniciar simulación Node-RED: `backend\.venv\Scripts\python.exe scripts\demo_invernadero.py start-nodered`
- Detener simulación Node-RED: `backend\.venv\Scripts\python.exe scripts\demo_invernadero.py stop-nodered`
- Limpiar base demo: `backend\.venv\Scripts\python.exe scripts\demo_invernadero.py cleanup`

---

## 8. Despliegue en la Nube (Netlify + Railway)

- **Frontend en Netlify ([netlify.toml](file:///c:/Users/Aprendiz/SISTEMA-IOT-DE-MONITOREO-AMBIENTAL/netlify.toml)):**
  - Comando de compilación: `npm run build` · Directorio publicado: `dist` · Node `22`.
  - Redirección SPA configurada (`/* -> /index.html`, HTTP `200`) y regla comentada `/api/*` lista para apuntar al servicio público de Railway.
- **Backend FastAPI en Railway ([railway.toml](file:///c:/Users/Aprendiz/SISTEMA-IOT-DE-MONITOREO-AMBIENTAL/railway.toml) y [Procfile](file:///c:/Users/Aprendiz/SISTEMA-IOT-DE-MONITOREO-AMBIENTAL/backend/Procfile)):**
  - Dependencias declaradas en [requirements.txt](file:///c:/Users/Aprendiz/SISTEMA-IOT-DE-MONITOREO-AMBIENTAL/backend/requirements.txt).
  - Comando de arranque: `uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000} --app-dir backend` con verificación de salud en `/api/health`.
  - Variables de entorno requeridas en Railway (sin publicar valores reales en el repositorio): `SIMOA_DB_HOST`, `SIMOA_DB_PORT`, `SIMOA_DB_USER`, `SIMOA_DB_PASSWORD`, `SIMOA_DB_NAME`, `SIMOA_JWT_SECRET`, `SIMOA_CORS_ORIGINS`, `SIMOA_MQTT_HOST` y `SIMOA_MQTT_PORT`.

---

## 9. Evidencias de Calidad, Diseño SaaS y Pruebas Finales

- **Corrección funcional QA (`MqttMonitorPanel`):** Se corrigió el fallo `Cannot read properties of undefined (reading 'length')` mediante normalización segura de respuestas en `mqttService.ts`, aislamiento con `ErrorBoundary` y pruebas de regresión en [mqttMonitorService.test.ts](file:///c:/Users/Aprendiz/SISTEMA-IOT-DE-MONITOREO-AMBIENTAL/tests/mqttMonitorService.test.ts).
- **Rediseño visual SaaS e identidad de invernaderos:**
  - Sustitución de imágenes heredadas por fotografías optimizadas de invernaderos en formato WebP y simplificación del lenguaje visible para usuarios sin conocimientos técnicos.
  - Transformación integral de la consola interna sobre lienzo neutro (`#F4F6F8`), tarjetas blancas con profundidad, menú lateral agrupado, indicadores semicirculares diferenciados (naranja para temperatura, azul para humedad en `%`, verde para estado normal y rojo para alertas críticas), distribución Bento Grid en Monitoreo en Vivo y alineación uniforme de botones, tablas y formularios en los 9 módulos.
- **Resultados de pruebas verificados al cierre:**
  - **TypeScript (`npx tsc --noEmit`):** `0` errores.
  - **Pruebas de frontend (`npm test -- --run`):** `43/43` aprobadas.
  - **Compilación de producción (`npm run build`):** Exitosa (`vite build`, `dist/` generado).
  - **Pruebas de backend (`pytest backend\tests` sobre `simoa_test`):** `111/111` aprobadas.
  - **Integridad de base principal `simoa`:** `4` ubicaciones, `5` usuarios, `0` dispositivos, `0` sensores, `0` mediciones y `0` evaluaciones IA.

---

## 10. Limitaciones Pendientes y Conclusiones

- **Limitación de hardware físico:** No se conectaron microcontroladores ESP32 ni sensores físicos; la telemetría IoT fue validada mediante simulación controlada en Node-RED y Mosquitto, identificando las tramas con `"simulado": true`.
- **Verificación visual automatizada en navegador:** En el equipo de cierre no se encontró activo el puerto de depuración remota de Chrome (`DevToolsActivePort`), por lo que la comprobación visual interactiva se realizó mediante revisión directa del usuario y compilación/renderizado en pruebas unitarias.
- **Exposición y despliegue público:** Para operar en producción sobre Netlify y Railway se requiere configurar las variables de entorno en la nube, habilitar la redirección `/api/*` en `netlify.toml` con la URL asignada por Railway, usar HTTPS y asegurar el broker MQTT con TLS (`8883`) y `allow_anonymous false`.
- **Conclusión:** El sistema SIMOA cumple íntegramente los 20 requerimientos funcionales del SRS vigente para invernaderos y queda cerrado, validado e integrado en `MAIN`, `QA` y `DEV`.
