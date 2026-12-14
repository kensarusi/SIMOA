import { CustomSelect } from '../common/CustomSelect';
import { useEffect, useState } from 'react';
import { ArrowUpRight, Bell, CheckCircle2, Cpu, Sprout, Thermometer } from 'lucide-react';
import { alertGuidance, hasReturnedToRange } from '../../services/alertGuidance';
import { useSiteDataVersion } from '../../services/siteData';
import { fetchSensores, type SensorDTO } from '../../services/sensorService';
import type { DeviceConnectivity } from '../../services/deviceService';
import type { Alerta, Ubicacion, UserRole } from '../../types/iot';
import { useZoneReadings } from './useZoneReadings';
import { ClimateCard } from './ClimateCard';

interface Props {
  locationStatus: 'loading' | 'ready' | 'error';
  retryLocations: () => void;
  locations: Ubicacion[];
  selectedLocationId: string;
  onSelectLocation: (id: string) => void;
  connectivity: DeviceConnectivity[] | null;
  activeAlerts: Alerta[];
  onOpenAlertModal: (alert: Alerta) => void;
  userRole: UserRole;
  onNavigateTab: (tab: string) => void;
}

type Greenhouse = { invernadero_id: string; nombre: string };

export function LiveTelemetryView(props: Props) {
  const { locations, selectedLocationId, onSelectLocation, userRole, onNavigateTab } = props;
  const [houses, setHouses] = useState<Greenhouse[]>([]);
  const [sensors, setSensors] = useState<SensorDTO[] | null>(null);
  const locationsRevision = useSiteDataVersion('ubicaciones');
  const sensorsRevision = useSiteDataVersion('ubicaciones', 'dispositivos', 'sensores');
  const revision = useSiteDataVersion('ubicaciones', 'dispositivos', 'sensores', 'umbrales');
  const admin = userRole === 'admin';
  useEffect(() => {
    let active = true;
    fetch('/api/invernaderos', {credentials:'include'}).then(r => r.ok ? r.json() : null)
      .then(data => { if (active) setHouses(data?.items ?? []); }).catch(() => {});
    return () => { active = false; };
  }, [locationsRevision]);

  useEffect(() => {
    let active = true;
    if (admin) fetchSensores().then(data => { if (active) setSensors(data.items); })
      .catch(() => { if (active) setSensors(null); });
    return () => { active = false; };
  }, [sensorsRevision, admin]);

  const zone = locations.find(l => l.id_ubicacion === selectedLocationId) ?? locations[0];
  if (props.locationStatus === 'loading') return <p role="status" className="text-bark p-6">Consultando zonas…</p>;
  if (props.locationStatus === 'error') return <section role="alert" className="text-bark p-6 space-y-3">
    <p>No pudimos consultar las zonas. Comprueba la conexión antes de continuar.</p>
    <button className="simoa-btn-primary" onClick={props.retryLocations}>Reintentar</button>
  </section>;
  if (!zone) return <section className="text-center bg-white dark:bg-[#1d2b23] text-bark rounded-2xl p-8 space-y-4">
    <Sprout className="mx-auto"/>
    <h1 className="font-semibold text-xl">Sin zonas disponibles</h1>
    {admin ? <button className="simoa-btn-primary" onClick={() => onNavigateTab('locations')}>Gestionar invernaderos y zonas</button>
      : <p>Consulta con el administrador si ya tienes una zona asignada.</p>}
  </section>;

  const house = (l: Ubicacion) => houses.find(h => h.invernadero_id === l.invernadero_id)?.nombre;
  const open = props.activeAlerts.filter(a => a.estado !== 'RESUELTA');
  const count = (l: Ubicacion) => open.filter(a => a.ubicacion_id === l.id_ubicacion).length;
  return <div className="space-y-4 text-[#173d2e] dark:text-[#edf5ee]">
    <header className="relative isolate overflow-hidden rounded-2xl bg-[#123927] text-white p-5 sm:p-8 flex flex-wrap items-end justify-between gap-4">
      <img src="/assets/images/module-greenhouse-zones.webp" alt="" className="absolute inset-0 -z-20 w-full h-full object-cover object-center"/>
      <div className="absolute inset-0 -z-10 bg-linear-to-r from-[#092c1f]/95 via-[#113825]/75 to-[#132b1a]/25"/>
      <div>
        <div className="flex gap-2 items-center text-sm font-medium text-[#e1f5ce]"><Sprout size={18}/>{house(zone) || 'Mi invernadero'}</div>
        <h1 className="text-white text-3xl sm:text-4xl font-display font-bold tracking-tight mt-2 break-words">{zone.nombre}</h1>
      </div>
      {locations.length > 1 && <CustomSelect aria-label="Seleccionar zona" value=""
        className="w-36 max-w-full min-w-0 rounded-xl bg-white text-[#164734] text-sm font-medium px-3 h-11 cursor-pointer"
        onChange={e => onSelectLocation(e.target.value)}>
        <option value="" disabled hidden>Cambiar zona</option>
        {locations.map(l => <option key={l.id_ubicacion} value={l.id_ubicacion}>
          {houses.length > 1 ? (house(l) || l.codigo_area) + ' · ' : ''}{l.nombre}{count(l) ? ' (' + count(l) + ')' : ''}
        </option>)}
      </CustomSelect>}
    </header>
    <ZonePanel key={zone.id_ubicacion} {...props} zone={zone} revision={revision} sensors={sensors} activeAlerts={open}/>
  </div>;
}

