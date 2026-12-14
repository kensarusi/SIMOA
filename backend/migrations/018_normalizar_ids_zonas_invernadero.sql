-- Migración controlada 018: Normalización de identificadores de las 4 zonas base de invernadero
-- ubi-lab-01 -> ubi-germ-01
-- ubi-bio-02 -> ubi-cult-02
-- ubi-cam-03 -> ubi-clim-03
-- ubi-bod-04 -> ubi-fert-04
-- Idempotente y segura para integridad referencial (sin modificar migraciones históricas 003/015).

UPDATE `ubicaciones`
SET `codigo_area` = CONCAT(`codigo_area`, '-LEGACY'),
    `nombre` = CONCAT(`nombre`, '-LEGACY')
WHERE `ubicacion_id` IN ('ubi-lab-01', 'ubi-bio-02', 'ubi-cam-03', 'ubi-bod-04')
  AND `codigo_area` NOT LIKE '%-LEGACY';

INSERT IGNORE INTO `ubicaciones` (`ubicacion_id`, `nombre`, `codigo_area`, `tipo`, `descripcion`, `estado`, `fecha_creacion`, `fecha_actualizacion`)
SELECT
    CASE `ubicacion_id`
        WHEN 'ubi-lab-01' THEN 'ubi-germ-01'
        WHEN 'ubi-bio-02' THEN 'ubi-cult-02'
        WHEN 'ubi-cam-03' THEN 'ubi-clim-03'
        WHEN 'ubi-bod-04' THEN 'ubi-fert-04'
    END,
    REPLACE(`nombre`, '-LEGACY', ''),
    REPLACE(`codigo_area`, '-LEGACY', ''),
    `tipo`,
    `descripcion`,
    `estado`,
    `fecha_creacion`,
    `fecha_actualizacion`
FROM `ubicaciones`
WHERE `ubicacion_id` IN ('ubi-lab-01', 'ubi-bio-02', 'ubi-cam-03', 'ubi-bod-04');

UPDATE `dispositivos`
SET `ubicacion_id` = CASE `ubicacion_id`
    WHEN 'ubi-lab-01' THEN 'ubi-germ-01'
    WHEN 'ubi-bio-02' THEN 'ubi-cult-02'
    WHEN 'ubi-cam-03' THEN 'ubi-clim-03'
    WHEN 'ubi-bod-04' THEN 'ubi-fert-04'
END
WHERE `ubicacion_id` IN ('ubi-lab-01', 'ubi-bio-02', 'ubi-cam-03', 'ubi-bod-04');

DROP TRIGGER IF EXISTS `trg_mediciones_no_update`;

UPDATE `mediciones`
SET `ubicacion_id` = CASE `ubicacion_id`
    WHEN 'ubi-lab-01' THEN 'ubi-germ-01'
    WHEN 'ubi-bio-02' THEN 'ubi-cult-02'
    WHEN 'ubi-cam-03' THEN 'ubi-clim-03'
    WHEN 'ubi-bod-04' THEN 'ubi-fert-04'
END
WHERE `ubicacion_id` IN ('ubi-lab-01', 'ubi-bio-02', 'ubi-cam-03', 'ubi-bod-04');

CREATE TRIGGER `trg_mediciones_no_update`
BEFORE UPDATE ON `mediciones`
FOR EACH ROW
SIGNAL SQLSTATE '45000'
SET MESSAGE_TEXT = 'RN-09: Las mediciones almacenadas son inmutables y no pueden modificarse.';

UPDATE `alertas`
SET `ubicacion_id` = CASE `ubicacion_id`
    WHEN 'ubi-lab-01' THEN 'ubi-germ-01'
    WHEN 'ubi-bio-02' THEN 'ubi-cult-02'
    WHEN 'ubi-cam-03' THEN 'ubi-clim-03'
    WHEN 'ubi-bod-04' THEN 'ubi-fert-04'
END
WHERE `ubicacion_id` IN ('ubi-lab-01', 'ubi-bio-02', 'ubi-cam-03', 'ubi-bod-04');

UPDATE `evaluaciones_ia`
SET `ubicacion_id` = CASE `ubicacion_id`
    WHEN 'ubi-lab-01' THEN 'ubi-germ-01'
    WHEN 'ubi-bio-02' THEN 'ubi-cult-02'
    WHEN 'ubi-cam-03' THEN 'ubi-clim-03'
    WHEN 'ubi-bod-04' THEN 'ubi-fert-04'
END
WHERE `ubicacion_id` IN ('ubi-lab-01', 'ubi-bio-02', 'ubi-cam-03', 'ubi-bod-04');

UPDATE `historial_ubicaciones`
SET `ubicacion_anterior_id` = CASE `ubicacion_anterior_id`
    WHEN 'ubi-lab-01' THEN 'ubi-germ-01'
    WHEN 'ubi-bio-02' THEN 'ubi-cult-02'
    WHEN 'ubi-cam-03' THEN 'ubi-clim-03'
    WHEN 'ubi-bod-04' THEN 'ubi-fert-04'
END
WHERE `ubicacion_anterior_id` IN ('ubi-lab-01', 'ubi-bio-02', 'ubi-cam-03', 'ubi-bod-04');

UPDATE `historial_ubicaciones`
SET `ubicacion_nueva_id` = CASE `ubicacion_nueva_id`
    WHEN 'ubi-lab-01' THEN 'ubi-germ-01'
    WHEN 'ubi-bio-02' THEN 'ubi-cult-02'
    WHEN 'ubi-cam-03' THEN 'ubi-clim-03'
    WHEN 'ubi-bod-04' THEN 'ubi-fert-04'
END
WHERE `ubicacion_nueva_id` IN ('ubi-lab-01', 'ubi-bio-02', 'ubi-cam-03', 'ubi-bod-04');

DELETE FROM `ubicaciones`
WHERE `ubicacion_id` IN ('ubi-lab-01', 'ubi-bio-02', 'ubi-cam-03', 'ubi-bod-04');
