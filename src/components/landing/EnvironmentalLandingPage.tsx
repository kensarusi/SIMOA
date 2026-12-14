import { CustomSelect } from '../common/CustomSelect';
import { useState } from 'react';
import { ArrowDown, ArrowUpRight, Droplets, Thermometer, CircleCheck, TriangleAlert } from 'lucide-react';
import { SimoaLogo } from '../common/SimoaLogo';
import { ThemeToggle } from '../common/ThemeToggle';
import { DEMO_ZONES } from './demoZones';

const metrics = [
  { key: 'temp', label: 'Temperatura', unit: '°C', range: 'rangeTemp', Icon: Thermometer },
  { key: 'hum', label: 'Humedad relativa', unit: '%', range: 'rangeHum', Icon: Droplets },
] as const;

function ZonePreview() {
  const [index, setIndex] = useState(0);
  const [alert, setAlert] = useState(false);
  const zone = DEMO_ZONES[index];
  const series = alert ? zone.seriesAlert : zone.seriesNormal;
  const reading = series.find(point => point.time === '14:00')!;

  return (
    <section id="demostracion" aria-labelledby="preview-title" className="py-10 sm:py-14 scroll-mt-4">
      <div className="flex flex-wrap justify-between items-center gap-5">
        <div>
          <h2 id="preview-title" className="font-display font-bold tracking-tight text-3xl">Clima por zona</h2>
          <p className="mt-1 text-sm opacity-75">Datos de ejemplo · Lectura de las 14:00</p>
        </div>
        <div className="flex flex-wrap gap-3 items-center text-sm font-medium">
          <CustomSelect aria-label="Zona de cultivo" value={index} onChange={e => setIndex(Number(e.target.value))}
            className="max-w-full h-11 px-3 border border-current/25 rounded-xl bg-white dark:bg-[#20392d] cursor-pointer">
            {DEMO_ZONES.map(({name}, i) => <option key={name} value={i}>{name}</option>)}
          </CustomSelect>
          <button type="button" aria-pressed={alert} onClick={() => setAlert(!alert)}
            className="flex items-center gap-2 h-11 px-3 cursor-pointer rounded-xl border border-current/25 hover:bg-current/5">
            <span className={alert ? 'rounded-full p-1 w-9 bg-orange-700' : 'rounded-full p-1 w-9 bg-slate-500'}>
              <span className={'block size-3.5 rounded-full bg-white transition-transform ' + (alert ? 'translate-x-3.5' : '')} />
            </span>
            Simular alerta
          </button>
        </div>
      </div>
      <div className="mt-6 grid md:grid-cols-2 gap-4" aria-live="polite">
        {metrics.map(({key, label, unit, range, Icon}) => {
          const values = series.map(point => point[key]);
          const min = Math.min(...values);
          const spread = Math.max(...values) - min || 1;
          const y = (value: number) => 62 - 50 * (value - min) / spread;
          const points = values.map((v, i) => `${i * 40},${y(v)}`).join(' ');
          return (
            <article key={key} className="bg-white dark:bg-[#1c3026] rounded-2xl border border-current/10 p-5 sm:p-7">
              <h3 className="flex items-center gap-2 text-sm font-semibold"><Icon size={18} />{label}</h3>
              <div className="flex items-center justify-between gap-3 mt-3">
                <strong className="text-3xl sm:text-4xl tracking-tight whitespace-nowrap">
                  {reading[key].toFixed(1).replace('.', ',')} {unit}
                </strong>
                <svg viewBox="-5 0 210 74" aria-hidden="true" className={'w-[44%] ' + (alert ? 'text-orange-600' : key === 'temp' ? 'text-emerald-600' : 'text-sky-600')}>
                  <polygon points={`0,74 ${points} 200,74`} fill="currentColor" opacity=".09" />
                  <polyline points={points} fill="none" stroke="currentColor" strokeWidth="3" strokeLinejoin="round" />
                  <circle cx="120" cy={y(reading[key])} r="5" fill="currentColor" />
                </svg>
              </div>
              <p className="mt-2 text-sm opacity-75">Rango esperado · {zone[range]}</p>
            </article>
          );
        })}
      </div>
      <p role="status" className="flex gap-2 items-center mt-5 text-sm font-medium">
        {alert ? <><TriangleAlert className="shrink-0 text-orange-600" size={18}/>Temperatura alta y humedad fuera del rango esperado. Revisa la zona.</>
          : <><CircleCheck size={18}/>Ambas lecturas están dentro del rango esperado.</>}
      </p>
      <details className="mt-6 border-t border-current/15 pt-4 text-sm">
        <summary className="cursor-pointer font-semibold">Ver lecturas del día</summary>
        <table className="w-full text-left mt-4 tabular-nums">
          <thead><tr><th>Hora</th><th>Temperatura</th><th>Humedad</th></tr></thead>
          <tbody>{series.map(p => <tr key={p.time} className="border-t border-current/10">
            <td className="py-2">{p.time}</td><td>{p.temp.toLocaleString('es-ES')} °C</td><td>{p.hum.toLocaleString('es-ES')} %</td>
          </tr>)}</tbody>
        </table>
      </details>
    </section>
  );
}

export function EnvironmentalLandingPage({onEnterSystem, authenticated}: {onEnterSystem: () => void; authenticated: boolean}) {
  return (
    <div className="min-h-screen bg-[#f6f8f4] text-[#173e30] dark:bg-[#101d17] dark:text-[#edf5ee]">
      <div className="max-w-[1360px] mx-auto px-4 sm:px-8 lg:px-12">
        <header className="flex items-center justify-between gap-2 py-5 sm:py-6">
          <SimoaLogo className="w-[31%] max-w-36 h-auto" />
          <div className="flex items-center gap-3 sm:gap-5">
            <ThemeToggle />
            <button onClick={onEnterSystem} className="flex items-center gap-2 rounded-full bg-[#164734] text-white dark:bg-[#c8efae] dark:text-[#143829] px-4 sm:px-6 h-11 text-sm font-semibold hover:opacity-85 cursor-pointer">
              {authenticated || import.meta.env.MODE === "demo" ? "Abrir panel" : "Iniciar sesión"} <ArrowUpRight size={17} className="hidden sm:block" />
            </button>
          </div>
        </header>
        <main>
          <section className="relative isolate overflow-hidden rounded-3xl bg-[#0d3022] text-white">
            <img src="/assets/images/simoa-greenhouse.webp" fetchPriority="high" alt="" className="absolute inset-0 -z-20 size-full object-cover object-[81%_center]" />
            <div className="absolute inset-0 -z-10 bg-linear-to-t from-[#062819] via-[#062819]/85 to-transparent sm:bg-linear-to-r sm:via-[#062819]/70 sm:to-transparent" />
            <div className="px-6 pb-8 pt-44 sm:p-12 lg:p-20">
              <h1 className="font-display font-bold text-[clamp(2.2rem,5.1vw,4.6rem)] leading-[1.05] tracking-[-0.045em]">Tu invernadero<br/>en tiempo real</h1>
              <p className="mt-5 max-w-md sm:w-[58%] text-base sm:text-lg leading-relaxed">Consulta la temperatura y la humedad de cada zona y recibe alertas cuando salgan del rango esperado.</p>
              <a href="#demostracion" className="mt-7 inline-flex gap-3 items-center rounded-full bg-[#d2f3ac] text-[#123928] px-6 py-3.5 font-semibold text-sm hover:bg-white">Ver demostración <ArrowDown size={17}/></a>
            </div>
          </section>
          <ZonePreview />
        </main>
      </div>
    </div>
  );
}
