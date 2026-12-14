-- Migración 022: Nombres descriptivos para sensores conservando identificadores técnicos, modelos, mediciones y MQTT

ALTER TABLE `sensores`
  ADD COLUMN IF NOT EXISTS `nombre` VARCHAR(120) NULL AFTER `identificador`;

UPDATE `sensores` SET `nombre` = 'Sensor Climático Germinación Norte' WHERE `id_sensor` = 'demo-sen-01' AND (`nombre` IS NULL OR `nombre` = '');
UPDATE `sensores` SET `nombre` = 'Sensor Ambiental Bandejas Norte' WHERE `id_sensor` = 'demo-sen-02' AND (`nombre` IS NULL OR `nombre` = '');
UPDATE `sensores` SET `nombre` = 'Sensor Microclima Semilleros Sur' WHERE `id_sensor` = 'demo-sen-03' AND (`nombre` IS NULL OR `nombre` = '');
UPDATE `sensores` SET `nombre` = 'Sensor Humedad Semilleros Sur' WHERE `id_sensor` = 'demo-sen-04' AND (`nombre` IS NULL OR `nombre` = '');
UPDATE `sensores` SET `nombre` = 'Sensor Climático Hidropónico Central' WHERE `id_sensor` = 'demo-sen-05' AND (`nombre` IS NULL OR `nombre` = '');
UPDATE `sensores` SET `nombre` = 'Sensor Microclima Hidropónico Central' WHERE `id_sensor` = 'demo-sen-06' AND (`nombre` IS NULL OR `nombre` = '');
UPDATE `sensores` SET `nombre` = 'Sensor Ambiental Canales Laterales' WHERE `id_sensor` = 'demo-sen-07' AND (`nombre` IS NULL OR `nombre` = '');
UPDATE `sensores` SET `nombre` = 'Sensor Precisión Hidropónico Lateral' WHERE `id_sensor` = 'demo-sen-08' AND (`nombre` IS NULL OR `nombre` = '');
UPDATE `sensores` SET `nombre` = 'Sensor Microclima Ventilación Este' WHERE `id_sensor` = 'demo-sen-09' AND (`nombre` IS NULL OR `nombre` = '');
UPDATE `sensores` SET `nombre` = 'Sensor Ambiental Ventilación Este' WHERE `id_sensor` = 'demo-sen-10' AND (`nombre` IS NULL OR `nombre` = '');
UPDATE `sensores` SET `nombre` = 'Sensor Climático Nebulización Oeste' WHERE `id_sensor` = 'demo-sen-11' AND (`nombre` IS NULL OR `nombre` = '');
UPDATE `sensores` SET `nombre` = 'Sensor Humedad Nebulización Oeste' WHERE `id_sensor` = 'demo-sen-12' AND (`nombre` IS NULL OR `nombre` = '');
UPDATE `sensores` SET `nombre` = 'Sensor Microclima Fertirriego Principal' WHERE `id_sensor` = 'demo-sen-13' AND (`nombre` IS NULL OR `nombre` = '');
UPDATE `sensores` SET `nombre` = 'Sensor Climático Fertirriego Principal' WHERE `id_sensor` = 'demo-sen-14' AND (`nombre` IS NULL OR `nombre` = '');
UPDATE `sensores` SET `nombre` = 'Sensor Ambiental Fertirriego Auxiliar' WHERE `id_sensor` = 'demo-sen-15' AND (`nombre` IS NULL OR `nombre` = '');
UPDATE `sensores` SET `nombre` = 'Sensor Respaldo Fertirriego Auxiliar' WHERE `id_sensor` = 'demo-sen-16' AND (`nombre` IS NULL OR `nombre` = '');
