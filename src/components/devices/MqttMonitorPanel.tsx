import { CustomSelect } from '../common/CustomSelect';
import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Database,
  Radio,
  RefreshCw,
  ShieldAlert,
  WifiOff,
} from 'lucide-react';
import { UserRole } from '../../types/iot';
import {
  fetchMqttRejected,
  fetchMqttRouted,
  fetchMqttStatus,
  invalidateMqttCache,
  MqttRejectedMessageDTO,
  MqttRoutedEventDTO,
  MqttStatusDTO,
} from '../../services/mqttService';
import { formatToBogotaDateTime } from '../../utils/dateFormatter';

interface MqttMonitorPanelProps {
  userRole: UserRole;
}

const REJECTION_MOTIVES = [
  '',
  'JSON_MALFORMADO',
  'DISPOSITIVO_DESCONOCIDO',
  'VALOR_NUMERICO_INVALIDO',
  'LECTURA_FISICA_INVALIDA',
  'VARIABLE_NO_HABILITADA',
  'SENSOR_NO_VINCULADO',
  'SENSOR_NO_OPERATIVO',
  'CLIENTE_INCONSISTENTE',
  'CODIGO_INCONSISTENTE',
  'TIMESTAMP_INVALIDO',
];

class MqttMonitorErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; errorMsg: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, errorMsg: '' };
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, errorMsg: error?.message || 'Error inesperado en el monitor MQTT.' };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div role="alert" className="bg-sheet-white rounded-[16px] p-5 border border-red-500/30 text-xs text-red-700 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>No se pudo renderizar el monitor MQTT ({this.state.errorMsg}). El resto del módulo sigue operativo.</span>
        </div>
      );
    }
    return this.props.children;
  }
}

