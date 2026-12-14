import { CustomSelect } from '../common/CustomSelect';
import { ResponsiveFilters } from '../common/ResponsiveFilters';
import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Sparkles,
  BrainCircuit,
  Zap,
  ShieldAlert,
  ShieldCheck,
  CheckCircle,
  Clock,
  RefreshCw,
  Thermometer,
  Droplets,
  AlertTriangle,
  RotateCcw,
  Cpu,
} from 'lucide-react';
import { ModuleHeader } from '../common/ConsolePrimitives';
import { Ubicacion } from '../../types/iot';
import { fetchSensores, SensorDTO } from '../../services/sensorService';
import { useSiteDataVersion } from '../../services/siteData';
import {
  fetchAiDiagnostic,
  retrainAiModel,
  AiDiagnosticDTO,
} from '../../services/aiService';

interface AiDiagnosticPanelProps {
  initialZone?: string;
  locations: Ubicacion[];
}

export const AiDiagnosticPanel: React.FC<AiDiagnosticPanelProps> = React.memo(({
  locations,
  initialZone,
}) => {
  const [selectedLocId, setSelectedLocId] = useState<string>(initialZone || locations[0]?.id_ubicacion || '');
  const [selectedSensorId, setSelectedSensorId] = useState<string>('');
  const [loading, setLoading] = useState(false);
  const [retraining, setRetraining] = useState(false);
  const [report, setReport] = useState<AiDiagnosticDTO | null>(null);
  const [error, setError] = useState<string>('');
  const [statusMessage, setStatusMessage] = useState<string>('');

  const [sensors, setSensors] = useState<SensorDTO[]>([]);
  const catalogRevision = useSiteDataVersion('sensores', 'dispositivos', 'ubicaciones');
  const dataRevision = useSiteDataVersion('mediciones', 'umbrales');
  const effectiveLocId = locations.find((location) => location.id_ubicacion === selectedLocId)?.id_ubicacion
    ?? locations[0]?.id_ubicacion ?? '';
  const locationSensors = useMemo(
    () => sensors.filter((sensor) => sensor.ubicacion_id === effectiveLocId),
    [sensors, effectiveLocId],
  );
  const activeSensorId = locationSensors.find((sensor) => sensor.id_sensor === selectedSensorId)?.id_sensor
    ?? locationSensors[0]?.id_sensor ?? '';

  useEffect(() => {
    let active = true;
    fetchSensores().then((result) => {
      if (active) setSensors(result.items);
    }).catch(() => {});
    return () => { active = false; };
  }, [catalogRevision]);

  const loadDiagnosis = useCallback(async () => {
    if (!effectiveLocId) {
      setReport(null);
      return;
    }
    setLoading(true);
    setError('');
    setStatusMessage('');
    try {
      const data = await fetchAiDiagnostic(activeSensorId || undefined, effectiveLocId);
      setReport(data);
      if (!data) setStatusMessage("Este sensor no tiene avisos de IA en el escenario de demostración.");
    } catch (err: any) {
      setReport(null);
      setError(err?.message || 'Error al conectar con el servicio de IA.');
    } finally {
      setLoading(false);
    }
  }, [activeSensorId, effectiveLocId]);

  useEffect(() => {
    loadDiagnosis();
  }, [loadDiagnosis, dataRevision]);

  const handleRetrain = async () => {
    setRetraining(true);
    setStatusMessage('Reentrenando modelo Isolation Forest...');
    try {
      const res = await retrainAiModel(activeSensorId || undefined);
      setStatusMessage(res.mensaje || 'Modelo reentrenado con éxito.');
      await loadDiagnosis();
    } catch (err: any) {
      setError(err?.message || 'Fallo al reentrenar modelo.');
    } finally {
      setRetraining(false);
    }
  };

  const getPatternBadge = (type: string) => {
    switch (type) {
      case 'CAMBIO_BRUSCO':
        return { label: 'Cambio brusco', color: 'bg-amber-100 text-amber-950 border-amber-300' };
      case 'PICO_REPENTINO':
        return { label: 'Pico Repentino Térmico', color: 'bg-rose-100 text-console-danger border-rose-300' };
      case 'CAIDA_ABRUPTA':
        return { label: 'Caída Abrupta Térmica', color: 'bg-sky-100 text-console-info border-sky-300' };
      case 'DERIVA_TERMICA':
        return { label: 'Deriva Térmica Progresiva', color: 'bg-green-100 text-green-800 border-green-300' };
      case 'OSCILACION_INHABITUAL':
        return { label: 'Oscilación Higrométrica Inhabitual', color: 'bg-emerald-100 text-emerald-800 border-emerald-300' };
      case 'FALLO_SENSOR':
        return { label: 'Posible Fallo de Sensor', color: 'bg-emerald-100 text-emerald-900 border-emerald-400 font-bold' };
      case 'DATOS_INSUFICIENTES':
      case 'NO_EVALUADO':
        return { label: 'Datos Insuficientes (<50)', color: 'bg-slate-100 text-console-muted border-slate-300' };
      default:
        return { label: 'Comportamiento Nominal', color: 'bg-emerald-100 text-console-accent border-emerald-300' };
    }
  };

  const badge = getPatternBadge(report?.tipo_anomalia || 'NORMAL');

  return (
    <div className="space-y-6">
      <ModuleHeader
        title="Anomalías"
        description="Revisa las lecturas que se apartan del comportamiento habitual del sensor."
        icon={<Sparkles className="w-5 h-5" />}
        actions={
          <>
            <button
              type="button"
              onClick={loadDiagnosis}
              disabled={loading || retraining}
              className="simoa-btn-primary px-4 py-2 text-xs disabled:opacity-50 cursor-pointer"
              title="Actualizar evaluación con la última lectura del sensor"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>{loading ? 'Analizando...' : 'Actualizar diagnóstico'}</span>
            </button>
            <button
              type="button"
              onClick={handleRetrain}
              disabled={loading || retraining}
              className="simoa-btn-secondary px-4 py-2 text-xs disabled:opacity-50 cursor-pointer"
              title="Actualizar el modelo de análisis con los datos recientes"
            >
              <RotateCcw className={`w-3.5 h-3.5 ${retraining ? 'animate-spin text-[#164734]' : ''}`} />
              <span>Actualizar modelo</span>
            </button>
          </>
        }
      />

      {/* Selectores de Ubicación y Sensor */}
      <ResponsiveFilters>
        <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-[#D5DDD0] shadow-[0_1px_3px_rgba(22,71,52,0.04)] p-4 sm:p-5 rounded-xl">
          <div className="flex flex-wrap items-center gap-3">
            <label htmlFor="ai-loc" className="text-xs text-slate font-medium">
              Ubicación:
            </label>
            <CustomSelect
              id="ai-loc"
              value={effectiveLocId}
              onChange={(e) => {
                setSelectedLocId(e.target.value);
                setSelectedSensorId('');
              }}
              className="apple-pill-select py-1.5 px-3 text-xs font-medium"
            >
              {locations.map((loc) => (
                <option key={loc.id_ubicacion} value={loc.id_ubicacion}>
                  {loc.nombre} ({loc.codigo_area})
                </option>
              ))}
            </CustomSelect>

            <label htmlFor="ai-sen" className="text-xs text-slate font-medium ml-2">
              Sensor:
            </label>
            <CustomSelect
              id="ai-sen"
              value={activeSensorId}
              onChange={(e) => setSelectedSensorId(e.target.value)}
              className="apple-pill-select py-1.5 px-3 text-xs font-medium"
            >
              {locationSensors.map((s) => (
                <option key={s.id_sensor} value={s.id_sensor}>
                  {s.nombre || s.identificador}
                </option>
              ))}
            </CustomSelect>
          </div>

          <div className="flex items-center gap-3 text-xs font-mono text-slate">
            {report && report.tiempo_inferencia_ms != null && (
              <>
                <span className="flex items-center gap-1 text-canopy font-semibold">
                  <Zap className="w-3.5 h-3.5" />
                  {report.tiempo_inferencia_ms.toFixed(1)} ms
                </span>
                <span>·</span>
                <span className="flex items-center gap-1">
                  <Cpu className="w-3.5 h-3.5" />
                  {report.metodo}
                </span>
              </>
            )}
          </div>
        </div>
      </ResponsiveFilters>

      {statusMessage && (
        <div className="p-3 rounded-[10px] bg-sky-50 border border-sky-200 text-console-info text-xs flex items-center gap-2">
          <CheckCircle className="w-4 h-4 text-console-info shrink-0" />
          <span>{statusMessage}</span>
        </div>
      )}

      {error && (
        <div className="p-3 rounded-[10px] bg-[#15803d]/10 border border-[#15803d]/30 text-[#15803d] text-xs flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Tarjeta de Diagnóstico Principal */}
      {report && (
        <div
          className={`rounded-2xl bg-white p-6 space-y-5 border shadow-[0_1px_3px_rgba(22,71,52,0.04)] ${
            report.es_anomalia
              ? 'border-amber-200'
              : 'border-[#D5DDD0]'
          }`}
        >
          {/* Fila superior: Estado, Riesgo y Parámetros */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <div
                className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 ${
                  report.es_anomalia
                    ? 'bg-amber-50 text-amber-600 border border-amber-200'
                    : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                }`}
              >
                {report.es_anomalia ? (
                  <ShieldAlert className="w-6 h-6" />
                ) : (
                  <ShieldCheck className="w-6 h-6" />
                )}
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`text-xs px-2.5 py-0.5 rounded-full border font-semibold ${badge.color}`}
                  >
                    {badge.label}
                  </span>
                  <span className="text-slate-300">·</span>
                  <span className="text-xs text-slate-500 font-medium">
                    {report.sensor_nombre || report.sensor_identificador} ({report.ubicacion_nombre})
                  </span>
                </div>
                <h3 className="text-lg font-bold text-[#26332D] mt-1">
                  {report.es_anomalia
                    ? 'Cambio Fuera de lo Normal Detectado'
                    : 'Comportamiento Ambiental Estable'}
                </h3>
              </div>
            </div>

            {/* Métricas clave en chips con colores secundarios */}
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <div className="px-3 py-1.5 rounded-xl bg-orange-50 border border-orange-200 text-orange-800 font-bold flex items-center gap-1.5 tabular-nums">
                <Thermometer className="w-3.5 h-3.5 text-[#CB8054]" />
                <span>
                  {report.temperatura !== null && report.temperatura !== undefined
                    ? `${report.temperatura.toFixed(1)} °C`
                    : 'Sin dato'}
                </span>
              </div>

              <div className="px-3 py-1.5 rounded-xl bg-sky-50 border border-sky-200 text-sky-800 font-bold flex items-center gap-1.5 tabular-nums">
                <Droplets className="w-3.5 h-3.5 text-[#43869A]" />
                <span>
                  {report.humedad !== null && report.humedad !== undefined
                    ? `${report.humedad.toFixed(1)} %`
                    : 'Sin dato'}
                </span>
              </div>

              <div
                className={`px-3 py-1.5 rounded-xl border font-bold tabular-nums ${
                  report.score_ia !== null && report.score_ia !== undefined && report.score_ia >= 0.7
                    ? 'bg-amber-50 text-amber-800 border-amber-200'
                    : 'bg-slate-50 text-slate-700 border-slate-200'
                }`}
                title="Índice de variación calculado por el sistema de análisis inteligente (0 a 1)"
              >
                Índice de variación: {report.score_ia !== null && report.score_ia !== undefined ? report.score_ia.toFixed(2) : 'N/D'}
              </div>
            </div>
          </div>

          {/* Explicación clara */}
          <div className="bg-slate-50 border border-slate-200/80 p-5 rounded-2xl space-y-2">
            <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
              <BrainCircuit className="w-4 h-4 text-[#164734]" />
              Explicación del comportamiento detectado
            </h4>
            <p className="text-xs sm:text-sm text-slate-700 leading-relaxed font-sans">
              {report.explicacion}
            </p>
          </div>

          {/* Dos Columnas: Posibles Causas y Recomendaciones Operativas */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Posibles Causas */}
            <div className="bg-slate-50 border border-slate-200/80 rounded-2xl p-5 space-y-3">
              <h4 className="text-xs font-bold text-[#26332D] flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-600" />
                <span>Posibles causas</span>
              </h4>
              <ul className="space-y-2 text-xs text-slate-600">
                {report.posibles_causas.map((causa, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <span className="text-canopy font-bold shrink-0 mt-0.5">›</span>
                    <span className="text-bark">{causa}</span>
                  </li>
                ))}
              </ul>
            </div>

            {/* Recomendaciones Operativas */}
            <div className="bg-cream-paper rounded-[12px] p-5 space-y-3">
              <h4 className="text-xs font-semibold text-bark flex items-center gap-2">
                <CheckCircle className="w-4 h-4 text-console-accent" />
                <span>Recomendaciones Operativas</span>
              </h4>
              <ul className="space-y-2 text-xs text-slate">
                {report.recomendaciones.map((rec, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <span className="text-canopy font-bold shrink-0 mt-0.5">✓</span>
                    <span className="text-bark">{rec}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          {/* Pie de metadatos de inferencia */}
          <div className="pt-2 border-t border-sage-mist/40 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-slate">
            <span>
              Modelo: <strong className="text-bark">{report.modelo_version}</strong> ({report.metodo})
            </span>
            {report.tiempo_inferencia_ms != null && <span>
              Latencia de Inferencia:{' '}
              <strong className={report.tiempo_inferencia_ms <= 200 ? 'text-canopy' : 'text-green-600'}>
                {report.tiempo_inferencia_ms.toFixed(2)} ms
              </strong>{' '}
              (meta &lt;200 ms)
            </span>}
            <span className="flex items-center gap-1">
              <Clock className="w-3 h-3" />
              {new Date(report.fecha_hora).toLocaleString()}
            </span>
          </div>
        </div>
      )}

      {/* Tarjeta de Metadatos de Arquitectura del Motor */}
      <details className="bg-sheet-white rounded-[16px] p-3 sm:p-6 border border-sage-mist/60">
        <summary className="simoa-detail-trigger">
          Especificación de Arquitectura de IA
        </summary>
        <div className="grid grid-cols-1 pt-3 sm:grid-cols-2 xl:grid-cols-4 gap-3 text-xs font-mono">
          <div className="p-4 rounded-[12px] bg-cream-paper space-y-1">
            <span className="text-[11px] text-slate block font-sans">Meta Inferencia</span>
            <span className="text-base font-semibold text-canopy block">&le; 200 ms</span>
            <span className="text-[11px] text-slate block font-sans">En memoria por lectura</span>
          </div>
          <div className="p-4 rounded-[12px] bg-cream-paper space-y-1">
            <span className="text-[11px] text-slate block font-sans">Umbral Muestras ML</span>
            <span className="text-base font-semibold text-bark block">&ge; 50 muestras</span>
            <span className="text-[11px] text-slate block font-sans">Isolation Forest activo</span>
          </div>
          <div className="p-4 rounded-[12px] bg-cream-paper space-y-1">
            <span className="text-[11px] text-slate block font-sans">Alternativa Local</span>
            <span className="text-base font-semibold text-bark block">&ge; 3.0 σ</span>
            <span className="text-[11px] text-slate block font-sans">Control estadístico Z-Score</span>
          </div>
          <div className="p-4 rounded-[12px] bg-cream-paper space-y-1">
            <span className="text-[11px] text-slate block font-sans">Ejecución</span>
            <span className="text-base font-semibold text-canopy block">Desacoplado</span>
            <span className="text-[11px] text-slate block font-sans">No bloquea alertas de umbral</span>
          </div>
        </div>
      </details>
    </div>
  );
});

AiDiagnosticPanel.displayName = 'AiDiagnosticPanel';
