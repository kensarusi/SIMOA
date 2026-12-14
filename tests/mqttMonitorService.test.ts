import assert from 'node:assert/strict';
import { test } from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MqttMonitorPanel } from '../src/components/devices/MqttMonitorPanel';
import {
  fetchMqttRejected,
  fetchMqttRouted,
  fetchMqttStatus,
  normalizeMqttStatus,
} from '../src/services/mqttService';

test('normalizeMqttStatus mapea respuesta real del backend (topic_filter + metrics) sin topics undefined', () => {
  const realBackendPayload = {
    enabled: true,
    running: true,
    connected: true,
    subscribed: true,
    topic_filter: 'simoa/dispositivos/+/telemetria',
    broker_host: '127.0.0.1',
    broker_port: 1883,
    queue_size: 0,
    dlq_pending: 2,
    metrics: {
      received_count: 15,
      accepted_count: 13,
      rejected_count: 2,
      routed_count: 13,
      reconnect_count: 0,
      p95_processing_ms: 4.52,
    },
  };

  const normalized = normalizeMqttStatus(realBackendPayload);
  assert.equal(normalized.broker, '127.0.0.1:1883');
  assert.deepEqual(normalized.topics, [
    'simoa/dispositivos/+/telemetria',
    'simoa/dispositivos/+/heartbeat',
  ]);
  assert.equal(normalized.topics.length, 2);
  assert.equal(normalized.received_count, 15);
  assert.equal(normalized.routed_count, 13);
  assert.equal(normalized.rejected_count, 2);
  assert.equal(normalized.latencia_p95_ms, 4.52);
});

test('normalizeMqttStatus tolera respuestas vacías, null o undefined sin lanzar TypeError', () => {
  for (const input of [undefined, null, {}, { topics: null, metrics: null }]) {
    const normalized = normalizeMqttStatus(input);
    assert.ok(Array.isArray(normalized.topics));
    assert.equal(normalized.topics.length, 0);
    assert.equal(normalized.latencia_p95_ms, 0);
    assert.equal(normalized.received_count, 0);
  }
});

test('MqttMonitorPanel renderiza sin errores para los 2 perfiles antes de la carga asíncrona', () => {
  for (const role of ['admin', 'cliente'] as const) {
    const html = renderToStaticMarkup(React.createElement(MqttMonitorPanel, { userRole: role }));
    assert.ok(html.includes('Monitor de Comunicación y Registros Rechazados'));
  }
});

test('fetchMqttStatus, fetchMqttRouted y fetchMqttRejected manejan respuestas reales y vacías', async () => {
  const originalFetch = globalThis.fetch;
  try {
    globalThis.fetch = (async (url: string | URL | Request) => {
      const target = String(url);
      if (target.includes('/api/mqtt/status')) {
        return new Response(
          JSON.stringify({
            running: true,
            connected: true,
            subscribed: true,
            topic_filter: 'simoa/dispositivos/+/telemetria',
            broker_host: '127.0.0.1',
            broker_port: 1883,
            metrics: { p95_processing_ms: 1.25 },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      return new Response(JSON.stringify({}), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }) as typeof fetch;

    const status = await fetchMqttStatus();
    assert.equal(status.topics.length, 2);
    assert.equal(status.latencia_p95_ms, 1.25);

    const routed = await fetchMqttRouted();
    assert.deepEqual(routed.items, []);

    const rejected = await fetchMqttRejected();
    assert.deepEqual(rejected.items, []);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
