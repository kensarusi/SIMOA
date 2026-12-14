-- Migración 025: Soporte para ocultar cuentas históricas retiradas de la gestión habitual de usuarios
ALTER TABLE usuarios
  ADD COLUMN IF NOT EXISTS oculto_gestion TINYINT(1) NOT NULL DEFAULT 0 AFTER estado,
  ADD INDEX IF NOT EXISTS idx_usuarios_oculto (oculto_gestion);
