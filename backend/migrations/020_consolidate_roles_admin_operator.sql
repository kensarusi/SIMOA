-- Migración 020: Consolidación de perfiles (Administrador y Operador) y control de versión de sesión (MySQL 8.4)
-- Principio de mínimo privilegio: cuentas Técnico y Supervisor pasan inicialmente a Operador sin eliminar registros históricos.

UPDATE `usuarios`
SET `rol` = 'Operador'
WHERE `rol` IN ('Técnico', 'Supervisor');

ALTER TABLE `usuarios`
  MODIFY COLUMN `rol` ENUM('Superadministrador', 'Administrador', 'Operador') NOT NULL DEFAULT 'Operador';

ALTER TABLE `usuarios`
  ADD COLUMN IF NOT EXISTS `token_version` INT UNSIGNED NOT NULL DEFAULT 1 AFTER `estado`;
