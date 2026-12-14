// La demo comparte el generador de Python. Los tiempos son relativos al inicio de la visita.
type Scenario = {
  zones: Record<string, {nombre:string; codigo_area:string; tipo:string; temp_min:number; temp_max:number; hum_min:number; hum_max:number}>;
  devices: [string,string,string,string,string,string,string,number,number][];
  sensors: [string,string,string,string,string,string,string][];
  alerts: [string,string,string,string,string,string,string,number,number,string,string,string,number,string|null,string|null,string|null][];
  history: Record<string, [number,number,number,number|null,number][]>;
};

function prepare(data: Scenario) {
  const now = Date.now();
  const ago = (seconds:number) => new Date(now - seconds * 1000).toISOString();
  const greenhouse = {invernadero_id:'inv-simoa-demo-01', nombre:'Invernadero Principal Demo', estado:'ACTIVO'};
  const zones = Object.entries(data.zones).map(([ubicacion_id, config]) =>
    ({...config, ubicacion_id, invernadero_id:greenhouse.invernadero_id, estado:'ACTIVA'}));
  const devices = data.devices.map(([id_dispositivo,codigo,nombre,mac_address,ubicacion_id,firmware_version,estado,rssi_dbm,seconds]) =>
    ({id_dispositivo,codigo,nombre,mac_address,ubicacion_id,firmware_version,estado,rssi_dbm,
      tipo:'ESP32', ubicacion:data.zones[ubicacion_id].nombre, activo_administrativamente:true,
      estado_conectividad:estado, es_virtual:true, ultimo_ping:ago(seconds), tiempo_silencio_segundos:seconds}));
  const sensors = data.sensors.map(([id_sensor,dispositivo_id,identificador,modelo,estado,fecha_instalacion,ultima_calibracion]) => {
    const device = devices.find(d => d.id_dispositivo === dispositivo_id)!;
    const variables_medidas = [{variable:'temperatura',unidad:'°C'},{variable:'humedad',unidad:'%RH'}];
    if (modelo === 'BME280') variables_medidas.push({variable:'presion',unidad:'hPa'});
    return {id_sensor,dispositivo_id,identificador,modelo,estado,fecha_instalacion,ultima_calibracion,variables_medidas,
      dispositivo_nombre:device.nombre, dispositivo_codigo:device.codigo, ubicacion_id:device.ubicacion_id,
      ubicacion_nombre:device.ubicacion, historial_mediciones_count:data.history[id_sensor]?.length ?? 0};
  });
  const source = (s:typeof sensors[number]) => ({
    sensor_id:s.id_sensor, sensor_identificador:s.identificador, sensor_modelo:s.modelo, sensor_estado:s.estado,
    dispositivo_id:s.dispositivo_id, dispositivo_nombre:s.dispositivo_nombre, dispositivo_codigo:s.dispositivo_codigo,
    ubicacion_id:s.ubicacion_id, ubicacion_nombre:s.ubicacion_nombre,
  });
  const alerts = data.alerts.map(([id_alerta,,sensor,,tipo,variable,condicion,valor_detectado,umbral_superado,
    severidad,estado,mensaje,hours,atendido_por,accion_correctiva,causa_raiz]) => ({
      ...source(sensors.find(s => s.id_sensor === sensor)!), id_alerta,tipo,variable,condicion,valor_detectado,
      umbral_superado,severidad,estado,mensaje,atendido_por,accion_correctiva,causa_raiz,fecha_hora:ago(hours*3600),
    }));
  const rows = sensors.flatMap((s,index) => {
    const info = source(s);
    return (data.history[s.id_sensor] ?? []).map(([seconds,temperatura,humedad,presion,out],i) => ({
      ...info, id_medicion:(index+1)*10000-i, temperatura,humedad,presion,fecha_hora_utc:ago(seconds),
      estado_evaluacion:out ? 'Fuera de umbral' : 'Conforme', es_simulada:true,
    }));
  }).sort((a,b) => b.fecha_hora_utc.localeCompare(a.fecha_hora_utc));
  return {zones,greenhouse,devices,sensors,alerts,rows};
}
function stats(values: number[]) {
  if (!values.length) return null;
  const promedio = values.reduce((a,b) => a+b) / values.length;
  const variance = values.reduce((total, v) => total + (v-promedio)**2, 0) / values.length;
  return {muestras: values.length, promedio, minimo: Math.min(...values), maximo: Math.max(...values),
    desviacion_estandar: Number(Math.sqrt(variance).toFixed(2))};
}

