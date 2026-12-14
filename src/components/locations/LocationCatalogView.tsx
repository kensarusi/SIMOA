import { CustomSelect } from '../common/CustomSelect';
import { RecordDialog } from '../common/RecordDialog';
import { ResponsiveFilters } from '../common/ResponsiveFilters';
import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useSiteDataVersion } from '../../services/siteData';
import {
  MapPin,
  Plus,
  Search,
  RefreshCw,
  Edit3,
  Power,
  Cpu,
  AlertCircle,
  Loader2,
  X,
  Sprout,
  CheckCircle2,
} from 'lucide-react';
import { ModuleHeader, StatKpiCard, EmptyStateCard } from '../common/ConsolePrimitives';
import { UserRole } from '../../types/iot';
import { useDebounce } from '../../hooks/useDebounce';
import {
  createUbicacion,
  fetchDispositivosByUbicacion,
  fetchUbicaciones,
  isValidAreaCode,
  toggleUbicacionEstado,
  UbicacionDTO,
  updateUbicacion,
} from '../../services/locationService';

interface LocationCatalogViewProps {
  currentUserRole: UserRole;
  onNotify?: (msg: string, type?: 'success' | 'alert') => void;
  onLocationsChanged?: () => void;
}

const ZONE_MEDIA: Record<string, { src: string; alt: string }> = {
  'ubi-germ-01': {
    src: '/assets/images/module-greenhouse-zones.webp',
    alt: 'Zona de germinación y semilleros bajo cubierta',
  },
  'ubi-cult-02': {
    src: '/assets/images/simoa-greenhouse.webp',
    alt: 'Zona de cultivo hidropónico monitoreada con sensores IoT',
  },
  'ubi-clim-03': {
    src: '/assets/images/module-greenhouse-climate.webp',
    alt: 'Zona de ventilación y nebulización controlada',
  },
  'ubi-fert-04': {
    src: '/assets/images/hero-iot-stage.webp',
    alt: 'Área de fertirriego y nutrientes del invernadero',
  },
};

