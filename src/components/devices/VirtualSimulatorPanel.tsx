import { CustomSelect } from '../common/CustomSelect';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Play,
  Pause,
  Square,
  RotateCcw,
  Cpu,
  Thermometer,
  Droplets,
  Radio,
  ExternalLink,
  RefreshCw,
  ShieldAlert,
  CheckCircle2,
  Sliders,
} from 'lucide-react';
import { Ubicacion, UserRole } from '../../types/iot';
import {
  controlSimulator,
  fetchHardwareMetadata,
  fetchSimulatorStatus,
  HardwareMetadataDTO,
  SimulatorStatusDTO,
} from '../../services/simulatorService';
import { formatToBogotaDateTime } from '../../utils/dateFormatter';

interface VirtualSimulatorPanelProps {
  userRole: UserRole;
  locations: Ubicacion[];
  onNotify?: (msg: string, type?: 'success' | 'alert') => void;
}

export const VirtualSimulatorPanel: React.FC<VirtualSimulatorPanelProps> = ({
  userRole,
  locations,
  onNotify,
}) => {
  const canControl = userRole === 'admin';
  const [simStatus, setSimStatus] = useState<SimulatorStatusDTO | null>(null);
  const [metadata, setMetadata] = useState<HardwareMetadataDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const [scope, setScope] = useState<'ALL' | 'ZONE' | 'DEVICE' | 'SENSOR'>('ALL');
  const [selectedZone, setSelectedZone] = useState('');
  const [selectedDevice, setSelectedDevice] = useState('');
  const [selectedSensor, setSelectedSensor] = useState('');
  const [intervalSec, setIntervalSec] = useState(5);
  const [scenario, setScenario] = useState('NORMAL');
  const [seed, setSeed] = useState(2026);

  const loadAll = useCallback(async (syncForm = true) => {
    try {
      const [st, meta] = await Promise.all([
        fetchSimulatorStatus(),
        fetchHardwareMetadata(),
      ]);
      setSimStatus(st);
      setMetadata(meta);
      if (syncForm) {
        setScope(st.scope || 'ALL');
        setSelectedZone(st.ubicacion_id || locations[0]?.id_ubicacion || '');
        setSelectedDevice(st.dispositivo_id || '');
        setSelectedSensor(st.sensor_id || '');
        setIntervalSec(st.intervalo_segundos || 5);
        setScenario(st.escenario || 'NORMAL');
        setSeed(st.semilla || 2026);
      }
      setError('');
    } catch (err: any) {
      setError(err?.message || 'Error al cargar el simulador IoT.');
    } finally {
      setLoading(false);
    }
  }, [locations]);

  useEffect(() => {
    void loadAll(true);
    const timer = window.setInterval(() => void loadAll(false), 5000);
    return () => window.clearInterval(timer);
  }, [loadAll]);

  const devicesInZone = useMemo(() => {
    if (!simStatus) return [];
    if (!selectedZone) return simStatus.devices;
    return simStatus.devices.filter((d) => d.ubicacion_id === selectedZone);
  }, [simStatus, selectedZone]);

  const sensorsInDevice = useMemo(() => {
    if (!simStatus) return [];
    if (!selectedDevice) return simStatus.sensors;
    return simStatus.sensors.filter((s) => s.dispositivo_id === selectedDevice);
  }, [simStatus, selectedDevice]);

  const sendControl = async (action: 'start' | 'pause' | 'stop' | 'reset' | 'configure') => {
    if (!canControl) return;
    setBusy(true);
    setError('');
    try {
      const next = await controlSimulator({
        action,
        scope,
        ubicacion_id: selectedZone || undefined,
        dispositivo_id: selectedDevice || undefined,
        sensor_id: selectedSensor || undefined,
        intervalo_segundos: intervalSec,
        escenario: scenario,
        semilla: seed,
      });
      setSimStatus(next);
      const label =
        action === 'start'
          ? 'Simulación IoT iniciada.'
          : action === 'pause'
          ? 'Simulación pausada.'
          : action === 'stop'
          ? 'Simulación detenida.'
          : action === 'reset'
          ? 'Escenario restablecido a condiciones normales.'
          : 'Configuración de simulador aplicada.';
      onNotify?.(label, 'success');
    } catch (err: any) {
      const msg = err?.message || 'No se pudo ejecutar la acción en el simulador.';
      setError(msg);
      onNotify?.(msg, 'alert');
    } finally {
      setBusy(false);
    }
  };

  if (loading && !simStatus) {
    return (
      <div className="bg-white rounded-2xl border border-[#D5DDD0] p-8 text-center text-sm text-slate-500">
        Cargando panel de sensores virtuales y metadatos...
      </div>
    );
  }

  return (
    <div className="space-y-6 font-sans">
      {/* Control del Simulador IoT */}
      <section className="bg-white rounded-2xl border border-[#D5DDD0] shadow-[0_1px_3px_rgba(22,71,52,0.04)] p-5 sm:p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-100 pb-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-2xl bg-emerald-50 border border-emerald-200 text-[#164734] flex items-center justify-center shrink-0">
              <Sliders className="w-5 h-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-base sm:text-lg font-bold text-[#26332D]">
                  Panel de Simulación de Sensores Virtuales (Node-RED + MQTT)
                </h3>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
                    simStatus?.status === 'RUNNING'
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      : simStatus?.status === 'PAUSED'
                      ? 'bg-amber-50 text-amber-700 border-amber-200'
                      : 'bg-slate-100 text-slate-600 border-slate-200'
                  }`}
                >
                  {simStatus?.status === 'RUNNING'
                    ? 'En ejecución'
                    : simStatus?.status === 'PAUSED'
                    ? 'En pausa'
                    : 'Detenido'}
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Genera lecturas virtuales mediante Node-RED y el broker Mosquitto utilizando el mismo contrato que los equipos físicos ESP32.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void loadAll(false)}
              className="simoa-btn-secondary px-3.5 py-2 text-xs cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Actualizar</span>
            </button>

            {canControl ? (
              <>
                <button
                  type="button"
                  disabled={busy || simStatus?.status === 'RUNNING'}
                  onClick={() => void sendControl('start')}
                  className="simoa-btn-primary px-4 py-2 text-xs cursor-pointer disabled:opacity-50"
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>Iniciar</span>
                </button>
                <button
                  type="button"
                  disabled={busy || simStatus?.status !== 'RUNNING'}
                  onClick={() => void sendControl('pause')}
                  className="simoa-btn-secondary px-3.5 py-2 text-xs cursor-pointer disabled:opacity-50"
                >
                  <Pause className="w-3.5 h-3.5" />
                  <span>Pausar</span>
                </button>
                <button
                  type="button"
                  disabled={busy || simStatus?.status === 'STOPPED'}
                  onClick={() => void sendControl('stop')}
                  className="simoa-btn-danger px-3.5 py-2 text-xs cursor-pointer disabled:opacity-50"
                >
                  <Square className="w-3.5 h-3.5" />
                  <span>Detener</span>
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    setScenario('NORMAL');
                    void sendControl('reset');
                  }}
                  className="simoa-btn-secondary px-3.5 py-2 text-xs cursor-pointer disabled:opacity-50"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Restablecer normal</span>
                </button>
              </>
            ) : (
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-slate-100 text-slate-600 text-xs font-semibold">
                <ShieldAlert className="w-3.5 h-3.5" />
                Solo lectura (control exclusivo de Administrador)
              </span>
            )}
          </div>
        </div>

        {error && (
          <div role="alert" className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">
            {error}
          </div>
        )}

        {/* Configuración de Alcance, Zona, Dispositivo, Sensor, Escenario, Intervalo y Semilla */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
          <div>
            <label htmlFor="sim-scope" className="block font-semibold text-slate-700 mb-1">
              Alcance de simulación
            </label>
            <CustomSelect
              id="sim-scope"
              disabled={!canControl}
              value={scope}
              onChange={(e) => setScope(e.target.value as 'ALL' | 'ZONE' | 'DEVICE' | 'SENSOR')}
              className="apple-pill-select w-full px-3 py-2"
            >
              <option value="ALL">Todos los equipos (simultáneo)</option>
              <option value="ZONE">Por zona seleccionada</option>
              <option value="DEVICE">Por dispositivo específico</option>
              <option value="SENSOR">Por sensor individual</option>
            </CustomSelect>
          </div>
          <div>
            <label htmlFor="sim-zone" className="block font-semibold text-slate-700 mb-1">
              Zona del invernadero
            </label>
            <CustomSelect
              id="sim-zone"
              disabled={!canControl}
              value={selectedZone}
              onChange={(e) => {
                setSelectedZone(e.target.value);
                setSelectedDevice('');
                setSelectedSensor('');
              }}
              className="apple-pill-select w-full px-3 py-2"
            >
              {locations.map((loc) => (
                <option key={loc.id_ubicacion} value={loc.id_ubicacion}>
                  {loc.nombre} ({loc.codigo_area})
                </option>
              ))}
            </CustomSelect>
          </div>

          <div>
            <label htmlFor="sim-dev" className="block font-semibold text-slate-700 mb-1">
              Dispositivo ESP32
            </label>
            <CustomSelect
              id="sim-dev"
              disabled={!canControl}
              value={selectedDevice}
              onChange={(e) => {
                setSelectedDevice(e.target.value);
                setSelectedSensor('');
              }}
              className="apple-pill-select w-full px-3 py-2"
            >
              <option value="">Automático en zona</option>
              {devicesInZone.map((d) => (
                <option key={d.id_dispositivo} value={d.id_dispositivo}>
                  {d.nombre} ({d.codigo}) · {d.es_virtual ? 'Virtual' : 'Físico'}
                </option>
              ))}
            </CustomSelect>
          </div>

          <div>
            <label htmlFor="sim-sen" className="block font-semibold text-slate-700 mb-1">
              Sensor asociado
            </label>
            <CustomSelect
              id="sim-sen"
              disabled={!canControl}
              value={selectedSensor}
              onChange={(e) => setSelectedSensor(e.target.value)}
              className="apple-pill-select w-full px-3 py-2"
            >
              <option value="">Automático del dispositivo</option>
              {sensorsInDevice.map((s) => (
                <option key={s.id_sensor} value={s.id_sensor}>
                  {s.nombre || s.identificador} ({s.identificador} · {s.modelo}) · {s.es_virtual ? 'Virtual' : 'Físico'}
                </option>
              ))}
            </CustomSelect>
          </div>

          <div>
            <label htmlFor="sim-scenario" className="block font-semibold text-slate-700 mb-1">
              Escenario ambiental
            </label>
            <CustomSelect
              id="sim-scenario"
              disabled={!canControl}
              value={scenario}
              onChange={(e) => setScenario(e.target.value)}
              className="apple-pill-select w-full px-3 py-2"
            >
              {(simStatus?.scenarios || []).map((sc) => (
                <option key={sc.id} value={sc.id}>
                  {sc.label}
                </option>
              ))}
            </CustomSelect>
          </div>

          <div>
            <label htmlFor="sim-interval" className="block font-semibold text-slate-700 mb-1">
              Intervalo de envío (segundos)
            </label>
            <input
              id="sim-interval"
              type="number"
              min={2}
              max={300}
              disabled={!canControl}
              value={intervalSec}
              onChange={(e) => setIntervalSec(Number(e.target.value) || 5)}
              className="apple-pill-input w-full px-3 py-2"
            />
          </div>

          <div>
            <label htmlFor="sim-seed" className="block font-semibold text-slate-700 mb-1">
              Semilla reproducible
            </label>
            <div className="flex items-center gap-2">
              <input
                id="sim-seed"
                type="number"
                disabled={!canControl}
                value={seed}
                onChange={(e) => setSeed(Number(e.target.value) || 2026)}
                className="apple-pill-input w-full px-3 py-2"
              />
              {canControl && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void sendControl('configure')}
                  className="simoa-btn-secondary px-3.5 py-2 text-xs shrink-0 cursor-pointer"
                >
                  Aplicar
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Última medición transmitida y enlace Node-RED */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-2">
          <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4 space-y-2 text-xs">
            <div className="flex items-center justify-between">
              <span className="font-bold text-slate-800 flex items-center gap-1.5">
                <Radio className="w-4 h-4 text-[#164734]" />
                Estado de Node-RED y Broker MQTT
              </span>
              <span
                className={`inline-flex items-center gap-1 font-semibold ${
                  simStatus?.nodered_synced ? 'text-emerald-700' : 'text-slate-500'
                }`}
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                {simStatus?.nodered_synced ? 'Sincronizado (127.0.0.1:1880)' : 'En espera de sincronización'}
              </span>
            </div>
            <p className="text-slate-600">
              Dispositivo activo: <strong>{simStatus?.dispositivo_codigo || '—'}</strong> · Modelo:{' '}
              <strong>{simStatus?.sensor_modelo || '—'}</strong> · Escenario:{' '}
              <strong>{simStatus?.escenario || 'NORMAL'}</strong>
            </p>
          </div>

          <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4 space-y-2 text-xs">
            <div className="flex items-center justify-between">
              <span className="font-bold text-slate-800">Última lectura virtual transmitida</span>
              <span className="text-slate-500 tabular-nums">
                {simStatus?.last_transmission_utc
                  ? formatToBogotaDateTime(simStatus.last_transmission_utc)
                  : 'Sin transmisiones aún'}
              </span>
            </div>
            {simStatus?.last_transmitted ? (
              <div className="flex flex-wrap items-center gap-3 font-semibold tabular-nums">
                <span className="inline-flex items-center gap-1 text-[#CB8054]">
                  <Thermometer className="w-3.5 h-3.5" />
                  {simStatus.last_transmitted.temperatura ?? '—'} °C
                </span>
                <span className="inline-flex items-center gap-1 text-[#43869A]">
                  <Droplets className="w-3.5 h-3.5" />
                  {simStatus.last_transmitted.humedad ?? '—'} %
                </span>
                <span className="text-slate-600">
                  Señal: {simStatus.last_transmitted.rssi ?? '—'} dBm
                </span>
                <span className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200 text-[10px]">
                  Simulado
                </span>
              </div>
            ) : (
              <p className="text-slate-500">Presiona «Iniciar» para comenzar la transmisión vía Node-RED y Mosquitto.</p>
            )}
          </div>
        </div>

        {/* Estado individual de los sensores virtuales */}
        <div className="pt-2 space-y-2.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-bold text-slate-800">Estado de transmisión por sensor</span>
            <span className="text-slate-500">
              {simStatus?.status === 'RUNNING'
                ? `${(simStatus.transmitting_sensor_ids || []).length} transmitiendo en vivo`
                : 'Todos detenidos'}
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            {(simStatus?.sensors || []).map((sen) => {
              const isTransmitting =
                simStatus?.status === 'RUNNING' &&
                (simStatus.transmitting_sensor_ids || []).includes(sen.id_sensor);
              return (
                <div
                  key={sen.id_sensor}
                  className={`rounded-xl border px-3 py-2 text-[11px] flex items-center justify-between gap-2 ${
                    isTransmitting
                      ? 'bg-emerald-50/70 border-emerald-200 text-emerald-900'
                      : 'bg-slate-50 border-slate-200 text-slate-600'
                  }`}
                >
                  <div className="min-w-0">
                    <p className="font-bold truncate">{sen.nombre || sen.identificador}</p>
                    <p className="text-[10px] opacity-80">{sen.identificador} · {sen.modelo} · {sen.estado}</p>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
                      isTransmitting
                        ? 'bg-emerald-600 text-white'
                        : 'bg-slate-200 text-slate-600'
                    }`}
                  >
                    {isTransmitting ? 'Transmitiendo' : 'Detenido'}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Metadatos Técnicos Oficiales de Sensores y ESP32 */}
      <section className="bg-white rounded-2xl border border-[#D5DDD0] shadow-[0_1px_3px_rgba(22,71,52,0.04)] p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3.5">
          <div>
            <h3 className="text-base sm:text-lg font-bold text-[#26332D]">
              Especificaciones Técnicas Oficiales (Sensores y ESP32)
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Capacidades físicas oficiales de fabricante (independientes de los umbrales configurados por zona de cultivo).
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {metadata.map((item) => (
            <article
              key={item.modelo}
              className="rounded-2xl border border-slate-200/90 bg-slate-50/70 p-4 sm:p-5 space-y-3 flex flex-col justify-between"
            >
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-xl bg-[#164734] text-white flex items-center justify-center shrink-0">
                      <Cpu className="w-4 h-4" />
                    </div>
                    <div>
                      <h4 className="text-sm font-bold text-[#26332D]">{item.modelo}</h4>
                      <p className="text-[11px] font-medium text-slate-500">{item.fabricante}</p>
                    </div>
                  </div>
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-white border border-slate-200 text-slate-700">
                    {item.categoria === 'SENSOR' ? 'Sensor ambiental' : 'Microcontrolador'}
                  </span>
                </div>

                <p className="text-xs text-slate-600 leading-relaxed">{item.descripcion_tecnica}</p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1 text-[11px] text-slate-600">
                  <div>
                    <span className="font-bold text-slate-800 block">Precisión</span>
                    <span>{item.precision_detalle}</span>
                  </div>
                  <div>
                    <span className="font-bold text-slate-800 block">Resolución</span>
                    <span>{item.resolucion_detalle}</span>
                  </div>
                  <div>
                    <span className="font-bold text-slate-800 block">Protocolo / Interfaz</span>
                    <span>{item.protocolo_comunicacion}</span>
                  </div>
                  <div>
                    <span className="font-bold text-slate-800 block">Voltaje / Muestreo</span>
                    <span>{item.voltaje_operacion} · {item.frecuencia_muestreo}</span>
                  </div>
                </div>
              </div>

              <div className="pt-2.5 border-t border-slate-200/70 flex items-center justify-between gap-2 text-[11px]">
                <span className="text-slate-500 truncate" title={item.info_calibracion}>
                  Respuesta: <strong className="text-slate-700">{item.tiempo_respuesta}</strong>
                </span>
                <a
                  href={item.ficha_tecnica_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-semibold text-[#164734] hover:underline shrink-0"
                >
                  <span>Ficha oficial</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
};