export function installPreview() {
  const role = new URLSearchParams(location.search).get('perfil');
  const profile = role === 'admin' || role === 'operador' ? {
    id_usuario: 1, nombre: 'Demo', correo: 'demo@example.org', estado: 'activo',
    rol: role === 'admin' ? 'Administrador' : 'Operador',
  } : null;
  const nativeFetch = window.fetch.bind(window);
  let scenario: Promise<ReturnType<typeof prepare>> | undefined;
  window.fetch = async (input, init) => {
    const {pathname:path, searchParams:query} = new URL(input instanceof Request ? input.url : String(input),location.href);
    if (!path.startsWith('/api/')) return nativeFetch(input,init);
    if (path === '/api/auth/logout') { location.replace('/'); return Response.json({}); }
    if (path === '/api/auth/me') return Response.json(profile,{status:profile ? 200 : 401});
    if ((init?.method ?? (input instanceof Request ? input.method : 'GET')) !== 'GET' || path.includes('/reportes/')) {
      return Response.json({detail:'Vista previa de solo lectura. Esta acción requiere el servidor Python.'},{status:403});
    }
    scenario ??= nativeFetch('/escenario.json').then(r => r.json()).then(prepare);
    const {zones,greenhouse,devices,sensors,alerts,rows:history} = await scenario;
    const matches = (row: {ubicacion_id:string; dispositivo_id:string; sensor_id:string}) =>
      (['ubicacion_id','dispositivo_id','sensor_id'] as const).every(k => !query.get(k) || query.get(k) === row[k]);
    function list<T>(all:T[]) {
      const page = Math.max(1,Number(query.get('page')) || 1);
      const page_size = Math.max(1,Number(query.get('page_size')) || 100);
      return {items:all.slice((page-1)*page_size,page*page_size),total:all.length,page,page_size,
        total_pages:Math.ceil(all.length/page_size),total_records:all.length};
    }
    if (path === '/api/alertas') {
      const filtered = alerts.filter(a => matches(a) && (['estado','severidad','tipo','variable'] as const)
        .every(k => !query.get(k) || query.get(k) === a[k]));
      const count = (state:string) => filtered.filter(a=>a.estado===state).length;
      const critical = filtered.filter(a=>a.severidad==='CRITICA');
      const result = list(filtered);
      return Response.json({...result,alertas:result.items,resumen:{total:filtered.length,
        pendientes:count('PENDIENTE'),atendidas:count('ATENDIDA'),resueltas:count('RESUELTA'),
        criticas:critical.length,criticas_activas:critical.filter(a=>a.estado!=='RESUELTA').length,
        activas:filtered.length-count('RESUELTA')}});
    }
    const detail = alerts.find(a=>path==='/api/alertas/'+a.id_alerta);
    if (detail) return Response.json({alerta:detail});
    if (path.endsWith('-actual')) {
      const r = history.find(r=>r.ubicacion_id===path.split('/')[4] && matches(r));
      if (!r) return Response.json({datos_recientes:false});
      const z = zones.find(z=>z.ubicacion_id===r.ubicacion_id)!;
      const state = (v:number,min:number,max:number)=> v<min || v>max ? 'FUERA DE RANGO':'NOMINAL';
      return Response.json({...z,...r,datos_recientes:true,temperatura_actual:r.temperatura,humedad_actual:r.humedad,
        estado_operativo:devices.find(d=>d.id_dispositivo===r.dispositivo_id)?.estado,
        estado_termico:state(r.temperatura,z.temp_min,z.temp_max), estado_humedad:state(r.humedad,z.hum_min,z.hum_max),
        antiguedad_max_segundos:900});
    }
    if (path === '/api/ia/diagnostico') {
      const event = alerts.find(a=>a.tipo==='ANOMALIA_IA' && matches(a));
      if (!event) return Response.json(null);
      return Response.json({...event,es_anomalia:true,tipo_anomalia:event.condicion,
        [event.variable]:event.valor_detectado,metodo:'DEMO',modelo_version:'Escenario original',
        explicacion:event.mensaje,posibles_causas:[],recomendaciones:[]});
    }
    if (path === '/api/mediciones/historico' || path === '/api/mediciones/tendencias') {
      const start = Date.parse(query.get('fecha_inicio') || '') || 0;
      const end = Date.parse(query.get('fecha_fin') || '') || Infinity;
      const rows = history.filter(r=>matches(r) && Date.parse(r.fecha_hora_utc)>=start && Date.parse(r.fecha_hora_utc)<=end);
      if (path.endsWith('/tendencias')) {
        const z = zones.find(z=>z.ubicacion_id===rows[0]?.ubicacion_id);
        const stride = Math.max(1,Math.ceil(rows.length/(Number(query.get('max_points')) || 240)));
        const series = rows.filter((_,i)=>i%stride===0).reverse();
        return Response.json({series,total_retornados:series.length,total_original:rows.length,
          limites:z && {temperatura:{min:z.temp_min,max:z.temp_max},humedad:{min:z.hum_min,max:z.hum_max}}});
      }
      const conformes = rows.filter(r=>r.estado_evaluacion==='Conforme').length;
      return Response.json({...list(rows), estadisticas: {
        total_registros_filtrados: rows.length, temperatura: stats(rows.map(r => r.temperatura)), humedad: stats(rows.map(r => r.humedad)),
        cumplimiento: { porcentaje: rows.length ? 100 * conformes / rows.length : null, mediciones_evaluables: rows.length, mediciones_conformes: conformes },
      }});
    }
    const responses:Record<string,unknown> = {
      '/api/auth/users':[profile],'/api/auth/preferences':{tema:'auto'},'/api/invernaderos':list([greenhouse]),
      '/api/ubicaciones':list(zones),'/api/dispositivos':list(devices),'/api/sensores':list(sensors),
    };
    return Response.json(responses[path] ?? list([]));
  };
  Object.defineProperty(window,'EventSource',{value:class extends EventTarget { close() {} }});
}
