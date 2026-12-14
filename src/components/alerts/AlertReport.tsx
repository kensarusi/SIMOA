import { useEffect, useState } from 'react';
import type { Alerta } from '../../types/iot';
import { alertGuidance, hasReturnedToRange } from '../../services/alertGuidance';
import { fetchLocationHumidity, fetchLocationTemperature } from '../../services/sensorService';

export function AlertReport({ alert }: { alert: Alerta }) {
  const guide = alertGuidance(alert);
  const [recovered, setRecovered] = useState(false);
  const resolved = alert.estado === 'RESUELTA';
  useEffect(() => {
    let active = true;
    setRecovered(false);
    if (resolved || alert.tipo !== 'LIMITE_SUPERADO' || !alert.ubicacion_id) return;
    async function checkReading() {
      const temp = alert.variable_alterada === 'temperatura' ? await fetchLocationTemperature(alert.ubicacion_id) : null;
      const hum = alert.variable_alterada === 'humedad' ? await fetchLocationHumidity(alert.ubicacion_id) : null;
      if (active) setRecovered(hasReturnedToRange(alert, temp, hum));
    }
    void checkReading().catch(() => { if (active) setRecovered(false); });
    return () => { active = false; };
  }, [alert, resolved]);

  return (
    <section aria-label="Informe del aviso" className="space-y-3 text-sm leading-relaxed text-bark">
      <div>
        <h4 className="font-semibold text-base">{guide.summary ?? alert.mensaje}</h4>
        {guide.comparison && <p>{guide.comparison}</p>}
      </div>
      {recovered && <p role="status" className="font-medium text-emerald-800 dark:text-emerald-200">
        Una lectura posterior volvió al rango. Confirma que se mantenga estable antes de cerrar el aviso.
      </p>}
      <div>
        <h5 className="font-semibold">{resolved ? 'Cómo prevenir otro incidente' : recovered ? 'Qué revisar si se repite' : 'Qué revisar'}</h5>
        <p>{guide.action}</p>
      </div>
      {!resolved && !recovered && <div><h5 className="font-semibold">Cómo comprobar la mejora</h5><p>{guide.check}</p></div>}
    </section>
  );
}
