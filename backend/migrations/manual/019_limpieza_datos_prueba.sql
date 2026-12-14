-- Limpieza manual 019: Eliminación segura de datos residuales de pruebas automatizadas en `simoa`
-- IMPORTANTE: Ubicado en backend/migrations/manual/ para NO ejecutarse automáticamente.
-- Requiere autorización explícita antes de ejecutarse sobre `simoa`.
--
-- Conserva intactos:
--   - Las 4 zonas operativas base (ubi-germ-01, ubi-cult-02, ubi-clim-03, ubi-fert-04)
--   - Las 5 cuentas legítimas (elianasanchez6662008@gmail.com, admin@simoa.org,
--     tecnico@simoa.org, operador@simoa.org, supervisor@simoa.org)
-- Elimina exclusivamente registros generados por pytest (qa-%, dev-%, sen-%, @simoa-ejemplo.org, *.rf20@simoa.org).

START TRANSACTION;

DROP TEMPORARY TABLE IF EXISTS tmp_test_ubicaciones;
CREATE TEMPORARY TABLE tmp_test_ubicaciones AS
SELECT ubicacion_id
FROM ubicaciones
WHERE ubicacion_id LIKE 'qa-%';

DROP TEMPORARY TABLE IF EXISTS tmp_test_dispositivos;
CREATE TEMPORARY TABLE tmp_test_dispositivos AS
SELECT id_dispositivo
FROM dispositivos
WHERE id_dispositivo LIKE 'qa-%'
   OR id_dispositivo LIKE 'dev-%';

DROP TEMPORARY TABLE IF EXISTS tmp_test_sensores;
CREATE TEMPORARY TABLE tmp_test_sensores AS
SELECT id_sensor
FROM sensores
WHERE dispositivo_id IN (SELECT id_dispositivo FROM tmp_test_dispositivos)
   OR id_sensor LIKE 'qa-%'
   OR id_sensor LIKE 'sen-%';

-- 1. Evaluaciones IA (incluye las 34 huérfanas y las 212 vinculadas a dispositivos de prueba)
DELETE FROM evaluaciones_ia
WHERE dispositivo_id IN (SELECT id_dispositivo FROM tmp_test_dispositivos)
   OR ubicacion_id IN (SELECT ubicacion_id FROM tmp_test_ubicaciones)
   OR dispositivo_id NOT IN (SELECT id_dispositivo FROM dispositivos);

-- 2. Tablas dependientes de alertas / mediciones / sensores / dispositivos
DELETE FROM historial_alertas
WHERE alerta_id IN (
    SELECT id_alerta FROM alertas
    WHERE dispositivo_id IN (SELECT id_dispositivo FROM tmp_test_dispositivos)
       OR ubicacion_id IN (SELECT ubicacion_id FROM tmp_test_ubicaciones)
       OR sensor_id IN (SELECT id_sensor FROM tmp_test_sensores)
);

DELETE FROM alertas
WHERE dispositivo_id IN (SELECT id_dispositivo FROM tmp_test_dispositivos)
   OR ubicacion_id IN (SELECT ubicacion_id FROM tmp_test_ubicaciones)
   OR sensor_id IN (SELECT id_sensor FROM tmp_test_sensores);

DELETE FROM mediciones
WHERE dispositivo_id IN (SELECT id_dispositivo FROM tmp_test_dispositivos)
   OR ubicacion_id IN (SELECT ubicacion_id FROM tmp_test_ubicaciones)
   OR sensor_id IN (SELECT id_sensor FROM tmp_test_sensores);

DELETE FROM mantenimientos
WHERE dispositivo_id IN (SELECT id_dispositivo FROM tmp_test_dispositivos)
   OR sensor_id IN (SELECT id_sensor FROM tmp_test_sensores);

DELETE FROM historial_configuracion_variables
WHERE sensor_id IN (SELECT id_sensor FROM tmp_test_sensores);

DELETE FROM configuracion_variables_sensor
WHERE sensor_id IN (SELECT id_sensor FROM tmp_test_sensores);

DELETE FROM historial_umbrales
WHERE sensor_id IN (SELECT id_sensor FROM tmp_test_sensores);

DELETE FROM umbrales_alerta
WHERE sensor_id IN (SELECT id_sensor FROM tmp_test_sensores);

DELETE FROM historial_conectividad_dispositivos
WHERE dispositivo_id IN (SELECT id_dispositivo FROM tmp_test_dispositivos);

DELETE FROM historial_ubicaciones
WHERE dispositivo_id IN (SELECT id_dispositivo FROM tmp_test_dispositivos);

-- 3. Sensores, dispositivos, ubicaciones de prueba y usuarios de prueba
DELETE FROM sensores
WHERE id_sensor IN (SELECT id_sensor FROM tmp_test_sensores);

DELETE FROM dispositivos
WHERE id_dispositivo IN (SELECT id_dispositivo FROM tmp_test_dispositivos);

DELETE FROM ubicaciones
WHERE ubicacion_id IN (SELECT ubicacion_id FROM tmp_test_ubicaciones);

DELETE FROM usuarios
WHERE correo LIKE '%@simoa-ejemplo.org'
   OR correo IN ('admin.rf20@simoa.org', 'tecnico.rf20@simoa.org');

DROP TEMPORARY TABLE IF EXISTS tmp_test_sensores;
DROP TEMPORARY TABLE IF EXISTS tmp_test_dispositivos;
DROP TEMPORARY TABLE IF EXISTS tmp_test_ubicaciones;

COMMIT;
