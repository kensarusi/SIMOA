-- Migración 021: Preferencias individuales de usuario persistentes en MySQL 8.4

CREATE TABLE IF NOT EXISTS `preferencias_usuario` (
  `id_usuario` INT UNSIGNED NOT NULL,
  `tema` ENUM('light', 'dark', 'auto') NOT NULL DEFAULT 'light',
  `zona_preferida_id` VARCHAR(64) NULL,
  `preferencias_visualizacion` JSON NULL,
  `fecha_actualizacion` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id_usuario`),
  CONSTRAINT `fk_preferencias_usuario_user`
    FOREIGN KEY (`id_usuario`) REFERENCES `usuarios`(`id_usuario`)
    ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