function ZonePanel({zone, revision, sensors, connectivity, activeAlerts, onNavigateTab, onOpenAlertModal,
  userRole, locations, onSelectLocation}: Props & {zone: Ubicacion; revision: string; sensors: SensorDTO[] | null}) {
  const id = zone.id_ubicacion;
  const {temp, hum, tempFresh, humFresh, series} = useZoneReadings(id, revision);
  const available = (device?: string | null) => {
    const record = connectivity?.find(d => d.id_dispositivo === device);
    return record ? ['ONLINE', 'ADVERTENCIA'].includes(record.estado) : userRole === 'cliente' || !device;
  };
  const t = tempFresh && available(temp?.dispositivo_id) ? temp : null;
  const h = humFresh && available(hum?.dispositivo_id) ? hum : null;
  const local = activeAlerts.filter(a => a.ubicacion_id === id);
  const priority = local.find(a => a.nivel === 'CRITICA') ?? local[0];
  const recovered = hasReturnedToRange(priority, t, h);
  const others = locations.filter(l => l.id_ubicacion !== id && activeAlerts.some(a => a.ubicacion_id === l.id_ubicacion));
  const critical = (zoneId: string) => activeAlerts.some(a => a.ubicacion_id === zoneId && a.nivel === 'CRITICA');
  others.sort((a,b) => Number(critical(b.id_ubicacion)) - Number(critical(a.id_ubicacion)));
  const devices = connectivity?.filter(d => d.ubicacion_id === id && d.estado !== 'INACTIVO');
  const probes = sensors?.filter(s => s.ubicacion_id === id);
  const guide = priority && alertGuidance(priority);

  return <>
    {priority && guide && <section aria-label="Aviso prioritario" className="flex flex-wrap items-center gap-3 p-4 sm:px-6 rounded-2xl border border-[#e6d5b8] bg-[#fff9ed] text-[#57391c] dark:bg-[#30291f] dark:border-[#655439] dark:text-[#ffe7bf]">
      <Bell size={20} className="self-start mt-1"/>
      <div className="flex-1 min-w-[min(100%,14rem)]">
        <h2 className="font-semibold text-sm">{priority.nivel === 'CRITICA' ? 'Crítica · ' : ''}{guide.summary ?? priority.mensaje}</h2>
        <time dateTime={priority.fecha_hora} className="text-xs opacity-85">
          Aviso del {new Date(priority.fecha_hora).toLocaleString('es-CO', {day:'numeric', month:'short', hour:'2-digit', minute:'2-digit', hourCycle:'h23'})}
        </time>
        <p className="text-sm mt-1">{recovered ? 'La lectura volvió al rango. Confirma que se mantenga estable antes de cerrar el aviso.' : guide.action}</p>
      </div>
      <button onClick={() => onOpenAlertModal(priority)} className="inline-flex items-center gap-2 rounded-full px-4 min-h-11 text-sm font-semibold bg-[#164734] hover:bg-[#235b42] text-white cursor-pointer">
        Ver informe <ArrowUpRight size={16}/>
      </button>
    </section>}
    <section aria-label="Temperatura y humedad en tiempo real" className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      <ClimateCard metric="temperatura" value={t?.temperatura_actual ?? null} min={temp?.temp_min ?? null}
        max={temp?.temp_max ?? null} time={t?.fecha_hora_utc ?? null} series={series} sensorId={temp?.sensor_id}/>
      <ClimateCard metric="humedad" value={h?.humedad_actual ?? null} min={hum?.hum_min ?? null}
        max={hum?.hum_max ?? null} time={h?.fecha_hora_utc ?? null} series={series} sensorId={hum?.sensor_id}/>
    </section>
    <section className="rounded-2xl bg-white dark:bg-[#1d2b23] border border-current/10 divide-y divide-current/10 text-sm">
      <div className="flex flex-wrap items-center gap-3 px-4 sm:px-6 py-3">
        {local.length ? <Bell size={18}/> : <CheckCircle2 size={18}/>}
        <span className="font-medium">{local.length ? (local.length === 1 ? '1 aviso abierto' : local.length + ' avisos abiertos') : 'Sin avisos abiertos'} en esta zona</span>
        <button className="ml-auto min-h-10 inline-flex items-center gap-1 font-semibold cursor-pointer hover:underline" onClick={() => onNavigateTab('alerts')}>Todas las alertas <ArrowUpRight size={16}/></button>
      </div>
      {others.length > 0 && <div className="flex items-center flex-wrap gap-2 px-4 sm:px-6 py-3">
        <span>Otras zonas con avisos</span>
        {others.map(l => <button className="border border-current/25 rounded-full px-3 py-2 hover:underline cursor-pointer" key={l.id_ubicacion}
          onClick={() => onSelectLocation(l.id_ubicacion)}>{l.nombre}{critical(l.id_ubicacion) ? ' · Crítica' : ''}</button>)}
      </div>}
      {userRole === 'admin' && <div className="grid sm:grid-cols-2 divide-y sm:divide-y-0 sm:divide-x divide-current/10">
        <button className="flex items-center gap-3 text-left px-4 sm:px-6 py-5 cursor-pointer hover:underline" onClick={() => onNavigateTab('devices')}>
          <Cpu size={18}/>Dispositivos conectados <b className="ml-auto">{devices ? devices.filter(d => d.estado === 'ONLINE').length + '/' + devices.length : '—'}</b><ArrowUpRight size={16}/>
        </button>
        <button className="flex items-center gap-3 text-left px-4 sm:px-6 py-5 cursor-pointer hover:underline" onClick={() => onNavigateTab('sensors')}>
          <Thermometer size={18}/>Sensores activos <b className="ml-auto">{probes ? probes.filter(s => s.estado === 'ACTIVO').length + '/' + probes.length : '—'}</b><ArrowUpRight size={16}/>
        </button>
      </div>}
    </section>
  </>;
}
