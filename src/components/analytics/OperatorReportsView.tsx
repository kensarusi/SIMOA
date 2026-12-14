import { CustomSelect } from '../common/CustomSelect';
import React, { useState } from 'react';
import { Download, FileSpreadsheet, FileText, Loader2 } from 'lucide-react';
import { Ubicacion } from '../../types/iot';
import { downloadEnvironmentalReport } from '../../services/reportService';
import { ResponsiveFilters } from '../common/ResponsiveFilters';
import { ModuleHeader, SectionCard } from '../common/ConsolePrimitives';

interface OperatorReportsViewProps {
  locations: Ubicacion[];
  selectedLocationId: string;
}

function getDefaultDates() {
  const end = new Date();
  const start = new Date(end.getTime() - 7 * 24 * 60 * 60 * 1000);
  const fmt = (d: Date) => d.toISOString().slice(0, 10);
  return { start: fmt(start), end: fmt(end) };
}

export const OperatorReportsView: React.FC<OperatorReportsViewProps> = ({
  locations,
  selectedLocationId,
}) => {
  const defaults = getDefaultDates();
  const [ubicacionId, setUbicacionId] = useState<string>(selectedLocationId || 'ALL');
  const [fechaInicio, setFechaInicio] = useState<string>(defaults.start);
  const [fechaFin, setFechaFin] = useState<string>(defaults.end);
  const [formato, setFormato] = useState<'pdf' | 'excel'>('pdf');
  const [loading, setLoading] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const handleDownload = async () => {
    setLoading(true);
    setFeedback(null);
    try {
      const result = await downloadEnvironmentalReport({
        formato,
        fecha_inicio: fechaInicio,
        fecha_fin: fechaFin,
        ubicacion_id: ubicacionId !== 'ALL' ? ubicacionId : undefined,
      });
      setFeedback({
        type: 'ok',
        text: `Reporte descargado correctamente (${result.filename}).`,
      });
    } catch (err: any) {
      setFeedback({
        type: 'err',
        text: err?.message || 'No fue posible generar el reporte en el rango seleccionado.',
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6 pb-8 simoa-module-enter">
      <ModuleHeader
        eyebrow="Operación agrícola"
        title="Reportes ambientales"
        description="Genera y descarga informes consolidados de temperatura, humedad y alertas de tus invernaderos."
        icon={<FileText className="w-5 h-5" />}
      />

      <ResponsiveFilters label="Configurar informe">
        <SectionCard
          title="Configurar informe"
          description="Selecciona la zona, el periodo de consulta y el formato de descarga."
          icon={<Download className="w-4 h-4" />}
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <label className="space-y-1.5 text-xs font-semibold text-[var(--text-primary)]">
              <span>Zona del invernadero</span>
              <CustomSelect
                value={ubicacionId}
                onChange={(e) => setUbicacionId(e.target.value)}
                className="w-full apple-pill-select px-3 py-2 text-sm"
              >
                <option value="ALL">Todas las zonas</option>
                {locations.map((loc) => (
                  <option key={loc.id_ubicacion} value={loc.id_ubicacion}>
                    {loc.nombre}
                  </option>
                ))}
              </CustomSelect>
            </label>

            <label className="space-y-1.5 text-xs font-semibold text-[var(--text-primary)]">
              <span>Fecha inicial</span>
              <input
                type="date"
                value={fechaInicio}
                onChange={(e) => setFechaInicio(e.target.value)}
                className="w-full apple-pill-input px-3 py-2 text-sm"
              />
            </label>

            <label className="space-y-1.5 text-xs font-semibold text-[var(--text-primary)]">
              <span>Fecha final</span>
              <input
                type="date"
                value={fechaFin}
                onChange={(e) => setFechaFin(e.target.value)}
                className="w-full apple-pill-input px-3 py-2 text-sm"
              />
            </label>

            <label className="space-y-1.5 text-xs font-semibold text-[var(--text-primary)]">
              <span>Formato</span>
              <CustomSelect
                value={formato}
                onChange={(e) => setFormato(e.target.value as 'pdf' | 'excel')}
                className="w-full apple-pill-select px-3 py-2 text-sm"
              >
                <option value="pdf">Documento PDF</option>
                <option value="excel">Hoja de cálculo Excel (.xlsx)</option>
              </CustomSelect>
            </label>
          </div>

          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-[#E6EBE1] dark:border-[#35483C]">
            <p className="simoa-caption">
              Incluye resumen de condiciones, cumplimiento de rangos ideales y registro de alertas.
            </p>
            <button
              type="button"
              disabled={loading}
              onClick={() => void handleDownload()}
              className="simoa-btn-primary px-5 py-2.5 text-sm inline-flex items-center gap-2 cursor-pointer"
            >
              {loading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : formato === 'pdf' ? (
                <FileText className="w-4 h-4" />
              ) : (
                <FileSpreadsheet className="w-4 h-4" />
              )}
              <span>{loading ? 'Generando reporte...' : 'Descargar reporte'}</span>
            </button>
          </div>

          {feedback && (
            <div
              role="status"
              className={`mt-4 p-3.5 rounded-xl border text-xs font-semibold ${
                feedback.type === 'ok'
                  ? 'bg-emerald-50 dark:bg-[#86EFAC]/15 border-emerald-200 dark:border-[#86EFAC]/35 text-[var(--text-success)]'
                  : 'bg-red-50 dark:bg-[#FCA5A5]/15 border-red-200 dark:border-[#FCA5A5]/35 text-[var(--text-danger)]'
              }`}
            >
              {feedback.text}
            </div>
          )}
        </SectionCard>
      </ResponsiveFilters>
    </div>
  );
};
