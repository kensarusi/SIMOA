-- Migración 019: Catálogo oficial de metadatos técnicos de hardware y distinción físico vs virtual

CREATE TABLE IF NOT EXISTS catalogo_hardware_metadatos (
  modelo VARCHAR(32) NOT NULL PRIMARY KEY,
  categoria ENUM('SENSOR', 'DISPOSITIVO') NOT NULL DEFAULT 'SENSOR',
  fabricante VARCHAR(120) NOT NULL,
  descripcion_tecnica TEXT NOT NULL,
  magnitudes_json TEXT NOT NULL,
  unidades_json TEXT NOT NULL,
  rango_min_json TEXT NOT NULL,
  rango_max_json TEXT NOT NULL,
  precision_detalle VARCHAR(255) NOT NULL,
  resolucion_detalle VARCHAR(255) NOT NULL,
  frecuencia_muestreo VARCHAR(120) NOT NULL,
  protocolo_comunicacion VARCHAR(160) NOT NULL,
  interfaz_conexion VARCHAR(160) NOT NULL,
  voltaje_operacion VARCHAR(120) NOT NULL,
  tiempo_respuesta VARCHAR(120) NOT NULL,
  info_calibracion TEXT NOT NULL,
  ficha_tecnica_url VARCHAR(255) NOT NULL,
  fecha_actualizacion DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO catalogo_hardware_metadatos (
  modelo, categoria, fabricante, descripcion_tecnica,
  magnitudes_json, unidades_json, rango_min_json, rango_max_json,
  precision_detalle, resolucion_detalle, frecuencia_muestreo,
  protocolo_comunicacion, interfaz_conexion, voltaje_operacion,
  tiempo_respuesta, info_calibracion, ficha_tecnica_url
) VALUES
(
  'DHT22',
  'SENSOR',
  'Aosong Electronics (ASAIR)',
  'Sensor digital combinado de temperatura (termistor NTC) y humedad relativa capacitiva (AM2302), con señal digital calibrada de fábrica.',
  '["temperatura","humedad"]',
  '{"temperatura":"°C","humedad":"%RH"}',
  '{"temperatura":-40.0,"humedad":0.0}',
  '{"temperatura":80.0,"humedad":100.0}',
  'Temperatura: ±0.5 °C · Humedad: ±2 %RH (típico) / ±5 %RH (máx.)',
  'Temperatura: 0.1 °C · Humedad: 0.1 %RH',
  '0.5 Hz (1 lectura cada 2 segundos mínimo)',
  'Single-bus digital propietario (1 hilo)',
  'GPIO digital con resistencia pull-up',
  '3.3 V – 5.5 V DC',
  '< 2 segundos',
  'Calibrado de fábrica con coeficientes almacenados en memoria OTP interna.',
  'https://www.sparkfun.com/datasheets/Sensors/Temperature/DHT22.pdf'
),
(
  'BME280',
  'SENSOR',
  'Bosch Sensortec',
  'Sensor ambiental integrado de alta precisión para temperatura, humedad relativa y presión barométrica en encapsulado MEMS compacto.',
  '["temperatura","humedad","presion"]',
  '{"temperatura":"°C","humedad":"%RH","presion":"hPa"}',
  '{"temperatura":-40.0,"humedad":0.0,"presion":300.0}',
  '{"temperatura":85.0,"humedad":100.0,"presion":1100.0}',
  'Temperatura: ±0.5 °C (a 25 °C) / ±1.0 °C · Humedad: ±3 %RH · Presión: ±1.0 hPa',
  'Temperatura: 0.01 °C · Humedad: 0.008 %RH · Presión: 0.18 Pa',
  'Hasta 182 Hz (modo normal / forzado configurable)',
  'I2C (hasta 3.4 MHz) y SPI (hasta 10 MHz)',
  'Bus I2C (SDA/SCL) o SPI de 4 hilos',
  '1.71 V – 3.6 V DC (VDDIO 1.2 V – 3.6 V)',
  '1 segundo (τ63% en humedad)',
  'Parámetros de compensación calibrados de fábrica en memoria no volátil (NVM).',
  'https://www.bosch-sensortec.com/media/boschsensortec/downloads/datasheets/bst-bme280-ds002.pdf'
),
(
  'SHT31',
  'SENSOR',
  'Sensirion AG',
  'Sensor digital CMOSens de temperatura y humedad relativa de grado industrial con verificación de integridad CRC-8 en bus I2C.',
  '["temperatura","humedad"]',
  '{"temperatura":"°C","humedad":"%RH"}',
  '{"temperatura":-40.0,"humedad":0.0}',
  '{"temperatura":125.0,"humedad":100.0}',
  'Temperatura: ±0.2 °C (0 a 90 °C) · Humedad: ±2 %RH',
  'Temperatura: 0.015 °C · Humedad: 0.01 %RH',
  'Hasta 10 Hz (medición única o periódica)',
  'I2C (hasta 1 MHz) con suma de verificación CRC-8',
  'Bus I2C (SDA/SCL, dirección 0x44 / 0x45)',
  '2.15 V – 5.5 V DC',
  '8 segundos (τ63% humedad) · > 2 segundos (temperatura)',
  'Calibración de fábrica linealizada y compensada en temperatura con verificación CRC.',
  'https://sensirion.com/media/documents/213E6A3B/63A5A569/Datasheet_SHT3x_DIS.pdf'
),
(
  'ESP32',
  'DISPOSITIVO',
  'Espressif Systems (ESP32-WROOM-32)',
  'Módulo microcontrolador Wi-Fi y Bluetooth de doble núcleo Xtensa LX6 a 240 MHz para adquisición de sensores ambientales y transmisión MQTT.',
  '["conectividad","rssi"]',
  '{"rssi":"dBm"}',
  '{"rssi":-100.0}',
  '{"rssi":0.0}',
  'ADC 12-bit integrado · Wi-Fi 802.11 b/g/n (2.4 GHz)',
  'ADC 4096 niveles · Temporización de red en ms',
  'Configurable (típico 0.05 Hz – 1 Hz para telemetría IoT)',
  'MQTT QoS 1 sobre TCP/IP (Wi-Fi 2.4 GHz)',
  'GPIO, I2C, SPI, UART, ADC',
  '3.0 V – 3.6 V DC (típico 3.3 V)',
  '< 100 ms por ciclo de adquisición y publicación',
  'Reloj sincronizado por SNTP (UTC) y reconexión automática al broker MQTT.',
  'https://www.espressif.com/sites/default/files/documentation/esp32-wroom-32_datasheet_en.pdf'
)
ON DUPLICATE KEY UPDATE
  categoria = VALUES(categoria),
  fabricante = VALUES(fabricante),
  descripcion_tecnica = VALUES(descripcion_tecnica),
  magnitudes_json = VALUES(magnitudes_json),
  unidades_json = VALUES(unidades_json),
  rango_min_json = VALUES(rango_min_json),
  rango_max_json = VALUES(rango_max_json),
  precision_detalle = VALUES(precision_detalle),
  resolucion_detalle = VALUES(resolucion_detalle),
  frecuencia_muestreo = VALUES(frecuencia_muestreo),
  protocolo_comunicacion = VALUES(protocolo_comunicacion),
  interfaz_conexion = VALUES(interfaz_conexion),
  voltaje_operacion = VALUES(voltaje_operacion),
  tiempo_respuesta = VALUES(tiempo_respuesta),
  info_calibracion = VALUES(info_calibracion),
  ficha_tecnica_url = VALUES(ficha_tecnica_url);

ALTER TABLE dispositivos
  ADD COLUMN IF NOT EXISTS es_virtual TINYINT(1) NOT NULL DEFAULT 0 AFTER activo_administrativamente;

ALTER TABLE sensores
  ADD COLUMN IF NOT EXISTS es_virtual TINYINT(1) NOT NULL DEFAULT 0 AFTER estado;

ALTER TABLE mediciones
  ADD COLUMN IF NOT EXISTS es_simulada TINYINT(1) NOT NULL DEFAULT 0 AFTER alerta_generada,
  ADD COLUMN IF NOT EXISTS origen_dato VARCHAR(64) NOT NULL DEFAULT 'HARDWARE' AFTER es_simulada;
