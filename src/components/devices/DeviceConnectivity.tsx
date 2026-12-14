import { ResponsiveFilters } from '../common/ResponsiveFilters';
import React, { useState, useMemo } from 'react';
import {
  AlertTriangle,
  AlertOctagon,
  Clock,
  PowerOff,
  Wifi,
  WifiOff,
  Radio,
  Filter,
} from 'lucide-react';
import {
  DeviceConnectivity,
  DispositivoEstado,
  evaluateRssi,
  formatLastContact,
  formatRelativeTime,
} from '../../services/deviceService';

export const CONNECTIVITY_STATES_CONFIG: Record<
  DispositivoEstado | 'UNKNOWN',
  {
    icon: React.ComponentType<{ className?: string; 'aria-hidden'?: boolean | 'true' | 'false' }>;
    color: string;
    border: string;
    label: string;
    detail: string;
  }
> = {
  ONLINE: {
    icon: Wifi,
    color: 'bg-emerald-50 text-emerald-800 dark:bg-[#4ADE80]/15 dark:text-[#4ADE80]',
    border: 'border-emerald-200 dark:border-[#4ADE80]/35',
    label: 'ONLINE',
    detail: 'Conexión confirmada',
  },
  ADVERTENCIA: {
    icon: AlertTriangle,
    color: 'bg-amber-50 text-amber-800 dark:bg-[#FBBF24]/15 dark:text-[#FBBF24]',
    border: 'border-amber-200 dark:border-[#FBBF24]/35',
    label: 'ADVERTENCIA',
    detail: 'Retraso en la comunicación',
  },
  OFFLINE: {
    icon: WifiOff,
    color: 'bg-red-50 text-red-700 dark:bg-[#F87171]/15 dark:text-[#F87171]',
    border: 'border-red-200 dark:border-[#F87171]/35',
    label: 'OFFLINE',
    detail: 'Comunicación interrumpida',
  },
  ERROR: {
    icon: AlertOctagon,
    color: 'bg-red-100 text-red-800 dark:bg-[#F87171]/20 dark:text-[#F87171]',
    border: 'border-red-300 dark:border-[#F87171]/40',
    label: 'ERROR',
    detail: 'Error reportado',
  },
  PENDIENTE: {
    icon: Clock,
    color: 'bg-slate-100 text-slate-700 dark:bg-[#283A30] dark:text-[#B8C9BE]',
    border: 'border-slate-200 dark:border-[#35483C]',
    label: 'PENDIENTE',
    detail: 'Esperando la primera comunicación válida',
  },
  INACTIVO: {
    icon: PowerOff,
    color: 'bg-slate-100 text-slate-600 dark:bg-[#283A30] dark:text-[#B8C9BE]',
    border: 'border-slate-200 dark:border-[#35483C]',
    label: 'INACTIVO',
    detail: 'Desactivado administrativamente',
  },
  UNKNOWN: {
    icon: Clock,
    color: 'bg-slate-100 text-slate-600 dark:bg-[#283A30] dark:text-[#B8C9BE]',
    border: 'border-slate-200 dark:border-[#35483C]',
    label: 'SIN ESTADO',
    detail: 'Estado sin verificar',
  },
};

/**
 * RN-21: Marcación visual de estado accesible.
 * Obliga a mostrar simultáneamente etiqueta de texto visible E icono identificador,
 * nunca dependiendo únicamente del color.
 */
