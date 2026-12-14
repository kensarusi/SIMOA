import { useEffect, useRef, useState } from 'react';
import {
  fetchHistoricalTrends, fetchLocationHumidity, fetchLocationTemperature,
  type LocationHumiditySnapshotDTO, type LocationTemperatureSnapshotDTO, type TrendPointDTO,
} from '../../services/sensorService';

type Temp = LocationTemperatureSnapshotDTO;
type Hum = LocationHumiditySnapshotDTO;

export function newerReading<T extends { fecha_hora_utc: string | null }>(previous: T | null, incoming: T) {
  if (previous?.fecha_hora_utc && incoming.fecha_hora_utc &&
      Date.parse(previous.fecha_hora_utc) > Date.parse(incoming.fecha_hora_utc)) return previous;
  return incoming;
}

// El panel se monta con una clave distinta por zona para no mezclar lecturas.
export function useZoneReadings(zoneId: string, revision: string) {
  const [temp, setTemp] = useState<Temp | null>(null);
  const [hum, setHum] = useState<Hum | null>(null);
  const [series, setSeries] = useState<TrendPointDTO[]>([]);
  const [now, setNow] = useState(Date.now);
  const refreshRef = useRef<(() => void) | null>(null);
  const lastRevision = useRef(revision);

  useEffect(() => {
    let active = true;
    let busy = false;
    let refreshPending = false;
    let lastTemp = 0;
    let lastHum = 0;
    let stream: EventSource | null = null;
    let reconcileAfterSnapshot = false;
    // The server subscribes to the sensors selected in its initial snapshot.
    // Reopen only if a later reconciliation selects a different set of sensors.
    let subscribedSensors: string | null = null;
    const sensorKey = (temperature: Temp, humidity: Hum) => JSON.stringify(
      [...new Set([temperature.sensor_id, humidity.sensor_id].filter((id): id is string => !!id))].sort(),
    );
    function receiveTemp(data: Temp | null) {
      if (!active || data?.ubicacion_id !== zoneId || !('temperatura_actual' in data)) return;
      setTemp(prev => newerReading(prev, data));
    }
    function receiveHum(data: Hum | null) {
      if (!active || data?.ubicacion_id !== zoneId || !('humedad_actual' in data)) return;
      setHum(prev => newerReading(prev, data));
    }

    function onReading(event: MessageEvent) {
      try {
        const data = JSON.parse(event.data);
        const t = event.type === 'snapshot' ? data : event.type === 'temperatura' ? data : null;
        const h = event.type === 'snapshot' ? data.humedad_snapshot : event.type === 'humedad' ? data : null;
        if (event.type === 'snapshot' && t?.ubicacion_id === zoneId && h?.ubicacion_id === zoneId) {
          subscribedSensors = sensorKey(t, h);
        }
        if (t?.ubicacion_id === zoneId) { receiveTemp(t); lastTemp = Date.now(); }
        if (h?.ubicacion_id === zoneId) { receiveHum(h); lastHum = Date.now(); }
        // A revision can arrive while the first stream snapshot is still in flight.
        // Check again after that snapshot so its fixed subscription cannot go stale.
        if (event.type === 'snapshot' && reconcileAfterSnapshot) {
          reconcileAfterSnapshot = false;
          void refresh(true);
        }
      } catch { /* El sondeo recupera las lecturas que faltan. */ }
    }
    function openStream() {
      stream?.close();
      subscribedSensors = null;
      if (typeof EventSource === 'undefined') return;
      stream = new EventSource(
        '/api/mediciones/stream/temperatura?ubicacion_id=' + encodeURIComponent(zoneId), { withCredentials: true });
      stream.addEventListener('snapshot', onReading);
      stream.addEventListener('temperatura', onReading);
      stream.addEventListener('humedad', onReading);
    }
    openStream();

    async function refresh(force = false) {
      setNow(Date.now());
      if (busy) { if (force) refreshPending = true; return; }
      busy = true;
      // Si solo llega una de las dos variables, actualiza la otra por HTTP.
      const [temperature, humidity] = await Promise.allSettled([
        force || Date.now() - lastTemp > 15000 ? fetchLocationTemperature(zoneId) : Promise.resolve(null),
        force || Date.now() - lastHum > 15000 ? fetchLocationHumidity(zoneId) : Promise.resolve(null),
      ]);
      if (!active) return;
      if (refreshPending) {
        refreshPending = false;
        busy = false;
        void refresh(true);
        return;
      }
      if (temperature.status === 'fulfilled') receiveTemp(temperature.value);
      if (humidity.status === 'fulfilled') receiveHum(humidity.value);
      if (force && temperature.status === 'fulfilled' && humidity.status === 'fulfilled' &&
          temperature.value?.ubicacion_id === zoneId && humidity.value?.ubicacion_id === zoneId) {
        if (subscribedSensors === null && stream) reconcileAfterSnapshot = true;
        else if (subscribedSensors !== null && sensorKey(temperature.value, humidity.value) !== subscribedSensors) {
          openStream();
        }
      }
      busy = false;
    }
    refreshRef.current = () => { void refresh(true); };
    void refresh();
    const timer = window.setInterval(refresh, 5000);
    return () => { active = false; refreshRef.current = null; stream?.close(); window.clearInterval(timer); };
  }, [zoneId]);

  useEffect(() => {
    if (lastRevision.current === revision) return;
    lastRevision.current = revision;
    refreshRef.current?.();
  }, [revision]);

  useEffect(() => {
    const controller = new AbortController();
    async function trend() {
      try {
        const result = await fetchHistoricalTrends({
          ubicacion_id: zoneId, fecha_inicio: new Date(Date.now() - 3600000).toISOString(), max_points: 100,
        }, controller.signal);
        if (!controller.signal.aborted) setSeries(result.series ?? []);
      } catch {
        if (!controller.signal.aborted) setSeries([]);
      }
    }
    void trend();
    const timer = window.setInterval(trend, 60000);
    return () => { controller.abort(); window.clearInterval(timer); };
  }, [zoneId]);

  function fresh(snapshot: Temp | Hum | null) {
    return !!snapshot?.datos_recientes && !!snapshot.fecha_hora_utc &&
      Math.abs(now - Date.parse(snapshot.fecha_hora_utc)) <= 30000;
  }
  return { temp, hum, series, tempFresh: fresh(temp), humFresh: fresh(hum) };
}