const MqttMonitorPanelInner: React.FC<MqttMonitorPanelProps> = ({ userRole }) => {
  const canViewDetails = userRole === 'admin';
  const canInvalidate = userRole === 'admin';

  const [status, setStatus] = useState<MqttStatusDTO | null>(null);
  const [routed, setRouted] = useState<MqttRoutedEventDTO[]>([]);
  const [rejected, setRejected] = useState<MqttRejectedMessageDTO[]>([]);
  const [motivoFilter, setMotivoFilter] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string>('');
  const [notice, setNotice] = useState<string>('');
  const [invalidating, setInvalidating] = useState<boolean>(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const statusRes = await fetchMqttStatus();
      setStatus(statusRes);

      if (canViewDetails) {
        const [routedRes, rejectedRes] = await Promise.all([
          fetchMqttRouted(),
          fetchMqttRejected({ motivo: motivoFilter || undefined, limit: 50 }),
        ]);
        setRouted(Array.isArray(routedRes?.items) ? routedRes.items : []);
        setRejected(Array.isArray(rejectedRes?.items) ? rejectedRes.items : []);
      }
    } catch (err: any) {
      setError(err?.message || 'Error al consultar el monitor MQTT del backend.');
    } finally {
      setLoading(false);
    }
  }, [canViewDetails, motivoFilter]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleInvalidateCache = async () => {
    if (!canInvalidate || invalidating) return;
    setInvalidating(true);
    setNotice('');
    setError('');
    try {
      const res = await invalidateMqttCache();
      setNotice(res.message);
      await loadData();
    } catch (err: any) {
      setError(err?.message || 'No se pudo actualizar la caché MQTT.');
    } finally {
      setInvalidating(false);
    }
  };

  return (
    <div className="bg-white rounded-[24px] p-5 sm:p-6 border border-slate-200/85 shadow-[0_8px_28px_rgba(15,23,42,0.05)] space-y-5 font-sans">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-2xl bg-emerald-50 border border-emerald-200 text-[#194c34] flex items-center justify-center shrink-0">
            <Radio className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base sm:text-lg font-bold text-slate-900">
              Monitor de Comunicación y Registros Rechazados
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Estado del servicio de comunicación, lecturas válidas recibidas y registros rechazados.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canInvalidate && (
            <button
              type="button"
              onClick={handleInvalidateCache}
              disabled={invalidating}
              className="simoa-btn-secondary px-3.5 py-1.5 text-xs cursor-pointer disabled:opacity-50"
            >
              {invalidating ? 'Actualizando...' : 'Refrescar estado'}
            </button>
          )}
          <button
            type="button"
            onClick={() => void loadData()}
            disabled={loading}
            className="simoa-btn-secondary px-3.5 py-1.5 text-xs cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Actualizar
          </button>
        </div>
      </div>

      {error && (
        <div role="alert" className="p-3 rounded-[10px] bg-red-500/10 border border-red-500/30 text-xs text-red-700 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {notice && (
        <div role="status" className="p-3 rounded-[10px] bg-emerald-500/10 border border-emerald-500/30 text-xs text-canopy flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {/* Estado del Broker y Métricas */}
      {status && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 text-xs">
          <div className="p-3 rounded-[12px] bg-cream-paper border border-sage-mist/60">
            <span className="text-[11px] text-slate block">Servicio de comunicación</span>
            <div className="mt-1 flex items-center gap-1.5 font-semibold">
              {status.connected ? (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5 text-canopy" />
                  <span className="text-canopy">Conectado</span>
                </>
              ) : (
                <>
                  <WifiOff className="w-3.5 h-3.5 text-amber-600" />
                  <span className="text-amber-700">Desconectado</span>
                </>
              )}
            </div>
            <span className="text-[10px] font-mono text-slate block mt-0.5 truncate">{status.broker}</span>
          </div>

          <div className="p-3 rounded-[12px] bg-cream-paper border border-sage-mist/60">
            <span className="text-[11px] text-slate block">Suscripción</span>
            <span className="mt-1 font-semibold text-bark block">
              {status.subscribed ? 'Activa (QoS 1)' : 'Pendiente'}
            </span>
            <span className="text-[10px] font-mono text-slate block mt-0.5">
              {(status.topics ?? []).length} tópicos
            </span>
          </div>

          <div className="p-3 rounded-[12px] bg-cream-paper border border-sage-mist/60">
            <span className="text-[11px] text-slate block">Recibidos</span>
            <span className="mt-1 text-base font-bold font-mono text-bark block tabular-nums">
              {status.received_count}
            </span>
          </div>

          <div className="p-3 rounded-[12px] bg-cream-paper border border-sage-mist/60">
            <span className="text-[11px] text-slate block">Persistidos</span>
            <span className="mt-1 text-base font-bold font-mono text-canopy block tabular-nums">
              {status.routed_count}
            </span>
          </div>

          <div className="p-3 rounded-[12px] bg-cream-paper border border-sage-mist/60">
            <span className="text-[11px] text-slate block">Rechazados</span>
            <span className="mt-1 text-base font-bold font-mono text-amber-700 block tabular-nums">
              {status.rejected_count}
            </span>
          </div>

          <div className="p-3 rounded-[12px] bg-cream-paper border border-sage-mist/60">
            <span className="text-[11px] text-slate block">Latencia p95</span>
            <span className="mt-1 text-base font-bold font-mono text-bark block tabular-nums">
              {Number(status.latencia_p95_ms ?? 0).toFixed(2)} ms
            </span>
          </div>
        </div>
      )}

      {!canViewDetails ? (
        <div className="p-4 rounded-[12px] bg-cream-paper border border-sage-mist/60 text-xs text-slate flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 text-canopy shrink-0" />
          <span>
            El detalle de tramas enrutadas y mensajes rechazados (DLQ) está reservado para el administrador.
          </span>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Mensajes enrutados recientes */}
          <div className="rounded-[12px] border border-sage-mist/60 overflow-hidden">
            <div className="px-4 py-3 bg-cream-paper border-b border-sage-mist/60 flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-semibold text-bark">
                <Activity className="w-4 h-4 text-canopy" />
                <span>Mensajes Válidos Recientes ({routed.length})</span>
              </div>
              <span className="text-[11px] font-mono text-slate">En memoria del backend</span>
            </div>
            {routed.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate">
                Aún no se han recibido mediciones MQTT válidas en esta sesión del servidor.
              </div>
            ) : (
              <div className="divide-y divide-sage-mist/40 max-h-64 overflow-y-auto text-xs">
                {routed.slice(0, 20).map((ev) => (
                  <div key={ev.event_id} className="p-3 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono font-semibold text-bark">{ev.codigo}</span>
                      <div className="flex items-center gap-1.5">
                        {ev.simulado && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-amber-500/15 text-amber-800 border border-amber-500/30">
                            Simulado{ev.origen ? ` · ${ev.origen}` : ''}
                          </span>
                        )}
                        <span className="text-[11px] font-mono text-slate">
                          {formatToBogotaDateTime(ev.captured_at)}
                        </span>
                      </div>
                    </div>
                    <div className="text-[11px] text-slate font-mono truncate">
                      {ev.topic} · {ev.sensor_modelo}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Cola DLQ persistida en MariaDB */}
          <div className="rounded-[12px] border border-sage-mist/60 overflow-hidden">
            <div className="px-4 py-2.5 bg-cream-paper border-b border-sage-mist/60 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-bark">
                <Database className="w-4 h-4 text-amber-700" />
                <span>Registros rechazados ({rejected.length})</span>
              </div>
              <CustomSelect
                aria-label="Filtrar rechazos MQTT por motivo"
                value={motivoFilter}
                onChange={(e) => setMotivoFilter(e.target.value)}
                className="px-2.5 py-1 rounded-[8px] bg-sheet-white border border-sage-mist text-[11px] text-bark"
              >
                <option value="">Todos los motivos</option>
                {REJECTION_MOTIVES.filter(Boolean).map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </CustomSelect>
            </div>
            {rejected.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate">
                No hay mensajes rechazados registrados en MariaDB para el filtro seleccionado.
              </div>
            ) : (
              <div className="divide-y divide-sage-mist/40 max-h-64 overflow-y-auto text-xs">
                {rejected.map((rej) => (
                  <div key={rej.id_rechazo} className="p-3 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-semibold bg-amber-500/15 text-amber-800">
                        {rej.motivo}
                      </span>
                      <span className="text-[11px] font-mono text-slate">
                        {formatToBogotaDateTime(rej.fecha_hora)}
                      </span>
                    </div>
                    <div className="text-[11px] text-bark">{rej.detalle}</div>
                    <div className="text-[10px] font-mono text-slate truncate">
                      {rej.topico} · {rej.payload_resumido}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export const MqttMonitorPanel: React.FC<MqttMonitorPanelProps> = (props) => (
  <MqttMonitorErrorBoundary>
    <MqttMonitorPanelInner {...props} />
  </MqttMonitorErrorBoundary>
);
