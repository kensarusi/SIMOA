import { Droplets, Thermometer } from 'lucide-react';
import { evaluateHumidityStatus, evaluateThermalStatus, type TrendPointDTO } from '../../services/sensorService';

const number = new Intl.NumberFormat('es-CO', {maximumFractionDigits: 1});
const clock = new Intl.DateTimeFormat('es-CO', {hour:'2-digit', minute:'2-digit', hourCycle:'h23'});

interface Props {
  metric: 'temperatura' | 'humedad';
  value: number | null;
  min: number | null;
  max: number | null;
  time: string | null;
  series: TrendPointDTO[];
  sensorId?: string | null;
}

export function ClimateCard({metric, value, min, max, time, series, sensorId}: Props) {
  const heat = metric === 'temperatura';
  const Icon = heat ? Thermometer : Droplets;
  const unit = heat ? '°C' : '%';
  const state = (heat ? evaluateThermalStatus : evaluateHumidityStatus)(value, min, max);
  const missing = state === 'ESPERANDO_DATOS';
  const outside = state === 'FUERA DE RANGO';
  const label = missing ? 'Sin lectura' : outside ? 'Fuera de rango' : state === 'NOMINAL' ? 'En rango' : 'Sin límites';
  const points = series.flatMap(row => {
    const y = row[metric];
    const x = Date.parse(row.fecha_hora_utc);
    if (!sensorId || row.sensor_id !== sensorId || y == null || !Number.isFinite(y) || !Number.isFinite(x)) return [];
    return [{x, y}];
  });
  const first = points[0]?.x;
  const last = points[points.length - 1]?.x;
  const values = points.map(p => p.y);
  const low = Math.min(...values);
  const high = Math.max(...values);
  const scale = Math.max(2, high - low);
  const path = points.map(p => [
    4 + 192 * (p.x - first) / (last - first || 1),
    34 - 52 * (p.y - (low + high) / 2) / scale,
  ].join(',')).join(' ');

  return <article className="rounded-2xl border border-[#d9e3d8] bg-white dark:bg-[#1d2b23] dark:border-[#35483c] p-4 sm:p-6">
    <header className="flex items-center justify-between gap-2 flex-wrap">
      <h2 className="flex items-center gap-2 font-semibold">
        <Icon size={20} className={heat ? 'text-[#bc5422] dark:text-orange-300' : 'text-[#297691] dark:text-sky-300'} />
        {heat ? 'Temperatura' : 'Humedad relativa'}
      </h2>
      <span className={'text-xs font-semibold rounded-full px-2.5 py-1 ' + (outside ? 'bg-amber-100 text-amber-950' :
        state === 'NOMINAL' ? 'bg-[#e7f2df] text-[#164734] dark:bg-emerald-400/15 dark:text-emerald-200' : 'bg-slate-100 text-slate-700')}>{label}</span>
    </header>
    <div className="flex justify-between gap-3 items-center my-4">
      <div>
        <strong className="text-4xl sm:text-5xl tracking-tight tabular-nums whitespace-nowrap">
          {missing || value == null ? '--' : number.format(value)}<span className="text-xl ml-1 font-medium">{unit}</span>
        </strong>
        <p className="mt-2 text-xs opacity-80">{min == null || max == null ? 'Sin rango configurado' :
          'Rango ' + number.format(min) + ' – ' + number.format(max) + ' ' + unit}</p>
      </div>
      {last > first && <svg className={'w-[44%] ' + (heat ? 'text-[#ae4d20] dark:text-orange-300' : 'text-[#236a84] dark:text-sky-300')}
        viewBox="0 0 200 70" role="img" aria-label={`De ${clock.format(first)} a ${clock.format(last)}, mínimo ${number.format(low)} y máximo ${number.format(high)} ${unit}`}>
        <polygon points={`4,69 ${path} 196,69`} fill="currentColor" opacity=".09"/>
        <polyline points={path} stroke="currentColor" strokeWidth="3" strokeLinejoin="round" fill="none"/>
        {points.map((p,i) => <circle key={i} cx={4+192*(p.x-first)/(last-first)} cy={34-52*(p.y-(low+high)/2)/scale}
          r={points.length <= 10 || i === points.length - 1 ? 3.5 : 1.5} fill="currentColor">
          <title>{clock.format(p.x)} · {number.format(p.y)} {unit}</title>
        </circle>)}
      </svg>}
    </div>
    <footer className="flex flex-wrap justify-between gap-1 pt-3 border-t border-current/10 text-xs opacity-80">
      <span>{missing || !time ? 'Esperando datos recientes' : 'Lectura de las ' + clock.format(new Date(time))}</span>
      {last > first && <span>Última hora · {number.format(low)} – {number.format(high)} {unit}</span>}
    </footer>
  </article>;
}
