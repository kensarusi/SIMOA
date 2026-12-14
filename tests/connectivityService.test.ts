import assert from 'node:assert/strict';
import { test } from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { DeviceConnectivityPanel } from '../src/components/devices/DeviceConnectivity';
import { ClimateCard } from '../src/components/dashboard/ClimateCard';
import { newerReading } from '../src/components/dashboard/useZoneReadings';
import { DeviceConnectivity } from '../src/services/deviceService';

test('RF-15 muestra estados, identificador y último contacto sin depender del color', () => {
  const device: DeviceConnectivity = {
    id_dispositivo: 'dev-15',
    codigo: 'SIMOA-15',
    nombre: 'Nodo invernadero',
    ubicacion_id: 'inv-norte',
    ubicacion: 'Invernadero Norte',
    estado: 'ADVERTENCIA',
    ultimo_ping: '2026-11-20T12:00:00Z',
  };
  const render = (items: DeviceConnectivity[] | null) =>
    renderToStaticMarkup(React.createElement(DeviceConnectivityPanel, { devices: items }));

  const warning = render([device]);
  for (const text of ['SIMOA-15', 'Nodo invernadero', 'Invernadero Norte', 'ADVERTENCIA', 'Retraso en la comunicación', 'Último contacto']) {
    assert.ok(warning.includes(text), text);
  }
  assert.match(render([{ ...device, estado: 'OFFLINE' }]), /OFFLINE.*Comunicación interrumpida/);
  assert.match(render([{ ...device, estado: 'ONLINE' }]), /ONLINE/);
  assert.match(render([{ ...device, estado: 'INACTIVO' }]), /INACTIVO/);
  assert.match(render(null), /Estado de conectividad no disponible/);
});

test('RF-08 y RF-09 muestran el marcador de dato ausente durante una desconexión', () => {
  const props = { value: null, min: null, max: null, time: null, series: [] };
  assert.match(renderToStaticMarkup(React.createElement(ClimateCard, { ...props, metric: 'temperatura' })), />--<span[^>]*>°C<\/span>/);
  assert.match(renderToStaticMarkup(React.createElement(ClimateCard, { ...props, metric: 'humedad' })), />--<span[^>]*>%<\/span>/);
});

test('Una consulta tardía no reemplaza una lectura más reciente del flujo en vivo', () => {
  const recent = {fecha_hora_utc: '2026-01-01T10:10:01Z'};
  const old = {fecha_hora_utc: '2026-01-01T10:10:00Z'};
  assert.equal(newerReading(recent, old), recent);
  assert.equal(newerReading(old, recent), recent);
});
