import type { Alerta } from '../types/iot';
import type { LocationTemperatureSnapshotDTO, LocationHumiditySnapshotDTO } from './sensorService';

const format = new Intl.NumberFormat('es-CO', { maximumFractionDigits: 2 });
const verify = 'Compara las siguientes lecturas del mismo sensor con el rango configurado. Si el desvío persiste, avisa al responsable y registra lo que revisaste.';

export function alertGuidance(alert: Alerta) {
  const { variable_alterada: variable, valor_registrado: value, valor_limite: limit } = alert;
  if (variable === 'conexion' || alert.tipo === 'DISPOSITIVO_OFFLINE') {
    return {
      action: 'Comprueba la alimentación del equipo, la cobertura de red y la hora del último mensaje.',
      check: 'Confirma que el dispositivo vuelva a enviar lecturas recientes antes de evaluar el clima.',
    };
  }
  if (alert.tipo === 'ANOMALIA_IA') {
    return {
      action: 'Compara la lectura con el historial y con otro sensor cercano. Revisa si hubo riego o cambios de ventilación a esa hora.',
      check: 'Comprueba si el cambio se repite. Una anomalía aislada no confirma un problema del cultivo.',
    };
  }
  if (alert.tipo !== 'LIMITE_SUPERADO' || (variable !== 'temperatura' && variable !== 'humedad') ||
      value == null || limit == null || !Number.isFinite(value) || !Number.isFinite(limit) ||
      (variable === 'humedad' && (value < 0 || value > 100 || limit < 0 || limit > 100))) {
    return {
      action: 'Verifica el sensor y contrasta la medición con otro instrumento antes de ajustar el ambiente.',
      check: 'Confirma que haya datos recientes y un rango configurado para la zona.',
    };
  }
  const high = value > limit || (value === limit && alert.condicion === 'SOBRE_MAXIMO');
  const low = value < limit || (value === limit && alert.condicion === 'BAJO_MINIMO');
  if ((!high && !low) || (high && alert.condicion === 'BAJO_MINIMO') || (low && alert.condicion === 'SOBRE_MAXIMO')) {
    return { action: 'Revisa el umbral y la lectura original antes de cambiar el ambiente.', check: verify };
  }
  const temperature = variable === 'temperatura';
  const unit = temperature ? '°C' : '%';
  const difference = Math.abs(value - limit);
  const delta = temperature ? '°C' : difference === 1 ? 'punto porcentual' : 'puntos porcentuales';
  const comparison = difference === 0 ? 'Se alcanzó el límite' :
    `${format.format(difference)} ${delta} ${high ? 'por encima del' : 'por debajo del'} límite`;
  const summary = `${temperature ? 'Temperatura' : 'Humedad'} ${high ? 'alta' : 'baja'} · ${format.format(value)} ${unit}`;
  const action = temperature
    ? high
      ? 'Revisa si las entradas de aire están bloqueadas y si la malla de sombra cubre la zona. Comprueba que el sensor esté protegido del sol directo.'
      : 'Busca corrientes de aire y revisa el cierre de puertas y cortinas. Comprueba la calefacción si la zona dispone de ella.'
    : high
      ? 'Busca condensación y fugas de riego. Revisa la circulación de aire y el horario de nebulización.'
      : 'Comprueba la humedad del sustrato y el funcionamiento del riego o la nebulización antes de aumentar el aporte de agua.';
  return { summary, comparison: `${comparison} de ${format.format(limit)} ${unit}.`, action, check: verify };
}

type Reading = Pick<LocationTemperatureSnapshotDTO, 'sensor_id' | 'ubicacion_id' | 'fecha_hora_utc' | 'datos_recientes'>;
type Temperature = Reading & Pick<LocationTemperatureSnapshotDTO, 'temperatura_actual' | 'estado_termico'>;
type Humidity = Reading & Pick<LocationHumiditySnapshotDTO, 'humedad_actual' | 'estado_humedad'>;

export function hasReturnedToRange(alert: Alerta | null | undefined, temp?: Temperature | null, hum?: Humidity | null) {
  if (!alert || alert.tipo !== 'LIMITE_SUPERADO' || !alert.sensor_id || !alert.ubicacion_id) return false;
  const reading = alert.variable_alterada === 'temperatura' ? temp : alert.variable_alterada === 'humedad' ? hum : null;
  if (!reading?.datos_recientes || reading.sensor_id !== alert.sensor_id || reading.ubicacion_id !== alert.ubicacion_id ||
      !reading.fecha_hora_utc || !(Date.parse(reading.fecha_hora_utc) > Date.parse(alert.fecha_hora))) return false;
  return 'estado_termico' in reading
    ? reading.estado_termico === 'NOMINAL' && Number.isFinite(reading.temperatura_actual)
    : reading.estado_humedad === 'NOMINAL' && Number.isFinite(reading.humedad_actual);
}
