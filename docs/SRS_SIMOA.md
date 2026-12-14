# SERVICIO NACIONAL DE APRENDIZAJE – SENA
## CENTRO DE LA INDUSTRIA, LA EMPRESA Y LOS SERVICIOS (CIES)
### REGIONAL HUILA – NEIVA, HUILA
### PROGRAMA: TECNÓLOGO EN ANÁLISIS Y DESARROLLO DE SOFTWARE (ADSO)
**FICHA:** 3413988  
**AÑO:** 2026  

---

# ESPECIFICACIÓN DE REQUISITOS DE SOFTWARE (SRS)
## SISTEMA IOT DE MONITOREO AMBIENTAL (SIMOA)

> **Estado de implementación:** este SRS conserva requisitos de diseño e historial del proyecto. Los permisos realmente disponibles son Administrador y Operador, más Superadministrador cuando la consola de plataforma se habilita. Técnico de Mantenimiento y Supervisor no son perfiles activos. La sección 8 contiene la matriz RBAC implementada; las menciones anteriores a otros perfiles son requisitos propuestos, no capacidades disponibles.

```
        ███████╗██╗███╗   ███╗ ██████╗  █████╗ 
        ██╔════╝██║████╗ ████║██╔═══██╗██╔══██╗
        ███████╗██║██╔████╔██║██║   ██║███████║
        ╚════██║██║██║╚██╔╝██║██║   ██║██╔══██║
        ███████║██║██║ ╚═╝ ██║╚██████╔╝██║  ██║
        ╚══════╝╚═╝╚═╝     ╚═╝ ╚═════╝ ╚═╝  ╚═╝
  Sistema IoT de Monitoreo Ambiental con Detección de Anomalías por IA
```

**Presentado por:**  
- Luz Eliana Sánchez Tovar  

**Presentado a:**  
- Instructor: Javier Humberto Pinto  

**Fecha de emisión:** 13/11/2026  
**Versión del documento:** 1.0 (MVP)  

---

## ÍNDICE GENERAL

