import test from 'node:test';
import assert from 'node:assert/strict';
import { alertGuidance, hasReturnedToRange } from '../src/services/alertGuidance';
import type { Alerta } from '../src/types/iot';

const alert: Alerta = {
  id_alerta: '1', dispositivo_id: 'a', sensor_id: 's1', ubicacion_id: 'norte',
  nivel: 'ADVERTENCIA', estado: 'PENDIENTE', mensaje: 'Temperatura alta',
  fecha_hora: '2026-01-01T12:00:00Z', tipo: 'LIMITE_SUPERADO',
  variable_alterada: 'temperatura', valor_registrado: 31.8, valor_limite: 26,
};

test('Las acciones distinguen calor, frío y humedad alta o baja', () => {
  assert.match(alertGuidance(alert).comparison!, /5,8 °C por encima/);
  assert.match(alertGuidance(alert).action, /sombra/);
  assert.match(alertGuidance({...alert, valor_registrado: 12}).action, /calefacción/);
  const humid = {...alert, variable_alterada: 'humedad' as const, valor_limite: 70, valor_registrado: 80};
  assert.match(alertGuidance(humid).comparison!, /10 puntos porcentuales/);
  assert.match(alertGuidance(humid).action, /condensación/);
  assert.match(alertGuidance({...humid, valor_registrado: 48}).action, /sustrato/);
});

test('Sin datos fiables se recomienda verificar, sin adivinar el sentido', () => {
  assert.equal(alertGuidance({...alert, valor_limite: undefined}).comparison, undefined);
  assert.equal(alertGuidance({...alert, condicion: 'BAJO_MINIMO'}).summary, undefined);
  assert.match(alertGuidance({...alert, tipo: 'DISPOSITIVO_OFFLINE'}).action, /red/);
  assert.match(alertGuidance({...alert, tipo: 'ANOMALIA_IA'}).action, /historial/);
  assert.match(alertGuidance({...alert, valor_registrado: 26, condicion: 'SOBRE_MAXIMO'}).comparison!, /alcanzó/);
});

test('Una lectura solo confirma recuperación si es posterior, reciente, nominal y del mismo sensor y zona', () => {
  const t = { sensor_id: 's1', ubicacion_id: 'norte', fecha_hora_utc: '2026-01-01T12:01:00Z',
    datos_recientes: true, temperatura_actual: 24, estado_termico: 'NOMINAL' as const };
  assert.ok(hasReturnedToRange(alert, t));
  assert.ok(!hasReturnedToRange(alert, null, {...t, humedad_actual: 60, estado_humedad: 'NOMINAL'}));
  for (const changes of [{sensor_id: 's2'}, {ubicacion_id: 'sur'}, {datos_recientes: false},
    {fecha_hora_utc: alert.fecha_hora}, {temperatura_actual: null}, {estado_termico: 'SIN_CONFIGURACION' as const}]) {
    assert.ok(!hasReturnedToRange(alert, {...t, ...changes}));
  }
});
