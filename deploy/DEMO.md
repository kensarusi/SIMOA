# Despliegue de demostración de SIMOA

Repositorio [kensarusi/SIMOA](https://github.com/kensarusi/SIMOA), rama `main`. Antes de desplegar, revisa `git status --short --branch` y confirma que el commit que se va a publicar está en `origin/main`. No incluyas archivos `.env*`, credenciales, datos locales ni respaldos.

## 1. Netlify

1. Abre [Netlify](https://app.netlify.com/) y reutiliza el proyecto de SIMOA si existe. Para crearlo, importa `https://github.com/kensarusi/SIMOA.git` y autoriza únicamente ese repositorio.
2. En **Branch to deploy**, elige `main`. Deja vacío **Base directory**. Usa `npm run build` y `dist`. El archivo `netlify.toml` fija Node.js 22 y configura la ruta de la SPA. [Importar un proyecto](https://docs.netlify.com/manage/projects/add-new-project/)
3. Deja la producción **Public** para que los perfiles de SIMOA puedan entrar con su propio login sin pertenecer al equipo de Netlify. Mantén las vistas previas privadas si no deben ser compartidas. La privacidad de Netlify no sustituye la autenticación de SIMOA; conserva protegida la API y no incluyas secretos en el frontend. En Free, un proyecto privado solo es visible para el propietario del equipo. [Visibilidad de proyectos](https://docs.netlify.com/manage/security/secure-access-to-sites/project-visibility/)
4. Copia el origen HTTPS principal del proyecto (sin barra final). En **Project configuration → Environment variables → Add a variable**, añade estas variables al entorno de producción y al ámbito **Functions**.
   - `SIMOA_API_ORIGIN=https://grand-wisdom-production-5c335ee8.up.railway.app`
   - `SIMOA_PROXY_KEY` con una clave aleatoria de 32 bytes o más. Márcala como secreto. Configura en Railway únicamente su resumen hexadecimal SHA-256 en `SIMOA_PROXY_KEY_SHA256`.
5. En Railway, confirma que `grand-wisdom` tenga `SIMOA_PROXY_KEY_SHA256` calculado a partir de la misma `SIMOA_PROXY_KEY` y `FRONTEND_ORIGIN` igual al origen de Netlify. El proxy mantiene `/api` en el origen de la interfaz, conserva las cookies JWT y CSRF y transmite SSE como flujo. No publiques si falta cualquiera de estas variables: la interfaz no podrá comunicarse con la API. Tras cambiar variables, vuelve a desplegar en Netlify.

## 2. Railway

Abre el [proyecto Railway brilliant-magic](https://railway.com/project/1bb0f059-e707-4ef4-b250-d9cbfaf3850b) y selecciona `production`. Esta tabla documenta la topología prevista; no confirma el estado actual de Railway. Inspecciona los servicios y variables existentes antes de cualquier cambio. Si se enlaza código al repositorio, usa la rama `main` y deja el directorio raíz en la raíz del repositorio. Conserva la base MySQL, su volumen y la configuración existente.

| Servicio | Fuente o Dockerfile | Red y volumen |
| --- | --- | --- |
| `grand-wisdom` existente | `deploy/railway/api.Dockerfile` | Dominio HTTPS existente, destino 8000, health check `/api/health` |
| `MySQL` existente | Instancia observada en MySQL 8.4.13 | Solo privado 3306 y volumen existente en `/var/lib/mysql` |
| `mosquitto` | `deploy/railway/mosquitto.Dockerfile` | Solo privado 1883 y volumen de 100 MB en `/mosquitto/data` |
| `node-red` | `deploy/railway/node-red.Dockerfile` | Solo privado 1880 y volumen de 100 MB en `/data` |

En **Settings → Networking**, solo `grand-wisdom` debe tener acceso público. Mantén MySQL, Node-RED y Mosquitto en la red privada. En especial, deja sin dominio público ni proxy TCP a esos tres servicios. [Red privada de Railway](https://docs.railway.com/networking/private-networking/how-it-works)

En **Variables**, los Dockerfiles se seleccionan con `RAILWAY_DOCKERFILE_PATH`. La API usa `PORT=8000`, `DB_HOST` con el DNS privado de MySQL, `DB_PORT=3306`, `DB_NAME=simoa_demo_railway`, `DB_USER=simoa_demo_app` y una `DB_PASSWORD` nueva. También usa `JWT_SECRET_KEY` nueva, `JWT_ALGORITHM=HS256`, `JWT_EXPIRE_HOURS=4`, `COOKIE_SECURE=true`, `COOKIE_SAMESITE=lax`, `FRONTEND_ORIGIN` y `SIMOA_PROXY_KEY_SHA256`. Las variables `SIMOA_NODERED_URL`, `SIMOA_BACKEND_URL`, `MQTT_BROKER_HOST` y `MQTT_BROKER_PORT` conectan por la red privada. Las credenciales de los usuarios MQTT `backend-ingest` y `nodered-sim` se referencian desde Mosquitto. El `SIMOA_SIMULATOR_TOKEN` de la API se referencia como `SIMOA_SIM_TOKEN` en Node-RED. Guarda el valor del proxy en Netlify y su resumen SHA-256 en Railway. El motor de anomalías de FastAPI funciona con sus dependencias incluidas. Deja sin configurar `VITE_GEMINI_API_KEY`: las variables `VITE_*` se pueden leer en el navegador.
[Referencias de variables de Railway](https://docs.railway.com/variables/reference)

## 3. Crear el esquema y las cuentas de demostración

Railway ejecuta `python provision_demo.py` antes del primer arranque de la API. El comando usa temporalmente la referencia privada `SIMOA_DB_PROVISION_PASSWORD` de MySQL para crear `simoa_demo_railway` y el usuario `simoa_demo_app`. El usuario recibe permisos únicamente sobre ese esquema. La API se ejecuta con la cuenta limitada y el comando de arranque excluye la clave administrativa y las contraseñas iniciales.

Las migraciones crean la organización de demostración y las zonas. Un proceso único genera el catálogo sintético de equipos y las cuentas `demo-superadmin@example.org`, `demo-admin@example.org` y `demo-operador@example.org`. Sus contraseñas iniciales se guardan como variables de Railway con prefijo `SIMOA_DEMO_PASSWORD_`. Consúltalas desde el panel de Railway y compártelas solo mediante un canal privado. Las lecturas se generan con el simulador autenticado. Evita exportar las tablas locales, los historiales privados, los usuarios o los tokens de otro entorno.

Cuando el despliegue esté sano, retira `SIMOA_DB_PROVISION_PASSWORD` de la configuración de la API. El paso previo al despliegue se omite en futuras publicaciones sin esa variable. Tras guardar o rotar las credenciales iniciales, elimina las tres variables de aprovisionamiento de cuentas. [Comando previo al despliegue de Railway](https://docs.railway.com/deployments/pre-deploy-command)

## 4. Comprobar desde otro dispositivo

1. Desde un celular con datos móviles, abre la URL HTTPS de Netlify. En una sesión sin autenticar el acceso debe quedar bloqueado. Inicia sesión como propietario en Netlify y prueba la portada, sus imágenes, sus enlaces y los dos temas.
2. En SIMOA, prueba los tres perfiles con las credenciales nuevas. Comprueba que un Operador no puede abrir las funciones de Superadministrador ni consultar datos de otra organización. Para la prueba cruzada, crea una segunda organización de prueba desde el perfil de Superadministrador.
3. Como Administrador de la demo, inicia el simulador. Comprueba que lleguen lecturas nuevas, que una conexión a `/api/mediciones/stream/temperatura?conectividad=true` reciba eventos más de 30 segundos y que las lecturas sigan en el historial tras reiniciar la API. Comprueba la salida de anomalías con datos suficientes y un escenario de prueba. Pausa el simulador al terminar para controlar consumo y crecimiento de la base.
4. Comprueba que la API de Railway rechace conexiones directas a rutas protegidas sin el proxy, que Netlify pueda autenticar y que los tres servicios privados sigan sin acceso público.

## 5. Límites

- **Netlify Free** tiene 300 créditos mensuales y límite rígido. Cada publicación a producción usa 15 créditos. El propietario puede probar un proyecto privado en otro dispositivo. [Precios de Netlify](https://docs.netlify.com/manage/accounts-and-billing/billing/billing-for-credit-based-plans/credit-based-pricing-plans/)
- **Railway Trial** tiene 27 días y USD 4,44 de crédito según el saldo confirmado. Permite hasta cinco servicios en el proyecto. La demo requiere cuatro. El saldo puede agotarse antes de los 27 días, especialmente con MySQL, simulación continua y el motor de IA. El plan Free posterior permite tres servicios y un volumen, así que la demo completa no cabe allí. Railway puede retirar los volúmenes del Trial 30 días después de expirar el crédito. Guarda una copia de los datos sintéticos si los necesitas después. [Railway Free y Trial](https://docs.railway.com/pricing/free-plan)
