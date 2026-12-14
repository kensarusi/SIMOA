# Informe de validación y sustentación de SIMOA · Sprint 4

**Fecha de validación** — 9 de diciembre de 2026, hora de Colombia.

**Base** — `codex/simoa-final`, commit `1770c53903099f780dc589f549a2b257cd5aa876`.

**Rama de trabajo** — `codex/simoa-revision`.

El MVP quedó validado técnicamente en un entorno Docker aislado. Pasaron las **113 pruebas del backend** y las **44 del frontend**. Se verificó el recorrido de telemetría simulada desde Node-RED hasta MySQL y se comprobó el inicio y cierre de sesión de los tres perfiles. Los cambios permanecen locales. La validación con usuarios reales, sensores físicos y sesiones autenticadas en el despliegue público queda pendiente.

## 1. Pruebas funcionales

La matriz identifica la comprobación ejecutada para cada requisito del [SRS](SRS_SIMOA.md#33-catálogo-y-fichas-técnicas-de-requerimientos-funcionales). Los resultados son de pruebas técnicas con datos controlados. Las pruebas de conectividad usan un broker y publicaciones MQTT de prueba.

| RF | Función | Evidencia aprobada |
| --- | --- | --- |
| RF-01 | Autenticación y permisos | `test_auth.py`, `test_demo_roles_login.py`, `test_multitenant_isolation.py`, `test_rnf05_jwt_rbac.py`. Los tres perfiles completaron el ciclo de sesión en Edge. |
| RF-02 | Registro y gestión de dispositivos IoT | `test_dispositivos_rf02.py` comprobó el catálogo, las altas, bajas y validaciones. |
| RF-03 | Ubicaciones y zonas | `test_ubicaciones_rf03.py` comprobó registro, duplicados, asignación, reasignación e historial. |
| RF-04 | Sensores y vinculación | `test_sensores_rf04.py` comprobó modelos, fechas, estados y asociación con dispositivos. |
| RF-05 | Magnitudes monitoreadas | `test_variables_rf05.py` comprobó selección, unidades, persistencia, historial de configuración y restricciones. |
| RF-06 | Ingesta MQTT | `test_mqtt_rf06.py` comprobó conexión y enrutamiento. El ciclo Docker generó mediciones con Node-RED y Mosquitto. |
| RF-07 | Persistencia de mediciones | `test_persistence_rf07.py` comprobó almacenamiento en MySQL, UTC e integridad. El ciclo Docker registró las lecturas simuladas. |
| RF-08 | Temperatura actual | `test_realtime_temp_rf08.py` comprobó lecturas, estados y acceso. `connectivityVisualService.test.ts` cubrió el marcador de dato ausente. |
| RF-09 | Humedad relativa | `test_realtime_hum_rf09.py` comprobó sincronización, validaciones y acceso. El frontend cubrió el marcador de dato ausente. |
| RF-10 | Historial ambiental | `test_historical_rf10.py` comprobó filtros, paginación y estadísticas. La consulta al historial en Docker devolvió HTTP 200. |
| RF-11 | Tendencias | `test_trends_rf11.py` comprobó orden cronológico, umbrales y reducción de series. |
| RF-12 | Umbrales | `test_thresholds_rf12.py` comprobó permisos, validación, concurrencia y aplicación de umbrales. |
| RF-13 | Alertas automáticas | `test_alerts_rf13.py` comprobó activación, supresión de duplicados, escalamiento y recuperación. |
| RF-14 | Bitácora de alertas | `test_alert_management_rf14.py` comprobó transiciones, acciones correctivas y trazabilidad. |
| RF-15 | Desconexión de nodos | `test_connectivity_rf15.py` comprobó ventanas de silencio, estados y comportamiento con Mosquitto de prueba. |
| RF-16 | Reportes ambientales | `test_reports_rf16.py` comprobó PDF y Excel. El PDF en Docker devolvió HTTP 200 con `application/pdf`. |
| RF-17 | Exportación CSV | `test_csv_export_rf17.py` comprobó estructura, filtros, exportación sin registros y protección frente a fórmulas. La descarga en Docker devolvió HTTP 200 con `text/csv`. |
| RF-18 | Detección de anomalías | `test_anomaly_rf18.py` comprobó el motor, la evaluación manual y el acceso a métricas. El endpoint de diagnóstico en Docker devolvió HTTP 200. |
| RF-19 | Conectividad y RSSI | `test_connectivity_rf19.py`, `connectivityService.test.ts` y `connectivityVisualService.test.ts` cubrieron nivel de señal, estado visible y último contacto. |
| RF-20 | Ficha técnica e historial | `test_ficha_tecnica_rf20.py` y `fichaTecnicaService.test.ts` cubrieron la ficha, los datos del equipo y su relación con sensores y mantenimiento. |

`test_multitenant_isolation.py` creó dos organizaciones de prueba, comprobó que una no puede consultar ni modificar recursos de la otra y validó que el Operador ve solo su invernadero asignado. También verificó el rechazo de la descarga sin permiso y el acceso de Superadministrador mediante autorización temporal de soporte. La revocación volvió a cerrar ese acceso.

## 2. Pruebas de usabilidad

Se usó Edge con emulación de pantalla de **320 × 740**, **390 × 844**, **768 × 1024** y **1440 × 900**. En Docker se comprobaron doce combinaciones de perfil y resolución. En cada una se abrió el panel esperado, se verificó que el documento no tuviera desbordamiento horizontal y se obtuvo la secuencia **200 en inicio de sesión, 200 en cierre y 401 en `/api/auth/me` tras cerrar**. En Netlify se revisaron la portada y el formulario público.

Se corrigieron dos problemas observados durante la revisión. En [Navbar.tsx](../src/components/layout/Navbar.tsx), se ajustó el espacio a 320 px para evitar que las alertas cubrieran el logotipo. En [SuperadminPlatformView.tsx](../src/components/platform/SuperadminPlatformView.tsx), los botones pasan debajo del texto cuando la consola comparte el ancho de una tableta con el menú lateral. Se conservaron los colores, los controles y la navegación.

Las pruebas automáticas de contraste, textos de estado y disposición aportan evidencia técnica. No se realizó una sesión observada con usuarios reales ni se midieron tiempos de tarea con personas. El requisito de usabilidad humana podrá evaluarse pidiendo a operadores que localicen una lectura, interpreten una alerta y descarguen un reporte, registrando tiempo, errores y necesidad de ayuda.

## 3. Corrección de errores

Los 15 fallos originales devolvían HTTP 403 antes de que las solicitudes llegaran a la operación que cada prueba quería verificar. Los usuarios de prueba se creaban después de las migraciones sin `organizacion_id`. Algunos operadores también requerían una asignación al invernadero y un permiso específico. Se corrigieron los datos de prueba. Se conservaron todas las aserciones, incluidas las denegaciones de acceso esperadas, y el código de autorización quedó intacto.

| Caso original | Causa y corrección aplicada | Reejecución |
| --- | --- | --- |
| RF-13 · `test_rf13_debouncing_escalation_concurrency_recovery_mqtt_latency_and_rbac` | El Administrador no tenía organización al crear la ubicación. Se asignó la organización a ambos perfiles y el invernadero con permiso de avisos al Operador. | Pasó |
| RF-18 · `test_api_diagnostico_and_manual_evaluation_endpoints` | El Operador carecía de organización y ámbito para el sensor. Se asignaron la organización, el invernadero y la consulta de estado. Las métricas siguieron reservadas al Administrador. | Pasó |
| RF-17 · `test_csv_export_structure_bom_and_injection` | El Administrador sin organización era rechazado antes de generar el CSV. Se vinculó a la organización del catálogo de prueba. | Pasó |
| RF-17 · `test_csv_export_date_validation_400` | El Operador no superaba el control de acceso previo a la validación de fechas. Se le asignaron organización, invernadero y descarga de informes. | Pasó |
| RF-17 · `test_csv_export_empty_dataset_404` | El Operador carecía del contexto necesario para llegar a la búsqueda sin resultados. Se le asignó el ámbito de descarga. | Pasó |
| RF-17 · `test_csv_export_get_endpoint_parity` | El mismo problema de ámbito impedía comparar GET y POST. Se usó un Operador autorizado para ambos métodos. | Pasó |
| RF-10 · `test_rf10_historico_filtros_paginacion_estadisticas_fechas_y_seguridad` | El Administrador carecía de organización al consultar el histórico. Se vinculó a la organización de los datos. | Pasó |
| RF-06 · `test_rf06_real_mosquitto_lifecycle_validaciones_enrutamiento_y_rendimiento` | El usuario de la API MQTT estaba fuera de la organización. Se asignó el contexto de prueba a su cuenta administradora. | Pasó |
| RF-07 · `test_rf07_flujo_mqtt_persistencia_utc_umbrales_ia_inmutabilidad_indice_y_rendimiento` | El Administrador no tenía organización para la verificación por API. Se corrigió su cuenta de prueba. | Pasó |
| RF-09 · `test_rf09_realtime_humedad_sincronizada_rf08_validaciones_y_seguridad` | La falta de organización daba 403 antes de la búsqueda de una zona inexistente. La cuenta quedó en la organización de prueba. | Pasó |
| RF-08 · `test_rf08_realtime_mqtt_sse_evaluacion_ubicaciones_y_seguridad` | El contexto ausente bloqueaba la búsqueda de ubicación antes de obtener el 404 esperado. Se asignó la organización. | Pasó |
| RF-11 · `test_rf11_tendencias_cronologia_umbrales_anomalias_reduccion_y_seguridad` | El Administrador no tenía una organización sobre la que consultar series. Se corrigió la asignación. | Pasó |
| RF-05 · `test_rf05_configurar_variables_validaciones_unidades_y_persistencia` | El alta inicial del usuario omitía la organización que sí se asignaba al actualizarlo. Ambos caminos quedaron coherentes. | Pasó |
| RF-05 · `test_rf05_rbac_y_sensor_inactivo` | La misma omisión dejaba al Operador sin acceso de lectura al sensor. Se corrigió el alta y se mantuvo la prohibición de edición. | Pasó |
| Simulador · `test_hardware_metadata_and_simulator_rbac_and_scenarios` | Las cuentas carecían de la organización demo requerida. Se vinculó a ambos perfiles y se mantuvo el 403 al control por Operador. | Pasó |

El arranque en un checkout Windows reveló otro error. El shell Linux de Mosquitto interpretaba los caracteres CRLF del script montado y devolvía `set: line 2: illegal option`. Se añadió [.gitattributes](../.gitattributes) para conservar LF en los scripts Docker. El arranque posterior completó los cinco controles de salud.

## 4. Despliegue en servidor

| Entorno | Comprobación | Resultado |
| --- | --- | --- |
| Netlify | Portada pública y `GET /api/health` por el proxy | HTTP 200 en ambos. El proxy devolvió `{"status":"ok","service":"simoa-auth-backend"}`. |
| Netlify → Railway | `GET /api/auth/me` sin sesión desde Netlify | HTTP 401 emitido por la API detrás del proxy. |
| Railway directo | `GET /api/health` y `GET /api/auth/me` sin pasar por el proxy | HTTP 200 y 403, respectivamente. FastAPI figura en `SUCCESS` para `1770c53`. |
| Servicios privados de Railway | Estado, registros y flujos de red | MySQL, Node-RED y Mosquitto figuran en `SUCCESS`. El 9 de diciembre, hacia las 12:34 de Colombia, se registró tráfico de salida de la API e ingreso a MySQL por `3306`, y tráfico de salida de Node-RED por `1883`. El log de arranque de Node-RED confirma la conexión con Mosquitto. Los flujos muestran tráfico de red. La persistencia de una lectura completa y las sesiones por perfil se comprobaron en Docker. |
| Docker Engine 29.7.2 | Arranque aislado de MySQL, Mosquitto, FastAPI, Node-RED y frontend | Cinco servicios `healthy`. `/api/health` a través del frontend local devolvió HTTP 200. |

[Portada en Netlify](https://sistema-oit-de-monitoreo-ambiental.netlify.app/) · [Health de FastAPI vía Netlify](https://sistema-oit-de-monitoreo-ambiental.netlify.app/api/health) · [Health directo de Railway](https://grand-wisdom-production-5c335ee8.up.railway.app/api/health).

### MySQL local y conservación de datos

El Compose de revisión obliga a definir `DB_PASSWORD` y elimina el permiso de inicializar MySQL con una clave vacía. La plantilla deja el campo por completar para que el arranque falle de forma explícita si se omite. No se cambió el nombre ni el montaje del volumen original.

Con autorización, se exportaron `simoa` y `simoa_test` a `backups/simoa-local-pre-rotacion-20261209-122712.sql`, un archivo local excluido de Git. Se verificaron el cierre del volcado y la presencia de ambos esquemas. El archivo tiene **87.364.869 bytes** y SHA-256 `572dbb390985bc5c275675f814d4ae188cac8b6cc935fd4b91c8b21aae7a5428`. No se ejecutó una restauración sobre las bases existentes.

Se protegieron `root@localhost` y `root@%`, se actualizó la configuración local que apunta a ese MySQL y se recrearon solo `db` y `backend` con sus imágenes existentes. Se confirmó que la contraseña vacía se rechaza, que cada esquema conserva **28 tablas**, que FastAPI accede a MySQL y que el proxy local responde 200. Se conservó `sistema_oit_de_monitoreo_ambiental_mysql-data` montado en `/var/lib/mysql`. La credencial y el volcado se mantuvieron fuera del código y del informe público. Las credenciales de Railway se conservaron.

## 5. Documentación técnica

- **Interfaz.** React y TypeScript estructuran la portada, el acceso, la navegación por perfil y los módulos. Vite compila los recursos y dirige `/api` al backend durante el desarrollo. Netlify sirve el frontend publicado y reenvía `/api` a Railway.
- **Aplicación y datos.** FastAPI valida peticiones y aplica JWT, permisos por perfil y ámbito de organización e invernadero. MySQL 8.4 almacena catálogos, mediciones, alertas y bitácoras. Las migraciones registran los cambios de esquema.
- **IoT y analítica.** Los ESP32 forman parte del diseño de captura física. En la demo, Node-RED genera las lecturas, Mosquitto las transporta por MQTT y FastAPI las valida y persiste. SIMOA usa umbrales para alertas y análisis estadístico con Z-Score e Isolation Forest para identificar comportamientos inusuales.
- **Archivos revisados.** `README.md`, `.env.example`, `compose.yml`, `package-lock.json`, `.gitattributes`, `Navbar.tsx`, `SuperadminPlatformView.tsx`, `docs/SRS_SIMOA.md`, este informe y sus evidencias. Se ajustaron los datos de prueba en `test_alerts_rf13.py`, `test_anomaly_rf18.py`, `test_csv_export_rf17.py`, `test_historical_rf10.py`, `test_mqtt_rf06.py`, `test_persistence_rf07.py`, `test_realtime_hum_rf09.py`, `test_realtime_temp_rf08.py`, `test_trends_rf11.py`, `test_variables_rf05.py` y `test_virtual_simulator.py`. Se conservó `package.json`.
- **Ramas.** El trabajo quedó en `codex/simoa-revision`. Las ramas DEV, QA y MAIN se conservaron. Los cambios no se publicaron ni se fusionaron.

### Comandos y resultados

```powershell
git rev-parse HEAD
git diff --check
npm ci
npm test
npm run lint
npm run build
python -m pytest -q --tb=short --junitxml <archivo-de-resultados> backend/tests
docker version --format '{{.Server.Version}}'
docker compose -p simoa-sprint4-validation --env-file <entorno-de-prueba> -f compose.yml -f <volumen-de-prueba> up -d --build --wait --wait-timeout 180
docker compose -p simoa-sprint4-validation --env-file <entorno-de-prueba> -f compose.yml -f <volumen-de-prueba> up -d --no-deps --force-recreate --wait --wait-timeout 45 mosquitto
docker compose -p simoa-sprint4-validation --env-file <entorno-de-prueba> -f compose.yml -f <volumen-de-prueba> up -d --wait --wait-timeout 150
docker compose -p simoa-sprint4-validation --env-file <entorno-de-prueba> -f compose.yml -f <volumen-de-prueba> ps
Invoke-WebRequest https://sistema-oit-de-monitoreo-ambiental.netlify.app/api/health
```

Los marcadores representan rutas locales del entorno aislado. `npm ci` se verificó al sincronizar el lockfile en la primera revisión. En esta ejecución `npm test` dio **44 aprobadas**, y `tsc --noEmit` y `vite build` terminaron correctamente. `pytest`, ejecutado sobre MySQL 8.4.13 con Mosquitto aislado, dio **113 aprobadas en 152,48 s** y una advertencia de deprecación en Starlette/AnyIO. Las 15 pruebas corregidas conservaron el resultado esperado original.

## 6. Evidencias de funcionamiento del MVP

La demostración técnica sembró **8 nodos virtuales** y **16 sensores virtuales** en la organización de prueba. El simulador devolvió `200 RUNNING` con `Node-RED sincronizado: True`. El recuento de MySQL pasó de cero a **16 mediciones** con `es_simulada=1`, `es_simulado=1` y `origen_dato=sensor_virtual_nodered`. La pausa devolvió HTTP 200 al terminar.

```text
/api/mediciones/historico            200 application/json
/api/alertas                        200 application/json
/api/ia/diagnostico                  200 application/json
/api/mediciones/exportar/csv         200 text/csv
/api/reportes/ambientales?formato=pdf 200 application/pdf
```

Las lecturas verificadas en el recorrido provienen de simulación. Los ensayos automatizados también insertan o generan datos sintéticos. No se comprobó la transmisión de un ESP32 físico ni se certificó la precisión de un sensor real durante el Sprint 4.

- [Extracto de pytest, sesiones en Edge y telemetría Docker](evidencias/sprint04/validacion-tecnica.txt).
- Capturas de los paneles en Edge antes de generar telemetría, con cuentas y catálogo de prueba. [Administrador en computador](evidencias/sprint04/administrador-computador.png) · [Superadministrador en tableta](evidencias/sprint04/superadministrador-tableta.png) · [Operador en celular](evidencias/sprint04/operador-celular.png).

## 7. Guion de sustentación comercial de 30 minutos

| Minutos | Qué decir y qué mostrar |
| --- | --- |
| 00–03 | **Problema.** «Las condiciones cambian por zona dentro de un invernadero. Si el equipo solo tiene lecturas aisladas, le cuesta saber cuándo revisar un área o recuperar el historial. SIMOA reúne temperatura, humedad y avisos por zona». Abrir la portada y señalar el acceso al sistema. |
| 03–06 | **Usuarios y valor.** «El Operador consulta y atiende, el Administrador organiza el trabajo de su invernadero y el Superadministrador gestiona organizaciones, licencias y soporte autorizado». Mostrar el flujo por perfil y explicar por qué una organización no debe poder consultar los datos de otra. |
| 06–11 | **Demostración de monitoreo.** Iniciar sesión como Operador de la demo. Abrir el invernadero, seleccionar una zona, encontrar temperatura y humedad y revisar cuándo se actualizó la lectura. Abrir una alerta y su historial. Si el simulador está pausado, explicar la procedencia sintética de las mediciones y usar el historial ya generado. |
| 11–17 | **Operación administrativa.** Mostrar equipos, sensores y zonas en ese orden. Explicar la relación entre un dispositivo, sus sensores, una zona y sus lecturas. Abrir la ficha técnica, mostrar dónde se ajustan los umbrales y descargar un PDF o CSV. Pasar a la consola de Superadministrador y mostrar la lista de organizaciones y la sección de soporte, sin crear ni modificar registros durante la exposición. |
| 17–21 | **Arquitectura.** «React y TypeScript permiten construir y validar la interfaz. FastAPI valida las peticiones y aplica permisos antes de consultar MySQL. MQTT transporta mensajes livianos. Node-RED permite demostrar el flujo con sensores virtuales. El diagnóstico usa el historial para estimar si una lectura es inusual». Dibujar el recorrido `Node-RED → Mosquitto → FastAPI → MySQL → navegador` y ubicar Netlify y Railway en el despliegue. |
| 21–25 | **Diseño y adaptación.** Mostrar el mismo panel en pantalla grande y en emulación de celular. Explicar que el verde oscuro `#164734` identifica acciones principales, el verde claro `#A8C58F` acompaña la identidad visual y el fondo claro `#F7F8F3` ayuda a separar las áreas. Señalar que los estados de conectividad llevan texto e icono. Mostrar el menú lateral y el acceso al historial en cada vista. |
| 25–28 | **Evidencia y alcance.** «El Sprint 4 dejó 113 pruebas de backend y 44 de frontend aprobadas. Validamos los flujos por perfil, los cinco servicios de Docker y una ronda de 16 mediciones sintéticas. La prueba con personas usuarias y un piloto con hardware físico son las siguientes validaciones para una instalación real». Mostrar el resumen de pruebas y el resultado del ciclo de telemetría. |
| 28–30 | **Cierre y preguntas.** «La propuesta es comenzar con un piloto de una zona, medir si el equipo identifica a tiempo cambios ambientales y decidir con ese resultado qué zonas incorporar». Reservar el resto para preguntas sobre instalación, conectividad, protección de datos y demostración. |

Para explicar el proceso de trabajo, el README documenta Antigravity en desarrollo y Jules en pruebas y validación. La revisión del Sprint 4 se puede ilustrar con dos consignas reconstruidas a partir de las tareas: «Investiga los HTTP 403 sin ampliar permisos ni cambiar los resultados esperados» y «Arranca los cinco servicios con volumen de prueba y sigue una lectura sin tocar los registros existentes». Estas frases describen el método de esta revisión. No se dispone aquí del historial textual de los prompts de los otros sprints.

## 8. Resultados finales y conclusiones

- **Validado técnicamente.** Los 20 requerimientos tienen evidencia automatizada. Pasaron las dos suites y la compilación. Los tres perfiles completaron la sesión en los cuatro tamaños evaluados y el flujo de telemetría sintética llegó a MySQL.
- **MySQL local asegurado.** Las dos cuentas root quedaron protegidas después del respaldo. Se verificó la reconexión al volumen original. El Compose de revisión impide volver a arrancar con una clave ausente o vacía.
- **Producción verificada en acceso público.** Se confirmó la comunicación Netlify–FastAPI y el rechazo de la ruta protegida fuera del proxy. La rama de revisión permanece local, pendiente de autorización para publicar.
- **Validaciones pendientes.** Realizar pruebas de usabilidad con personas, confirmar el recorrido con sensores físicos y comprobar sesiones y telemetría autenticadas del entorno público cuando se disponga de acceso de prueba.
