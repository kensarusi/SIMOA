import { CustomSelect } from '../common/CustomSelect';
import { AlertReport } from './AlertReport';
import { alertGuidance } from '../../services/alertGuidance';
import { ResponsiveFilters } from '../common/ResponsiveFilters';
import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useSiteDataVersion } from '../../services/siteData';
import {
  AlertTriangle,
  AlertOctagon,
  CheckCircle2,
  Clock,
  Filter,
  Check,
  Search,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  Loader2,
  History,
  Eye,
  X,
  ShieldAlert,
} from 'lucide-react';
import { ModuleHeader, StatKpiCard, EmptyStateCard } from '../common/ConsolePrimitives';
import { Alerta, AlertState, Ubicacion, Dispositivo, Usuario } from '../../types/iot';
import { useDebounce } from '../../hooks/useDebounce';
import {
  AlertHistorialItemDTO,
  AlertResumenDTO,
  fetchAlertaDetail,
  fetchAlertaHistorial,
  fetchAlertasPaginated,
  LiveAlertRecord,
  updateAlertaEstado,
  validateAlertTransitionClient,
} from '../../services/alertService';

interface AlertsManagerProps {
  alerts: LiveAlertRecord[];
  locations: Ubicacion[];
  devices: Pick<Dispositivo, 'id_dispositivo' | 'nombre'>[];
  currentUser: Usuario;
  onAlertUpdated?: (updated: LiveAlertRecord) => void;
  onNotify?: (msg: string, type?: 'success' | 'alert') => void;
  selectedAlertForModal: Alerta | null;
  onCloseModal: () => void;
  onOpenModal: (alert: Alerta) => void;
}

const ESTADO_LABEL: Record<string, string> = {
  PENDIENTE: 'PENDIENTE',
  ATENDIDA: 'ATENDIDA',
  EN_ATENCION: 'ATENDIDA',
  RESUELTA: 'RESUELTA',
};

const ESTADO_STYLE: Record<string, string> = {
  PENDIENTE: 'bg-amber-100 text-amber-950 border border-amber-300',
  ATENDIDA: 'bg-slate-100 text-slate-800 border border-slate-300',
  RESUELTA: 'bg-canopy/15 text-canopy border border-canopy/40',
};

