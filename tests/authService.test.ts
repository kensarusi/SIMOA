import test from 'node:test';
import assert from 'node:assert/strict';
import { canAccessTab, getDefaultTabForRole, mapBackendUser, ROLE_ALLOWED_TABS } from '../src/services/authService';

test('mapBackendUser mapea correctamente los 2 perfiles definitivos de RF-01', () => {
  const admin = mapBackendUser({
    id_usuario: 1,
    nombre: 'Admin',
    correo: 'admin@simoa-ejemplo.org',
    rol: 'Administrador',
    estado: 'activo',
  });
  const operador = mapBackendUser({
    id_usuario: 2,
    nombre: 'Operador',
    correo: 'op@simoa-ejemplo.org',
    rol: 'Operador',
    estado: 'activo',
  });

  assert.equal(admin.rol, 'admin');
  assert.equal(operador.rol, 'cliente');
});

test('getDefaultTabForRole redirige al módulo inicial correspondiente', () => {
  assert.equal(getDefaultTabForRole('admin'), 'dashboard');
  assert.equal(getDefaultTabForRole('cliente'), 'dashboard');
});

test('canAccessTab y ROLE_ALLOWED_TABS mantienen matriz RBAC consistente para Administrador y Operador', () => {
  assert.equal(canAccessTab('admin', 'maintenance'), false);
  assert.equal(canAccessTab('admin', 'ai'), true);
  assert.equal(canAccessTab('admin', 'users'), true);
  assert.equal(canAccessTab('admin', 'simulator'), true);

  assert.equal(canAccessTab('cliente', 'dashboard'), true);
  assert.equal(canAccessTab('cliente', 'alerts'), true);
  assert.equal(canAccessTab('cliente', 'analytics'), true);
  assert.equal(canAccessTab('cliente', 'reports'), false);

  assert.equal(canAccessTab('cliente', 'devices'), false);
  assert.equal(canAccessTab('cliente', 'sensors'), false);
  assert.equal(canAccessTab('cliente', 'locations'), false);
  assert.equal(canAccessTab('cliente', 'ai'), false);
  assert.equal(canAccessTab('cliente', 'users'), false);
  assert.equal(canAccessTab('cliente', 'maintenance'), false);
  assert.equal(canAccessTab('cliente', 'simulator'), false);
  assert.deepEqual(ROLE_ALLOWED_TABS.cliente, ['dashboard', 'alerts', 'analytics', 'help']);
});
