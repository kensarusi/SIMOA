-- Migración 023: Estructura multiempresa (organizaciones, licencias, invernaderos,
-- permisos granulares de operadores, soporte autorizado, auditoría y activación segura).
-- Compatible con MySQL 8.4 (proyecto oficial sistema_oit_de_monitoreo_ambiental).

CREATE TABLE IF NOT EXISTS organizaciones (
  organizacion_id VARCHAR(64) NOT NULL,
  nombre VARCHAR(120) NOT NULL,
  nit_identificacion VARCHAR(40) NULL,
  correo_contacto VARCHAR(160) NULL,
  estado ENUM('ACTIVA','SUSPENDIDA','PRUEBA','CANCELADA') NOT NULL DEFAULT 'ACTIVA',
  es_demo TINYINT(1) NOT NULL DEFAULT 0,
  onboarding_completado TINYINT(1) NOT NULL DEFAULT 0,
  onboarding_paso TINYINT UNSIGNED NOT NULL DEFAULT 1,
  fecha_creacion DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  fecha_actualizacion DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (organizacion_id),
  INDEX idx_org_estado (estado)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS licencias_organizacion (
  licencia_id VARCHAR(64) NOT NULL,
  organizacion_id VARCHAR(64) NOT NULL,
  plan ENUM('BASICO','ESTANDAR','EMPRESARIAL','DEMO') NOT NULL DEFAULT 'BASICO',
  estado ENUM('VIGENTE','POR_VENCER','VENCIDA','SUSPENDIDA') NOT NULL DEFAULT 'VIGENTE',
  max_invernaderos INT UNSIGNED NULL,
  max_zonas INT UNSIGNED NULL,
  max_dispositivos INT UNSIGNED NULL,
  max_sensores INT UNSIGNED NULL,
  max_usuarios INT UNSIGNED NULL,
  fecha_inicio DATE NOT NULL,
  fecha_fin DATE NULL,
  fecha_creacion DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  fecha_actualizacion DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (licencia_id),
  INDEX idx_lic_org (organizacion_id, estado),
  CONSTRAINT fk_lic_organizacion
    FOREIGN KEY (organizacion_id) REFERENCES organizaciones (organizacion_id)
    ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS invernaderos (
  invernadero_id VARCHAR(64) NOT NULL,
  organizacion_id VARCHAR(64) NOT NULL,
  nombre VARCHAR(120) NOT NULL,
  codigo VARCHAR(32) NOT NULL,
  descripcion VARCHAR(255) NULL,
  estado ENUM('ACTIVO','INACTIVO') NOT NULL DEFAULT 'ACTIVO',
  fecha_creacion DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  fecha_actualizacion DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (invernadero_id),
  UNIQUE KEY uk_inv_org_codigo (organizacion_id, codigo),
  INDEX idx_inv_org_estado (organizacion_id, estado),
  CONSTRAINT fk_inv_organizacion
    FOREIGN KEY (organizacion_id) REFERENCES organizaciones (organizacion_id)
    ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS usuarios_invernaderos (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  id_usuario INT UNSIGNED NOT NULL,
  invernadero_id VARCHAR(64) NOT NULL,
  puede_consultar_estado TINYINT(1) NOT NULL DEFAULT 1,
  puede_atender_avisos TINYINT(1) NOT NULL DEFAULT 1,
  puede_gestionar_zonas TINYINT(1) NOT NULL DEFAULT 0,
  puede_gestionar_sensores TINYINT(1) NOT NULL DEFAULT 0,
  puede_gestionar_dispositivos TINYINT(1) NOT NULL DEFAULT 0,
  puede_configurar_condiciones TINYINT(1) NOT NULL DEFAULT 0,
  puede_registrar_mantenimientos TINYINT(1) NOT NULL DEFAULT 0,
  puede_consultar_historiales TINYINT(1) NOT NULL DEFAULT 1,
  puede_descargar_informes TINYINT(1) NOT NULL DEFAULT 1,
  fecha_asignacion DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  fecha_actualizacion DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uk_usr_inv (id_usuario, invernadero_id),
  INDEX idx_ui_inv (invernadero_id),
  CONSTRAINT fk_ui_usuario
    FOREIGN KEY (id_usuario) REFERENCES usuarios (id_usuario)
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT fk_ui_invernadero
    FOREIGN KEY (invernadero_id) REFERENCES invernaderos (invernadero_id)
    ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sesiones_soporte (
  id_sesion VARCHAR(64) NOT NULL,
  organizacion_id VARCHAR(64) NOT NULL,
  superadmin_id INT UNSIGNED NULL,
  autorizado_por_admin_id INT UNSIGNED NOT NULL,
  motivo VARCHAR(255) NOT NULL,
  recursos_autorizados VARCHAR(255) NOT NULL DEFAULT 'lectura_diagnostico',
  estado ENUM('PENDIENTE','ACTIVA','EXPIRADA','REVOCADA') NOT NULL DEFAULT 'ACTIVA',
  inicia_en DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  expira_en DATETIME NOT NULL,
  finalizada_en DATETIME NULL,
  fecha_creacion DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id_sesion),
  INDEX idx_soporte_org_estado (organizacion_id, estado, expira_en),
  CONSTRAINT fk_soporte_org
    FOREIGN KEY (organizacion_id) REFERENCES organizaciones (organizacion_id)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_soporte_superadmin
    FOREIGN KEY (superadmin_id) REFERENCES usuarios (id_usuario)
    ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT fk_soporte_admin
    FOREIGN KEY (autorizado_por_admin_id) REFERENCES usuarios (id_usuario)
    ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS auditoria_plataforma (
  id_auditoria BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  organizacion_id VARCHAR(64) NULL,
  usuario_id INT UNSIGNED NULL,
  sesion_soporte_id VARCHAR(64) NULL,
  accion VARCHAR(80) NOT NULL,
  recurso VARCHAR(120) NOT NULL,
  detalle_json JSON NULL,
  fecha_hora DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id_auditoria),
  INDEX idx_aud_org_fecha (organizacion_id, fecha_hora),
  INDEX idx_aud_usuario (usuario_id, fecha_hora)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS tokens_activacion_cuenta (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  id_usuario INT UNSIGNED NOT NULL,
  token_hash VARCHAR(64) NOT NULL,
  expira_en DATETIME NOT NULL,
  usado_en DATETIME NULL,
  fecha_creacion DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uk_act_token_hash (token_hash),
  INDEX idx_act_usuario (id_usuario),
  CONSTRAINT fk_act_usuario
    FOREIGN KEY (id_usuario) REFERENCES usuarios (id_usuario)
    ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT IGNORE INTO organizaciones (
  organizacion_id, nombre, correo_contacto, estado, es_demo, onboarding_completado, onboarding_paso
) VALUES (
  'org-simoa-demo',
  'Invernadero Demostración SIMOA',
  'cristianlibardovargasosorio@gmail.com',
  'ACTIVA',
  1,
  1,
  5
);

INSERT IGNORE INTO licencias_organizacion (
  licencia_id, organizacion_id, plan, estado,
  max_invernaderos, max_zonas, max_dispositivos, max_sensores, max_usuarios,
  fecha_inicio, fecha_fin
) VALUES (
  'lic-simoa-demo',
  'org-simoa-demo',
  'DEMO',
  'VIGENTE',
  NULL, NULL, NULL, NULL, NULL,
  '2026-11-01',
  NULL
);

INSERT IGNORE INTO invernaderos (
  invernadero_id, organizacion_id, nombre, codigo, descripcion, estado
) VALUES (
  'inv-simoa-demo-01',
  'org-simoa-demo',
  'Invernadero Principal Demo',
  'INV-DEMO-01',
  'Invernadero inicial de demostración con cuatro zonas de cultivo activas.',
  'ACTIVO'
);