export function DeviceConnectivityBadge({
  state,
  className = '',
}: {
  state?: DispositivoEstado;
  className?: string;
}) {
  const effectiveState = state ?? 'UNKNOWN';
  const config = CONNECTIVITY_STATES_CONFIG[effectiveState] ?? CONNECTIVITY_STATES_CONFIG.UNKNOWN;
  const { icon: Icon, color, border, label, detail } = config;

  return (
    <span
      role="status"
      aria-label={`Estado de conectividad: ${label} - ${detail}`}
      title={detail}
      tabIndex={0}
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold border ${color} ${border} focus:outline-none focus:ring-2 focus:ring-offset-1 focus:ring-neon-pulse ${className}`}
    >
      <Icon aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
      <span>{label}</span>
    </span>
  );
}

/**
 * RF-19: Visualizador de intensidad de señal WiFi (RSSI).
 * Destaca visualmente señales < -80 dBm como advertencia preventiva.
 * Si es >= -80 dBm, no muestra advertencia.
 * Si es null/indefinido, muestra "Señal no disponible".
 */
export function DeviceRssiBadge({
  rssi,
  isOffline = false,
  className = '',
}: {
  rssi?: number | null;
  isOffline?: boolean;
  className?: string;
}) {
  const evalResult = evaluateRssi(rssi, isOffline);

  if (!evalResult.isAvailable) {
    return (
      <span
        role="status"
        aria-label="Intensidad de señal WiFi: No disponible"
        title="Nivel de señal WiFi no disponible para este dispositivo"
        tabIndex={0}
        className={`inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-[11px] font-mono bg-slate-100 dark:bg-[#283A30] border border-slate-200 dark:border-[#35483C] text-slate-600 dark:text-[#B8C9BE] focus:outline-none focus:ring-1 focus:ring-neon-pulse ${className}`}
      >
        <WifiOff aria-hidden="true" className="h-3 w-3 shrink-0 text-slate-500 dark:text-[#B8C9BE]" />
        <span>Señal no disponible</span>
      </span>
    );
  }

  const IconComponent = evalResult.isWeak ? AlertTriangle : Wifi;

  return (
    <span
      role="status"
      aria-label={`Intensidad de señal WiFi: ${evalResult.text} (${evalResult.qualityLabel})`}
      title={
        evalResult.isWeak
          ? `Advertencia preventiva: Nivel de señal débil (${evalResult.raw} dBm < -80 dBm). Riesgo de latencia o desconexión.`
          : `Calidad de señal: ${evalResult.qualityLabel} (${evalResult.raw} dBm)`
      }
      tabIndex={0}
      className={`inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-[11px] font-mono border ${evalResult.qualityColor} focus:outline-none focus:ring-1 focus:ring-neon-pulse ${className}`}
    >
      <IconComponent aria-hidden="true" className="h-3 w-3 shrink-0" />
      <span>{evalResult.text}</span>
    </span>
  );
}