export const LocationCatalogView: React.FC<LocationCatalogViewProps> = ({
  currentUserRole,
  onNotify,
  onLocationsChanged,
}) => {
  const isAdmin = currentUserRole === 'admin';
  const catalogRevision = useSiteDataVersion('ubicaciones', 'dispositivos');
  const catalogRequest = useRef(0);

  const [items, setItems] = useState<UbicacionDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 280);
  const [estadoFilter, setEstadoFilter] = useState('ALL');

  // Modal Crear / Editar
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<UbicacionDTO | null>(null);
  const [nombre, setNombre] = useState('');
  const [codigoArea, setCodigoArea] = useState('');
  const [tipo, setTipo] = useState('Cultivo');
  const [descripcion, setDescripcion] = useState('');
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  // Modal Dispositivos por ubicación
  const [devicesModalUbi, setDevicesModalUbi] = useState<UbicacionDTO | null>(null);
  const [ubiDevices, setUbiDevices] = useState<
    Array<{ id_dispositivo: string; codigo: string; nombre: string; mac_address: string; tipo: string; estado: string }>
  >([]);
  const [loadingDevices, setLoadingDevices] = useState(false);
  const loadedDevicesLocationId = useRef<string | null>(null);
  const devicesLocationId = devicesModalUbi?.ubicacion_id;
  const devicesLocation = items.find((location) => location.ubicacion_id === devicesLocationId) ?? devicesModalUbi;

  const catalogInFlight = useRef<Promise<void> | null>(null);
  const catalogMounted = useRef(true);
  const catalogFilters = useRef({ estado: estadoFilter, search: debouncedSearch });
  catalogFilters.current = { estado: estadoFilter, search: debouncedSearch };

  const loadCatalog = useCallback((): Promise<void> => {
    catalogRequest.current += 1;
    if (catalogInFlight.current) return catalogInFlight.current;
    setLoading(true);
    const run = async () => {
      let request: number;
      do {
        request = catalogRequest.current;
        const filters = catalogFilters.current;
        try {
          const res = await fetchUbicaciones(filters);
          if (!catalogMounted.current) break;
          if (request !== catalogRequest.current) continue;
          setItems(res.items);
          setHasLoaded(true);
          setError('');
        } catch (err: any) {
          if (!catalogMounted.current) break;
          if (request === catalogRequest.current) setError(err?.message || 'Error al cargar el catálogo de ubicaciones.');
        }
      } while (catalogMounted.current && request !== catalogRequest.current);
      catalogInFlight.current = null;
      if (catalogMounted.current) setLoading(false);
    };
    const promise = run();
    catalogInFlight.current = promise;
    return promise;
  }, []);

  useEffect(() => {
    catalogMounted.current = true;
    return () => { catalogMounted.current = false; };
  }, []);

  useEffect(() => {
    void loadCatalog();
  }, [loadCatalog, catalogRevision, estadoFilter, debouncedSearch]);

  const openCreate = () => {
    setEditing(null);
    setNombre('');
    setCodigoArea('');
    setTipo('Cultivo');
    setDescripcion('');
    setFormError('');
    setFormOpen(true);
  };

  const openEdit = (u: UbicacionDTO) => {
    setEditing(u);
    setNombre(u.nombre);
    setCodigoArea(u.codigo_area);
    setTipo(u.tipo);
    setDescripcion(u.descripcion || '');
    setFormError('');
    setFormOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    if (!nombre.trim() || nombre.trim().length < 2) {
      setFormError('El nombre de la ubicación es obligatorio.');
      return;
    }
    if (!isValidAreaCode(codigoArea)) {
      setFormError('El código de área debe tener formato consistente (ejemplo: AREA-05).');
      return;
    }
    if (!tipo.trim()) {
      setFormError('El tipo de ubicación es obligatorio.');
      return;
    }

    setSaving(true);
    try {
      if (editing) {
        const res = await updateUbicacion(editing.ubicacion_id, {
          nombre: nombre.trim(),
          codigo_area: codigoArea.trim().toUpperCase(),
          tipo: tipo.trim(),
          descripcion: descripcion.trim() || undefined,
        });
        onNotify?.(res.message, 'success');
      } else {
        const res = await createUbicacion({
          nombre: nombre.trim(),
          codigo_area: codigoArea.trim().toUpperCase(),
          tipo: tipo.trim(),
          descripcion: descripcion.trim() || undefined,
        });
        onNotify?.(res.message, 'success');
      }
      setFormOpen(false);
      await loadCatalog();
      onLocationsChanged?.();
    } catch (err: any) {
      setFormError(err?.message || 'No se pudo guardar la ubicación.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleEstado = async (u: UbicacionDTO) => {
    const nextEstado = u.estado === 'ACTIVA' ? 'INACTIVA' : 'ACTIVA';
    try {
      const res = await toggleUbicacionEstado(u.ubicacion_id, nextEstado);
      onNotify?.(res.message, 'success');
      await loadCatalog();
      onLocationsChanged?.();
    } catch (err: any) {
      onNotify?.(err?.message || 'No fue posible cambiar el estado.', 'alert');
    }
  };

  useEffect(() => {
    if (!devicesLocationId) return;
    let active = true;
    const firstLoad = loadedDevicesLocationId.current !== devicesLocationId;
    if (firstLoad) {
      setUbiDevices([]);
      setLoadingDevices(true);
    }
    void fetchDispositivosByUbicacion(devicesLocationId).then((res) => {
      if (active) {
        setUbiDevices(res.items);
        loadedDevicesLocationId.current = devicesLocationId;
      }
    }).catch((err: Error) => {
      if (active) {
        if (firstLoad) setUbiDevices([]);
        const message = err.message || 'Error al consultar dispositivos.';
        onNotify?.(firstLoad ? message : `No se pudo actualizar. Los dispositivos mostrados pueden estar desactualizados. ${message}`, 'alert');
      }
    }).finally(() => {
      if (active) setLoadingDevices(false);
    });
    return () => { active = false; };
  }, [devicesLocationId, catalogRevision, onNotify]);

  const activeZonesCount = items.filter((u) => u.estado === 'ACTIVA').length;
  const totalAssignedDevices = items.reduce((acc, u) => acc + (u.dispositivos_count || 0), 0);

  return (
    <div className="space-y-6">
      <ModuleHeader
        eyebrow="Zonas productivas"
        title="Zonas e Invernaderos"
        description="Administra los sectores de cultivo, códigos de área y equipos asignados en tu invernadero."
        icon={<Sprout className="w-5 h-5" />}
        actions={
          <>
            <button
              type="button"
              onClick={loadCatalog}
              className="simoa-btn-secondary px-4 py-2 text-xs cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              Actualizar
            </button>
            {isAdmin && (
              <button
                type="button"
                onClick={openCreate}
                className="simoa-btn-primary px-5 py-2 text-xs cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Nueva zona
              </button>
            )}
          </>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatKpiCard
          label="Zonas registradas"
          value={items.length}
          subtitle="Sectores visibles según tu filtro"
          icon={<MapPin className="w-5 h-5" />}
          tone="forest"
        />
        <StatKpiCard
          label="Zonas activas"
          value={activeZonesCount}
          subtitle="En operación normal de monitoreo"
          badgeText={activeZonesCount > 0 ? 'Operativas' : 'Sin activas'}
          icon={<CheckCircle2 className="w-5 h-5" />}
          tone="connectivity"
        />
        <StatKpiCard
          label="Equipos asignados"
          value={totalAssignedDevices}
          subtitle="Dispositivos distribuidos por sector"
          icon={<Cpu className="w-5 h-5" />}
          tone="humidity"
        />
      </div>

      {/* Filtros */}
      <ResponsiveFilters>
        <div className="bg-white border border-slate-200/85 rounded-[22px] shadow-[0_8px_28px_rgba(15,23,42,0.05)] p-4 sm:p-5 grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="sm:col-span-2 relative">
            <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar por nombre, código de área o tipo de cultivo..."
              className="apple-pill-input w-full pl-10 pr-4 py-2 text-sm bg-white"
            />
          </div>

          <CustomSelect
            value={estadoFilter}
            onChange={(e) => setEstadoFilter(e.target.value)}
            className="apple-pill-select py-2 text-sm bg-white"
            aria-label="Filtrar ubicaciones por estado"
          >
            <option value="ALL">Todos los estados</option>
            <option value="ACTIVA">Activas</option>
            <option value="INACTIVA">Inactivas</option>
          </CustomSelect>
        </div>
      </ResponsiveFilters>

      {error && (
        <div className="p-4 rounded-[18px] bg-red-50 border border-red-200 text-red-700 text-sm flex items-center gap-2.5">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{hasLoaded ? `No se pudo actualizar. Los datos mostrados pueden estar desactualizados. ${error}` : error}</span>
        </div>
      )}

      {/* Tarjetas del Catálogo */}
      {!hasLoaded && loading ? (
        <div className="p-10 flex items-center justify-center gap-3 text-slate-500 text-sm bg-white rounded-[22px] border border-slate-200/85 shadow-[0_6px_22px_rgba(15,23,42,0.04)]">
          <Loader2 className="w-5 h-5 animate-spin text-[#194c34]" />
          <span>Cargando catálogo de zonas...</span>
        </div>
      ) : !hasLoaded && error ? null : items.length === 0 ? (
        <EmptyStateCard
          icon={<Sprout className="w-6 h-6" />}
          title="No hay zonas para mostrar"
          description="No se encontraron invernaderos o sectores que coincidan con tu búsqueda actual."
          action={
            isAdmin ? (
              <button
                type="button"
                onClick={openCreate}
                className="simoa-btn-primary px-5 py-2 text-xs cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Registrar primera zona
              </button>
            ) : undefined
          }
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {items.map((u) => {
            const media = ZONE_MEDIA[u.ubicacion_id] ?? {
              src: '/assets/images/module-greenhouse-zones.webp',
              alt: `Fotografía representativa de ${u.nombre}`,
            };
            return (
            <div
              key={u.ubicacion_id}
              className="group relative overflow-hidden bg-white border border-[#D5DDD0] rounded-2xl shadow-[0_1px_3px_rgba(22,71,52,0.04)] hover:border-[#738B59] transition-colors duration-200 flex flex-col justify-between"
            >
              <div className="relative h-32 w-full overflow-hidden bg-[#EBF2E4]">
                <img
                  src={media.src}
                  alt={media.alt}
                  loading="lazy"
                  className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#164734]/80 via-[#164734]/20 to-transparent" aria-hidden="true" />
                <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-md bg-[#F7F8F3]/95 px-2 py-0.5 font-mono text-[11px] font-bold text-[#164734] border border-[#D5DDD0]">
                    {u.codigo_area}
                  </span>
                  <span
                    className={`px-2.5 py-0.5 rounded-md text-[11px] font-semibold border ${
                      u.estado === 'ACTIVA'
                        ? 'bg-[#EBF2E4]/95 text-[#164734] border-[#A8C58F]'
                        : 'bg-[#F7F8F3]/95 text-[#4F5D56] border-[#D5DDD0]'
                    }`}
                  >
                    {u.estado === 'ACTIVA' ? 'Activa' : 'Inactiva'}
                  </span>
                </div>
                <div className="absolute bottom-2.5 left-4 right-4 flex items-center justify-between gap-2 text-white">
                  <h3 className="font-display text-base font-bold truncate drop-shadow-xs">{u.nombre}</h3>
                </div>
              </div>

              <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#4F5D56]">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-[#26332D]">Tipo de zona:</span>
                    <span className="px-2.5 py-0.5 rounded-md bg-[#F7F8F3] border border-[#D5DDD0] text-[#26332D] font-medium">
                      {u.tipo}
                    </span>
                  </div>
                  <span className="inline-flex items-center gap-1.5 font-semibold text-[#164734]">
                    <Cpu className="w-3.5 h-3.5 text-[#738B59]" aria-hidden="true" />
                    {(u as UbicacionDTO & { total_dispositivos?: number }).total_dispositivos ?? 0} equipo(s)
                  </span>
                </div>
                {u.descripcion && (
                  <p className="text-xs text-[#4F5D56] leading-relaxed">{u.descripcion}</p>
                )}
              </div>

              <div className="pt-3 border-t border-[#E6EBE1] flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setUbiDevices([]);
                    setDevicesModalUbi(u);
                  }}
                  className="text-xs font-semibold text-[#194c34] dark:text-[#B9D99F] hover:underline inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Cpu className="w-3.5 h-3.5" />
                  {u.dispositivos_count} dispositivo(s) · {u.dispositivos_activos_count} activo(s)
                </button>

                {isAdmin && (
                  <div className="inline-grid w-full max-w-[216px] grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => openEdit(u)}
                      className="simoa-action-btn w-full border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 hover:border-slate-300 cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5 shrink-0" />
                      <span>Editar</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleToggleEstado(u)}
                      className={`simoa-action-btn w-full border cursor-pointer ${
                        u.estado === 'ACTIVA'
                          ? 'bg-red-50 border-red-200 text-red-700 hover:bg-red-100'
                          : 'bg-emerald-50 border-emerald-200 text-emerald-700 hover:bg-emerald-100'
                      }`}
                    >
                      <Power className="w-3.5 h-3.5 shrink-0" />
                      <span>{u.estado === 'ACTIVA' ? 'Desactivar' : 'Activar'}</span>
                    </button>
                  </div>
                )}
              </div>
            </div>
            </div>
            );
          })}
        </div>
      )}

      {/* Modal Crear / Editar Ubicación */}
      {formOpen && (
        <RecordDialog titleId="locations-form-title" onDismiss={() => setFormOpen(false)}>
          <div className="bg-deep-abyss border border-graphite-fill rounded-[20px] w-full max-w-md p-6 space-y-4 text-pure-white">
            <div className="flex items-center justify-between">
              <h2 id="locations-form-title" className="text-lg font-medium">
                {editing ? 'Editar ubicación física' : 'Nueva ubicación física'}
              </h2>
              <button aria-label="Cerrar formulario" onClick={() => setFormOpen(false)} className="text-slate-text hover:text-pure-white cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSave} noValidate className="space-y-3 text-sm">
              <div>
                <label htmlFor="locations-name" className="block text-xs text-slate-text mb-1">Nombre *</label>
                <input id="locations-name"
                  type="text"
                  required
                  value={nombre}
                  onChange={(e) => setNombre(e.target.value)}
                  placeholder="Ej. Invernadero Norte"
                  className="apple-pill-input w-full py-2"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="locations-code" className="block text-xs text-slate-text mb-1">Código de área *</label>
                  <input id="locations-code"
                    type="text"
                    required
                    value={codigoArea}
                    onChange={(e) => setCodigoArea(e.target.value.toUpperCase())}
                    placeholder="AREA-05"
                    className="apple-pill-input w-full py-2 font-mono uppercase"
                  />
                </div>
                <div>
                  <label htmlFor="locations-type" className="block text-xs text-slate-text mb-1">Tipo de zona *</label>
                  <CustomSelect id="locations-type"
                    required
                    value={tipo}
                    onChange={(e) => setTipo(e.target.value)}
                    className="apple-pill-select w-full py-2"
                  >
                    <option value="Cultivo">Cultivo</option>
                    <option value="Invernadero">Invernadero</option>
                    <option value="Germinación">Germinación</option>
                    <option value="Climatización">Climatización</option>
                    <option value="Fertirriego">Fertirriego</option>
                    <option value="Propagación">Propagación</option>
                    <option value="Semillero">Semillero</option>
                    <option value="Vivero">Vivero</option>
                    <option value="Zona de Monitoreo">Zona de Monitoreo</option>
                  </CustomSelect>
                </div>
              </div>

              <div>
                <label htmlFor="locations-description" className="block text-xs text-slate-text mb-1">Descripción (opcional)</label>
                <textarea id="locations-description"
                  rows={2}
                  value={descripcion}
                  onChange={(e) => setDescripcion(e.target.value)}
                  className="apple-pill-input w-full py-2"
                />
              </div>

              {formError && (
                <div className="p-3 rounded-[10px] bg-[#15803d]/15 border border-[#15803d]/50 text-[#bbf7d0] text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setFormOpen(false)}
                  className="px-4 py-2 rounded-[56px] border border-graphite-fill text-slate-text hover:text-pure-white text-xs cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="sauce-btn-primary px-5 py-2 text-xs inline-flex items-center gap-2 cursor-pointer"
                >
                  {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  Guardar
                </button>
              </div>
            </form>
          </div>
        </RecordDialog>
      )}

      {/* Modal Dispositivos por Ubicación */}
      {devicesLocation && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-charcoal/80 backdrop-blur-sm">
          <div className="bg-deep-abyss border border-graphite-fill rounded-[20px] w-full max-w-lg p-6 space-y-4 text-pure-white">
            <div className="flex items-center justify-between">
              <div>
                <p className="sauce-eyebrow text-neon-pulse">{devicesLocation.codigo_area}</p>
                <h3 className="text-lg font-medium">Dispositivos en {devicesLocation.nombre}</h3>
              </div>
              <button
                onClick={() => setDevicesModalUbi(null)}
                className="text-slate-text hover:text-pure-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {loadingDevices ? (
              <div className="py-6 flex justify-center">
                <Loader2 className="w-5 h-5 animate-spin text-neon-pulse" />
              </div>
            ) : ubiDevices.length === 0 ? (
              <p className="text-xs text-slate-text py-4">No hay dispositivos asignados a esta ubicación.</p>
            ) : (
              <div className="space-y-2 max-h-72 overflow-y-auto text-xs">
                {ubiDevices.map((d) => (
                  <div
                    key={d.id_dispositivo}
                    className="p-3 rounded-[10px] bg-obsidian-shell border border-graphite-fill flex items-center justify-between"
                  >
                    <div>
                      <div className="font-medium text-pure-white">{d.nombre}</div>
                      <div className="font-mono text-slate-text">
                        {d.codigo} · {d.mac_address} · {d.tipo}
                      </div>
                    </div>
                    <span className="font-mono text-neon-pulse">{d.estado}</span>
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
