-- Migración 024: Asociación segura de cuentas y datos existentes a la arquitectura multiempresa
-- sin pérdida de registros históricos y con separación de datos simulados vs reales.

ALTER TABLE usuarios
  MODIFY COLUMN rol ENUM('Superadministrador','Administrador','Operador') NOT NULL DEFAULT 'Operador';

ALTER TABLE usuarios
  ADD COLUMN IF NOT EXISTS organizacion_id VARCHAR(64) NULL AFTER rol,
  ADD INDEX IF NOT EXISTS idx_usuarios_org (organizacion_id),
  ADD CONSTRAINT fk_usuarios_organizacion FOREIGN KEY IF NOT EXISTS (organizacion_id) REFERENCES organizaciones (organizacion_id)
    ON DELETE RESTRICT ON UPDATE CASCADE;


-- Asociar las cuentas operativas/administrativas existentes a la organización inicial de demostración
UPDATE usuarios
SET organizacion_id = 'org-simoa-demo'
WHERE rol <> 'Superadministrador'
  AND organizacion_id IS NULL;

-- Permisos de monitoreo para el operador de demostración
INSERT IGNORE INTO usuarios_invernaderos (
  id_usuario, invernadero_id,
  puede_consultar_estado, puede_atender_avisos,
  puede_gestionar_zonas, puede_gestionar_sensores, puede_gestionar_dispositivos,
  puede_configurar_condiciones, puede_registrar_mantenimientos,
  puede_consultar_historiales, puede_descargar_informes
)
SELECT
  id_usuario,
  'inv-simoa-demo-01',
  1, 1, 0, 0, 0, 0, 0, 1, 1
FROM usuarios
WHERE rol = 'Operador'
  AND organizacion_id = 'org-simoa-demo'
  AND LOWER(correo) = 'operador@simoa.org';

-- Asociar ubicaciones (zonas) a organización e invernadero
ALTER TABLE ubicaciones
  ADD COLUMN IF NOT EXISTS organizacion_id VARCHAR(64) NOT NULL DEFAULT 'org-simoa-demo' AFTER ubicacion_id,
  ADD COLUMN IF NOT EXISTS invernadero_id VARCHAR(64) NOT NULL DEFAULT 'inv-simoa-demo-01' AFTER organizacion_id,
  ADD INDEX IF NOT EXISTS idx_ubi_org_inv (organizacion_id, invernadero_id),
  ADD CONSTRAINT fk_ubi_organizacion FOREIGN KEY IF NOT EXISTS (organizacion_id) REFERENCES organizaciones (organizacion_id)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT fk_ubi_invernadero FOREIGN KEY IF NOT EXISTS (invernadero_id) REFERENCES invernaderos (invernadero_id)
    ON DELETE RESTRICT ON UPDATE CASCADE;

-- Asociar dispositivos a organización
ALTER TABLE dispositivos
  ADD COLUMN IF NOT EXISTS organizacion_id VARCHAR(64) NOT NULL DEFAULT 'org-simoa-demo' AFTER id_dispositivo,
  ADD INDEX IF NOT EXISTS idx_disp_org (organizacion_id, ubicacion_id),
  ADD CONSTRAINT fk_disp_organizacion FOREIGN KEY IF NOT EXISTS (organizacion_id) REFERENCES organizaciones (organizacion_id)
    ON DELETE RESTRICT ON UPDATE CASCADE;

-- Asociar sensores a organización
ALTER TABLE sensores
  ADD COLUMN IF NOT EXISTS organizacion_id VARCHAR(64) NOT NULL DEFAULT 'org-simoa-demo' AFTER id_sensor,
  ADD INDEX IF NOT EXISTS idx_sen_org (organizacion_id, dispositivo_id),
  ADD CONSTRAINT fk_sen_organizacion FOREIGN KEY IF NOT EXISTS (organizacion_id) REFERENCES organizaciones (organizacion_id)
    ON DELETE RESTRICT ON UPDATE CASCADE;

-- Asociar mediciones a organización y distinguir origen simulado vs físico
ALTER TABLE mediciones
  ADD COLUMN IF NOT EXISTS organizacion_id VARCHAR(64) NOT NULL DEFAULT 'org-simoa-demo' AFTER id_medicion,
  ADD COLUMN IF NOT EXISTS es_simulado TINYINT(1) NOT NULL DEFAULT 0 AFTER alerta_generada,
  ADD INDEX IF NOT EXISTS idx_med_org_fecha (organizacion_id, fecha_hora);

-- Asociar alertas a organización y distinguir origen simulado vs físico
ALTER TABLE alertas
  ADD COLUMN IF NOT EXISTS organizacion_id VARCHAR(64) NOT NULL DEFAULT 'org-simoa-demo' AFTER id_alerta,
  ADD COLUMN IF NOT EXISTS es_simulado TINYINT(1) NOT NULL DEFAULT 0 AFTER tipo,
  ADD INDEX IF NOT EXISTS idx_alt_org_estado_fecha (organizacion_id, estado, fecha_hora);

-- Asociar mantenimientos a organización
ALTER TABLE mantenimientos
  ADD COLUMN IF NOT EXISTS organizacion_id VARCHAR(64) NOT NULL DEFAULT 'org-simoa-demo' AFTER id_mantenimiento,
  ADD INDEX IF NOT EXISTS idx_mnt_org_fecha (organizacion_id, fecha_intervencion);

-- Asociar evaluaciones de IA a organización y distinguir origen simulado vs físico
ALTER TABLE evaluaciones_ia
  ADD COLUMN IF NOT EXISTS organizacion_id VARCHAR(64) NOT NULL DEFAULT 'org-simoa-demo' AFTER id_evaluacion,
  ADD COLUMN IF NOT EXISTS es_simulado TINYINT(1) NOT NULL DEFAULT 0 AFTER ubicacion_id,
  ADD INDEX IF NOT EXISTS idx_ia_org_fecha (organizacion_id, fecha_hora);
