export interface HardwareMetadataDTO {
  modelo: string;
  categoria: 'SENSOR' | 'DISPOSITIVO';
  fabricante: string;
  descripcion_tecnica: string;
  magnitudes: string[];
  unidades: Record<string, string>;
  rango_min: Record<string, number>;
  rango_max: Record<string, number>;
  precision_detalle: string;
  resolucion_detalle: string;
  frecuencia_muestreo: string;
  protocolo_comunicacion: string;
  interfaz_conexion: string;
  voltaje_operacion: string;
  tiempo_respuesta: string;
  info_calibracion: string;
  ficha_tecnica_url: string;
}

export interface SimulatorScenarioDTO {
  id: string;
  label: string;
  description: string;
}

export interface SimulatorDeviceDTO {
  id_dispositivo: string;
  codigo: string;
  nombre: string;
  ubicacion_id: string;
  ubicacion: string;
  estado: string;
  rssi_dbm: number | null;
  ultimo_ping: string | null;
  es_virtual: number | boolean;
}

export interface SimulatorSensorDTO {
  id_sensor: string;
  dispositivo_id: string;
  identificador: string;
  nombre?: string | null;
  modelo: string;
  estado: string;
  es_virtual: number | boolean;
}

export interface SimulatorStatusDTO {
  status: 'RUNNING' | 'PAUSED' | 'STOPPED';
  scope?: 'ALL' | 'ZONE' | 'DEVICE' | 'SENSOR';
  ubicacion_id: string;
  dispositivo_id: string;
  dispositivo_codigo: string;
  sensor_id: string;
  sensor_modelo: string;
  intervalo_segundos: number;
  escenario: string;
  semilla: number;
  step_counter: number;
  last_transmitted: Record<string, any> | null;
  last_transmission_utc: string | null;
  transmitting_sensor_ids?: string[];
  nodered_synced: boolean;
  nodered_error: string | null;
  scenarios: SimulatorScenarioDTO[];
  devices: SimulatorDeviceDTO[];
  sensors: SimulatorSensorDTO[];
}

function readCsrfCookie(): string {
  if (typeof document === 'undefined') return '';
  const match = document.cookie.match(/(?:^|;\s*)simoa_csrf=([^;]+)/);
  return match ? decodeURIComponent(match[1]) : '';
}

export async function fetchHardwareMetadata(): Promise<HardwareMetadataDTO[]> {
  const res = await fetch('/api/simulador/metadatos', { credentials: 'include' });
  if (!res.ok) throw new Error('No se pudieron cargar los metadatos técnicos de hardware.');
  const data = await res.json();
  return Array.isArray(data?.items) ? data.items : [];
}

export async function fetchSimulatorStatus(): Promise<SimulatorStatusDTO> {
  const res = await fetch('/api/simulador/estado', { credentials: 'include' });
  if (!res.ok) throw new Error('No se pudo consultar el estado del simulador IoT.');
  return res.json();
}

export async function controlSimulator(payload: {
  action: 'start' | 'pause' | 'stop' | 'reset' | 'configure';
  scope?: 'ALL' | 'ZONE' | 'DEVICE' | 'SENSOR';
  ubicacion_id?: string;
  dispositivo_id?: string;
  sensor_id?: string;
  intervalo_segundos?: number;
  escenario?: string;
  semilla?: number;
}): Promise<SimulatorStatusDTO> {
  const csrf = readCsrfCookie();
  const res = await fetch('/api/simulador/control', {
    method: 'POST',
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...(csrf ? { 'X-CSRF-Token': csrf } : {}),
    },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err?.detail || 'No fue posible actualizar el simulador.');
  }
  return res.json();
}
