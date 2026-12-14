import React, { useState, useMemo, useEffect } from 'react';
import { Medicion, LimiteAmbiental } from '../../types/iot';
import { AlertCircle } from 'lucide-react';

export interface TelemetryChartReading extends Pick<Medicion, 'timestamp' | 'id_medicion' | 'valor_anomalo' | 'es_fuera_de_umbral'> {
  temperatura: number | null;
  humedad: number | null;
  score_anomalia_ia: number | null;
}

interface TelemetryChartProps {
  readings: TelemetryChartReading[];
  limites: LimiteAmbiental;
  sensorType: string;
  locationName: string;
  maxGapSeconds: number;
  enabledVariables?: {
    temperatura: boolean;
    humedad: boolean;
    presion?: boolean;
  };
}

export const TelemetryChart: React.FC<TelemetryChartProps> = ({
  readings,
  limites,
  sensorType,
  locationName,
  maxGapSeconds,
  enabledVariables = { temperatura: true, humedad: true },
}) => {
  const tempEnabled = enabledVariables.temperatura;
  const humEnabled = enabledVariables.humedad;

  const [metricMode, setMetricMode] = useState<'temp' | 'hum' | 'dual'>(() => {
    if (tempEnabled && !humEnabled) return 'temp';
    if (!tempEnabled && humEnabled) return 'hum';
    return 'temp';
  });

  useEffect(() => {
    if (!tempEnabled && humEnabled) {
      setMetricMode('hum');
    } else if (tempEnabled && !humEnabled) {
      setMetricMode('temp');
    }
  }, [tempEnabled, humEnabled]);
  const [timeWindow, setTimeWindow] = useState<'1h' | '4h' | '24h'>('4h');
  const [hoverIndex, setHoverIndex] = useState<number | null>(null);

  // Filtrar lecturas según la ventana de tiempo seleccionada
  const filteredReadings = useMemo(() => {
    if (!readings || readings.length === 0) return [];
    const end = readings[readings.length - 1].timestamp;
    const duration = Number.parseInt(timeWindow, 10) * 3_600_000;
    return readings.filter((reading) => reading.timestamp >= end - duration);
  }, [readings, timeWindow]);

  // Dimensiones del canvas SVG
  const width = 800;
  const height = 280;
  const padding = { top: 25, right: 30, bottom: 35, left: 50 };
  const chartWidth = width - padding.left - padding.right;
  const chartHeight = height - padding.top - padding.bottom;
  const firstTimestamp = filteredReadings[0]?.timestamp ?? 0;
  const timeSpan = Math.max(1, (filteredReadings[filteredReadings.length - 1]?.timestamp ?? 0) - firstTimestamp);

  // Cálculos de escalas para Temperatura
  const { minTemp, maxTemp, tempPoints, humPoints } = useMemo(() => {
    if (filteredReadings.length === 0) {
      return { minTemp: 0, maxTemp: 30, tempPoints: [], humPoints: [] };
    }

    const tVals = filteredReadings
      .map((r) => r.temperatura)
      .filter((v): v is number => typeof v === 'number' && Number.isFinite(v));

    const rawMinT = tVals.length > 0 ? Math.min(...tVals, limites.temp_min - 2) : limites.temp_min - 2;
    const rawMaxT = tVals.length > 0 ? Math.max(...tVals, limites.temp_max + 2) : limites.temp_max + 2;
    const minT = Math.floor(rawMinT);
    const maxT = Math.ceil(rawMaxT);

    const minH = 0;
    const maxH = 100;

    const tPoints = filteredReadings
      .map((r) => {
        if (typeof r.temperatura !== 'number' || !Number.isFinite(r.temperatura)) return null;
        const x = padding.left + ((r.timestamp - firstTimestamp) / timeSpan) * chartWidth;
        const y = padding.top + chartHeight - ((r.temperatura - minT) / Math.max(1, maxT - minT)) * chartHeight;
        return { x, y, reading: r };
      })
      .filter((pt): pt is NonNullable<typeof pt> => pt !== null);

    const hPoints = filteredReadings
      .map((r) => {
        if (typeof r.humedad !== 'number' || !Number.isFinite(r.humedad)) return null;
        const x = padding.left + ((r.timestamp - firstTimestamp) / timeSpan) * chartWidth;
        const y = padding.top + chartHeight - ((r.humedad - minH) / (maxH - minH)) * chartHeight;
        return { x, y, reading: r };
      })
      .filter((pt): pt is NonNullable<typeof pt> => pt !== null);

    return { minTemp: minT, maxTemp: maxT, tempPoints: tPoints, humPoints: hPoints };
  }, [filteredReadings, limites, chartWidth, chartHeight, padding.left, padding.top, firstTimestamp, timeSpan]);

  const seriesPaths = (points: typeof tempPoints) => {
    const segments: (typeof points)[] = [];
    for (const point of points) {
      const current = segments.at(-1);
      const previous = current?.at(-1);
      if (!current || !previous || point.reading.timestamp - previous.reading.timestamp > maxGapSeconds * 1000) {
        segments.push([point]);
      } else {
        current.push(point);
      }
    }
    return segments.map((segment) => ({
      line: segment.map(({ x, y }, index) => `${index === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`).join(' '),
      firstX: segment[0].x,
      lastX: segment[segment.length - 1].x,
    }));
  };
  const temperaturePaths = seriesPaths(tempPoints);
  const tempPath = temperaturePaths.map((segment) => segment.line).join(' ');
  const bottom = padding.top + chartHeight;
  const tempAreaPath = temperaturePaths.map(({ line, firstX, lastX }) =>
    `${line} L ${lastX.toFixed(1)} ${bottom} L ${firstX.toFixed(1)} ${bottom} Z`
  ).join(' ');
  const humPath = seriesPaths(humPoints).map((segment) => segment.line).join(' ');

  // Líneas de referencia para límites operacionales de temperatura
  const tempMaxY = padding.top + chartHeight - ((limites.temp_max - minTemp) / Math.max(1, maxTemp - minTemp)) * chartHeight;
  const tempMinY = padding.top + chartHeight - ((limites.temp_min - minTemp) / Math.max(1, maxTemp - minTemp)) * chartHeight;

  const activePoint = hoverIndex !== null && filteredReadings[hoverIndex] ? filteredReadings[hoverIndex] : null;
  const activeTemp = activePoint && tempPoints.find((point) => point.reading === activePoint);
  const activeChartPoint = activeTemp || (activePoint && humPoints.find((point) => point.reading === activePoint));

  return (
    <div className="w-full bg-sheet-white rounded-[16px] p-6 space-y-4">
      {/* Controles de métrica y tiempo */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h3 className="text-[17px] font-semibold tracking-[-0.374px] text-bark flex items-center gap-2">
            <span>Evolución de temperatura y humedad</span>
            <span className="text-xs text-slate font-normal">· {locationName}</span>
          </h3>
          <p className="text-[12px] text-slate mt-0.5">
            Cambios recientes en esta zona
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Selector de métricas habilitadas en RF-05 */}
          <div className="flex items-center p-1 bg-[#f2f2f3] rounded-full text-[12px]">
            {tempEnabled && (
              <button
                onClick={() => setMetricMode('temp')}
                className={`px-3 py-1 rounded-full transition-colors cursor-pointer ${
                  metricMode === 'temp'
                    ? 'bg-white text-[#17191c] font-medium shadow-sm'
                    : 'text-[#777b86] hover:text-[#17191c]'
                }`}
              >
                Temp (°C)
              </button>
            )}
            {humEnabled && (
              <button
                onClick={() => setMetricMode('hum')}
                className={`px-3 py-1 rounded-full transition-colors cursor-pointer ${
                  metricMode === 'hum'
                    ? 'bg-white text-[#17191c] font-medium shadow-sm'
                    : 'text-[#777b86] hover:text-[#17191c]'
                }`}
              >
                Humedad (%RH)
              </button>
            )}
            {tempEnabled && humEnabled && (
              <button
                onClick={() => setMetricMode('dual')}
                className={`px-3 py-1 rounded-full transition-colors cursor-pointer ${
                  metricMode === 'dual'
                    ? 'bg-white text-[#17191c] font-medium shadow-sm'
                    : 'text-[#777b86] hover:text-[#17191c]'
                }`}
              >
                Ambas
              </button>
            )}
          </div>

          {/* Selector de Rango de Tiempo */}
          <div className="flex items-center p-1 bg-[#f2f2f3] rounded-full text-[12px]">
            {(['1h', '4h', '24h'] as const).map((w) => (
              <button
                key={w}
                onClick={() => setTimeWindow(w)}
                className={`px-3 py-1 rounded-full transition-colors uppercase cursor-pointer ${
                  timeWindow === w
                    ? 'bg-brand-forest text-white font-medium'
                    : 'text-[#777b86] hover:text-[#17191c]'
                }`}
              >
                {w}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Gráfico de telemetría */}
      <div className="relative w-full overflow-hidden bg-cream-paper border border-sage-mist rounded-[16px] p-2">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-auto cursor-crosshair select-none"
          onMouseLeave={() => setHoverIndex(null)}
          onMouseMove={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            const mouseX = ((e.clientX - rect.left) / rect.width) * width;
            if (mouseX >= padding.left && mouseX <= width - padding.right) {
              const fraction = (mouseX - padding.left) / chartWidth;
              const timestamp = firstTimestamp + fraction * timeSpan;
              const idx = filteredReadings.reduce((nearest, reading, index) =>
                Math.abs(reading.timestamp - timestamp) < Math.abs(filteredReadings[nearest].timestamp - timestamp)
                  ? index : nearest, 0);
              setHoverIndex(filteredReadings.length && Math.abs(filteredReadings[idx].timestamp - timestamp) <= maxGapSeconds * 500 ? idx : null);
            }
          }}
        >
          <defs>
            <linearGradient id="tempGradient" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#A5D6A7" stopOpacity="0.5" />
              <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0.0" />
            </linearGradient>
          </defs>

          {/* Cuadrícula horizontal */}
          {[0, 0.25, 0.5, 0.75, 1].map((pct, i) => {
            const y = padding.top + chartHeight * pct;
            const val = maxTemp - pct * (maxTemp - minTemp);
            return (
              <g key={i}>
                <line
                  x1={padding.left}
                  y1={y}
                  x2={width - padding.right}
                  y2={y}
                  stroke="currentColor"
                  className="text-[#C8E6C9] dark:text-[#35483C]"
                  strokeOpacity="0.8"
                  strokeDasharray="3 3"
                />
                <text
                  x={padding.left - 8}
                  y={y + 3}
                  textAnchor="end"
                  className="fill-[#3B694C] dark:fill-[#B8C9BE] text-[10px] font-mono tabular-nums"
                >
                  {val.toFixed(1)}°
                </text>
              </g>
            );
          })}

          {/* Líneas de Límites Operacionales de Temperatura */}
          {(metricMode === 'temp' || metricMode === 'dual') && (
            <>
              {/* Límite Máximo */}
              <line
                x1={padding.left}
                y1={tempMaxY}
                x2={width - padding.right}
                y2={tempMaxY}
                stroke="currentColor"
                className="text-[#DC2626] dark:text-[#F87171]"
                strokeWidth="1.2"
                strokeDasharray="4 4"
              />
              <text
                x={width - padding.right}
                y={tempMaxY - 4}
                textAnchor="end"
                className="fill-[#DC2626] dark:fill-[#F87171] text-[9px] font-mono font-medium"
              >
                Máx {limites.temp_max}°C
              </text>

              {/* Límite Mínimo */}
              <line
                x1={padding.left}
                y1={tempMinY}
                x2={width - padding.right}
                y2={tempMinY}
                stroke="var(--color-signal-yellow)"
                strokeWidth="1.2"
                strokeDasharray="4 4"
              />
              <text
                x={width - padding.right}
                y={tempMinY - 4}
                textAnchor="end"
                className="fill-signal-yellow text-[9px] font-mono font-medium"
              >
                Mín {limites.temp_min}°C
              </text>
            </>
          )}

          {/* Área sombreada y línea de temperatura */}
          {(metricMode === 'temp' || metricMode === 'dual') && (
            <>
              <path d={tempAreaPath} fill="url(#tempGradient)" />
              <path
                d={tempPath}
                fill="none"
                stroke="currentColor"
                className="text-[#9F5328] dark:text-[#FB923C]"
                strokeWidth="2.4"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </>
          )}

          {/* Línea de humedad */}
          {(metricMode === 'hum' || metricMode === 'dual') && (
            <path
              d={humPath}
              fill="none"
              stroke="currentColor"
              className="text-[#2D6070] dark:text-[#60A5FA]"
              strokeWidth="2.2"
              strokeDasharray={metricMode === 'dual' ? '2 2' : undefined}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}

          {/* Puntos de anomalía destacados en el trazado */}
          {tempPoints.map((pt, i) => {
            if (!pt.reading.valor_anomalo) return null;
            return (
              <g key={`anom-${i}`}>
                <circle
                  cx={pt.x}
                  cy={pt.y}
                  r="5"
                  fill="#DC2626"
                  opacity="0.85"
                />
                <circle
                  cx={pt.x}
                  cy={pt.y}
                  r="9"
                  fill="none"
                  stroke="#DC2626"
                  strokeWidth="1.5"
                  className="animate-ping"
                />
              </g>
            );
          })}

          {/* Línea de cursor interactivo */}
          {activeChartPoint && (
            <g>
              <line
                x1={activeChartPoint.x}
                y1={padding.top}
                x2={activeChartPoint.x}
                y2={padding.top + chartHeight}
                stroke="var(--color-slate-text)"
                strokeWidth="1"
                strokeDasharray="2 2"
              />
              <circle
                cx={activeChartPoint.x}
                cy={activeChartPoint.y}
                r="4.5"
                fill="var(--color-neon-pulse)"
                stroke="#ffffff"
                strokeWidth="2"
              />
            </g>
          )}
        </svg>

        {/* Tooltip flotante */}
        {activePoint && activeChartPoint && (
          <div
            className="absolute top-3 pointer-events-none z-10 px-4 py-2.5 rounded-[16px] bg-cream-paper/95 dark:bg-[#1D2B23]/95 border border-[#D5DDD0] dark:border-[#35483C] text-bark dark:text-[#F1F5EF] shadow-lg text-xs space-y-1 font-mono"
            style={{
              left: `${Math.min(75, Math.max(10, (activeChartPoint.x / width) * 100))}%`,
              transform: 'translateX(-50%)',
            }}
          >
            <div className="text-[11px] text-slate font-sans">
              {new Date(activePoint.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
            </div>
            <div className="flex items-center gap-3">
              {tempEnabled && activePoint.temperatura !== null && (
                <span className="text-canopy font-semibold">
                  {activePoint.temperatura.toFixed(2)}°C
                </span>
              )}
              {humEnabled && activePoint.humedad !== null && (
                <span className="text-bark font-semibold">
                  {activePoint.humedad.toFixed(1)}%RH
                </span>
              )}
            </div>
            {activePoint.score_anomalia_ia !== null && (
              <p className="text-[10px] text-slate">Score IA: {activePoint.score_anomalia_ia}</p>
            )}
            {activePoint.valor_anomalo && (
              <div className="flex items-center gap-1 text-[10px] text-[#15803d] font-sans font-semibold pt-0.5">
                <AlertCircle className="w-3 h-3" />
                <span>Lectura catalogada anómala</span>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Leyenda y Notas del Gráfico */}
      <div className="flex flex-wrap items-center justify-between text-[12px] text-slate pt-2 border-t border-sage-mist/60">
        <div className="flex items-center gap-5">
          {tempEnabled && (
            <div className="flex items-center gap-1.5">
              <span className="w-3 h-1 bg-garden-temperature rounded-full" />
              <span>Temperatura (°C)</span>
            </div>
          )}
          {humEnabled && (
            <div className="flex items-center gap-1.5">
              <span className="w-3 h-1 bg-garden-humidity rounded-full" />
              <span>Humedad (%RH)</span>
            </div>
          )}
          <div className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-crimson-danger" />
            <span>Anomalía en sensor</span>
          </div>
        </div>
        <div className="text-[11px] text-slate">
          Actualización automática
        </div>
      </div>
    </div>
  );
};
