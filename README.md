# SIMOA · Sistema Inteligente de Monitoreo Ambiental (IoT)

## Proyecto 24 · Monitoreo de temperatura y humedad

SIMOA registra temperatura y humedad por zona de cultivo. Los dispositivos físicos o el simulador de Node-RED publican lecturas por MQTT en Mosquitto. El servicio Python valida los mensajes, guarda las mediciones en MySQL y evalúa alertas y anomalías.

### Abrir en Visual Studio Code para Windows

1. Extrae la carpeta completa si recibiste un ZIP y abre `SIMOA.code-workspace` con Visual Studio Code.
2. Para ejecutar la aplicación, inicia Docker Desktop con contenedores Linux. Pulsa **Ctrl + Mayús + B** en VS Code y espera a que se abra [SIMOA](http://localhost:3000). La primera ejecución descarga las imágenes e instala las dependencias.
3. Consulta tus accesos locales en `.env.pc`. El administrador usa `ADMIN_INIT_EMAIL` y `ADMIN_INIT_PASSWORD`. El usuario operador de demostración usa `operador@simoa.org` y la contraseña configurada en `SIMOA_DEMO_OPERATOR_PASSWORD`; si la cuenta aún no existe, un administrador puede crearla en **Usuarios**. Mantén el archivo privado y consérvalo junto con el volumen de datos.
4. Para detener el proyecto, usa **Terminal → Ejecutar tarea → SIMOA · Detener sin borrar datos**.

La tarea crea el proyecto Docker `simoa-pc` y el volumen `simoa-pc-mysql`. La API usa el puerto 8100 y MySQL el 3317 en localhost. La primera ejecución carga el escenario de 30 días y las siguientes conservan los registros. Las lecturas posteriores se generan con sensores virtuales y pasan por Node-RED y MQTT. Los datos y las cuentas de esta instalación son independientes de la vista previa en la nube.

Para ver el estado de los servicios, ejecuta `docker compose -p simoa-pc --env-file .env.pc ps`. Las instrucciones de instalación manual con `.env` que siguen usan un entorno diferente.

### Recorrido para la demostración

Con una cuenta de administrador, crea una zona desde **Más opciones → Invernaderos** si aún no existe. Después usa los cuatro módulos principales.

1. **Dispositivos**. Registra el equipo y revisa su conexión.
2. **Sensores**. Asocia el sensor al dispositivo y configura los rangos de temperatura y humedad.
3. **Mediciones**. Usa **Cambiar zona** para revisar el aviso prioritario, la temperatura y la humedad. Los gráficos resumen la última hora del sensor que aporta cada lectura. El historial y el diagnóstico de anomalías se abren en la zona seleccionada. El diagnóstico está disponible para administradores.
4. **Alertas**. Comprueba si hay avisos pendientes y registra su atención.
   Abre **Ver informe** para consultar cuánto se desvió la medición, qué conviene revisar y cómo verificar la mejora. Las recomendaciones siguen reglas por variable y dirección del desvío. Una lectura posterior en rango del mismo sensor y zona no cierra automáticamente el aviso.

Una alerta por umbral depende del rango configurado y del tiempo que dura la desviación. Una anomalía indica un cambio inusual respecto del historial del sensor. El detector Python necesita al menos cinco muestras previas para calcular la puntuación Z y puede entrenar Isolation Forest a partir de 50. Una lectura sin evaluar aún no tiene un resultado concluyente.

La demostración de la portada utiliza ejemplos locales. Para probar la recepción MQTT utiliza los sensores o el simulador de Node-RED con el sistema iniciado.

---

## Requisitos previos

- **Docker Desktop / Docker Engine** con **Docker Compose v2** (entorno oficial con **MySQL 8.4** en el proyecto `sistema_oit_de_monitoreo_ambiental`, puerto externo `3307` e interno `db:3306`).
- Opcional para desarrollo o pruebas locales fuera de contenedores: **Node.js** 20+, **npm** 10+, **Python** 3.11+ y **MySQL 8.4**.

## Perfiles de acceso

- **Administrador**. Gestiona usuarios y recursos de su organización: invernaderos, dispositivos, sensores, límites, alertas, mantenimiento, análisis y simulación.
- **Operador**. Consulta mediciones, historial y alertas dentro de los invernaderos asignados. No administra cuentas ni inventario.
- **Superadministrador**. Gestiona organizaciones desde la consola de plataforma; requiere `SIMOA_PLATFORM_ENABLED=true` y no es un perfil asignable desde **Usuarios**.

Técnico de Mantenimiento y Supervisor aparecen en documentos de diseño anteriores, pero no existen como perfiles activos en el inicio de sesión ni en la matriz RBAC actual. El administrador puede crear o editar una cuenta Operador en **Más opciones → Usuarios** y definir o restablecer su contraseña. No hay recuperación de contraseña autoservicio.

Para aprovisionar el usuario reservado de demostración por consola, define `SIMOA_DEMO_OPERATOR_PASSWORD` en el archivo de entorno y ejecuta `python -m app.seed_demo_users` desde `backend`. El comando crea la cuenta si falta y conserva intacta una cuenta que ya exista.

### Documentación de referencia

- [Permisos actuales y requisitos del sistema](docs/SRS_SIMOA.md#8-matriz-de-permisos-implementada)
- [Conectividad y estados de los nodos](docs/RF15_CONECTIVIDAD.md)
- [Casos de uso y alcance de diseño](docs/CASOS_DE_USO_SIMOA.md)

### Vista previa estática

Ejecuta `npm ci`, `npm run build:demo` y `npm run preview -- --outDir dist-demo`. En **Abrir panel** elige un perfil. La compilación requiere Python 3 (comando `python`) y exporta el escenario de `scripts/demo_invernadero.py` a `dist-demo/escenario.json`. Incluye 4 zonas, 8 dispositivos, 16 sensores, 24 alertas y 30 días de mediciones simuladas cada 15 minutos. Las fechas se muestran en relación con el inicio de la visita. Los avisos de IA proceden del escenario y la vista previa no ejecuta inferencia en vivo. No almacena cambios ni necesita credenciales, MySQL o MQTT. La compilación habitual con `npm run build` requiere la API Python.

---

## Configuración de Base de Datos y Entorno

1. Copia `.env.example` a `.env` en la raíz del proyecto y define tus valores reales (sin subir `.env` al repositorio):
   - `DB_NAME=simoa`, `DB_USER=root` y `DB_PASSWORD` con un valor no vacío. Para el volumen existente, conserva la contraseña de `root` que ya usa MySQL. En una instalación nueva, define una contraseña propia antes del primer arranque.
   - `JWT_SECRET_KEY` (clave aleatoria secreta de al menos 32 caracteres)
   - `MQTT_USERNAME`, `MQTT_PASSWORD` (credenciales internas de ingestión del backend)
   - `NODERED_MQTT_USER`, `NODERED_MQTT_PASS` (credenciales del simulador Node-RED con ACL de publicación)
   - `SIMOA_SIMULATOR_TOKEN` (token interno entre FastAPI y Node-RED)
   - `ADMIN_INIT_NAME`, `ADMIN_INIT_EMAIL`, `ADMIN_INIT_PASSWORD` (mínimo 8 caracteres)
2. Todos los servicios internos (`db`, `mosquitto`, `backend`, `node-red`, `frontend`) se comunican mediante la red privada `simoa-net` usando DNS interno de Docker (`db:3306`, `mosquitto:1883`, `backend:8000`, `node-red:1880`), sin exponer MySQL 8.4 ni Mosquitto al exterior.

---

## Instalación y ejecución

### Arranque oficial con Docker Compose (5 servicios)

Desde la raíz del proyecto:

```bash
docker volume create sistema_oit_de_monitoreo_ambiental_mysql-data
docker compose -p sistema_oit_de_monitoreo_ambiental up -d --build
```

Comandos operativos frecuentes:

```bash
# Ver estado y healthchecks de los 5 servicios
docker compose ps

# Consultar los registros en tiempo real
docker compose logs -f
docker compose logs -f backend node-red mosquitto

# Detener servicios conservando los volúmenes persistentes (omite -v)
docker compose stop
docker compose down
```

Abre la interfaz en [http://localhost:3000](http://localhost:3000) y la documentación de FastAPI en [http://localhost:8000/docs](http://localhost:8000/docs). El frontend usa el proxy HTTP/SSE de Vite hacia `http://backend:8000`. FastAPI ejecuta las migraciones al arrancar y activa automáticamente la simulación continua mediante Node-RED y Mosquitto. La cadencia se define con `SIMOA_AUTO_INTERVAL_SECONDS` (5 segundos por defecto en Compose). Los dispositivos virtuales reciben un margen equivalente a una cadencia más 5 segundos antes de pasar a advertencia; los físicos conservan `RF15_NORMAL_SECONDS`.

MySQL conserva sus datos en el volumen externo `sistema_oit_de_monitoreo_ambiental_mysql-data`. Los demás volúmenes persistentes son `mosquitto-data`, `nodered-data` y `backend-data`. Cambiar `DB_PASSWORD` en `.env` no cambia la contraseña de una base ya inicializada. Si una instalación existente usa una contraseña vacía, conserva los servicios en ejecución y coordina el cambio de credencial antes de aplicar la nueva configuración.

La primera vez, si aún no existe el Administrador configurado en `.env`, créalo con `docker compose exec backend python -m app.seed_admin`. Usa `SIMOA_WEB_PORT` o `SIMOA_API_PORT` si los puertos `3000` u `8000` están ocupados en el equipo anfitrión.

Los cambios guardados en ubicaciones, dispositivos, sensores, umbrales, mantenimientos y alertas se reflejan en las pantallas que consumen esos datos. Mientras la pestaña está visible, la interfaz consulta `GET /api/cambios` cada 3,5 segundos para detectar nuevas revisiones; las vistas actualizan solo los datos afectados y mantienen las filas visibles mientras consultan. MySQL publica los cambios de los catálogos al confirmar cada transacción, incluso si la modificación se hizo por SQL. El historial sigue los registros nuevos de MySQL con **Actualizar historial automáticamente**.

En desarrollo, Vite recarga los cambios de React y Uvicorn recarga los cambios de Python y de las migraciones. Si cambias las dependencias de Python o JavaScript, vuelve a ejecutar el arranque con `--build`. Para servir una compilación en el mismo origen que la API, ejecuta `npm run build` antes de iniciar FastAPI.

### 1. Base de Datos y Broker MQTT (CMD)

```cmd
start "" /B C:\xampp\mysql\bin\mysqld.exe --defaults-file=C:\xampp\mysql\bin\my.ini --standalone
C:\Users\Aprendiz\mosquitto\mosquitto.exe -c mosquitto\config\mosquitto.conf
```

### 2. Backend (FastAPI + MariaDB/MySQL)

Desde la raíz del proyecto, ejecuta en CMD:

```cmd
cd backend
python -m venv .venv
.venv\Scripts\python.exe -m pip install -r requirements.txt
.venv\Scripts\python.exe -m app.seed_admin
.venv\Scripts\python.exe -m uvicorn app.main:app --host 0.0.0.0 --port 8000
```

### 3. Frontend (React + Vite)

```cmd
npm ci
npm run dev
```

### 4. Node-RED (Simulación Controlada de Invernaderos)

```cmd
npx node-red -s node-red\settings.cjs -u node-red\.data node-red\flows_simoa_invernaderos.json
```

Acceso en red local (LAN):
- Equipo anfitrión: `http://localhost:3000`
- Celulares, tabletas u otros equipos en la misma red Wi-Fi: `http://<IP_LOCAL_ANFITRION>:3000`

Para la demostración aislada, configura `DB_NAME=simoa_demo` en `.env` y ejecuta primero `python -m app.seed_admin` desde `backend`. Si necesitas un operador, define una clave privada en `SIMOA_DEMO_OPERATOR_PASSWORD`. Ejecuta los siguientes comandos desde la raíz.

- Sembrar escenario: `backend\.venv\Scripts\python.exe scripts\demo_invernadero.py seed`
- Iniciar/detener Node-RED: `backend\.venv\Scripts\python.exe scripts\demo_invernadero.py start-nodered` / `stop-nodered`
- Limpiar base demo: `backend\.venv\Scripts\python.exe scripts\demo_invernadero.py cleanup`

El proxy de Vite (`vite.config.ts`) redirige automáticamente `/api/*` hacia `http://localhost:8000`.

---

## API REST

Con FastAPI iniciado en el puerto 8000, abre [Swagger UI](http://127.0.0.1:8000/docs) para consultar los parámetros, cuerpos de solicitud y esquemas de respuesta. La especificación está en [OpenAPI JSON](http://127.0.0.1:8000/openapi.json).

### Autenticación y permisos

En Swagger, ejecuta `POST /api/auth/login` con tu correo y contraseña. Copia el campo `access_token`, pulsa **Authorize** y pega el token. Las peticiones por consola llevan el encabezado `Authorization: Bearer <access_token>`. Para sesiones web por cookie, las solicitudes que modifican datos deben enviar `X-CSRF-Token` con el valor de la cookie `simoa_csrf`.

| Método | Ruta | Rol o acceso | Acción |
| --- | --- | --- | --- |
| GET | `/api/health` | Público | Comprueba que la API responde. |
| GET | `/api/cambios` | Autenticado | Consulta las versiones de los datos visibles para el rol de la sesión. |
| POST | `/api/auth/login` | Público | Valida correo y contraseña, emite un JWT e inicia la sesión. |
| GET | `/api/auth/me` | Autenticado | Consulta el perfil de la sesión. |
| POST | `/api/auth/logout` | Autenticado | Revoca el JWT y cierra la sesión. |
| GET, POST | `/api/auth/users` | Administrador | Lista y crea usuarios. |

`401` indica una sesión ausente o inválida, `403` permisos insuficientes o una validación de sesión rechazada, `404` un recurso inexistente, `409` un conflicto con registros existentes y `422` datos que no cumplen el esquema.

### CRUD del inventario

| Recurso | Crear | Consultar | Actualizar | Dar de baja |
| --- | --- | --- | --- | --- |
| Ubicaciones | `POST /api/ubicaciones` | `GET /api/ubicaciones`, `GET /api/ubicaciones/{ubicacion_id}` | `PUT /api/ubicaciones/{ubicacion_id}` | `PATCH /api/ubicaciones/{ubicacion_id}/estado` con estado `INACTIVA` |
| Dispositivos | `POST /api/dispositivos` | `GET /api/dispositivos`, `GET /api/dispositivos/{id_dispositivo}` | `PUT /api/dispositivos/{id_dispositivo}` | `PATCH /api/dispositivos/{id_dispositivo}/desactivar`. `DELETE /api/dispositivos/{id_dispositivo}` aplica la regla RN-03. |
| Sensores | `POST /api/sensores` | `GET /api/sensores`, `GET /api/sensores/{id_sensor}` | `PUT /api/sensores/{id_sensor}` | `PATCH /api/sensores/{id_sensor}/estado` con estado `INACTIVO` |

El **Administrador** gestiona el inventario de su organización. El **Operador** consulta las lecturas y atiende avisos en sus invernaderos asignados. `PATCH /api/dispositivos/{id_dispositivo}` requiere ser Administrador o tener una sesión de soporte completo. La baja cambia el estado y conserva el historial. `DELETE /api/dispositivos/{id_dispositivo}` aplica una baja lógica si el dispositivo carece de mediciones asociadas y devuelve `409` cuando hay historial de mediciones. Registra los recursos en el orden ubicación, dispositivo y sensor.

### Telemetría, alertas y reportes

| Método | Ruta | Acción |
| --- | --- | --- |
| GET | `/api/dispositivos/{id_dispositivo}/sensores` | Lista los sensores de un dispositivo. |
| GET | `/api/dispositivos/resumen-conectividad` | Resume el estado de conexión de los dispositivos. |
| GET | `/api/dispositivos/{id_dispositivo}/ficha-tecnica` | Consulta los datos técnicos y operativos del nodo. |
| PUT | `/api/dispositivos/{id_dispositivo}/ubicacion` | Reasigna el dispositivo a una ubicación. |
| GET | `/api/sensores/{id_sensor}/variables` | Consulta las variables habilitadas. |
| PUT | `/api/sensores/{id_sensor}/variables` | Cambia las variables habilitadas de un sensor. |
| GET, PUT | `/api/configuraciones/{sensor_id}` | Consulta o configura los umbrales. |
| GET | `/api/mediciones`, `/api/mediciones/{id_medicion}` | Consulta mediciones almacenadas en UTC. |
| GET | `/api/mediciones/historico`, `/api/mediciones/tendencias` | Consulta históricos filtrados y series temporales. |
| GET, POST | `/api/mediciones/exportar/csv` | Exporta las mediciones históricas en formato CSV. |
| GET | `/api/mediciones/stream/temperatura?conectividad=true` | Recibe eventos SSE de conectividad. |
| GET | `/api/ia/diagnostico`, `/api/ia/metricas` | Consulta diagnósticos de anomalías y métricas del modelo. |
| GET | `/api/alertas`, `/api/alertas/{alerta_id}/historial` | Consulta las alertas ambientales y su bitácora. |
| PATCH | `/api/alertas/{alerta_id}/estado` | Actualiza la atención de una alerta según las reglas del módulo. |
| GET, POST | `/api/reportes/ambientales` | Descarga reportes PDF o Excel con el permiso correspondiente. |
| GET, POST | `/api/mantenimientos` | Consulta y registro de intervenciones de mantenimiento según el alcance y los permisos de la sesión. |

---

## Pruebas automatizadas

El [informe del Sprint 4](docs/INFORME_SPRINT_04.md) reúne los resultados de validación, las evidencias del MVP y el guion de sustentación.

- **Backend (`pytest` sobre `simoa_test`):** las pruebas están protegidas por `backend/tests/conftest.py`, que fuerza el uso de `DB_NAME=simoa_test` y bloquea cualquier ejecución destructiva sobre la base principal `simoa`. Siembra y limpia sus propios registros de prueba.
  ```bash
  .\backend\.venv\Scripts\python.exe -m pytest backend/tests/test_auth.py backend/tests/test_dispositivos_rf02.py backend/tests/test_ubicaciones_rf03.py backend/tests/test_sensores_rf04.py -q
  ```
  Cubre autenticación, revocación de JWT, control por rol y CRUD de dispositivos, ubicaciones y sensores.

- **Frontend (`npm test`, `npm run lint`, `npm run build`):**
  ```bash
  npm test
  npm run lint
  npm run build
  ```
  Cubre mapeo de roles y redirección de RF-01 junto con el motor de telemetría/anomalías.

---

## Flujo oficial de ramas Git

El repositorio utiliza **exclusivamente tres ramas en minúsculas**:

- `dev`: desarrollo continuo (Antigravity).
- `qa`: pruebas y validaciones (Jules).
- `main`: versión estable y aprobada.

Flujo obligatorio: `dev` → `qa` → `main` → actualizar repositorio local → regresar a `dev`. No se deben crear ramas `DEV` o `QA` en mayúsculas ni fusionar hacia `main` sin validación y aprobación previa.