1. [Introducción](#1-introducción)
   - 1.1 Planteamiento del Problema
   - 1.2 Justificación
   - 1.3 Objetivo General y Objetivos Específicos
   - 1.4 Alcances (Funcionalidades Incluidas y Excluidas)
   - 1.5 Personal Involucrado y Roles
   - 1.6 Definiciones, Acrónimos y Abreviaturas
   - 1.7 Referencias Normativas
   - 1.8 Resumen Ejecutivo
2. [Descripción General](#2-descripción-general)
   - 2.1 Perspectiva del Producto
   - 2.2 Características de los Usuarios
   - 2.3 Restricciones Técnicas y Operativas
   - 2.4 Suposiciones y Dependencias
3. [Requisitos Específicos del Sistema](#3-requisitos-específicos-del-sistema)
   - 3.1 Requisitos Comunes de las Interfaces (UI, Hardware, Software, Comunicaciones)
   - 3.2 Diagramas de Casos de Uso (General, Específicos y Matriz de Coherencia)
   - 3.3 Catálogo y Fichas Detalladas de Requerimientos Funcionales (RF-01 al RF-20)
   - 3.4 Catálogo y Fichas Detalladas de Requerimientos No Funcionales (RNF-01 al RNF-12)
   - 3.5 Historias de Usuario (HU-01 a HU-13) con Criterios de Aceptación
   - 3.6 Reglas de Negocio Consolidadas
   - 3.7 Requisitos del Módulo de Inteligencia Artificial (Isolation Forest)
4. [Arquitectura del Sistema e Integración IoT](#4-arquitectura-del-sistema-e-integración-iot)
   - 4.1 Arquitectura en Capas IoT
   - 4.2 Diagrama de Flujo y Comunicación (Mermaid)
   - 4.3 Especificación de Tópicos MQTT y Payloads JSON
5. [Modelo de Datos y Persistencia](#5-modelo-de-datos-y-persistencia)
   - 5.1 Diagrama Entidad-Relación (Mermaid ER)
   - 5.2 Diccionario de Datos y Reglas de Integridad
6. [Diseño de Servicios y API REST](#6-diseño-de-servicios-y-api-rest)
7. [Diseño y Distribución de Interfaces (UI/UX)](#7-diseño-y-distribución-de-interfaces-uiux)

---

## 1. INTRODUCCIÓN

### 1.1 Planteamiento del Problema
En invernaderos de producción agrícola y sus zonas internas —tales como áreas de germinación, naves de cultivo hidropónico o en sustrato, zonas de climatización/nebulización y áreas de fertirriego— las variables termohigrométricas (temperatura y humedad relativa) sufren fluctuaciones imprevistas debidas a cambios meteorológicos, radiación solar, apertura de cortinas o fallas en sistemas de ventilación y nebulización. 

En muchos invernaderos, el control de estas variables se efectúa de manera manual e intermitente mediante termómetros analógicos o higrómetros aislados. Esta dinámica provoca:
- Falta de supervisión continua y en tiempo real las 24 horas del día.
- Retrasos severos en la identificación de estrés térmico o exceso de humedad relativa que afectan el desarrollo vegetal y propician enfermedades fúngicas o pérdidas de plántulas.
- Pérdida de trazabilidad histórica por zona y cultivo, impidiendo auditorías de calidad microclimática o análisis de eficiencia en la regulación ambiental.
- Ausencia de mecanismos predictivos o de alerta temprana automatizada que mitiguen desviaciones antes de alcanzar puntos críticos para cada cultivo.

### 1.2 Justificación
El desarrollo de **SIMOA (Sistema IoT de Monitoreo Ambiental para Invernaderos)** resuelve esta problemática integrando tecnologías de hardware libre, computación en el borde (Edge/IoT), comunicación eficiente basada en eventos (MQTT), procesamiento backend robusto en Python y visualización analítica moderna en React. 

La inclusión de un módulo de Inteligencia Artificial (algoritmo *Isolation Forest* y *Z-Score*) dota al sistema de capacidad innovadora, permitiendo identificar anomalías silenciosas (microdesviaciones o patrones erráticos en temperatura y humedad que no siempre cruzan los umbrales fijos pero reflejan fallos incipientes en la ventilación, extractores, nebulización o en los sensores). Este desarrollo optimiza la toma de decisiones en el invernadero y previene pérdidas productivas.

### 1.3 Objetivos

#### Objetivo General
Desarrollar un sistema IoT de monitoreo ambiental integral para invernaderos que permita registrar, transmitir, almacenar y visualizar mediciones de temperatura y humedad en tiempo real mediante sensores conectados a una plataforma web responsiva, incorporando configuración flexible de umbrales por zona y cultivo, gestión de alertas automatizadas y detección de anomalías mediante Inteligencia Artificial bajo metodología Scrum en un horizonte de 4 semanas (MVP).

#### Objetivos Específicos
1. **Diseñar la arquitectura IoT** por capas garantizando la interoperabilidad entre nodos de adquisición física, brokers de mensajería, backends y clientes web.
2. **Implementar el dispositivo electrónico de borde** empleando un microcontrolador ESP32 y un sensor digital de precisión DHT22 para el muestreo de temperatura y humedad.
3. **Configurar el protocolo de comunicación MQTT** sobre broker Eclipse Mosquitto con flujos de integración y supervisión en Node-RED.
4. **Desarrollar el backend en Python con FastAPI**, estructurado modularmente para la ingestión asíncrona de datos, autenticación JWT y persistencia en MySQL.
5. **Modelar e implementar la base de datos relacional** con esquemas optimizados para series de tiempo, dispositivos, sensores, alertas y configuraciones de umbrales.
6. **Construir el Dashboard Web en React y Tailwind CSS**, permitiendo al operador y al administrador consultar métricas actuales, gráficos históricos y estados de red.
7. **Integrar un módulo de Inteligencia Artificial (Isolation Forest con Scikit-learn)** para el análisis desatendido y detección de comportamientos anómalos.
8. **Ejecutar el plan de pruebas exhaustivo (unitarias, integración, estrés y hardware)** asegurando la estabilidad y robustez del MVP.

---

### 1.4 Alcances del Proyecto

#### Funcionalidades Incluidas (Alcance MVP)
1. **Gestión de dispositivos IoT:** Registro, identificación mediante código MAC/UUID, asignación de ubicación física y monitoreo de estado de conexión (Heartbeat/Keep-alive).
2. **Gestión de sensores:** Asociación lógica de sensores DHT22 a dispositivos, configuración de magnitudes físicas (°C, %HR) y calibración básica.
3. **Ingestión y telemetría MQTT:** Publicación periódica (cada 5 a 10 segundos) de lecturas empaquetadas en JSON hacia tópicos dedicados.
4. **Persistencia de mediciones:** Almacenamiento indexado con marca temporal precisa (timestamp ISO 8601).
5. **Dashboard ambiental interactivo:** Visualización en vivo (KPIs de temperatura y humedad, tacómetros, gráficos de líneas dinámicos, selector de rango de fechas).
6. **Motor de alertas reactivas:** Detección instantánea de superación de umbrales configurables (mínimos y máximos) con registro de eventos.
7. **Detección de anomalías por Machine Learning:** Módulo en Python que ejecuta periódicamente un modelo *Isolation Forest* para clasificar mediciones atípicas.
8. **Exportación de reportes:** Generación de informes históricos consolidados en formato CSV y PDF.

#### Funcionalidades Excluidas (Fases Futuras)
- Monitoreo de gases tóxicos o contaminantes (CO, CO2, formaldehído, partículas PM2.5).
- Control automatizado por lazo cerrado de actuadores (encendido de aires acondicionados o ventiladores).
- Aplicación móvil nativa en iOS/Android (se cubrirá con diseño web responsivo PWA).
- Geolocalización satelital por GPS o soporte multi-edificio en malla.
- Integración con servicios meteorológicos satelitales externos de terceros.

---

### 1.5 Personal Involucrado y Roles

| Nombre | Rol del Proyecto | Especialidad ADSO | Responsabilidad Técnica |
| :--- | :--- | :--- | :--- |
| **Luz Eliana Sánchez Tovar** | Desarrolladora del Proyecto (Full Stack & IoT) | Aprendiz ADSO | Análisis y especificación de requisitos (SRS), programación de firmware ESP32, desarrollo de backend en FastAPI, base de datos MySQL, módulo de IA y dashboard en React. |

---

### 1.6 Definiciones, Acrónimos y Abreviaturas

| Sigla / Término | Definición Técnica |
| :--- | :--- |
| **SIMOA** | Sistema IoT de Monitoreo Ambiental. |
| **IoT** | *Internet of Things* (Internet de las Cosas). |
| **MVP** | *Minimum Viable Product* (Producto Mínimo Viable). |
| **SRS** | *Software Requirements Specification* (Especificación de Requisitos de Software - IEEE 830). |
| **MQTT** | *Message Queuing Telemetry Transport* (Protocolo ligero de mensajería M2M basado en publicación/suscripción). |
| **Broker** | Servidor intermediario encargado de enrutar mensajes entre clientes MQTT (ej. Eclipse Mosquitto). |
| **ESP32** | SoC (System on a Chip) microcontrolador de 32 bits de Espressif con Wi-Fi y Bluetooth nativos. |
| **DHT22** | Sensor digital de temperatura y humedad con sensor capacitivo y termistor de alta precisión. |
| **Node-RED** | Herramienta de programación visual basada en flujos para conectar dispositivos de hardware y APIs. |
| **FastAPI** | Framework web moderno y de alto rendimiento para construir APIs con Python 3.8+ basado en estándares OpenAPI y tipos tipados. |
| **Isolation Forest** | Algoritmo de aprendizaje no supervisado de Machine Learning diseñado específicamente para detección de anomalías. |
| **JWT** | *JSON Web Token* (Estándar abierto RFC 7519 para transmisión segura de identidad entre partes). |

---

### 1.7 Referencias Normativas
- **IEEE Std 830-1998:** Práctica Recomendada para la Especificación de Requisitos de Software.
- **ISO/IEC/IEEE 29148:2018:** Ingeniería de Sistemas y Software - Procesos del ciclo de vida - Requisitos de ingeniería.
- **OASIS MQTT v3.1.1 / v5.0 Specification.**
- **RFC 7519:** JSON Web Token (JWT).
- **Guía Técnica de Proyectos Formativos SENA - ADSO (2026).**

---

### 1.8 Resumen Ejecutivo
El presente documento describe detalladamente la especificación formal del sistema SIMOA, cubriendo los requerimientos de usuario, funcionales, de interfaz, de seguridad, arquitectónicos y de datos. Este artefacto actúa como la línea base contractual y técnica para el desarrollo del MVP durante el ciclo de vida ágil establecido por el equipo formador del SENA CIES Regional Huila.

---

## 2. DESCRIPCIÓN GENERAL

### 2.1 Perspectiva del Producto
SIMOA es un sistema híbrido ciberfísico autónomo compuesto por tres subsistemas integrados:
1. **Subsistema Físico de Telemetría (Edge):** Hardware ESP32 + DHT22 encargado de capturar lecturas en el ambiente y emitirlas hacia la red de datos vía Wi-Fi.
2. **Subsistema de Ingestión y Reglas (Middleware/Backend):** Broker Mosquitto conectado a canalizadores Node-RED y a la API central desarrollada en Python/FastAPI, con persistencia en MySQL y rutinas en Scikit-learn.
3. **Subsistema de Presentación y Auditoría (Frontend):** Panel de control web Single Page Application (SPA) en React accesible desde cualquier navegador compatible.

### 2.2 Características de los Usuarios

| Perfil de Usuario | Nivel Técnico | Responsabilidades en SIMOA |
| :--- | :--- | :--- |
| **Superadministrador** | Plataforma | Gestiona organizaciones, licencias y auditoría de plataforma. Para consultar datos operativos necesita una autorización temporal de soporte y actúa dentro de su alcance. |
| **Administrador** | Organización | Gestiona usuarios, zonas, dispositivos, sensores, umbrales, mantenimiento, alertas, analítica y reportes de su organización. El simulador está habilitado en la organización demo. |
| **Operador** | Invernaderos asignados | Consulta temperatura y humedad, atiende alertas, revisa el histórico y descarga reportes según los permisos otorgados en cada invernadero. |

Las migraciones `023` y `024` incorporan las organizaciones, el perfil de plataforma, las asignaciones por invernadero y las sesiones de soporte. La tabla anterior refleja el control de acceso vigente. Los diagramas y referencias a actores de etapas anteriores se conservan como historial del diseño. El [informe del Sprint 4](INFORME_SPRINT_04.md) recoge la validación de aislamiento y permisos.

### 2.3 Restricciones Técnicas y Operativas
- **Tiempo de entrega:** 4 semanas estrictas según cronograma Scrum.
- **Conectividad:** Los nodos ESP32 requieren acceso a red Wi-Fi 802.11 b/g/n en banda 2.4 GHz.
- **Broker MQTT:** Debe estar desplegado en el mismo segmento de red local o contar con IP estática / DNS público accesible por los microcontroladores.
- **Consumo de recursos:** El algoritmo de IA debe ejecutarse como tarea en segundo plano (Background Task) para no degradar el tiempo de respuesta del servidor web.

### 2.4 Suposiciones y Dependencias
- Se asume suministro eléctrico estable en las ubicaciones de los nodos sensores vía adaptadores USB 5V 1A.
- Se cuenta con sensores DHT22 calibrados de fábrica con tolerancia de ±0.5 °C en temperatura y ±2% en humedad relativa.

---

## 3. REQUISITOS ESPECÍFICOS DEL SISTEMA

### 3.1 Requisitos Comunes de las Interfaces

#### 3.1.1 Interfaces de Usuario (UI)
- **IU-01:** La aplicación web debe estar basada en un diseño responsivo con Tailwind CSS que se adapte a resoluciones de Smartphone (375px+), Tablet (768px+) y Desktop (1080p+).
- **IU-02:** El panel debe actualizar los indicadores de temperatura y humedad en tiempo real sin requerir recargar la página web (usando polling corto o WebSockets).
- **IU-03:** Los estados de los dispositivos deben reflejarse mediante códigos de colores normalizados: Verde (Normal/En línea), Amarillo (Advertencia/Anomalía IA), Rojo (Alerta Crítica/Fuera de Rango), Gris (Desconectado/Offline).
- **IU-04:** Las tablas de datos deben permitir ordenamiento por columnas, filtrado por fecha y paginación rápida de mediciones.

#### 3.1.2 Interfaces de Hardware (IH)
- **IH-01 (ESP32):** Conexión física mediante buses GPIO digitales con resistencia *pull-up* de 4.7kΩ a 10kΩ en la línea de datos del sensor DHT22.
- **IH-02 (Computadores/Terminales):** Acceso mediante navegadores modernos con aceleración gráfica Canvas para el renderizado fluido de gráficas con Chart.js.

#### 3.1.3 Interfaces de Software (IS)
- **IS-01 (Base de Datos):** Conexión segura PyMySQL entre FastAPI y el motor relacional local **MariaDB 10.4.32** (compatible con MySQL / MySQL 8.4 en Docker Compose).
- **IS-02 (Broker MQTT):** Interoperabilidad con Eclipse Mosquitto bajo la especificación MQTT 3.1.1 con autenticación por usuario y contraseña.
- **IS-03 (Node-RED):** Integración por flujo mediante nodos MQTT In y peticiones HTTP Request hacia los endpoints de ingestión de FastAPI.

#### 3.1.4 Interfaces de Comunicación (IC)
- **IC-01:** Transmisión de telemetría IoT sobre TCP/IP utilizando el puerto estándar MQTT 1883 (o seguro 8883 con TLS).
- **IC-02:** Acceso al API REST bajo protocolo HTTPS mediante peticiones asíncronas con payloads en formato JSON estándar.

---

### 3.2 Diagramas de Casos de Uso

#### 3.2.1 Diagrama de Casos de Uso General

El siguiente diagrama UML representa de manera general las funcionalidades del sistema **SIMOA**, los límites del sistema y la interacción de todos los actores (**Usuario**, **Administrador**, **Técnico de Mantenimiento**, **Supervisor** y **Dispositivo IoT ESP32**), sirviendo como referencia base para los diagramas individuales:

![Diagrama de Casos de Uso General - Sistema SIMOA](./diagrams/cug-general.png)

---

#### 3.2.2 Diagramas de Casos de Uso Específicos por Historia de Usuario (CU-01 a CU-13)

A continuación se presenta un diagrama UML individual por cada una de las 13 historias de usuario (`HU-01` a `HU-13`), manteniendo correspondencia directa con el diagrama general:

##### CU-01: Iniciar sesión en plataforma (HU-01)
- **Código del caso de uso:** `CU-01`
- **Nombre del caso de uso:** Iniciar sesión en plataforma
- **Historia de usuario relacionada:** `HU-01`
- **Caso de uso general relacionado:** CUG-01: Autenticarse en plataforma

![Diagrama UML CU-01 - Iniciar sesión en plataforma](./diagrams/cu-01.png)

---

##### CU-02: Registrar dispositivo IoT (HU-02)
- **Código del caso de uso:** `CU-02`
- **Nombre del caso de uso:** Registrar dispositivo IoT
- **Historia de usuario relacionada:** `HU-02`
- **Caso de uso general relacionado:** CUG-05: Gestionar dispositivos y sensores

![Diagrama UML CU-02 - Registrar dispositivo IoT](./diagrams/cu-02.png)

---

##### CU-03: Asignar ubicación física a dispositivos (HU-03)
- **Código del caso de uso:** `CU-03`
- **Nombre del caso de uso:** Asignar ubicación física a dispositivos
- **Historia de usuario relacionada:** `HU-03`
- **Caso de uso general relacionado:** CUG-05: Gestionar dispositivos y sensores

![Diagrama UML CU-03 - Asignar ubicación física a dispositivos](./diagrams/cu-03.png)

---

##### CU-04: Asociar sensores DHT22 a dispositivos (HU-04)
- **Código del caso de uso:** `CU-04`
- **Nombre del caso de uso:** Asociar sensores DHT22 a dispositivos
- **Historia de usuario relacionada:** `HU-04`
- **Caso de uso general relacionado:** CUG-05: Gestionar dispositivos y sensores

![Diagrama UML CU-04 - Asociar sensores DHT22 a dispositivos](./diagrams/cu-04.png)

---

##### CU-05: Visualizar temperatura actual en tiempo real (HU-05)
- **Código del caso de uso:** `CU-05`
- **Nombre del caso de uso:** Visualizar temperatura actual en tiempo real
- **Historia de usuario relacionada:** `HU-05`
- **Caso de uso general relacionado:** CUG-03: Visualizar temperatura y humedad en vivo

![Diagrama UML CU-05 - Visualizar temperatura actual en tiempo real](./diagrams/cu-05.png)

---

##### CU-06: Visualizar humedad relativa actual en tiempo real (HU-06)
- **Código del caso de uso:** `CU-06`
- **Nombre del caso de uso:** Visualizar humedad relativa actual en tiempo real
- **Historia de usuario relacionada:** `HU-06`
- **Caso de uso general relacionado:** CUG-03: Visualizar temperatura y humedad en vivo

![Diagrama UML CU-06 - Visualizar humedad relativa actual en tiempo real](./diagrams/cu-06.png)

---

##### CU-07: Consultar historial de mediciones por rango de fechas (HU-07)
- **Código del caso de uso:** `CU-07`
- **Nombre del caso de uso:** Consultar historial de mediciones por rango de fechas
- **Historia de usuario relacionada:** `HU-07`
- **Caso de uso general relacionado:** CUG-04: Consultar históricos y gráficas

![Diagrama UML CU-07 - Consultar historial de mediciones por rango de fechas](./diagrams/cu-07.png)

---

##### CU-08: Configurar umbrales mínimos y máximos (HU-08)
- **Código del caso de uso:** `CU-08`
- **Nombre del caso de uso:** Configurar umbrales mínimos y máximos
- **Historia de usuario relacionada:** `HU-08`
- **Caso de uso general relacionado:** CUG-06: Configurar umbrales de alerta

![Diagrama UML CU-08 - Configurar umbrales mínimos y máximos](./diagrams/cu-08.png)

---

##### CU-09: Recibir alertas visibles en tiempo real (HU-09)
- **Código del caso de uso:** `CU-09`
- **Nombre del caso de uso:** Recibir alertas visibles en tiempo real
- **Historia de usuario relacionada:** `HU-09`
- **Caso de uso general relacionado:** CUG-07: Gestionar y recibir alertas

![Diagrama UML CU-09 - Recibir alertas visibles en tiempo real](./diagrams/cu-09.png)

---

##### CU-10: Consultar estado de conexión de los nodos ESP32 (HU-10)
- **Código del caso de uso:** `CU-10`
- **Nombre del caso de uso:** Consultar estado de conexión de los nodos ESP32
- **Historia de usuario relacionada:** `HU-10`
- **Caso de uso general relacionado:** CUG-10: Consultar estado de conexión ESP32

![Diagrama UML CU-10 - Consultar estado de conexión de los nodos ESP32](./diagrams/cu-10.png)

---

##### CU-11: Visualizar gráficos de líneas dinámicos (HU-11)
- **Código del caso de uso:** `CU-11`
- **Nombre del caso de uso:** Visualizar gráficos de líneas dinámicos
- **Historia de usuario relacionada:** `HU-11`
- **Caso de uso general relacionado:** CUG-04: Consultar históricos y gráficas

![Diagrama UML CU-11 - Visualizar gráficos de líneas dinámicos](./diagrams/cu-11.png)

---

##### CU-12: Exportar mediciones a archivo CSV (HU-12)
- **Código del caso de uso:** `CU-12`
- **Nombre del caso de uso:** Exportar mediciones a archivo CSV
- **Historia de usuario relacionada:** `HU-12`
- **Caso de uso general relacionado:** CUG-09: Exportar reportes en CSV

![Diagrama UML CU-12 - Exportar mediciones a archivo CSV](./diagrams/cu-12.png)

---

##### CU-13: Visualizar anomalías detectadas por IA (HU-13)
- **Código del caso de uso:** `CU-13`
- **Nombre del caso de uso:** Visualizar anomalías detectadas por IA
- **Historia de usuario relacionada:** `HU-13`
- **Caso de uso general relacionado:** CUG-08: Visualizar anomalías con IA

![Diagrama UML CU-13 - Visualizar anomalías detectadas por IA](./diagrams/cu-13.png)

---

#### 3.2.3 Tabla de Trazabilidad (Historias de Usuario, Actores y Casos de Uso)

| Historia de usuario | Actor | Caso de uso | Caso de uso general relacionado |
| :--- | :--- | :--- | :--- |
| **HU-01:** Iniciar sesión con credenciales seguras | Administrador / Usuario / Técnico / Supervisor | **CU-01:** Iniciar sesión en plataforma | Autenticarse en plataforma |
| **HU-02:** Registrar dispositivos IoT | Administrador | **CU-02:** Registrar dispositivo IoT | Gestionar dispositivos y sensores |
| **HU-03:** Asignar ubicación física a dispositivos | Administrador | **CU-03:** Asignar ubicación física a dispositivos | Gestionar dispositivos y sensores |
| **HU-04:** Asociar sensores DHT22 a cada nodo | Administrador | **CU-04:** Asociar sensores DHT22 a dispositivos | Gestionar dispositivos y sensores |
| **HU-05:** Visualizar temperatura actual en tiempo real | Usuario (Operador) / Supervisor | **CU-05:** Visualizar temperatura actual en tiempo real | Visualizar temperatura y humedad en vivo |
| **HU-06:** Visualizar humedad relativa actual | Usuario (Operador) / Supervisor | **CU-06:** Visualizar humedad relativa actual en tiempo real | Visualizar temperatura y humedad en vivo |
| **HU-07:** Consultar historial de mediciones por rango de fechas | Usuario (Operador) / Supervisor | **CU-07:** Consultar historial de mediciones por rango de fechas | Consultar históricos y gráficas |
| **HU-08:** Configurar umbrales mínimos y máximos | Administrador | **CU-08:** Configurar umbrales mínimos y máximos | Configurar umbrales de alerta |
| **HU-09:** Recibir alertas visibles en tiempo real | Usuario (Operador) / Supervisor / Administrador | **CU-09:** Recibir alertas visibles en tiempo real | Gestionar y recibir alertas |
| **HU-10:** Consultar estado de conexión de los nodos ESP32 | Administrador / Técnico de Mantenimiento | **CU-10:** Consultar estado de conexión de los nodos ESP32 | Consultar estado de conexión ESP32 |
| **HU-11:** Visualizar gráficos de líneas dinámicos | Usuario (Operador) / Supervisor | **CU-11:** Visualizar gráficos de líneas dinámicos | Consultar históricos y gráficas |
| **HU-12:** Exportar mediciones a archivo CSV | Administrador / Supervisor | **CU-12:** Exportar mediciones a archivo CSV | Exportar reportes en CSV |
| **HU-13:** Visualizar anomalías detectadas por IA | Usuario (Operador) / Supervisor / Administrador | **CU-13:** Visualizar anomalías detectadas por IA | Visualizar anomalías con IA |

---

### 3.3 Catálogo y Fichas Técnicas de Requerimientos Funcionales

| Código | Requisito Funcional | Prioridad | Módulo |
| :--- | :--- | :--- | :--- |
| **RF-01** | Autenticación y Control de Acceso por Roles (JWT) | Alta | Seguridad |
| **RF-02** | Registro y Administración de Dispositivos IoT | Alta | Dispositivos |
| **RF-03** | Asignación de Nombres, Códigos y Ubicaciones Físicas | Media | Dispositivos |
| **RF-04** | Registro y Vinculación de Sensores DHT22 | Alta | Sensores |
| **RF-05** | Configuración de Magnitudes y Variables Monitoreadas | Media | Sensores |
| **RF-06** | Ingestión y Recepción Continua de Telemetría por MQTT | Alta | Comunicaciones |
| **RF-07** | Almacenamiento Persistente de Mediciones en Base de Datos | Alta | Persistencia |
| **RF-08** | Visualización en Tiempo Real de la Temperatura Actual (°C) | Alta | Dashboard |
| **RF-09** | Visualización en Tiempo Real de la Humedad Relativa (%HR) | Alta | Dashboard |
| **RF-10** | Consulta y Filtrado Histórico de Mediciones | Alta | Históricos |
| **RF-11** | Generación de Gráficos de Tendencia Dinámicos | Alta | Analítica |
| **RF-12** | Configuración de Umbrales Mínimos y Máximos de Alerta | Alta | Alertas |
| **RF-13** | Detección Automática y Emisión de Alertas por Desborde | Alta | Alertas |
| **RF-14** | Bitácora y Registro Histórico de Eventos de Alerta | Media | Alertas |
| **RF-15** | Detección de Caídas de Red y Dispositivos Desconectados | Media | Monitoreo |
| **RF-16** | Generación y Descarga de Reportes Ambientales | Media | Reportes |
| **RF-17** | Exportación de Datos en Formato Tabular CSV | Media | Reportes |
| **RF-18** | Detección de Anomalías Estadísticas mediante IA (Isolation Forest) | Alta | Inteligencia Artificial |
| **RF-19** | Monitoreo y Marcación Visual del Estado de Conexión | Alta | Dashboard |
| **RF-20** | Ficha Técnica Detallada e Historial por Dispositivo | Media | Dispositivos |

> **Balance de adaptación al alcance exclusivo de Invernaderos:**
> - **17 requerimientos conservados sin modificaciones:** RF-01, RF-02, RF-04, RF-05, RF-06, RF-07, RF-08, RF-09, RF-10, RF-11, RF-13, RF-14, RF-15, RF-16, RF-17, RF-19 y RF-20.
> - **3 requerimientos adaptados:** RF-03 (zonas exclusivas de invernadero), RF-12 (umbrales por zona y cultivo) y RF-18 (detección de anomalías agronómicas en invernadero).
> - **0 requerimientos eliminados.**
> - **20 requerimientos funcionales en total.**

---

#### Fichas Técnicas Detalladas de Requerimientos Funcionales (RF-01 al RF-20)

##### Ficha RF-01: Autenticación y Control de Acceso por Roles
| Campo | Especificación |
| :--- | :--- |
| **Identificador:** | **RF-01** |
| **Nombre:** | Inicio de Sesión y Autenticación Segura |
| **Tipo:** | Necesario |
| **¿Crítico?:** | Sí |
| **Prioridad:** | Alta |
| **Requerimientos asociados:** | RF-02, RF-05, RF-12, RF-13 |
| **Descripción:** | El sistema valida la identidad con el correo electrónico y una contraseña almacenada mediante hash bcrypt. Emite un JWT firmado y comprueba los permisos según el perfil vigente, el ámbito de organización e invernadero y la autorización de soporte cuando corresponda. |
| **Entradas:** | Correo electrónico, Contraseña en texto plano. |
| **Salidas:** | Token JWT de acceso, datos del perfil (nombre, rol), mensaje de confirmación o error de autenticación. |
| **Flujo Principal:** | 1. El usuario accede a la pantalla de Login e ingresa credenciales.<br>2. El sistema consulta la base de datos y compara el hash bcrypt.<br>3. Al autenticar con éxito, se genera el JWT con vigencia de 8 horas.<br>4. El frontend almacena el token y redirige al Dashboard correspondiente. |
| **Manejo Anormal:** | - Credenciales erróneas: Mostrar *"Correo o contraseña incorrectos"*; denegar acceso.<br>- Usuario inactivo: Mostrar *"Cuenta deshabilitada. Contacte al administrador"*. |
| **Reglas de Negocio:** | RN-01: Contraseñas con longitud mínima de 8 caracteres.<br>RN-02: Acceso protegido por token Bearer en todas las rutas privadas. |
| **Criterios de Aceptación:** | 1. Usuario registrado accede en menos de 1 segundo.<br>2. Credenciales inválidas no exponen detalles internos.<br>3. Redirección automática según rol. |

##### Ficha RF-02: Registro y Administración de Dispositivos IoT
| Campo | Especificación |
| :--- | :--- |
| **Identificador:** | **RF-02** |
| **Nombre:** | Registro y Administración de Dispositivos IoT |
| **Tipo:** | Necesario |
| **¿Crítico?:** | Sí |
| **Prioridad:** | Alta |
| **Requerimientos asociados:** | RF-01, RF-03, RF-04, RF-19, RF-20 |
| **Descripción:** | El sistema debe permitir al Administrador registrar, consultar, actualizar y desactivar nodos microcontroladores (ESP32, ESP8266 o Gateways), validando su dirección MAC única y generando sus credenciales MQTT. |
| **Entradas:** | Nombre del nodo, dirección MAC (`AA:BB:CC:DD:EE:FF`), tipo de dispositivo, versión de firmware, ubicación asignada. |
| **Salidas:** | Registro persistido del dispositivo, `mqtt_client_id`, tópico asignado (`simoa/dispositivos/{codigo}/telemetria`) y confirmación en la UI. |
| **Flujo Principal:** | 1. El Administrador accede al módulo de Dispositivos y selecciona *Nuevo Dispositivo*.<br>2. Ingresa los datos técnicos y selecciona la ubicación.<br>3. El sistema valida el formato y unicidad de la dirección MAC.<br>4. Se crea el registro en estado `ONLINE`/`PENDIENTE` y se habilita para vincular sensores. |
| **Manejo Anormal:** | - MAC duplicada o con formato inválido: Rechazar el registro y mostrar *"La dirección MAC ya existe o no tiene formato válido"*.<br>- Campos obligatorios vacíos: Resaltar campos requeridos. |
| **Reglas de Negocio:** | RN-03: No se permite eliminar físicamente un dispositivo con historial de mediciones; debe desactivarse lógicamente. |
| **Criterios de Aceptación:** | 1. El nuevo nodo aparece inmediatamente en el inventario.<br>2. No se permiten dos nodos con la misma dirección MAC. |

##### Ficha RF-03: Asignación de Nombres, Códigos y Ubicaciones Físicas
| Campo | Especificación |
| :--- | :--- |
| **Identificador:** | **RF-03** |
| **Nombre:** | Asignación de Nombres, Códigos y Ubicaciones Físicas |
| **Tipo:** | Necesario |
| **¿Crítico?:** | No |
| **Prioridad:** | Media |
| **Requerimientos asociados:** | RF-02, RF-08, RF-09, RF-10 |
| **Descripción:** | El sistema debe permitir asociar o reasignar cada dispositivo IoT a un invernadero o zona interna de monitoreo catalogada (Invernadero, Germinación, Cultivo, Climatización, Fertirriego, Propagación, Semillero, Vivero o Zona de Monitoreo) con código de área y nombre descriptivo. |
| **Entradas:** | ID del dispositivo, `ubicacion_id`, nombre descriptivo y código de área (`AREA-01`). |
| **Salidas:** | Dispositivo vinculado a la ubicación seleccionada y actualización de filtros en el Dashboard. |
| **Flujo Principal:** | 1. El Administrador abre la ficha o edición del dispositivo.<br>2. Selecciona una ubicación física existente del catálogo.<br>3. Confirma la asignación.<br>4. El sistema actualiza la llave foránea `ubicacion_id` y refleja el cambio en el panel de monitoreo. |
| **Manejo Anormal:** | - Ubicación inexistente o inactiva: Bloquear guardado y notificar error de integridad referencial. |
| **Reglas de Negocio:** | RN-04: Todo dispositivo activo debe estar asociado obligatoriamente a una única ubicación física vigente. |
| **Criterios de Aceptación:** | 1. El Dashboard agrupa las lecturas bajo el nombre de la nueva ubicación.<br>2. El histórico conserva la trazabilidad de ubicación. |

##### Ficha RF-04: Registro y Vinculación de Sensores DHT22
| Campo | Especificación |
| :--- | :--- |
| **Identificador:** | **RF-04** |
| **Nombre:** | Registro y Vinculación de Sensores Ambientales |
| **Tipo:** | Necesario |
| **¿Crítico?:** | Sí |
| **Prioridad:** | Alta |
| **Requerimientos asociados:** | RF-02, RF-05, RF-06, RF-12 |
| **Descripción:** | El sistema debe permitir registrar sondas ambientales (DHT22, BME280, SHT31) y vincularlas a un nodo IoT específico, almacenando su fecha de instalación, última calibración y estado operativo. |
| **Entradas:** | `dispositivo_id`, tipo de sensor (`DHT22`/`BME280`/`SHT31`), variables medidas, fecha de instalación y última calibración. |
| **Salidas:** | Sensor creado y vinculado al nodo padre, habilitado para recibir telemetría. |
| **Flujo Principal:** | 1. El Administrador selecciona un nodo IoT registrado.<br>2. Selecciona *Asociar Sensor* e indica modelo y fecha de calibración.<br>3. El sistema registra el sensor en estado `ACTIVO` y le asigna límites ambientales por defecto.<br>4. El nodo queda listo para ingestar lecturas de esa sonda. |
| **Manejo Anormal:** | - Dispositivo padre inexistente o inactivo: Impedir vinculación y mostrar alerta de validación. |
| **Reglas de Negocio:** | RN-05: Un sensor en estado `FALLA` o `CALIBRACION` no debe disparar alertas de producción hasta reactivarse. |
| **Criterios de Aceptación:** | 1. El sensor aparece listado dentro de la ficha del nodo ESP32.<br>2. Se registran sus unidades (`°C` y `%RH`). |

##### Ficha RF-05: Configuración de Magnitudes y Variables Monitoreadas
| Campo | Especificación |
| :--- | :--- |
| **Identificador:** | **RF-05** |
| **Nombre:** | Configuración de Magnitudes y Variables Monitoreadas |
| **Tipo:** | Necesario |
| **¿Crítico?:** | No |
| **Prioridad:** | Media |
| **Requerimientos asociados:** | RF-04, RF-08, RF-09, RF-12 |
| **Descripción:** | El sistema debe permitir definir qué variables físicas (temperatura en `°C`, humedad relativa en `%RH` o ambas) captura cada sensor vinculado y sus unidades de visualización. |
| **Entradas:** | ID del sensor, arreglo de variables (`temperatura`, `humedad`), unidad de temperatura y unidad de humedad. |
| **Salidas:** | Configuración de variables actualizada y reflejada en tarjetas y gráficas del Dashboard. |
| **Flujo Principal:** | 1. El Administrador edita la configuración del sensor.<br>2. Marca las magnitudes activas para monitoreo.<br>3. Guarda los cambios.<br>4. La UI y el motor de validación ajustan el procesamiento según las variables habilitadas. |
| **Manejo Anormal:** | - Ninguna variable seleccionada: Mostrar *"Debe seleccionar al menos una variable ambiental"*. |
| **Reglas de Negocio:** | RN-06: Las unidades estándar del sistema son grados Celsius (`°C`) y porcentaje de humedad relativa (`%RH`). |
| **Criterios de Aceptación:** | 1. Solo las variables configuradas se exigen en la validación del payload.<br>2. Los gráficos respetan las unidades configuradas. |

##### Ficha RF-06: Ingestión de Mediciones vía MQTT
| Campo | Especificación |
| :--- | :--- |
| **Identificador:** | **RF-06** |
| **Nombre:** | Ingestión y Recepción Continua de Telemetría por MQTT |
| **Tipo:** | Necesario |
| **¿Crítico?:** | Sí |
| **Prioridad:** | Alta |
| **Requerimientos asociados:** | RF-07, RF-08, RF-09, RF-13, RF-15 |
| **Descripción:** | El sistema debe suscribirse a los tópicos MQTT designados (`simoa/dispositivos/+/telemetria`) en el broker Mosquitto para recibir paquetes de telemetría emitidos por los nodos ESP32. |
| **Entradas:** | Mensaje MQTT en formato JSON conteniendo: `{ "codigo": "ESP32-01", "temperatura": 24.5, "humedad": 65.2, "timestamp": 1794575000 }`. |
| **Salidas:** | Mensaje recibido en el backend, validado y enrutado hacia el hilo de persistencia y al motor de reglas. |
| **Flujo Principal:** | 1. El ESP32 toma lecturas del DHT22 y publica el JSON en el broker.<br>2. El cliente MQTT del backend captura el mensaje publicado.<br>3. Se comprueba que el código del dispositivo exista en la base de datos.<br>4. Se despachan los valores a almacenamiento (RF-07) y evaluación de alertas (RF-13). |
| **Manejo Anormal:** | - Payload JSON malformado: Registrar en cola DLQ / log de errores y descartar paquete.<br>- Dispositivo no reconocido: Registrar evento de nodo no autorizado. |
| **Reglas de Negocio:** | RN-07: Solo procesar paquetes de dispositivos activos.<br>RN-08: Intervalo nominal de recepción: 2.5 a 5 segundos. |
| **Criterios de Aceptación:** | 1. El broker recibe y despacha paquetes sin pérdidas a 1 msg/seg por nodo.<br>2. El backend procesa el payload en menos de 100 ms. |

##### Ficha RF-07: Almacenamiento Persistente de Mediciones en Base de Datos
| Campo | Especificación |
| :--- | :--- |
| **Identificador:** | **RF-07** |
| **Nombre:** | Almacenamiento Persistente de Mediciones en Base de Datos |
| **Tipo:** | Necesario |
| **¿Crítico?:** | Sí |
| **Prioridad:** | Alta |
| **Requerimientos asociados:** | RF-06, RF-10, RF-11, RF-16, RF-18 |
| **Descripción:** | El sistema debe persistir cada medición válida recibida en la base de datos temporal/relacional con marca de tiempo UTC, identificador de sensor, temperatura, humedad y resultado de evaluación. |
| **Entradas:** | Medición validada (`sensor_id`, `temperatura`, `humedad`, `fecha_hora`, `es_fuera_de_umbral`, `score_anomalia_ia`). |
| **Salidas:** | Registro insertado de forma atómica con clave primaria única y confirmado para consultas históricas. |
| **Flujo Principal:** | 1. El consumidor de telemetría recibe el payload validado desde RF-06.<br>2. Enriquece el registro con timestamp UTC y banderas de umbral/IA.<br>3. Ejecuta la inserción indexada por `(sensor_id, fecha_hora)`.<br>4. Libera el evento hacia los suscriptores en vivo. |
| **Manejo Anormal:** | - Fallo temporal de conexión a BD: Encolar en memoria/buffer local y reintentar inserción con *backoff* exponencial sin perder lecturas. |
| **Reglas de Negocio:** | RN-09: Toda medición almacenada es inmutable para preservar la integridad de auditoría. |
| **Criterios de Aceptación:** | 1. El 100% de las lecturas válidas quedan consultables en histórico.<br>2. La inserción unitaria tarda menos de 50 ms. |

##### Ficha RF-08: Visualización en Tiempo Real de la Temperatura Actual (°C)
| Campo | Especificación |
| :--- | :--- |
| **Identificador:** | **RF-08** |
| **Nombre:** | Visualización en Tiempo Real de la Temperatura Actual (°C) |
| **Tipo:** | Necesario |
| **¿Crítico?:** | Sí |
| **Prioridad:** | Alta |
| **Requerimientos asociados:** | RF-05, RF-06, RF-09, RF-12, RF-13 |
| **Descripción:** | El Dashboard principal debe mostrar de forma inmediata la temperatura actual en grados Celsius (`°C`) del recinto seleccionado, su rango óptimo, puntaje Z-Score y estado (`NOMINAL` o `FUERA DE RANGO`). |
| **Entradas:** | Última medición del sensor activo para la ubicación seleccionada y sus límites térmicos. |
| **Salidas:** | Tarjeta KPI actualizada dinámicamente con valor numérico, barra de progreso y etiqueta de estado. |
| **Flujo Principal:** | 1. El usuario selecciona una ubicación en el Dashboard.<br>2. La interfaz recibe la última lectura vía stream en vivo.<br>3. Compara la temperatura con `temp_min` y `temp_max`.<br>4. Renderiza el valor en `°C` y colorea el indicador en verde nominal o rojo si excede el rango. |
| **Manejo Anormal:** | - Sin lecturas recientes o sensor desconectado: Mostrar `-- °C` y estado de espera sin romper el renderizado. |
| **Reglas de Negocio:** | RN-10: Los valores deben mostrarse con precisión de al menos un decimal (`0.0 °C`). |
| **Criterios de Aceptación:** | 1. La tarjeta se actualiza automáticamente con cada nuevo tick de telemetría.<br>2. Refleja `FUERA DE RANGO` inmediatamente al superar el umbral. |

##### Ficha RF-09: Visualización en Tiempo Real de la Humedad Relativa (%HR)
| Campo | Especificación |
| :--- | :--- |
| **Identificador:** | **RF-09** |
| **Nombre:** | Visualización en Tiempo Real de la Humedad Relativa (%HR) |
| **Tipo:** | Necesario |
| **¿Crítico?:** | Sí |
| **Prioridad:** | Alta |
| **Requerimientos asociados:** | RF-05, RF-06, RF-08, RF-12, RF-13 |
| **Descripción:** | El Dashboard principal debe mostrar la humedad relativa actual (`%RH`) del recinto seleccionado, indicando su banda permitida, Z-Score higrométrico y estado dinámico (`NOMINAL` o `FUERA DE RANGO`). |
| **Entradas:** | Última medición de humedad del sensor activo y límites `hum_min` / `hum_max`. |
| **Salidas:** | Tarjeta KPI de humedad actualizada con porcentaje, barra proporcional y estado en tiempo real. |
| **Flujo Principal:** | 1. El usuario visualiza el tablero principal.<br>2. El sistema toma la lectura de humedad más reciente.<br>3. Evalúa si `humedad < hum_min` o `humedad > hum_max`.<br>4. Actualiza el indicador visual a `NOMINAL` o `FUERA DE RANGO`. |
| **Manejo Anormal:** | - Lectura fuera de rango físico (`< 0%` o `> 100%`): Descartar como trama corrupta y notificar anomalía de sensor. |
| **Reglas de Negocio:** | RN-11: La humedad debe presentarse en `%RH` con banda óptima visible para el operador. |
| **Criterios de Aceptación:** | 1. Cambio automático entre `NOMINAL` y `FUERA DE RANGO` al variar la humedad.<br>2. Actualización sincronizada con la tarjeta de temperatura. |

##### Ficha RF-10: Consulta y Filtrado Histórico de Mediciones
| Campo | Especificación |
| :--- | :--- |
| **Identificador:** | **RF-10** |
| **Nombre:** | Consulta y Filtrado Histórico de Mediciones |
| **Tipo:** | Necesario |
| **¿Crítico?:** | Sí |
| **Prioridad:** | Alta |
| **Requerimientos asociados:** | RF-07, RF-11, RF-16, RF-17 |
| **Descripción:** | El sistema debe permitir consultar mediciones históricas filtrando por ubicación, dispositivo/sensor y rango de fechas (inicio y fin), mostrando estadísticas consolidadas y tabla paginada. |
| **Entradas:** | `fecha_inicio`, `fecha_fin`, `ubicacion_id` o `sensor_id`. |
| **Salidas:** | Listado tabular de mediciones filtradas y resumen estadístico (mínimo, máximo, promedio, desviación estándar y cumplimiento). |
| **Flujo Principal:** | 1. El usuario ingresa al módulo de Analítica Histórica.<br>2. Selecciona el rango de fechas y el nodo o ubicación.<br>3. El sistema consulta los registros indexados y calcula las métricas agregadas.<br>4. Presenta la tabla ordenada cronológicamente. |
| **Manejo Anormal:** | - `fecha_inicio > fecha_fin`: Mostrar advertencia *"La fecha inicial no puede ser mayor a la final"*.<br>- Sin resultados en el rango: Mostrar estado vacío informativo. |
| **Reglas de Negocio:** | RN-12: Las consultas deben ejecutarse paginadas o virtualizadas para no degradar el navegador. |
| **Criterios de Aceptación:** | 1. Filtrado preciso dentro del rango seleccionado.<br>2. Cálculo correcto de promedios, mínimos y máximos. |

##### Ficha RF-11: Generación de Gráficos de Tendencia Dinámicos
| Campo | Especificación |
| :--- | :--- |
| **Identificador:** | **RF-11** |
| **Nombre:** | Generación de Gráficos de Tendencia Dinámicos |
| **Tipo:** | Necesario |
| **¿Crítico?:** | No |
| **Prioridad:** | Alta |
| **Requerimientos asociados:** | RF-08, RF-09, RF-10, RF-18 |
| **Descripción:** | El sistema debe renderizar gráficos de líneas interactivos en SVG que muestren la evolución temporal de temperatura y humedad, superponiendo líneas de umbral y marcadores de anomalías. |
| **Entradas:** | Serie temporal de mediciones, límites operacionales y puntos marcados como anómalos. |
| **Salidas:** | Gráfica interactiva con tooltips informativos por punto, leyenda y líneas de referencia de umbral. |
| **Flujo Principal:** | 1. El módulo recibe el arreglo ordenado de mediciones.<br>2. Calcula escalas dinámicas para los ejes de tiempo y magnitud.<br>3. Dibuja las curvas de temperatura y humedad junto con las bandas límite.<br>4. Resalta puntos anómalos o fuera de rango para inspección visual. |
| **Manejo Anormal:** | - Menos de 2 puntos disponibles: Mostrar mensaje de recolección inicial en curso sin error gráfico. |
| **Reglas de Negocio:** | RN-13: El gráfico debe adaptarse responsivamente al ancho de escritorio y dispositivos móviles. |
| **Criterios de Aceptación:** | 1. Al pasar el cursor se muestra fecha, hora, temperatura, humedad y estado.<br>2. Se actualiza suavemente sin parpadeos. |

##### Ficha RF-12: Configuración de Umbrales Mínimos y Máximos de Alerta
| Campo | Especificación |
| :--- | :--- |
| **Identificador:** | **RF-12** |
| **Nombre:** | Configuración de Límites y Umbrales Ambientales |
| **Tipo:** | Necesario |
| **¿Crítico?:** | Sí |
| **Prioridad:** | Alta |
| **Requerimientos asociados:** | RF-05, RF-13, RF-14 |
| **Descripción:** | El sistema debe permitir al Administrador definir rangos permitidos (temperatura mínima/máxima/crítica y humedad mínima/máxima/crítica) para cada sensor o zona del invernadero, considerando que distintos cultivos requieren distintos rangos óptimos (sin imponer valores universales obligatorios). |
| **Entradas:** | ID del sensor, `temp_min`, `temp_max`, `hum_min`, `hum_max`, límites críticos. |
| **Salidas:** | Registro de configuración actualizado, mensaje de confirmación en la UI. |
| **Flujo Principal:** | 1. El administrador ingresa al módulo de Dispositivos y Sensores.<br>2. Selecciona el sensor o dispositivo.<br>3. Ajusta los valores umbrales (ej. Min: 18°C, Max: 27°C; Humedad: 40% a 70%).<br>4. El sistema valida que el mínimo sea menor que el máximo.<br>5. Se actualiza la configuración y se recarga el motor de reglas en memoria. |
| **Manejo Anormal:** | - `valor_minimo >= valor_maximo`: Mostrar mensaje *"El límite mínimo debe ser estrictamente menor que el límite máximo"*. |
| **Reglas de Negocio:** | RN-14: Los umbrales no pueden contener valores nulos ni invertidos. |
| **Criterios de Aceptación:** | 1. Cambios de umbral entran en efecto inmediato para las siguientes mediciones. |

##### Ficha RF-13: Detección y Generación Automática de Alertas
| Campo | Especificación |
| :--- | :--- |
| **Identificador:** | **RF-13** |
| **Nombre:** | Generación Automática de Alertas por Desborde de Límites |
| **Tipo:** | Necesario |
| **¿Crítico?:** | Sí |
| **Prioridad:** | Alta |
| **Requerimientos asociados:** | RF-06, RF-08, RF-09, RF-12, RF-14 |
| **Descripción:** | Cada vez que entra una medición, el sistema compara el valor medido contra la configuración activa. Si supera los límites máximos o cae de los mínimos, se genera una alerta inmediata. |
| **Entradas:** | Medición entrante (temperatura o humedad), umbrales activos del sensor. |
| **Salidas:** | Inserción en la tabla `alertas`, emisión de notificación visual en el Dashboard (banner/toasts) y aviso sonoro opcional. |
| **Flujo Principal:** | 1. Entra una medición (ej. 32.5 °C).<br>2. Se evalúa contra el límite máximo configurado (28.0 °C).<br>3. Al detectarse superación, se crea el registro con nivel *"CRÍTICA"* o *"ADVERTENCIA"*, estado *"PENDIENTE"* y mensaje descriptivo.<br>4. El Dashboard resalta la ubicación y el indicador de alertas activas. |
| **Manejo Anormal:** | - Error de persistencia al guardar alerta: Mantener la alerta en memoria viva y emitir notificación visual de emergencia. |
| **Reglas de Negocio:** | RN-15: Aplicar *debouncing* de 5 minutos por sensor para evitar alertas duplicadas ante oscilaciones continuas. |
| **Criterios de Aceptación:** | 1. La alerta se crea y se refleja en el frontend en menos de 2 segundos desde el arribo del paquete.<br>2. No se generan alertas repetidas del mismo sensor dentro de la ventana de 5 minutos. |

##### Ficha RF-14: Bitácora y Registro Histórico de Eventos de Alerta
| Campo | Especificación |
| :--- | :--- |
| **Identificador:** | **RF-14** |
| **Nombre:** | Bitácora y Gestión de Eventos de Alerta |
| **Tipo:** | Necesario |
| **¿Crítico?:** | No |
| **Prioridad:** | Media |
| **Requerimientos asociados:** | RF-13, RF-16, RF-20 |
| **Descripción:** | El sistema debe conservar una bitácora completa de todas las alertas generadas, permitiendo filtrar por estado (`PENDIENTE`, `ATENDIDA`, `RESUELTA`), registrar acciones correctivas y documentar la causa raíz. |
| **Entradas:** | ID de alerta, nuevo estado, nota técnica de resolución y usuario responsable. |
| **Salidas:** | Historial actualizado de alertas con fecha de atención, responsable y observaciones. |
| **Flujo Principal:** | 1. El operador o supervisor abre el Gestor de Alertas.<br>2. Filtra por severidad o estado.<br>3. Selecciona una alerta pendiente y registra la acción tomada.<br>4. El sistema actualiza su estado a `ATENDIDA`/`RESUELTA` con marca temporal. |
| **Manejo Anormal:** | - Intento de cerrar alerta crítica sin observación: Solicitar descripción breve de la acción correctiva. |
| **Reglas de Negocio:** | RN-16: Toda atención de alerta debe quedar atribuida al usuario autenticado que la gestionó. |
| **Criterios de Aceptación:** | 1. El contador de alertas activas disminuye al resolver una incidencia.<br>2. El registro histórico permanece auditable. |

##### Ficha RF-15: Detección de Caídas de Red y Dispositivos Desconectados
| Campo | Especificación |
| :--- | :--- |
| **Identificador:** | **RF-15** |
| **Nombre:** | Detección de Caídas de Red y Dispositivos Desconectados |
| **Tipo:** | Necesario |
| **¿Crítico?:** | Sí |
| **Prioridad:** | Media |
| **Requerimientos asociados:** | RF-02, RF-06, RF-19, RF-20 |
| **Descripción:** | El sistema debe monitorear la frecuencia de llegada de paquetes y latidos (`ultimo_ping`) de cada nodo IoT para detectar automáticamente desconexiones de red o caídas de energía. |
| **Entradas:** | Timestamp de `ultimo_ping` del dispositivo, ventana máxima de silencio tolerada. |
| **Salidas:** | Cambio automático de estado del nodo a `OFFLINE` o `ADVERTENCIA` y notificación en el panel técnico. |
| **Flujo Principal:** | 1. El monitor de salud verifica periódicamente el último contacto de cada nodo.<br>2. Si el tiempo sin telemetría supera el umbral de espera, marca el dispositivo como `OFFLINE`.<br>3. Emite aviso visual en el Dashboard y en la lista de dispositivos.<br>4. Al recibir un nuevo paquete válido, restaura el estado a `ONLINE`. |
| **Manejo Anormal:** | - Microcortes menores al umbral de tolerancia: Mantener en `ADVERTENCIA` antes de declarar caída total. |
| **Reglas de Negocio:** | RN-17: Un nodo marcado como `OFFLINE` no debe generar lecturas sintéticas como si estuviera transmitiendo. |
| **Criterios de Aceptación:** | 1. La desconexión simulada o real de un nodo se refleja en el estado `OFFLINE` en la interfaz.<br>2. Al reconectar, vuelve a `ONLINE` automáticamente. |

##### Ficha RF-16: Generación y Descarga de Reportes Ambientales
| Campo | Especificación |
| :--- | :--- |
| **Identificador:** | **RF-16** |
| **Nombre:** | Generación y Descarga de Reportes Ambientales |
| **Tipo:** | Necesario |
| **¿Crítico?:** | No |
| **Prioridad:** | Media |
| **Requerimientos asociados:** | RF-07, RF-10, RF-14, RF-17 |
| **Descripción:** | El sistema debe consolidar un reporte ambiental por rango de fechas y recinto que incluya estadísticas descriptivas, tasa de conformidad SLA y resumen de incidencias para descarga. |
| **Entradas:** | Rango de fechas, ubicación o sensor seleccionado, formato de salida. |
| **Salidas:** | Reporte estructurado listo para descarga y verificación de cumplimiento. |
| **Flujo Principal:** | 1. El Supervisor o Administrador selecciona el período en Analítica.<br>2. El sistema agrupa las mediciones, calcula promedio, mínimo, máximo, desviación y porcentaje de conformidad.<br>3. Genera el documento/archivo descargable.<br>4. El navegador inicia la descarga automática. |
| **Manejo Anormal:** | - Rango sin datos suficientes: Informar al usuario antes de generar un archivo vacío. |
| **Reglas de Negocio:** | RN-18: El reporte debe incluir fecha de generación y filtros aplicados. |
| **Criterios de Aceptación:** | 1. Los indicadores del reporte coinciden exactamente con los mostrados en pantalla. |

##### Ficha RF-17: Exportación de Datos en Formato Tabular CSV
| Campo | Especificación |
| :--- | :--- |
| **Identificador:** | **RF-17** |
| **Nombre:** | Exportación de Datos en Formato Tabular CSV |
| **Tipo:** | Necesario |
| **¿Crítico?:** | No |
| **Prioridad:** | Media |
| **Requerimientos asociados:** | RF-10, RF-16 |
| **Descripción:** | El sistema debe permitir exportar las mediciones filtradas a un archivo CSV estándar compatible con Excel y herramientas de auditoría, incluyendo encabezados claros y codificación UTF-8. |
| **Entradas:** | Conjunto de mediciones filtradas en Analítica Histórica. |
| **Salidas:** | Archivo `.csv` descargado con columnas: fecha/hora, dispositivo, sensor, temperatura, humedad, score IA y estado de umbral. |
| **Flujo Principal:** | 1. El usuario aplica los filtros deseados en Analítica.<br>2. Presiona el botón *Exportar CSV*.<br>3. El sistema serializa las filas en formato CSV con separador estándar.<br>4. Dispara la descarga local del archivo `simoa_reporte_*.csv`. |
| **Manejo Anormal:** | - Tabla vacía: Deshabilitar botón de exportación o mostrar aviso de ausencia de registros. |
| **Reglas de Negocio:** | RN-19: Escapar comas y caracteres especiales para evitar desplazamiento de columnas en hojas de cálculo. |
| **Criterios de Aceptación:** | 1. El archivo CSV abre correctamente en Excel/LibreOffice con todas las columnas alineadas. |

##### Ficha RF-18: Detección de Anomalías por Machine Learning (IA)
| Campo | Especificación |
| :--- | :--- |
| **Identificador:** | **RF-18** |
| **Nombre:** | Detección de Anomalías mediante Algoritmo Isolation Forest |
| **Tipo:** | Innovador / Necesario |
| **¿Crítico?:** | No (funciona en complemento a las alertas por umbrales) |
| **Prioridad:** | Alta |
| **Requerimientos asociados:** | RF-07, RF-10, RF-11, RF-14 |
| **Descripción:** | Un proceso continuo evalúa las series de tiempo de temperatura y humedad mediante *Isolation Forest* y control estadístico Z-Score para descubrir comportamientos estadísticamente atípicos (pérdida súbita de correlación, deriva térmica o microoscilaciones extrañas). |
| **Entradas:** | Ventana de las últimas $N$ mediciones (temperatura, humedad, delta temporal). |
| **Salidas:** | Marcación de registros con `valor_anomalo = true`, `score_anomalia_ia`, diagnóstico de causa raíz y visualización diferenciada en gráficos. |
| **Flujo Principal:** | 1. El servicio de IA consulta las mediciones de la última ventana temporal.<br>2. Normaliza los datos e infiere el puntaje de anomalía.<br>3. Las muestras atípicas se marcan con su índice de severidad y Z-Score.<br>4. El panel de Diagnóstico IA presenta la explicación y recomendaciones operativas. |
| **Manejo Anormal:** | - Dataset insuficiente (< 50 registros) o API externa no disponible: Aplicar evaluación estadística local Z-Score sin arrojar error al usuario. |
| **Reglas de Negocio:** | RN-20: El modelo no bloquea las alertas por umbral fijo; ambas capas operan en paralelo. |
| **Criterios de Aceptación:** | 1. Identificación precisa de caídas o picos instantáneos que simulen fallas de sensor o ventilación.<br>2. Tiempo de inferencia inferior a 200 ms por lectura. |

##### Ficha RF-19: Monitoreo y Marcación Visual del Estado de Conexión
| Campo | Especificación |
| :--- | :--- |
| **Identificador:** | **RF-19** |
| **Nombre:** | Monitoreo y Marcación Visual del Estado de Conexión |
| **Tipo:** | Necesario |
| **¿Crítico?:** | Sí |
| **Prioridad:** | Alta |
| **Requerimientos asociados:** | RF-02, RF-15, RF-20 |
| **Descripción:** | El sistema muestra en tiempo real el estado de conectividad de cada nodo (`ONLINE`, `OFFLINE`, `ADVERTENCIA`, `ERROR`, junto con los administrativos `PENDIENTE` e `INACTIVO`), su intensidad de señal WiFi en dBm (`rssi_dbm`), el último contacto registrado en UTC y tiempo relativo, y el contador global de nodos conectados. |
| **Entradas:** | Estado de conectividad evaluado por RF-15, nivel de señal WiFi (`rssi_dbm`), marca de tiempo `ultimo_ping` UTC y tiempo transcurrido de silencio. |
| **Salidas:** | Insignias accesibles (texto e ícono según RN-21), badge de señal WiFi en dBm con advertencia preventiva ante señal débil, tiempo relativo ("Hace 35s") y contador global ("X de Y dispositivos conectados"). |
| **Flujo Principal:** | 1. El operador, técnico o supervisor accede al Dashboard o a Gestión de Dispositivos.<br>2. El sistema renderiza la conectividad en vivo mediante canal SSE sincronizado post-COMMIT o sondeo reactivo.<br>3. Se visualiza el nivel de señal WiFi en dBm, el estado del nodo y el último ping en formato relativo.<br>4. Se actualiza automáticamente la interfaz sin requerir recarga manual de página. |
| **Manejo Anormal:** | - Señal débil (`RSSI < -80 dBm`): Se resalta automáticamente con badge de advertencia preventiva de cobertura.<br>- Señal en límite (`RSSI == -80 dBm`): No se clasifica como señal débil según la regla estricta.<br>- Señal no disponible (`RSSI is null`): Se presenta como "Señal no disponible" sin asumir valores artificiales.<br>- Dispositivo desconectado (`OFFLINE`): Se indica la última señal conocida claramente identificada como histórico. |
| **Reglas de Negocio:** | RN-21: Los estados de conectividad y alertas técnicas deben diferenciarse obligatoriamente mediante etiqueta textual visible E icono gráfico representativo, nunca exclusivamente por color, garantizando accesibilidad WCAG. |
| **Criterios de Aceptación:** | 1. El Dashboard y la vista de Dispositivos reflejan la conectividad en tiempo real de todos los nodos.<br>2. Se visualiza la señal WiFi en dBm y el último ping relativo.<br>3. Contador global visible ("X de Y dispositivos conectados") considerando únicamente nodos ONLINE sobre el total de activos.<br>4. El técnico de mantenimiento identifica en menos de 3 segundos qué nodos están desconectados mediante la barra de filtros rápidos.<br>5. Pruebas automatizadas ejecutadas y aprobadas. |

##### Ficha RF-20: Ficha Técnica Detallada e Historial por Dispositivo
| Campo | Especificación |
| :--- | :--- |
| **Identificador:** | **RF-20** |
| **Nombre:** | Ficha Técnica Detallada e Historial por Dispositivo |
| **Tipo:** | Necesario |
| **¿Crítico?:** | No |
| **Prioridad:** | Media |
| **Requerimientos asociados:** | RF-02, RF-03, RF-04, RF-14, RF-15, RF-19 |
| **Descripción:** | El sistema debe ofrecer una vista o ficha técnica individual por cada dispositivo IoT con sus datos de hardware (MAC, IP, firmware, tópico MQTT), sensores asociados e historial de mantenimientos. |
| **Entradas:** | `id_dispositivo` seleccionado por el usuario. |
| **Salidas:** | Vista consolidada con metadatos del nodo, estado de sus sondas y bitácora de intervenciones técnicas. |
| **Flujo Principal:** | 1. El usuario selecciona un dispositivo del inventario.<br>2. El sistema carga sus atributos técnicos, sensores vinculados y mantenimientos registrados.<br>3. Permite editar configuración o registrar una nueva intervención técnica según el rol. |
| **Manejo Anormal:** | - Dispositivo sin mantenimientos previos: Mostrar sección limpia con opción para registrar el primer mantenimiento. |
| **Reglas de Negocio:** | RN-22: Solo Administrador y Técnico pueden modificar parámetros técnicos o registrar mantenimientos. |
| **Criterios de Aceptación:** | 1. Toda la información técnica y trazabilidad del nodo se consulta en un solo lugar sin recargar la página. |

---

### 3.4 Catálogo y Fichas Detalladas de Requerimientos No Funcionales (RNF-01 al RNF-12)

```
RNF-01: Usabilidad y Diseño Responsive (Mobile/Desktop)
RNF-02: Tiempo de Respuesta de la API (≤ 200 ms)
RNF-03: Eficiencia en Comunicación MQTT (QoS 0/1 bajo ancho de banda)
RNF-04: Seguridad y Cifrado de Contraseñas (Bcrypt / Argon2)
RNF-05: Control de Acceso por Tokens JWT
RNF-06: Rendimiento y Concurrencia (≥ 50 clientes simultáneos)
RNF-07: Integridad y Consistencia Transaccional (ACID en MySQL)
RNF-08: Modularidad y Clean Code en Python (PEP 8 / Estructura por capas)
RNF-09: Seguridad en Broker MQTT (ACLs y credenciales)
RNF-10: Mantenibilidad y Documentación OpenAPI (Swagger)
RNF-11: Tolerancia a Fallos y Copias de Respaldo (Scripts dump MySQL)
RNF-12: Precisión Temporal y Sincronización (NTP / Timestamps UTC)
```

##### Ficha RNF-01: Usabilidad y Diseño Responsive
| Atributo | Detalle |
| :--- | :--- |
| **Identificador:** | **RNF-01** |
| **Categoría:** | Usabilidad |
| **Nombre:** | Interfaz Intuitiva y Diseño Adaptable |
| **Descripción:** | La aplicación web debe ofrecer una experiencia de usuario fluida, limpia y adaptada a dispositivos móviles, tabletas y computadores personales. |
| **Métrica:** | El 90% de los operadores no técnicos deben poder consultar la temperatura de una zona del invernadero en menos de 10 segundos desde su acceso. Puntuación Lighthouse de accesibilidad ≥ 85. |
| **Reglas de Negocio:** | Diseño responsive con Tailwind CSS, contraste adecuado y controles autoexplicativos. |
| **Criterio de Verificación:** | Pruebas de visualización en resoluciones desktop (`1280px`) y móvil (`390px`) sin desbordamiento horizontal. |

##### Ficha RNF-02: Tiempo de Respuesta de la API REST
| Atributo | Detalle |
| :--- | :--- |
| **Identificador:** | **RNF-02** |
| **Categoría:** | Rendimiento |
| **Nombre:** | Rendimiento en Consultas Habituales |
| **Descripción:** | Los endpoints de consulta de mediciones, alertas y dispositivos deben responder con latencias mínimas para no congelar la interfaz. |
| **Métrica:** | Tiempo de respuesta $\le 200\text{ ms}$ en el 95% de las solicitudes HTTP para consultas ordinarias de mediciones recientes. |
| **Reglas de Negocio:** | Indexación de llaves foráneas y campos temporales `(sensor_id, fecha_hora)` en la base de datos. |
| **Criterio de Verificación:** | Medición de percentiles P95 en endpoints `/api/v1/devices` y `/api/v1/alerts` bajo carga normal. |

##### Ficha RNF-03: Eficiencia en Comunicación MQTT
| Atributo | Detalle |
| :--- | :--- |
| **Identificador:** | **RNF-03** |
| **Categoría:** | Eficiencia / Red |
| **Nombre:** | Comunicación Ligera MQTT (QoS 0/1) |
| **Descripción:** | La transmisión telemétrica desde los microcontroladores ESP32 debe utilizar payloads JSON compactos sobre MQTT con niveles de calidad de servicio QoS 0 o QoS 1 para minimizar el consumo de ancho de banda. |
| **Métrica:** | Tamaño promedio de payload $\le 256\text{ bytes}$ por mensaje y tasa de entrega $\ge 99.5\%$ en QoS 1. |
| **Reglas de Negocio:** | Prohibido transmitir binarios o campos redundantes dentro de la trama periódica del ESP32. |
| **Criterio de Verificación:** | Inspección de paquetes publicados en el tópico `simoa/dispositivos/+/telemetria`. |

##### Ficha RNF-04: Seguridad de Credenciales y Cifrado
| Atributo | Detalle |
| :--- | :--- |
| **Identificador:** | **RNF-04** |
| **Categoría:** | Seguridad |
| **Nombre:** | Almacenamiento Seguro de Contraseñas |
| **Descripción:** | Ninguna contraseña debe almacenarse ni transmitirse en texto claro en la base de datos o registros del servidor bajo ninguna circunstancia. |
| **Métrica:** | Empleo estricto de algoritmo de hashing robusto (`bcrypt` o `Argon2` con factor de costo $\ge 12$). |
| **Reglas de Negocio:** | Imposibilidad de reversión directa; validación exclusiva por cotejo de hashes y comunicación sobre HTTPS/TLS en producción. |
| **Criterio de Verificación:** | Auditoría de tabla `usuarios` y logs del servidor comprobando ausencia total de contraseñas en claro. |

##### Ficha RNF-05: Control de Acceso por Tokens JWT
| Atributo | Detalle |
| :--- | :--- |
| **Identificador:** | **RNF-05** |
| **Categoría:** | Seguridad |
| **Nombre:** | Autorización Basada en Roles mediante JWT |
| **Descripción:** | Todas las rutas privadas de la API deben validar un token JWT firmado y verificar que el rol del usuario autenticado tenga permisos para ejecutar la operación solicitada. |
| **Métrica:** | 100% de los endpoints administrativos protegidos; tiempo de expiración del token configurable ($\le 8\text{ horas}$). |
| **Reglas de Negocio:** | Rechazar cualquier petición sin cabecera `Authorization: Bearer <token>` válida con código HTTP `401` o `403`. |
| **Criterio de Verificación:** | Pruebas de petición sin token y con rol no autorizado verificando denegación de acceso. |

##### Ficha RNF-06: Rendimiento y Concurrencia del Sistema e IA
| Atributo | Detalle |
| :--- | :--- |
| **Identificador:** | **RNF-06** |
| **Categoría:** | Rendimiento / Escalabilidad |
| **Nombre:** | Concurrencia y Eficiencia Computacional en IA |
| **Descripción:** | El sistema debe soportar múltiples operadores conectados simultáneamente y ejecutar la detección de anomalías de Machine Learning sin comprometer la disponibilidad de la API. |
| **Métrica:** | Soporte de $\ge 50$ clientes concurrentes; inferencia de *Isolation Forest* $< 200\text{ ms}$ y consumo de CPU en reentrenamiento $\le 30\%$ por un máximo de 3 segundos. |
| **Reglas de Negocio:** | Ejecución desacoplada en segundo plano / hilos asíncronos para no bloquear el bucle principal de ingesta. |
| **Criterio de Verificación:** | Pruebas de carga simulada con 50 sesiones concurrentes y medición de tiempo de inferencia del motor IA. |

##### Ficha RNF-07: Integridad y Consistencia Transaccional
| Atributo | Detalle |
| :--- | :--- |
| **Identificador:** | **RNF-07** |
| **Categoría:** | Confiabilidad / Datos |
| **Nombre:** | Consistencia Transaccional ACID en Base de Datos |
| **Descripción:** | Las operaciones de registro de dispositivos, vinculación de sensores, actualización de umbrales y cierre de alertas deben garantizar propiedades ACID mediante llaves foráneas y transacciones. |
| **Métrica:** | 0 registros huérfanos permitidos y 100% de integridad referencial en tablas maestras y transaccionales. |
| **Reglas de Negocio:** | Toda operación compuesta debe ejecutarse dentro de una transacción con `rollback` automático ante fallos. |
| **Criterio de Verificación:** | Pruebas de inserción inválida verificando rechazo por restricciones `FOREIGN KEY` y `UNIQUE`. |

##### Ficha RNF-08: Modularidad y Clean Code
| Atributo | Detalle |
| :--- | :--- |
| **Identificador:** | **RNF-08** |
| **Categoría:** | Mantenibilidad |
| **Nombre:** | Arquitectura Modular y Estándares de Código |
| **Descripción:** | El código fuente del backend (Python/PEP 8) y frontend (TypeScript/React) debe organizarse por capas desacopladas (modelos, servicios, controladores/rutas y componentes UI). |
| **Métrica:** | 0 errores de tipado estático (`tsc --noEmit`) y cumplimiento de estilo modular sin duplicación crítica de lógica de negocio. |
| **Reglas de Negocio:** | Separación estricta entre lógica de presentación, motor de telemetría/IA y capa de persistencia. |
| **Criterio de Verificación:** | Ejecución limpia de verificación de tipos y revisión estructural de carpetas `services/`, `types/` y `components/`. |

##### Ficha RNF-09: Seguridad en Broker MQTT
| Atributo | Detalle |
| :--- | :--- |
| **Identificador:** | **RNF-09** |
| **Categoría:** | Seguridad IoT |
| **Nombre:** | Autenticación, ACLs y Cifrado TLS en Broker MQTT |
| **Descripción:** | El broker Eclipse Mosquitto debe exigir autenticación por usuario/contraseña, listas de control de acceso (ACL) por tópico y cifrado TLS 1.3 en el puerto 8883 para evitar suplantación de nodos. |
| **Métrica:** | 0 conexiones anónimas permitidas; 100% de tópicos restringidos por `client_id` y canal cifrado MQTTS. |
| **Reglas de Negocio:** | Un dispositivo ESP32 solo puede publicar en su propio tópico autorizado y nunca suscribirse a tópicos de otros nodos. |
| **Criterio de Verificación:** | Intento de publicación anónima o hacia tópico ajeno verificando rechazo inmediato por el broker. |

##### Ficha RNF-10: Mantenibilidad y Documentación OpenAPI
| Atributo | Detalle |
| :--- | :--- |
| **Identificador:** | **RNF-10** |
| **Categoría:** | Mantenibilidad |
| **Nombre:** | Documentación Interactiva de Servicios (OpenAPI / Swagger) |
| **Descripción:** | Los endpoints REST del backend deben exponer esquemas tipados de entrada y salida compatibles con la especificación OpenAPI 3.0 para facilitar pruebas e integración continua. |
| **Métrica:** | 100% de los endpoints públicos y privados documentados con modelos de petición, respuesta y códigos HTTP. |
| **Reglas de Negocio:** | Cualquier nuevo endpoint debe incluir su esquema de validación y ejemplo de respuesta antes de pasar a QA. |
| **Criterio de Verificación:** | Acceso a la especificación Swagger/OpenAPI verificando todos los recursos activos de la API. |

##### Ficha RNF-11: Tolerancia a Fallos y Copias de Respaldo
| Atributo | Detalle |
| :--- | :--- |
| **Identificador:** | **RNF-11** |
| **Categoría:** | Disponibilidad / Resiliencia |
| **Nombre:** | Tolerancia a Fallos, Cola DLQ y Respaldos Periódicos |
| **Descripción:** | El sistema debe aislar mensajes corruptos en una cola de mensajes fallidos (DLQ) sin detener la ingesta, reconectar nodos automáticamente y contar con scripts automatizados de respaldo de base de datos. |
| **Métrica:** | Tiempo de recuperación ante caída de broker/BD $< 30\text{ segundos}$ y copias de respaldo programadas cada 24 horas. |
| **Reglas de Negocio:** | Ninguna trama JSON inválida puede provocar el cierre del proceso principal de consumo MQTT. |
| **Criterio de Verificación:** | Envío de payload malformado verificando su aislamiento en DLQ y continuidad del flujo de otros sensores. |

##### Ficha RNF-12: Precisión Temporal y Sincronización
| Atributo | Detalle |
| :--- | :--- |
| **Identificador:** | **RNF-12** |
| **Categoría:** | Confiabilidad / Trazabilidad |
| **Nombre:** | Sincronización Horaria NTP y Timestamps UTC |
| **Descripción:** | Todas las mediciones, eventos de alerta y bitácoras de mantenimiento deben registrarse con marcas de tiempo estandarizadas en formato ISO-8601 UTC sincronizadas mediante NTP. |
| **Métrica:** | Desfase máximo tolerado respecto a tiempo de referencia NTP $\le 1\text{ segundo}$. |
| **Reglas de Negocio:** | El almacenamiento en backend siempre se realiza en UTC; la conversión a zona horaria local (`America/Bogota`) se efectúa únicamente en la capa de presentación. |
| **Criterio de Verificación:** | Validación de timestamps almacenados en formato ISO-8601 UTC y orden cronológico estricto en series temporales. |

---

### 3.5 Historias de Usuario (HU-01 a HU-13)

```mermaid
classDiagram
    direction TB
    class HistoriasAltaPrioridad {
        HU-01 Iniciar sesión en plataforma
        HU-02 Registrar dispositivo IoT
        HU-04 Registrar sensores DHT22
        HU-05 Visualizar temperatura actual
        HU-06 Visualizar humedad relativa
        HU-07 Consultar históricos de mediciones
        HU-08 Configurar rangos ambientales
        HU-09 Recibir alertas en tiempo real
        HU-11 Visualizar gráficos de tendencias
    }
    class HistoriasMediaPrioridad {
        HU-03 Asignar ubicación física a dispositivos
        HU-10 Consultar estado de conexión de nodos
        HU-12 Exportar reportes en CSV
        HU-13 Identificar anomalías mediante IA
    }
```

#### Detalle de Historias de Usuario

- **HU-01 (Alta):** *Como Administrador*, quiero iniciar sesión con credenciales seguras *para* acceder a las opciones de administración de SIMOA.  
  - *Criterios:* Acceso concedido ante email/password válidos; entrega de token JWT; denegación ante credenciales incorrectas.
- **HU-02 (Alta):** *Como Administrador*, quiero registrar dispositivos IoT *para* tener identificados los nodos ESP32 en el sistema.  
  - *Criterios:* Código de dispositivo único; validación de campos obligatorios; estado inicial *"Activo"*.
- **HU-03 (Media):** *Como Administrador*, quiero asignar una ubicación física (invernadero o zona interna) a cada dispositivo *para* saber con exactitud en qué zona del invernadero se efectúan las mediciones.  
  - *Criterios:* Selección de invernadero/zona catalogada (ej. "Invernadero Norte - Zona de Germinación"); editable en cualquier momento.
- **HU-04 (Alta):** *Como Administrador*, quiero asociar sensores DHT22 a cada nodo *para* especificar qué variables ambientales registra.  
  - *Criterios:* Definición de magnitud (temperatura/humedad), modelo del sensor, unidad de medida (°C, %HR).
- **HU-05 (Alta):** *Como Operador*, quiero visualizar la temperatura actual en tiempo real *para* verificar el confort térmico inmediato del ambiente.  
  - *Criterios:* Indicación numérica en °C, timestamp de última actualización, indicador visual de estado.
- **HU-06 (Alta):** *Como Operador*, quiero visualizar la humedad relativa actual *para* comprobar que los niveles de vapor de agua estén en rangos seguros.  
  - *Criterios:* Indicación en porcentaje (%HR), cambio de color según proximidad a límites.
- **HU-07 (Alta):** *Como Operador*, quiero consultar el historial de mediciones por rango de fechas *para* auditar comportamientos térmicos pasados.  
  - *Criterios:* Filtro por fecha inicial y final, tabla con paginación, opción de ordenamiento ascendente/descendente.
- **HU-08 (Alta):** *Como Administrador*, quiero configurar umbrales mínimos y máximos *para* establecer los límites seguros de operación ambiental.  
  - *Criterios:* Validación de `min < max`, persistencia inmediata, efecto reactivo en el analizador de telemetría.
- **HU-09 (Alta):** *Como Operador*, quiero recibir alertas visibles cuando una variable supere los umbrales *para* actuar oportunamente ante emergencias.  
  - *Criterios:* Notificación tipo banner/alerta visual en pantalla, registro del evento con hora, dispositivo y valor detectado.
- **HU-10 (Media):** *Como Administrador*, quiero ver el estado de conexión de los ESP32 *para* identificar nodos apagados o con problemas de señal Wi-Fi.  
  - *Criterios:* Si un nodo no transmite en más de 60 segundos, se marca visualmente como *"Desconectado"*.
- **HU-11 (Alta):** *Como Operador*, quiero ver gráficos de líneas dinámicos *para* analizar visualmente la tendencia de temperatura y humedad en el tiempo.  
  - *Criterios:* Curvas claras mediante gráficos SVG interactivos, diferenciación por color, tooltip interactivo con valores puntuales.
- **HU-12 (Media):** *Como Administrador*, quiero exportar las mediciones a un archivo CSV *para* analizarlas en herramientas externas como Excel o Python.  
  - *Criterios:* Descarga directa en navegador con encabezados limpios: `id, dispositivo, sensor, variable, valor, fecha_hora`.
- **HU-13 (Media):** *Como Operador*, quiero visualizar las anomalías marcadas por el modelo de IA *para* investigar comportamientos atípicos no detectados por los umbrales comunes.  
  - *Criterios:* Destacado visual en las gráficas con puntos de color distintivo; listado de anomalías con su puntaje de atipicidad.

---

### 3.6 Reglas de Negocio Consolidadas

- **RN-01 (Unicidad de Identificadores):** El código asignado a cada ESP32 (ej. `ESP32-LAB01`) y el correo de cada usuario deben ser estrictamente únicos en la base de datos.
- **RN-02 (Validación de Lecturas Ambientales):** Cualquier valor de temperatura inferior a $-10\text{ }^\circ\text{C}$ o superior a $60\text{ }^\circ\text{C}$, y de humedad inferior al $0\%$ o superior al $100\%$ se considerará lectura física defectuosa (falla en DHT22) y se marcará como error de hardware sin disparar alertas de evacuación.
- **RN-03 (Caducidad de Conexión - Keep-Alive):** Si el servidor no recibe paquetes de un dispositivo en un lapso mayor a 3 ciclos nominales (60 segundos), su estado cambiará automáticamente de `EN LÍNEA` a `DESCONECTADO`.
- **RN-04 (Inmutabilidad Histórica):** Las mediciones registradas en la tabla `mediciones` no podrán ser editadas ni eliminadas individualmente por ningún usuario para preservar la integridad de la auditoría.
- **RN-05 (Complementariedad de Alertas e IA):** Una alerta por umbral fijo tiene prioridad crítica; el módulo de IA genera advertencias de comportamiento anómalo que complementan el diagnóstico pero no anulan la alarma por temperatura extrema.
- **RN-22 (Restricción de Parámetros Técnicos y Mantenimientos):** La modificación de parámetros de configuración técnica (firmware, IP, ubicación, observaciones) y el registro de intervenciones en la bitácora de mantenimiento está restringida exclusivamente a los roles **Administrador** y **Técnico**. Los roles **Supervisor** y **Operador** cuentan con acceso de solo lectura. Toda modificación técnica preserva la trazabilidad y advierte que no reprograma físicamente el firmware ni la IP física del hardware ESP32.

---

### 3.7 Requisitos del Sistema de Inteligencia Artificial

- **Algoritmo seleccionado:** *Isolation Forest* (Bosques de Aislamiento) implementado a través de `scikit-learn` en Python.
- **Variables de entrada:** Vector bidimensional $[T, H]$ compuesto por temperatura y humedad, complementado con la tasa de variación instantánea $\Delta T / \Delta t$.
- **Objetivo de detección:** Identificar descensos bruscos e injustificados (ej. sensor desconectado accidentalmente, corrientes súbitas de aire frío, congelamiento) o incrementos lentos y continuos con baja humedad que anticipan fallos mecánicos de ventilación.
- **Métricas e Indicadores:**
  - `contamination`: Parametrizado inicialmente al $5\%$ ($0.05$).
  - `anomaly_score`: Valor normalizado entre $-1$ (anomalía severa) y $1$ (lectura completamente regular).
- **Acción del sistema:** Las mediciones con etiqueta anómala se marcan con una bandera booleana en base de datos para visualización destacada en el frontend.

---

## 4. ARQUITECTURA DEL SISTEMA E INTEGRACIÓN IOT

### 4.1 Arquitectura en Capas IoT

```mermaid
flowchart TD
    subgraph "Capa de Adquisición (Edge IoT)"
        DHT["Sensor Digital DHT22\n(Temp & Humedad)"]
        ESP["Microcontrolador ESP32\n(Lectura GPIO + Wi-Fi)"]
        DHT -->|Señal Digital| ESP
    end

    subgraph "Capa de Transporte (Comunicaciones)"
        MQTTBroker["Broker MQTT Mosquitto\nPuerto 1883 / TCP"]
        ESP -->|Publicación MQTT (JSON)\nTópico: simoa/dispositivos/telemetria| MQTTBroker
    end

    subgraph "Capa de Mediación e Integración"
        NodeRED["Node-RED\n(Orquestación de flujos y pruebas)"]
        MQTTBroker <-->|Suscripción / Reenvío| NodeRED
    end

    subgraph "Capa de Negocio y Persistencia (Backend)"
        FastAPI["API Backend Python (FastAPI)\n- Controladores REST\n- Consumidor MQTT\n- Seguridad JWT"]
        MySQL[("Base de Datos Relacional\nMariaDB 10.4.32 (Compatible MySQL)")]
        IAModule["Módulo IA (Scikit-Learn)\nIsolation Forest Anomaly Engine"]

        MQTTBroker -->|Consumo Asíncrono| FastAPI
        NodeRED -.->|HTTP POST Opcional| FastAPI
        FastAPI <-->|PyMySQL / SQL| MySQL
        FastAPI <-->|Datasets & Scores| IAModule
    end

    subgraph "Capa de Presentación (Frontend)"
        Dashboard["Dashboard Web SPA (React + Tailwind + SVG + SSE)\n- Panel en Tiempo Real\n- Históricos\n- Gestión Alertas"]
        FastAPI -->|API REST (JSON) / SSE| Dashboard
    end
```

### 4.2 Flujo de Funcionamiento Paso a Paso
1. **Adquisición:** Cada 5 segundos, el microcontrolador ESP32 toma muestras de temperatura y humedad a través del pin GPIO digital conectado al DHT22.
2. **Empaquetado:** El ESP32 compone una cadena JSON con la estructura:
   ```json
   {
     "codigo_dispositivo": "ESP32-INV-01",
     "temperatura": 23.8,
     "humedad": 58.4,
     "timestamp": 1794576000
   }
   ```
3. **Publicación:** El ESP32 publica el paquete hacia el broker MQTT Mosquitto bajo el tópico `simoa/dispositivos/ESP32-INV-01/telemetria`.
4. **Recepción:** El servicio en segundo plano de FastAPI captura el mensaje mediante cliente `paho-mqtt` o `asyncio-mqtt`.
5. **Persistencia:** Se validan los datos y se insertan en la tabla `mediciones` de MySQL con clave foránea al sensor correspondiente.
6. **Reglas de Alerta:** El motor compara la temperatura y humedad contra los rangos mínimos y máximos activos. Si hay desborde, inserta un registro en la tabla `alertas`.
7. **Inferencia IA:** La tarea de IA evalúa la nueva tupla contra el modelo *Isolation Forest* y calcula si representa una anomalía.
8. **Visualización:** El Dashboard en React consulta periódicamente los endpoints REST y actualiza tacómetros, gráficos de líneas y badges de alerta en pantalla.

---

## 5. MODELO DE DATOS Y PERSISTENCIA

### 5.1 Diagrama Entidad-Relación (Mermaid)

```mermaid
erDiagram
    USUARIOS ||--o{ DISPOSITIVOS : "administra"
    UBICACIONES ||--o{ DISPOSITIVOS : "aloja"
    DISPOSITIVOS ||--|{ SENSORES : "contiene"
    DISPOSITIVOS ||--o{ MANTENIMIENTOS : "recibe"
    SENSORES ||--o{ MEDICIONES : "registra"
    SENSORES ||--o{ UMBRALES_ALERTA : "posee"
    SENSORES ||--o{ ALERTAS : "origina"
    DISPOSITIVOS ||--o{ ALERTAS : "genera"
    UBICACIONES ||--o{ ALERTAS : "registra"

    USUARIOS {
        int id PK
        varchar nombre
        varchar correo UK
        varchar password_hash
        varchar rol
        boolean activo
        datetime fecha_creacion
    }

    UBICACIONES {
        varchar ubicacion_id PK
        varchar nombre
        varchar codigo_area UK
        varchar tipo
        varchar estado
    }

    DISPOSITIVOS {
        varchar id_dispositivo PK
        int id_usuario FK
        varchar ubicacion_id FK
        varchar codigo UK
        varchar nombre
        varchar mac_address UK
        varchar estado_conectividad
        datetime fecha_registro
    }

    SENSORES {
        varchar id_sensor PK
        varchar dispositivo_id FK
        varchar identificador
        varchar modelo
        json variables_medidas
        varchar estado
    }

    UMBRALES_ALERTA {
        varchar id_umbral PK
        varchar sensor_id FK
        varchar variable
        decimal valor_min
        decimal valor_max
        boolean activo
        datetime fecha_actualizacion
    }

    MEDICIONES {
        bigint id_medicion PK
        varchar dispositivo_id FK
        varchar sensor_id FK
        varchar ubicacion_id FK
        decimal temperatura
        decimal humedad
        boolean valor_anomalo
        decimal score_anomalia_ia
        datetime fecha_hora
    }

    ALERTAS {
        varchar id_alerta PK
        varchar dispositivo_id FK
        varchar sensor_id FK
        varchar ubicacion_id FK
        varchar variable
        decimal valor_detectado
        varchar severidad
        varchar estado
        datetime fecha_hora
    }

    MANTENIMIENTOS {
        varchar id_mantenimiento PK
        varchar dispositivo_id FK
        varchar sensor_id FK
        varchar tipo_mantenimiento
        text descripcion
        datetime fecha_mantenimiento
    }
```

### 5.2 Diccionario de Datos Breve

| Tabla | Atributo Principal | Tipo | Restricción | Descripción |
| :--- | :--- | :--- | :--- | :--- |
| `usuarios` | `id_usuario` | INT | PK, AutoIncrement | Identificador primario de usuario. |
| `usuarios` | `correo` | VARCHAR(120) | UNIQUE, NOT NULL | Cuenta de correo para autenticación. |
| `dispositivos` | `codigo` | VARCHAR(50) | UNIQUE, NOT NULL | Código único del nodo IoT (ej. `ESP32-LAB01`). |
| `dispositivos` | `estado` | VARCHAR(20) | DEFAULT 'Activo' | `Activo`, `Inactivo`, `Mantenimiento`. |
| `sensores` | `tipo` | VARCHAR(30) | NOT NULL | Variable: `Temperatura`, `Humedad`. |
| `configuraciones` | `valor_minimo` | DECIMAL(5,2) | NOT NULL | Límite inferior permitido. |
| `configuraciones` | `valor_maximo` | DECIMAL(5,2) | NOT NULL | Límite superior permitido. |
| `mediciones` | `valor` | DECIMAL(5,2) | NOT NULL | Magnitud registrada (°C o %HR). |
| `mediciones` | `es_anomalia_ia` | BOOLEAN | DEFAULT FALSE | Clasificación generada por Isolation Forest. |
| `alertas` | `estado` | VARCHAR(20) | DEFAULT 'Activa' | `Activa`, `Revisada`, `Resuelta`. |

---

## 6. DISEÑO DE SERVICIOS Y API REST

La API REST sigue la convención estándar OpenAPI 3.0 implementada en FastAPI con rutas estructuradas bajo el prefijo `/api`:

| Método | Endpoint | Parámetros / Body | Descripción |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/auth/login` | `{correo, password}` | Inicio de sesión, retorna Token Bearer JWT. |
| `GET` | `/api/dispositivos` | Header: `Authorization` | Lista de todos los dispositivos registrados. |
| `POST` | `/api/dispositivos` | `{codigo, nombre, ubicacion}` | Registro de un nuevo nodo ESP32 (Solo Admin). |
| `GET` | `/api/dispositivos/{id}` | Path: `id` | Detalle, sensores asociados y estado de conexión. |
| `PUT` | `/api/dispositivos/{id}` | `{nombre, ubicacion, estado}` | Actualización de parámetros de un dispositivo. |
| `GET` | `/api/sensores` | Query: `?dispositivo_id=1` | Catálogo de sensores activos por dispositivo. |
| `POST` | `/api/sensores` | `{id_dispositivo, tipo, modelo}` | Vinculación de un nuevo sensor. |
| `GET` | `/api/mediciones/actuales` | - | Últimas mediciones registradas por dispositivo. |
| `GET` | `/api/mediciones/historico`| Query: `?desde=...&hasta=...` | Lecturas históricas con filtros de tiempo. |
| `GET` | `/api/alertas` | Query: `?estado=Activa` | Listado de alertas pendientes y resueltas. |
| `POST` | `/api/configuraciones` | `{id_sensor, min, max}` | Definición o ajuste de rangos y umbrales. |
| `GET` | `/api/ia/anomalias` | Query: `?limite=50` | Lista de mediciones catalogadas como anómalas. |
| `GET` | `/api/reportes/exportar` | Query: `?formato=csv&desde=...`| Descarga directa de archivo CSV para auditoría. |

---

## 7. DISEÑO DE INTERFACES (UI/UX)

El sistema comprende las siguientes pantallas principales:
1. **Inicio de Sesión (Login):** Formulario minimalista con validación asíncrona, mensajes de error flotantes y gestión de sesión segura.
2. **Dashboard Principal de Monitoreo:**
   - **Tarjetas de Resumen (KPIs):** Temperatura promedio actual, Humedad relativa promedio, Nodos en línea / fuera de línea, Alertas activas.
   - **Selector de Dispositivo:** Menú desplegable para aislar la visualización por invernadero, zona o dispositivo.
   - **Gráfica de Tendencia Temporal:** Gráfica interactiva construida con SVG nativo y streaming SSE en tiempo real.
   - **Línea de Tiempo de Alertas:** Panel lateral con las últimas alertas generadas en tiempo real.
3. **Módulo de Gestión de Dispositivos:** Tabla CRUD interactiva con búsqueda por texto, ficha técnica consolidada y modal de creación/edición.
4. **Módulo de Zonas del Invernadero:** Catálogo exclusivo de invernaderos y zonas productivas (`Invernadero`, `Germinación`, `Cultivo`, `Climatización`, `Fertirriego`, `Zona de Monitoreo`).
5. **Módulo de Sensores y Umbrales:** Registro de sondas (`DHT22`, `BME280`, `SHT31`), variables monitoreadas y rangos mínimos/máximos por cultivo.
6. **Módulo de Análisis Inteligente de Anomalías:** Visualización de puntajes Isolation Forest / Z-Score y diagnóstico por zona.
7. **Módulo de Analítica Histórica y Reportes:** Consulta paginada en UTC con exportación en PDF, Excel y CSV.
8. **Módulo de Gestión de Usuarios (Administrador):** Administración de cuentas, roles RBAC y activación/desactivación con protección del último administrador activo.

---

## 8. MATRIZ DE PERMISOS IMPLEMENTADA (RBAC)

| Perfil | Módulos y Capacidades Autorizadas |
| :--- | :--- |
| **Superadministrador** | Gestiona organizaciones y sus administradores desde la consola de plataforma. Disponible solo con `SIMOA_PLATFORM_ENABLED=true`; no administra los recursos cotidianos de una organización. |
| **Administrador** | Gestiona usuarios de la organización, invernaderos, dispositivos, sensores, límites, alertas, mantenimiento, mediciones, analítica, IA y simulación. |
| **Operador** | Consulta mediciones en vivo e históricas, alertas y ayuda dentro de los invernaderos asignados; no administra cuentas ni inventario. |

Los permisos del Operador se limitan a su organización y a sus zonas asignadas. El Administrador puede crear su cuenta y definir o restablecer su contraseña desde **Usuarios**. No hay recuperación de contraseña autoservicio. Técnico de Mantenimiento y Supervisor siguen como propuestas de diseño hasta que se incorporen a los modelos de usuario, la interfaz y la autorización del backend.


