export interface MqttStatusDTO {
  enabled: boolean;
  running: boolean;
  connected: boolean;
  subscribed: boolean;
  broker: string;
  topics: string[];
  queue_size: number;
  dlq_queue_size: number;
  received_count: number;
  accepted_count: number;
  rejected_count: number;
  routed_count: number;
  reconnect_count: number;
  latencia_p95_ms: number;
  last_error?: string | null;
  last_connected_at?: string | null;
  last_message_at?: string | null;
}

export interface MqttRoutedEventDTO {
  event_id: string;
  topic: string;
  codigo: string;
  dispositivo_id: string;
  ubicacion_id?: string | null;
  sensor_id: string;
  sensor_modelo: string;
  configuracion_id?: string | null;
  captured_at: string;
  simulado?: boolean;
  origen?: string | null;
  received_at?: string;
  processing_ms?: number;
  magnitudes?: Record<string, number>;
  unidades?: Record<string, string>;
}

export interface MqttRejectedMessageDTO {
  id_rechazo: number;
  topico: string;
  codigo_dispositivo?: string | null;
  motivo: string;
  detalle: string;
  payload_resumido: string;
  fecha_hora: string;
}

function getCsrfToken(): string {
  if (typeof document === 'undefined') return '';
  const match = document.cookie.split('; ').find((row) => row.startsWith('simoa_csrf='));
  return match ? decodeURIComponent(match.split('=')[1] || '') : '';
}

async function mqttFetch(url: string, init?: RequestInit): Promise<Response> {
  const method = (init?.method || 'GET').toUpperCase();
  const headers: Record<string, string> = {
    ...(init?.headers as Record<string, string> | undefined),
  };
  if (method !== 'GET' && method !== 'HEAD') {
    const csrf = getCsrfToken();
    if (csrf) headers['X-CSRF-Token'] = csrf;
  }
  return fetch(url, {
    ...init,
    credentials: 'include',
    headers,
  });
}

export function normalizeMqttStatus(raw: any): MqttStatusDTO {
  const data = raw && typeof raw === 'object' ? raw : {};
  const metrics = data.metrics && typeof data.metrics === 'object' ? data.metrics : {};

  const topics: string[] = Array.isArray(data.topics)
    ? data.topics.filter((t: unknown): t is string => typeof t === 'string' && t.length > 0)
    : typeof data.topic_filter === 'string' && data.topic_filter.trim()
      ? [data.topic_filter.trim(), 'simoa/dispositivos/+/heartbeat']
      : [];

  const broker =
    typeof data.broker === 'string' && data.broker.trim()
      ? data.broker.trim()
      : `${data.broker_host || '127.0.0.1'}:${data.broker_port ?? 1883}`;

  return {
    enabled: Boolean(data.enabled ?? true),
    running: Boolean(data.running),
    connected: Boolean(data.connected),
    subscribed: Boolean(data.subscribed),
    broker,
    topics,
    queue_size: Number(data.queue_size ?? 0),
    dlq_queue_size: Number(data.dlq_queue_size ?? data.dlq_pending ?? 0),
    received_count: Number(metrics.received_count ?? data.received_count ?? 0),
    accepted_count: Number(metrics.accepted_count ?? data.accepted_count ?? 0),
    rejected_count: Number(metrics.rejected_count ?? data.rejected_count ?? 0),
    routed_count: Number(metrics.routed_count ?? data.routed_count ?? 0),
    reconnect_count: Number(metrics.reconnect_count ?? data.reconnect_count ?? 0),
    latencia_p95_ms: Number(metrics.p95_processing_ms ?? data.latencia_p95_ms ?? 0),
    last_error: metrics.last_error ?? data.last_error ?? null,
    last_connected_at: metrics.last_connected_at ?? data.last_connected_at ?? null,
    last_message_at: metrics.last_message_at ?? data.last_message_at ?? null,
  };
}

export async function fetchMqttStatus(): Promise<MqttStatusDTO> {
  const res = await mqttFetch('/api/mqtt/status');
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(body?.detail || 'No se pudo consultar el estado del servicio MQTT.');
  }
  return normalizeMqttStatus(body);
}

export async function fetchMqttRouted(): Promise<{ items: MqttRoutedEventDTO[]; total: number }> {
  const res = await mqttFetch('/api/mqtt/enrutados');
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(body?.detail || 'No se pudieron consultar los mensajes MQTT recientes.');
  }
  const items = Array.isArray(body?.items) ? body.items : [];
  return { items, total: Number(body?.total ?? items.length) };
}

export async function fetchMqttRejected(params?: {
  motivo?: string;
  limit?: number;
}): Promise<{ items: MqttRejectedMessageDTO[]; total: number }> {
  const qs = new URLSearchParams();
  if (params?.motivo) qs.set('motivo', params.motivo);
  if (params?.limit) qs.set('limit', String(params.limit));
  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  const res = await mqttFetch(`/api/mqtt/rechazos${suffix}`);
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(body?.detail || 'No se pudo consultar la cola de mensajes rechazados (DLQ).');
  }
  const items = Array.isArray(body?.items) ? body.items : [];
  return { items, total: Number(body?.total ?? items.length) };
}

export async function invalidateMqttCache(): Promise<{ message: string }> {
  const res = await mqttFetch('/api/mqtt/cache/invalidate', { method: 'POST' });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(body?.detail || 'No se pudo invalidar la caché de metadatos MQTT.');
  }
  return { message: body?.message || 'Caché MQTT actualizada.' };
}