export function DeviceConnectivityPanel({
  devices,
}: {
  devices: DeviceConnectivity[] | null;
}) {
  const [filterMode, setFilterMode] = useState<
    'ALL' | 'ONLINE' | 'WARNING' | 'OFFLINE' | 'WEAK_SIGNAL'
  >('ALL');

  const stats = useMemo(() => {
    if (!devices) return null;
    let online = 0;
    let offline = 0;
    let warning = 0;
    let errorCnt = 0;
    let weakSignal = 0;
    let totalActivos = 0;

    for (const d of devices) {
      const isInactive = d.estado === 'INACTIVO' || d.activo_administrativamente === false;
      if (!isInactive) {
        totalActivos++;
        if (d.estado === 'ONLINE') online++;
        else if (d.estado === 'ADVERTENCIA') warning++;
        else if (d.estado === 'OFFLINE') offline++;
        else if (d.estado === 'ERROR') errorCnt++;
      }
      if (d.rssi_dbm !== null && d.rssi_dbm !== undefined && d.rssi_dbm < -80) {
        weakSignal++;
      }
    }
    const pct = totalActivos > 0 ? Math.round((online / totalActivos) * 100) : 0;
    return { online, offline, warning, errorCnt, weakSignal, totalActivos, pct };
  }, [devices]);

  const filteredDevices = useMemo(() => {
    if (!devices) return [];
    return devices.filter((d) => {
      if (filterMode === 'ALL') return true;
      if (filterMode === 'ONLINE') return d.estado === 'ONLINE';
      if (filterMode === 'WARNING') return d.estado === 'ADVERTENCIA' || d.estado === 'ERROR';
      if (filterMode === 'OFFLINE') return d.estado === 'OFFLINE';
      if (filterMode === 'WEAK_SIGNAL') {
        return d.rssi_dbm !== null && d.rssi_dbm !== undefined && d.rssi_dbm < -80;
      }
      return true;
    });
  }, [devices, filterMode]);

  return (
    <section
      aria-label="Supervisión de conexión de dispositivos"
      className="h-full rounded-2xl bg-white border border-[#D5DDD0] shadow-[0_1px_3px_rgba(22,71,52,0.04)] p-5 sm:p-6 space-y-4 font-sans"
    >
      {/* Encabezado y Contador Global */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3.5">
        <div>
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-emerald-50 border border-emerald-200 text-[#164734] flex items-center justify-center shrink-0">
              <Radio className="w-4 h-4" aria-hidden="true" />
            </div>
            <h2 className="text-base font-bold text-[#26332D] leading-tight">
              Conexión de dispositivos
            </h2>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Estado en tiempo real de los equipos y su señal inalámbrica.
          </p>
        </div>

        {/* Contador Global Destacado */}
        {stats && (
          <div
            role="status"
            aria-label={`Contador global: ${stats.online} de ${stats.totalActivos} dispositivos conectados`}
            className="flex items-center gap-3 bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2 shrink-0"
          >
            <div>
              <div className="text-[10px] uppercase font-bold tracking-wider text-slate-500">
                Equipos activos
              </div>
              <div className="text-sm font-bold text-[#26332D] flex items-center gap-1 tabular-nums">
                <span className="text-emerald-700">{stats.online}</span>
                <span className="text-slate-400 font-normal">de</span>
                <span>{stats.totalActivos}</span>
                <span className="text-[11px] font-medium text-slate-500">en línea</span>
              </div>
            </div>
            <div className="h-7 w-[1px] bg-slate-200" />
            <div className="text-right">
              <div className="text-[10px] uppercase font-bold tracking-wider text-slate-500">Disponibilidad</div>
              <div className="text-xs font-bold text-emerald-700 tabular-nums">
                {stats.totalActivos === 0 ? 'Sin datos' : `${stats.pct}%`}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Barra de Filtros Rápidos */}
      {stats && (
        <ResponsiveFilters>
          <div
            role="toolbar"
            aria-label="Filtros rápidos de conectividad"
            className="flex flex-wrap items-center gap-1.5 text-xs"
          >
            <span className="text-slate-500 text-[11px] font-semibold mr-1 flex items-center gap-1">
              <Filter className="w-3.5 h-3.5" aria-hidden="true" /> Filtrar:
            </span>
            <button
              type="button"
              onClick={() => setFilterMode('ALL')}
              className={`px-3 py-1 rounded-full font-semibold transition-colors cursor-pointer border ${
                filterMode === 'ALL'
                  ? 'bg-[#164734] dark:bg-[#A8C58F] text-white dark:text-[#141D19] border-[#164734] dark:border-[#A8C58F]'
                  : 'bg-slate-100 dark:bg-[#283A30] text-slate-700 dark:text-[#B8C9BE] border-slate-200 dark:border-[#35483C] hover:bg-slate-200 dark:hover:bg-[#31473B]'
              }`}
            >
              Todos ({devices?.length ?? 0})
            </button>
            <button
              type="button"
              onClick={() => setFilterMode('ONLINE')}
              className={`px-3 py-1 rounded-full font-semibold transition-colors cursor-pointer border ${
                filterMode === 'ONLINE'
                  ? 'bg-emerald-600 dark:bg-[#4ADE80] text-white dark:text-[#141D19] border-emerald-600 dark:border-[#4ADE80]'
                  : 'bg-slate-100 dark:bg-[#283A30] text-slate-700 dark:text-[#B8C9BE] border-slate-200 dark:border-[#35483C] hover:bg-slate-200 dark:hover:bg-[#31473B]'
              }`}
            >
              Conectados ({stats.online})
            </button>
            <button
              type="button"
              onClick={() => setFilterMode('OFFLINE')}
              className={`px-3 py-1 rounded-full font-semibold transition-colors cursor-pointer border ${
                filterMode === 'OFFLINE'
                  ? 'bg-red-600 dark:bg-[#F87171] text-white dark:text-[#141D19] border-red-600 dark:border-[#F87171]'
                  : 'bg-red-50 dark:bg-[#F87171]/15 text-red-700 dark:text-[#F87171] border-red-200 dark:border-[#F87171]/30 hover:bg-red-100 dark:hover:bg-[#F87171]/25'
              }`}
            >
              Desconectados ({stats.offline})
            </button>
            <button
              type="button"
              onClick={() => setFilterMode('WARNING')}
              className={`px-3 py-1 rounded-full font-semibold transition-colors cursor-pointer border ${
                filterMode === 'WARNING'
                  ? 'bg-amber-500 dark:bg-[#FBBF24] text-white dark:text-[#141D19] border-amber-500 dark:border-[#FBBF24]'
                  : 'bg-amber-50 dark:bg-[#FBBF24]/15 text-amber-800 dark:text-[#FBBF24] border-amber-200 dark:border-[#FBBF24]/30 hover:bg-amber-100 dark:hover:bg-[#FBBF24]/25'
              }`}
            >
              Advertencia / Error ({stats.warning + stats.errorCnt})
            </button>
            <button
              type="button"
              onClick={() => setFilterMode('WEAK_SIGNAL')}
              className={`px-3 py-1 rounded-full font-semibold transition-colors cursor-pointer border ${
                filterMode === 'WEAK_SIGNAL'
                  ? 'bg-amber-600 dark:bg-[#FBBF24] text-white dark:text-[#141D19] border-amber-600 dark:border-[#FBBF24]'
                  : 'bg-slate-100 dark:bg-[#283A30] text-slate-700 dark:text-[#B8C9BE] border-slate-200 dark:border-[#35483C] hover:bg-slate-200 dark:hover:bg-[#31473B]'
              }`}
            >
              Señal Débil &lt; -80 dBm ({stats.weakSignal})
            </button>
          </div>
        </ResponsiveFilters>
      )}

      {/* Lista de Nodos */}
      {devices === null ? (
        <p role="status" className="py-6 text-center text-sm text-slate">
          Estado de conectividad no disponible.
        </p>
      ) : devices.length === 0 ? (
        <p className="py-6 text-center text-sm text-slate">Sin dispositivos registrados.</p>
      ) : filteredDevices.length === 0 ? (
        <div className="py-6 text-center text-xs text-slate">
          No hay dispositivos que cumplan el filtro seleccionado ({filterMode}).
        </div>
      ) : (
        <ul className="divide-y divide-slate-200 dark:divide-[#35483C] max-h-[420px] overflow-y-auto pr-1">
          {filteredDevices.map((device) => {
            const isOffline = device.estado === 'OFFLINE';
            return (
              <li
                key={device.id_dispositivo}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 py-3 hover:bg-slate-50 dark:hover:bg-[#283A30] rounded-lg px-2 transition-colors"
              >
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <p className="font-semibold text-[#26332D] dark:text-[#F1F5EF] text-sm">{device.nombre}</p>
                    <span className="text-[11px] font-mono font-semibold text-[#164734] dark:text-[#A8C58F] bg-[#EBF2E4] dark:bg-[#283A30] border border-[#C7D9B7] dark:border-[#35483C] px-1.5 py-0.5 rounded">
                      {device.codigo || device.id_dispositivo}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-[#B8C9BE]">
                    {device.ubicacion || 'Sin ubicación física asignada'}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5 text-xs">
                  {/* Badge de estado accesible RN-21 */}
                  <DeviceConnectivityBadge state={device.estado} />

                  {/* Badge de nivel de señal RSSI */}
                  <DeviceRssiBadge
                    rssi={device.rssi_dbm}
                    isOffline={isOffline}
                  />

                  {/* Último contacto relativo + fecha completa */}
                  <div
                    className="text-[11px] text-slate-500 dark:text-[#B8C9BE] font-mono flex items-center gap-1"
                    title={`Último ping registrado: ${formatLastContact(device.ultimo_ping)}`}
                  >
                    <Clock className="w-3 h-3 text-slate-400 dark:text-[#B8C9BE]" aria-hidden="true" />
                    <span>Último contacto · {formatRelativeTime(device.ultimo_ping)}</span>
                  </div>

                  {/* Mensaje de detalle si está en advertencia u offline */}
                  {(device.estado === 'ADVERTENCIA' || device.estado === 'OFFLINE') && (
                    <span
                      className={`text-[11px] font-medium ${
                        device.estado === 'ADVERTENCIA' ? 'text-signal-yellow' : 'text-emerald-400'
                      }`}
                    >
                      {CONNECTIVITY_STATES_CONFIG[device.estado].detail}
                    </span>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