export const AlertsManager: React.FC<AlertsManagerProps> = React.memo(
  ({
    alerts: liveAlertsProp,
    locations,
    devices,
    currentUser,
    onAlertUpdated,
    onNotify,
    selectedAlertForModal,
    onCloseModal,
    onOpenModal,
  }) => {
    const alertsRevision = useSiteDataVersion('alertas', 'dispositivos', 'ubicaciones', 'sensores');
    const [items, setItems] = useState<LiveAlertRecord[]>([]);
    const [resumen, setResumen] = useState<AlertResumenDTO>({
      total: 0,
      pendientes: 0,
      atendidas: 0,
      resueltas: 0,
      criticas: 0,
      criticas_activas: 0,
      activas: 0,
    });
    const [page, setPage] = useState(1);
    const [totalPages, setTotalPages] = useState(0);
    const [totalRecords, setTotalRecords] = useState(0);
    const pageSize = 10;

    // Filtros backend RF-14
    const [filterStatus, setFilterStatus] = useState<'' | AlertState>('');
    const [filterSeverity, setFilterSeverity] = useState<'' | 'ADVERTENCIA' | 'CRITICA'>('');
    const [filterUbicacion, setFilterUbicacion] = useState('');
    const [filterDispositivo, setFilterDispositivo] = useState('');
    const [filterSensor, setFilterSensor] = useState('');
    const [fechaInicio, setFechaInicio] = useState('');
    const [fechaFin, setFechaFin] = useState('');
    const [searchQuery, setSearchQuery] = useState('');
    const debouncedSearch = useDebounce(searchQuery, 280);

    const [loading, setLoading] = useState(true);
    const [hasLoaded, setHasLoaded] = useState(false);
    const [loadError, setLoadError] = useState('');

    // Modal detalle + atención/resolución + historial RN-16
    const [detailAlert, setDetailAlert] = useState<LiveAlertRecord | null>(null);
    const [historial, setHistorial] = useState<AlertHistorialItemDTO[]>([]);
    const [loadingDetail, setLoadingDetail] = useState(false);

    const [targetState, setTargetState] = useState<'ATENDIDA' | 'RESUELTA'>('ATENDIDA');
    const [accionCorrectiva, setAccionCorrectiva] = useState('');
    const [causaRaiz, setCausaRaiz] = useState('');
    const [observaciones, setObservaciones] = useState('');
    const [formError, setFormError] = useState('');
    const [submitting, setSubmitting] = useState(false);
    const [conflictDetected, setConflictDetected] = useState(false);

    const query = {
      estado: filterStatus,
      severidad: filterSeverity,
      ubicacion_id: filterUbicacion || undefined,
      dispositivo_id: filterDispositivo || undefined,
      sensor_id: filterSensor || undefined,
      fecha_inicio: fechaInicio || undefined,
      fecha_fin: fechaFin || undefined,
      search: debouncedSearch,
      page,
      page_size: pageSize,
    };
    const queryKey = JSON.stringify(query);
    // SSE can update an existing alert without changing the array length.
    // Ignore equivalent snapshots, but refresh when any alert data changes.
    const liveAlertsKey = useMemo(() => JSON.stringify(liveAlertsProp), [liveAlertsProp]);
    const latestQuery = useRef({ query, key: queryKey });
    latestQuery.current = { query, key: queryKey };
    const revision = useRef(0);
    const inFlight = useRef<Promise<void> | null>(null);
    const mounted = useRef(true);

    const loadAlertsFromBackend = useCallback((): Promise<void> => {
      revision.current += 1;
      if (inFlight.current) return inFlight.current;
      setLoading(true);
      const run = async () => {
        let requestedRevision: number;
        let requestedKey: string;
        do {
          requestedRevision = revision.current;
          const current = latestQuery.current;
          requestedKey = current.key;
          try {
            const res = await fetchAlertasPaginated(current.query);
            if (!mounted.current) break;
            if (requestedRevision !== revision.current || requestedKey !== latestQuery.current.key) continue;
            setItems(res.alertas);
            setTotalPages(res.total_pages);
            setTotalRecords(res.total_records);
            setResumen(res.resumen);
            setHasLoaded(true);
            setLoadError('');
          } catch (err: any) {
            if (!mounted.current) break;
            if (requestedRevision === revision.current && requestedKey === latestQuery.current.key) {
              setLoadError(err?.message || 'Error al consultar la bitácora de alertas.');
            }
          }
        } while (mounted.current && (requestedRevision !== revision.current || requestedKey !== latestQuery.current.key));
        inFlight.current = null;
        if (mounted.current) setLoading(false);
      };
      const promise = run();
      inFlight.current = promise;
      return promise;
    }, []);

    useEffect(() => {
      mounted.current = true;
      return () => { mounted.current = false; };
    }, []);

    // Both the version watcher and SSE can report the same change. One effect
    // starts or coalesces a refresh using the latest committed filters.
    useEffect(() => {
      void loadAlertsFromBackend();
    }, [loadAlertsFromBackend, queryKey, alertsRevision, liveAlertsKey]);

    const dialog = React.useRef<HTMLDialogElement>(null);
    const detailRequest = React.useRef(0);
    const loadModalDetail = useCallback(async (alertaId: string) => {
      const request = ++detailRequest.current;
      setLoadingDetail(true);
      setFormError('');
      setConflictDetected(false);
      try {
        const [det, hist] = await Promise.all([
          fetchAlertaDetail(alertaId),
          fetchAlertaHistorial(alertaId),
        ]);
        if (detailRequest.current !== request) return;
        setDetailAlert(det);
        setHistorial(hist);
        setTargetState(det.estado === 'PENDIENTE' ? 'ATENDIDA' : 'RESUELTA');
        setAccionCorrectiva('');
        setCausaRaiz('');
        setObservaciones('');
      } catch (err: any) {
        if (detailRequest.current === request) setFormError(err?.message || 'No se pudo cargar el informe.');
      } finally {
        if (detailRequest.current === request) setLoadingDetail(false);
      }
    }, []);

    useEffect(() => {
      if (selectedAlertForModal) {
        dialog.current?.showModal();
        setDetailAlert(null);
        void loadModalDetail(selectedAlertForModal.id_alerta);
        return () => { detailRequest.current++; };
      } else {
        setDetailAlert(null);
        setHistorial([]);
      }
    }, [selectedAlertForModal, loadModalDetail]);

    const handleSubmitEstado = async (e: React.FormEvent) => {
      e.preventDefault();
      if (!detailAlert || submitting) return;
      setFormError('');
      setConflictDetected(false);

      const clientErr = validateAlertTransitionClient(detailAlert, targetState, accionCorrectiva);
      if (clientErr) {
        setFormError(clientErr);
        return;
      }

      setSubmitting(true);
      try {
        const res = await updateAlertaEstado(detailAlert.id_alerta, {
          estado_nuevo: targetState,
          accion_correctiva: accionCorrectiva.trim() || undefined,
          causa_raiz: causaRaiz.trim() || undefined,
          observaciones: observaciones.trim() || undefined,
          expected_version: detailAlert.version ?? 1,
        });
        setDetailAlert(res.alerta);
        onAlertUpdated?.(res.alerta);
        onNotify?.(res.message, 'success');
        const hist = await fetchAlertaHistorial(detailAlert.id_alerta);
        setHistorial(hist);
        setAccionCorrectiva('');
        setCausaRaiz('');
        setObservaciones('');
        await loadAlertsFromBackend();
      } catch (err: any) {
        if (err?.status === 409) {
          setConflictDetected(true);
        }
        setFormError(err?.message || 'No fue posible actualizar el estado de la alerta.');
      } finally {
        setSubmitting(false);
      }
    };

    const orNotRegistered = (val?: string | null) => (val && val.trim() ? val : 'No registrado');

    return (
      <div className="space-y-6">
        <ModuleHeader
          title="Alertas"
          description="Revisa los avisos pendientes y registra cómo se resolvieron."
          icon={<AlertTriangle className="w-5 h-5" />}
          actions={
            <button
              type="button"
              onClick={() => void loadAlertsFromBackend()}
              className="simoa-btn-secondary px-4 py-2 text-xs cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Actualizar historial</span>
            </button>
          }
          subTabs={[
            { id: '', label: 'Todas', badge: resumen.total },
            { id: 'PENDIENTE', label: 'Pendientes', badge: resumen.pendientes },
            { id: 'ATENDIDA', label: 'En atención', badge: resumen.atendidas },
            { id: 'RESUELTA', label: 'Resueltas', badge: resumen.resueltas },
          ]}
          activeSubTab={filterStatus}
          onSelectSubTab={(id) => {
            setFilterStatus(id as AlertState | '');
            setPage(1);
          }}
        />

        {/* Resumen KPI RF-14 */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5">
          <StatKpiCard
            label="Pendientes"
            value={resumen.pendientes}
            subtitle="Por revisar"
            icon={<Clock className="w-4 h-4" />}
            tone={resumen.pendientes > 0 ? 'warning' : 'neutral'}
          />
          <StatKpiCard
            label="En atención"
            value={resumen.atendidas}
            subtitle="En seguimiento"
            icon={<Eye className="w-4 h-4" />}
            tone="humidity"
          />
          <StatKpiCard
            label="Resueltas"
            value={resumen.resueltas}
            subtitle="Cerradas correctamente"
            icon={<CheckCircle2 className="w-4 h-4" />}
            tone="connectivity"
          />
          <StatKpiCard
            label="Críticas"
            value={resumen.criticas}
            subtitle="Prioridad alta"
            icon={<AlertOctagon className="w-4 h-4" />}
            tone={resumen.criticas > 0 ? 'danger' : 'neutral'}
          />
          <StatKpiCard
            label="Activas totales"
            value={resumen.activas}
            subtitle="Pendientes y en atención"
            icon={<AlertTriangle className="w-4 h-4" />}
            tone="forest"
          />
        </div>

        {/* Filtros combinados en backend */}
        <ResponsiveFilters>
          <div className="bg-white border border-[#D5DDD0] rounded-xl shadow-[0_1px_3px_rgba(22,71,52,0.04)] p-4 sm:p-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5 text-xs">
              <div className="relative">
                <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                <input
                  type="text"
                  aria-label="Buscar alertas"
                  placeholder="Buscar ID o mensaje..."
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setPage(1);
                  }}
                  className="apple-pill-input w-full pl-9 pr-3 py-1.5 text-xs"
                />
              </div>

              <div className="flex items-center gap-1.5">
                <Filter className="w-3.5 h-3.5 text-slate shrink-0" />
                <CustomSelect
                  aria-label="Filtrar por severidad"
                  value={filterSeverity}
                  onChange={(e) => {
                    setFilterSeverity(e.target.value as '' | 'ADVERTENCIA' | 'CRITICA');
                    setPage(1);
                  }}
                  className="apple-pill-select w-full py-1.5 text-xs"
                >
                  <option value="">Severidad: Todas</option>
                  <option value="CRITICA">CRÍTICA</option>
                  <option value="ADVERTENCIA">ADVERTENCIA</option>
                </CustomSelect>
              </div>

              <CustomSelect
                aria-label="Filtrar por ubicación"
                value={filterUbicacion}
                onChange={(e) => {
                  setFilterUbicacion(e.target.value);
                  setPage(1);
                }}
                className="apple-pill-select w-full py-1.5 text-xs"
              >
                <option value="">Ubicación: Todas</option>
                {locations.map((loc) => (
                  <option key={loc.id_ubicacion} value={loc.id_ubicacion}>
                    {loc.nombre}
                  </option>
                ))}
              </CustomSelect>

              <CustomSelect
                aria-label="Filtrar por dispositivo"
                value={filterDispositivo}
                onChange={(e) => {
                  setFilterDispositivo(e.target.value);
                  setFilterSensor('');
                  setPage(1);
                }}
                className="apple-pill-select w-full py-1.5 text-xs"
              >
                <option value="">Dispositivo: Todos</option>
                {devices.map((dev) => (
                  <option key={dev.id_dispositivo} value={dev.id_dispositivo}>
                    {dev.nombre}
                  </option>
                ))}
              </CustomSelect>

              <input
                type="date"
                aria-label="Fecha inicial"
                value={fechaInicio}
                onChange={(e) => {
                  setFechaInicio(e.target.value);
                  setPage(1);
                }}
                className="apple-pill-input w-full px-3 py-1.5 text-xs"
              />

              <input
                type="date"
                aria-label="Fecha final"
                value={fechaFin}
                onChange={(e) => {
                  setFechaFin(e.target.value);
                  setPage(1);
                }}
                className="apple-pill-input w-full px-3 py-1.5 text-xs"
              />
            </div>
          </div>
        </ResponsiveFilters>

        {loadError && (
          <div role="alert" className="p-4 rounded-[18px] bg-[#fdecec] border border-[#e2a6ac] text-xs text-[#7f1621] flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 shrink-0" />
            <span>{hasLoaded ? 'No se pudo actualizar; se muestran los últimos datos disponibles. ' : ''}{loadError}</span>
          </div>
        )}

        {/* Listado Paginado */}
        <div className="space-y-3">
          {hasLoaded && loading && <p role="status" className="sr-only">Actualizando alertas…</p>}
          {!hasLoaded && loading ? (
            <div className="bg-white border border-[#D5DDD0] rounded-xl p-10 flex items-center justify-center gap-2 text-xs text-slate-500 shadow-[0_1px_3px_rgba(22,71,52,0.04)]">
              <Loader2 className="w-5 h-5 animate-spin text-[#164734]" />
              <span>Consultando historial de alertas...</span>
            </div>
          ) : !hasLoaded && loadError ? null : items.length === 0 ? (
            <EmptyStateCard
              icon={<CheckCircle2 className="w-6 h-6" />}
              title="No hay alertas registradas con estos filtros"
              description="Todo se encuentra en orden. Puedes ajustar los criterios de búsqueda o el rango de fechas para revisar otros registros."
            />
          ) : (
            items.map((alt) => {
              const estadoNorm = ESTADO_LABEL[alt.estado] || alt.estado;
              return (
                <div
                  key={alt.id_alerta}
                  className={`relative overflow-hidden bg-white rounded-xl p-3 sm:p-5 shadow-[0_6px_22px_rgba(15,23,42,0.05)] transition-all border ${
                    alt.nivel === 'CRITICA' && estadoNorm !== 'RESUELTA'
                      ? 'border-red-200'
                      : estadoNorm === 'PENDIENTE'
                      ? 'border-amber-200'
                      : estadoNorm === 'ATENDIDA'
                      ? 'border-sky-200'
                      : 'border-[#D5DDD0] opacity-95'
                  }`}
                >
                  <div
                    className={`absolute top-0 bottom-0 left-0 w-1.5 ${
                      estadoNorm === 'RESUELTA'
                        ? 'bg-emerald-600'
                        : alt.nivel === 'CRITICA'
                        ? 'bg-red-600'
                        : 'bg-amber-500'
                    }`}
                  />
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pl-2">
                    <div className="flex items-start gap-3.5">
                      <div
                        className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 mt-0.5 ${
                          alt.nivel === 'CRITICA'
                            ? 'bg-red-50 text-red-600 border border-red-200'
                            : 'bg-amber-50 text-amber-600 border border-amber-200'
                        }`}
                      >
                        {alt.nivel === 'CRITICA' ? (
                          <AlertOctagon className="w-5 h-5" />
                        ) : (
                          <AlertTriangle className="w-5 h-5" />
                        )}
                      </div>

                      <div className="space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`text-xs font-semibold px-2 py-0.5 rounded-[5px] ${
                              alt.nivel === 'CRITICA'
                                ? 'bg-crimson-danger text-white'
                                : 'garden-badge garden-badge-warning'
                            }`}
                          >
                            {alt.nivel === 'CRITICA' ? 'Crítica' : 'Advertencia'}
                          </span>
                          <span
                            className={`text-xs font-semibold px-2 py-0.5 rounded-[5px] ${
                              ESTADO_STYLE[estadoNorm] || ''
                            }`}
                          >
                            {estadoNorm.charAt(0) + estadoNorm.slice(1).toLowerCase()}
                          </span>
                          <span className="text-[14px] font-semibold text-bark">
                            {alt.ubicacion_nombre || alt.ubicacion_id}
                          </span>
                          <time className="text-xs text-slate" dateTime={alt.fecha_hora}>
                            {new Date(alt.fecha_hora).toLocaleString('es-CO', {dateStyle:'medium',timeStyle:'short'})}
                          </time>
                        </div>
                        <p className="text-base font-medium text-bark">{alertGuidance(alt).summary ?? alt.mensaje}</p>
                          <span className="text-xs text-slate">
                            {alt.sensor_nombre || alt.sensor_identificador || alt.sensor_id}
                            {currentUser.rol === 'admin' && alt.sensor_nombre && alt.sensor_identificador ? ` (${alt.sensor_identificador})` : ''} · {alt.dispositivo_nombre || alt.dispositivo_id}
                          </span>

                        {(alt.atendido_por || alt.accion_correctiva) && (
                          <div className="text-[12px] text-slate bg-cream-paper px-3 py-2 rounded-[10px] flex flex-wrap gap-x-4 gap-y-1">
                            <span>
                              Responsable: <strong className="text-bark">{orNotRegistered(alt.atendido_por)}</strong>
                            </span>
                            {alt.accion_correctiva && (
                              <span>
                                Acción: <strong className="text-bark">{alt.accion_correctiva}</strong>
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 self-end sm:self-center shrink-0">
                      <button
                        type="button"
                        onClick={() => onOpenModal(alt)}
                        className="simoa-btn-primary min-h-11 sm:min-w-[128px] px-4 text-xs cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5 shrink-0" />
                        Ver informe
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Paginación backend */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 bg-sheet-white px-5 py-3.5 rounded-[16px] text-xs">
          <span className="text-slate font-mono">
            Página {totalPages === 0 ? 0 : page} de {totalPages} · {totalRecords} alertas encontradas
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="apple-white-outline-pill py-1.5 px-3 text-xs disabled:opacity-40 flex items-center gap-1 cursor-pointer"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              <span>Anterior</span>
            </button>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => p + 1)}
              className="apple-blue-pill px-4 py-1.5 text-xs disabled:opacity-40 flex items-center gap-1 cursor-pointer"
            >
              <span>Siguiente</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Modal Detalle, Gestión y Bitácora Auditable (RN-16) */}
        {selectedAlertForModal && (
          <dialog ref={dialog} onCancel={onCloseModal} role="dialog" aria-label="Informe del aviso"
            className="m-auto bg-sheet-white border border-sage-mist rounded-[18px] w-[calc(100%-2rem)] max-w-2xl p-4 sm:p-6 space-y-5 max-h-[92dvh] overflow-y-auto overscroll-contain backdrop:bg-black/45 backdrop:backdrop-blur-sm">
              <div className="flex items-center justify-between border-b border-sage-mist pb-3">
                <div>
                  <h3 className="text-[17px] font-semibold text-bark flex items-center gap-2">
                    <AlertOctagon className="w-5 h-5 text-[#15803d]" />
                    <span>Informe del aviso</span>
                  </h3>
                  <p className="text-[11px] text-slate font-mono mt-0.5">
                    {detailAlert?.ubicacion_nombre || selectedAlertForModal.ubicacion_id} · {new Date(selectedAlertForModal.fecha_hora).toLocaleString('es-CO')}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onCloseModal}
                  aria-label="Cerrar modal"
                  className="grid place-items-center shrink-0 size-11 rounded-lg text-slate hover:text-bark cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {formError && !detailAlert && !loadingDetail ? (
                <div role="alert" className="space-y-3 text-sm">
                  <p>{formError}</p>
                  <button className="simoa-btn-primary" onClick={() => void loadModalDetail(selectedAlertForModal.id_alerta)}>Reintentar</button>
                </div>
              ) : loadingDetail || !detailAlert ? (
                <div className="py-10 flex items-center justify-center gap-2 text-xs text-slate">
                  <Loader2 className="w-5 h-5 animate-spin text-canopy" />
                  <span>Preparando informe…</span>
                </div>
              ) : (
                <div className="space-y-5">
                  {/* Ficha completa de detalle */}
                  <div className="p-4 bg-cream-paper rounded-[14px] space-y-2 text-xs">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`text-[10px] font-mono font-semibold uppercase px-2 py-0.5 rounded-[5px] ${
                          detailAlert.nivel === 'CRITICA' ? 'bg-crimson-danger text-white' : 'garden-badge garden-badge-warning'
                        }`}
                      >
                        {detailAlert.nivel === 'CRITICA' ? 'CRÍTICA' : 'ADVERTENCIA'}
                      </span>
                      <span
                        className={`text-[10px] font-mono font-semibold uppercase px-2 py-0.5 rounded-[5px] ${
                          ESTADO_STYLE[detailAlert.estado] || ''
                        }`}
                      >
                        {detailAlert.estado}
                      </span>
                      <span className="font-mono text-slate">v{detailAlert.version ?? 1}</span>
                    </div>

                    <AlertReport key={detailAlert.id_alerta} alert={detailAlert} />
                    <details className="mt-3">
                      <summary className="font-semibold cursor-pointer py-2">Datos del sensor y seguimiento</summary>
                      <p className="mb-2">{detailAlert.mensaje}</p>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1.5 pt-2 border-t border-sage-mist/60">
                      <div><span className="text-slate">Generación:</span> <span className="font-mono text-bark">{new Date(detailAlert.fecha_hora).toLocaleString()}</span></div>
                      <div><span className="text-slate">Ubicación:</span> <span className="text-bark">{orNotRegistered(detailAlert.ubicacion_nombre || detailAlert.ubicacion_id)}</span></div>
                      <div><span className="text-slate">Dispositivo:</span> <span className="text-bark">{orNotRegistered(detailAlert.dispositivo_nombre || detailAlert.dispositivo_id)}</span></div>
                      <div>
                        <span className="text-slate">Sensor:</span>{' '}
                        <span className="text-bark">
                          {orNotRegistered(detailAlert.sensor_nombre || detailAlert.sensor_identificador || detailAlert.sensor_id)}
                          {currentUser.rol === 'admin' && detailAlert.sensor_nombre && detailAlert.sensor_identificador ? (
                            <span className="ml-1.5 text-xs font-mono text-slate">({detailAlert.sensor_identificador})</span>
                          ) : null}
                        </span>
                      </div>
                      <div><span className="text-slate">Variable:</span> <span className="font-mono text-bark">{orNotRegistered(detailAlert.variable_alterada)}</span></div>
                      <div>
                        <span className="text-slate">Valor / Umbral:</span>{' '}
                        <span className="font-mono text-bark">
                          {detailAlert.valor_registrado ?? 'No registrado'} / {detailAlert.valor_limite ?? 'No registrado'}
                        </span>
                      </div>
                      <div><span className="text-slate">Responsable:</span> <span className="text-bark">{orNotRegistered(detailAlert.atendido_por)}</span></div>
                      <div>
                        <span className="text-slate">Fecha atención:</span>{' '}
                        <span className="font-mono text-bark">
                          {detailAlert.fecha_atencion ? new Date(detailAlert.fecha_atencion).toLocaleString() : 'No registrado'}
                        </span>
                      </div>
                      <div>
                        <span className="text-slate">Fecha resolución:</span>{' '}
                        <span className="font-mono text-bark">
                          {detailAlert.fecha_resolucion ? new Date(detailAlert.fecha_resolucion).toLocaleString() : 'No registrado'}
                        </span>
                      </div>
                      <div><span className="text-slate">Causa raíz:</span> <span className="text-bark">{orNotRegistered(detailAlert.causa_raiz)}</span></div>
                      <div className="sm:col-span-2">
                        <span className="text-slate">Acción correctiva:</span>{' '}
                        <span className="text-bark">{orNotRegistered(detailAlert.accion_correctiva)}</span>
                      </div>
                      <div className="sm:col-span-2">
                        <span className="text-slate">Observaciones previas:</span>{' '}
                        <span className="text-bark whitespace-pre-line">{orNotRegistered(detailAlert.observaciones)}</span>
                      </div>
                    </div>
                    </details>
                  </div>

                  {/* Formulario de transición (solo si no está RESUELTA) */}
                  {import.meta.env.MODE !== 'demo' && detailAlert.estado !== 'RESUELTA' && (
                    <form onSubmit={handleSubmitEstado} className="space-y-3 border border-sage-mist rounded-[14px] p-4">
                      <h4 className="text-xs font-semibold uppercase tracking-wider text-bark">
                        Registrar atención o resolución
                      </h4>

                      {formError && (
                        <div className="p-3 rounded-[10px] bg-[#15803d]/10 border border-[#15803d]/40 text-xs text-[#15803d] flex items-center justify-between gap-2">
                          <span>{formError}</span>
                          {conflictDetected && (
                            <button
                              type="button"
                              onClick={() => void loadModalDetail(detailAlert.id_alerta)}
                              className="px-2.5 py-1 rounded-[8px] bg-[#15803d] text-sheet-white font-medium cursor-pointer shrink-0"
                            >
                              Recargar
                            </button>
                          )}
                        </div>
                      )}

                      <div className="flex items-center gap-2">
                        {detailAlert.estado === 'PENDIENTE' && (
                          <button
                            type="button"
                            onClick={() => setTargetState('ATENDIDA')}
                            className={`px-3.5 py-1.5 rounded-[8px] text-xs font-semibold cursor-pointer ${
                              targetState === 'ATENDIDA'
                                ? 'bg-console-warning text-console-on-solid'
                                : 'bg-cream-paper text-slate'
                            }`}
                          >
                            Marcar como ATENDIDA
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setTargetState('RESUELTA')}
                          className={`px-3.5 py-1.5 rounded-[8px] text-xs font-semibold cursor-pointer ${
                            targetState === 'RESUELTA'
                              ? 'bg-canopy text-console-on-solid'
                              : 'bg-cream-paper text-slate'
                          }`}
                        >
                          Marcar como RESUELTA
                        </button>
                      </div>

                      <div>
                        <label className="block text-xs font-medium text-bark mb-1">
                          Acción correctiva {detailAlert.nivel === 'CRITICA' && targetState === 'RESUELTA' ? '(Obligatoria para crítica)' : '(Opcional)'}
                        </label>
                        <textarea
                          rows={2}
                          value={accionCorrectiva}
                          onChange={(e) => setAccionCorrectiva(e.target.value)}
                          placeholder="Describe la acción correctiva ejecutada..."
                          className="w-full px-3 py-2 rounded-[10px] border border-sage-mist bg-sheet-white text-xs text-bark"
                        />
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-medium text-bark mb-1">Causa raíz</label>
                          <input
                            type="text"
                            value={causaRaiz}
                            onChange={(e) => setCausaRaiz(e.target.value)}
                            placeholder="Ej. Cortina térmica abierta / Falla de extractor"
                            className="w-full px-3 py-1.5 rounded-[10px] border border-sage-mist bg-sheet-white text-xs text-bark"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-bark mb-1">Observaciones</label>
                          <input
                            type="text"
                            value={observaciones}
                            onChange={(e) => setObservaciones(e.target.value)}
                            placeholder="Notas adicionales del operador..."
                            className="w-full px-3 py-1.5 rounded-[10px] border border-sage-mist bg-sheet-white text-xs text-bark"
                          />
                        </div>
                      </div>

                      <div className="flex justify-end gap-2 pt-1">
                        <button
                          type="button"
                          onClick={onCloseModal}
                          className="apple-white-outline-pill px-4 py-2 text-xs cursor-pointer"
                        >
                          Cancelar
                        </button>
                        <button
                          type="submit"
                          disabled={submitting}
                          className="apple-blue-pill px-5 py-2 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                        >
                          {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                          <Check className="w-3.5 h-3.5" />
                          <span>Guardar transición</span>
                        </button>
                      </div>
                    </form>
                  )}

                  {/* Historial Auditable RN-16 */}
                  <div className="space-y-2">
                    <h4 className="text-xs font-semibold uppercase tracking-wider text-bark flex items-center gap-1.5">
                      <History className="w-3.5 h-3.5 text-canopy" />
                      <span>Historial ({historial.length} eventos)</span>
                    </h4>
                    {historial.length === 0 ? (
                      <p className="text-xs text-slate bg-cream-paper p-3 rounded-[10px]">
                        Sin transiciones de estado registradas aún.
                      </p>
                    ) : (
                      <div className="space-y-2 max-h-48 overflow-y-auto">
                        {historial.map((h) => (
                          <div key={h.id_historial} className="p-3 rounded-[10px] bg-cream-paper text-xs space-y-1">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="font-mono font-semibold text-bark">
                                {h.estado_anterior} → {h.estado_nuevo}
                              </span>
                              <span className="font-mono text-[11px] text-slate">
                                {new Date(h.fecha_hora_utc).toLocaleString()}
                              </span>
                            </div>
                            <div className="text-slate">
                              Usuario: <strong className="text-bark">{h.usuario_nombre}</strong> ({h.usuario_correo})
                            </div>
                            {h.accion_correctiva && (
                              <div className="text-bark">Acción: {h.accion_correctiva}</div>
                            )}
                            {h.causa_raiz && <div className="text-slate">Causa raíz: {h.causa_raiz}</div>}
                            {h.observaciones && <div className="text-slate">Observación: {h.observaciones}</div>}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}
          </dialog>
        )}
      </div>
    );
  }
);
