-- Depuración manual RF-03: Exclusividad de monitoreo para Invernaderos
-- IMPORTANTE: Este script se ubica en backend/migrations/manual/ para NO ejecutarse
-- automáticamente sobre la base principal `simoa` hasta contar con autorización explícita.
--
-- Alcance: Elimina únicamente ubicaciones con categorías ajenas a invernaderos
-- ('Laboratorio', 'Bioterio', 'Cámara Fría', 'Camara Fria', 'Bodega', 'Almacén', 'Almacen', 'Aula', 'Oficina')
-- y todos sus registros dependientes en orden referencial seguro (hijos -> padres).

START TRANSACTION;

DROP TEMPORARY TABLE IF EXISTS tmp_ubicaciones_no_invernadero;
CREATE TEMPORARY TABLE tmp_ubicaciones_no_invernadero AS
SELECT ubicacion_id
FROM ubicaciones
WHERE LOWER(TRIM(tipo)) IN (
    'laboratorio', 'bioterio', 'cámara fría', 'camara fria',
    'bodega', 'almacén', 'almacen', 'aula', 'oficina'
);

DROP TEMPORARY TABLE IF EXISTS tmp_dispositivos_no_invernadero;
CREATE TEMPORARY TABLE tmp_dispositivos_no_invernadero AS
SELECT id_dispositivo
FROM dispositivos
WHERE ubicacion_id IN (SELECT ubicacion_id FROM tmp_ubicaciones_no_invernadero);

DROP TEMPORARY TABLE IF EXISTS tmp_sensores_no_invernadero;
CREATE TEMPORARY TABLE tmp_sensores_no_invernadero AS
SELECT id_sensor
FROM sensores
WHERE dispositivo_id IN (SELECT id_dispositivo FROM tmp_dispositivos_no_invernadero);

-- 1. Tablas dependientes de alertas / mediciones / sensores / dispositivos
DELETE FROM historial_alertas
WHERE alerta_id IN (
    SELECT id_alerta FROM alertas
    WHERE ubicacion_id IN (SELECT ubicacion_id FROM tmp_ubicaciones_no_invernadero)
       OR dispositivo_id IN (SELECT id_dispositivo FROM tmp_dispositivos_no_invernadero)
       OR sensor_id IN (SELECT id_sensor FROM tmp_sensores_no_invernadero)
);

DELETE FROM evaluaciones_ia
WHERE ubicacion_id IN (SELECT ubicacion_id FROM tmp_ubicaciones_no_invernadero)
   OR dispositivo_id IN (SELECT id_dispositivo FROM tmp_dispositivos_no_invernadero)
   OR sensor_id IN (SELECT id_sensor FROM tmp_sensores_no_invernadero);

DELETE FROM alertas
WHERE ubicacion_id IN (SELECT ubicacion_id FROM tmp_ubicaciones_no_invernadero)
   OR dispositivo_id IN (SELECT id_dispositivo FROM tmp_dispositivos_no_invernadero)
   OR sensor_id IN (SELECT id_sensor FROM tmp_sensores_no_invernadero);

DELETE FROM mediciones
WHERE ubicacion_id IN (SELECT ubicacion_id FROM tmp_ubicaciones_no_invernadero)
   OR dispositivo_id IN (SELECT id_dispositivo FROM tmp_dispositivos_no_invernadero)
   OR sensor_id IN (SELECT id_sensor FROM tmp_sensores_no_invernadero);

DELETE FROM mantenimientos
WHERE dispositivo_id IN (SELECT id_dispositivo FROM tmp_dispositivos_no_invernadero)
   OR sensor_id IN (SELECT id_sensor FROM tmp_sensores_no_invernadero);

DELETE FROM historial_configuracion_variables
WHERE sensor_id IN (SELECT id_sensor FROM tmp_sensores_no_invernadero);

DELETE FROM configuracion_variables_sensor
WHERE sensor_id IN (SELECT id_sensor FROM tmp_sensores_no_invernadero);

DELETE FROM historial_umbrales
WHERE sensor_id IN (SELECT id_sensor FROM tmp_sensores_no_invernadero);

DELETE FROM umbrales_alerta
WHERE sensor_id IN (SELECT id_sensor FROM tmp_sensores_no_invernadero);

DELETE FROM historial_conectividad_dispositivos
WHERE dispositivo_id IN (SELECT id_dispositivo FROM tmp_dispositivos_no_invernadero);

DELETE FROM historial_ubicaciones
WHERE dispositivo_id IN (SELECT id_dispositivo FROM tmp_dispositivos_no_invernadero);

-- 2. Sensores, dispositivos y ubicaciones
DELETE FROM sensores
WHERE id_sensor IN (SELECT id_sensor FROM tmp_sensores_no_invernadero);

DELETE FROM dispositivos
WHERE id_dispositivo IN (SELECT id_dispositivo FROM tmp_dispositivos_no_invernadero);

DELETE FROM ubicaciones
WHERE ubicacion_id IN (SELECT ubicacion_id FROM tmp_ubicaciones_no_invernadero);

DROP TEMPORARY TABLE IF EXISTS tmp_sensores_no_invernadero;
DROP TEMPORARY TABLE IF EXISTS tmp_dispositivos_no_invernadero;
DROP TEMPORARY TABLE IF EXISTS tmp_ubicaciones_no_invernadero;

COMMIT;
