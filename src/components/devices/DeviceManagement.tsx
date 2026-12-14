import { CustomSelect } from '../common/CustomSelect';
import { RecordDialog } from '../common/RecordDialog';
import { ResponsiveFilters } from '../common/ResponsiveFilters';
import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useSiteDataVersion } from '../../services/siteData';
import {
  Plus,
  Cpu,
  Wifi,
  WifiOff,
  Key,
  Copy,
  Check,
  Search,
  Loader2,
  AlertCircle,
  Eye,
  PowerOff,
  RefreshCw,
  Clock,
  ShieldAlert,
  FileText,
  Radio,
} from 'lucide-react';
import { ModuleHeader, StatKpiCard, EmptyStateCard } from '../common/ConsolePrimitives';
import { Dispositivo, Sensor, Ubicacion, Usuario, UserRole } from '../../types/iot';
import { useDebounce } from '../../hooks/useDebounce';
import { DeviceFichaTecnicaModal } from './DeviceFichaTecnicaModal';
import { MqttMonitorPanel } from './MqttMonitorPanel';
import { VirtualSimulatorPanel } from './VirtualSimulatorPanel';
import {
  createDispositivo,
  deactivateDispositivo,
  DeviceConnectivity,
  DispositivoDTO,
  DispositivoEstado,
  DispositivoTipo,
  fetchDispositivoDetail,
  fetchDispositivos,
  formatLastContact,
  formatRelativeTime,
  evaluateRssi,
  fetchConnectivitySummary,
  INVALID_MAC_MESSAGE,
  isValidMacFormat,
  MqttCredentialsOnce,
  updateDispositivo,
} from '../../services/deviceService';
import { DeviceConnectivityBadge, DeviceRssiBadge } from './DeviceConnectivity';
import {
  assignDispositivoUbicacion,
  fetchHistorialUbicaciones,
  fetchUbicaciones,
  HistorialUbicacionDTO,
  UbicacionDTO,
} from '../../services/locationService';
import { fetchSensoresByDispositivo, SensorDTO } from '../../services/sensorService';

interface DeviceManagementProps {
  devices?: Dispositivo[];
  sensors?: Sensor[];
  locations: Ubicacion[];
  users?: Usuario[];
  currentUserRole?: UserRole;
  onAddDevice?: (device: Dispositivo, sensor: Sensor) => void;
  onUpdateSensorLimits?: (sensorId: string, limits: Sensor['limites']) => void;
  onToggleDeviceState?: (deviceId: string) => void;
  onNotify?: (msg: string, type?: 'success' | 'alert') => void;
  connectivity: DeviceConnectivity[] | null;
}

export const DeviceManagement: React.FC<DeviceManagementProps> = React.memo(
  ({ locations, currentUserRole = 'cliente', onNotify, connectivity }) => {
    const isAdmin = currentUserRole === 'admin';
    const inventoryRevision = useSiteDataVersion('ubicaciones', 'dispositivos', 'sensores');
    const inventoryRequest = useRef(0);

    const [items, setItems] = useState<DispositivoDTO[]>([]);
    const [loading, setLoading] = useState(true);
    const [hasLoaded, setHasLoaded] = useState(false);
    const [loadError, setLoadError] = useState('');
    const [brokerDisponible, setBrokerDisponible] = useState<boolean | null>(null);
    const [brokerMensaje, setBrokerMensaje] = useState('');

    // Filtros y sub-sección
    const [activeSection, setActiveSection] = useState<'inventory' | 'mqtt' | 'simulator'>('inventory');
    const [searchTerm, setSearchTerm] = useState('');
    const debouncedSearch = useDebounce(searchTerm, 280);
    const [estadoFilter, setEstadoFilter] = useState<string>('ALL');
    const [tipoFilter, setTipoFilter] = useState<string>('ALL');

    // Modal Nuevo Dispositivo
    const [showAddModal, setShowAddModal] = useState(false);
    const [submittingCreate, setSubmittingCreate] = useState(false);
    const [createError, setCreateError] = useState('');
    const [newNombre, setNewNombre] = useState('');
    const [newMac, setNewMac] = useState('');
    const [newTipo, setNewTipo] = useState<DispositivoTipo>('ESP32');
    const [newFirmware, setNewFirmware] = useState('v2.4.0');
    const [newUbicacion, setNewUbicacion] = useState('ubi-germ-01');
    const [activeUbicaciones, setActiveUbicaciones] = useState<UbicacionDTO[]>([]);
    const [deviceHistorial, setDeviceHistorial] = useState<HistorialUbicacionDTO[]>([]);
    const [deviceSensores, setDeviceSensores] = useState<SensorDTO[]>([]);
    const [reassignTargetUbiId, setReassignTargetUbiId] = useState('');
    const [reassignMotivo, setReassignMotivo] = useState('');
    const [confirmReassignOpen, setConfirmReassignOpen] = useState(false);
    const [reassigning, setReassigning] = useState(false);

    // Modal Credenciales MQTT (una sola vez tras crear)
    const [createdCreds, setCreatedCreds] = useState<MqttCredentialsOnce | null>(null);
    const [copiedField, setCopiedField] = useState<string | null>(null);

    // Modal Detalle / Edición
    const [detailDevice, setDetailDevice] = useState<DispositivoDTO | null>(null);
    const [loadingDetail, setLoadingDetail] = useState(false);
    const [editNombre, setEditNombre] = useState('');
    const [editMac, setEditMac] = useState('');
    const [editTipo, setEditTipo] = useState<DispositivoTipo>('ESP32');
    const [editFirmware, setEditFirmware] = useState('');
    const [editUbicacion, setEditUbicacion] = useState('');
    const [editObs, setEditObs] = useState('');
    const [editError, setEditError] = useState('');
    const [confirmSaveOpen, setConfirmSaveOpen] = useState(false);
    const [savingEdit, setSavingEdit] = useState(false);

    // Modal Desactivación Lógica (RN-03)
    const [deactivateTarget, setDeactivateTarget] = useState<DispositivoDTO | null>(null);
    const [deactivating, setDeactivating] = useState(false);

    // Modal Ficha Técnica Detallada (RF-20 / RN-22)
    const [fichaModalOpen, setFichaModalOpen] = useState(false);
    const [selectedFichaDeviceId, setSelectedFichaDeviceId] = useState<string | null>(null);

    const handleOpenFicha = (devId: string) => {
      setSelectedFichaDeviceId(devId);
      setFichaModalOpen(true);
    };

    const inventoryInFlight = useRef<Promise<void> | null>(null);
    const inventoryMounted = useRef(true);
    const inventoryFilters = useRef({ search: debouncedSearch, tipo: tipoFilter });
    inventoryFilters.current = { search: debouncedSearch, tipo: tipoFilter };

    const loadInventory = useCallback((): Promise<void> => {
      inventoryRequest.current += 1;
      if (inventoryInFlight.current) return inventoryInFlight.current;
      setLoading(true);
      const run = async () => {
        let request: number;
        do {
          request = inventoryRequest.current;
          const filters = inventoryFilters.current;
          try {
            // Wait for both requests to settle before starting a queued refresh.
            const [deviceResult, locationResult] = await Promise.allSettled([
              fetchDispositivos(filters),
              fetchUbicaciones({ estado: 'ACTIVA' }),
            ]);
            if (!inventoryMounted.current) break;
            if (request !== inventoryRequest.current) continue;
            if (deviceResult.status === 'rejected') throw deviceResult.reason;
            if (locationResult.status === 'rejected') throw locationResult.reason;
            const res = deviceResult.value;
            const ubiRes = locationResult.value;
            setItems(res.items);
            setBrokerDisponible(res.mqtt_broker_disponible);
            setBrokerMensaje(res.mqtt_broker_mensaje);
            setActiveUbicaciones(ubiRes.items);
            setNewUbicacion((selected) => ubiRes.items.some((u) => u.ubicacion_id === selected)
              ? selected : (ubiRes.items[0]?.ubicacion_id ?? ''));
            setHasLoaded(true);
            setLoadError('');
          } catch (err: any) {
            if (!inventoryMounted.current) break;
            if (request === inventoryRequest.current) setLoadError(err?.message || 'No se pudo cargar el inventario desde MySQL.');
          }
        } while (inventoryMounted.current && request !== inventoryRequest.current);
        inventoryInFlight.current = null;
        if (inventoryMounted.current) setLoading(false);
      };
      const promise = run();
      inventoryInFlight.current = promise;
      return promise;
    }, []);

    useEffect(() => {
      inventoryMounted.current = true;
      return () => { inventoryMounted.current = false; };
    }, []);

    useEffect(() => {
      void loadInventory();
    }, [loadInventory, inventoryRevision, debouncedSearch, tipoFilter]);

    const statusById = useMemo(
      () => new Map(connectivity?.map((device) => [device.id_dispositivo, device])),
      [connectivity]
    );

    const stats = useMemo(() => {
      let online = 0;
      let offline = 0;
      let warning = 0;
      let errorCnt = 0;
      let weakSignal = 0;
      let totalActivos = 0;

      for (const dev of items) {
        const live = statusById.get(dev.id_dispositivo) ?? dev;
        const isInactive = (live.estado ?? dev.estado) === 'INACTIVO' || dev.activo_administrativamente === false;
        if (!isInactive) {
          totalActivos++;
          const st = live.estado ?? dev.estado;
          if (st === 'ONLINE') online++;
          else if (st === 'ADVERTENCIA') warning++;
          else if (st === 'OFFLINE') offline++;
          else if (st === 'ERROR') errorCnt++;
        }
        const rssi = live.rssi_dbm ?? dev.rssi_dbm;
        if (rssi !== null && rssi !== undefined && rssi < -80) {
          weakSignal++;
        }
      }
      const pct = totalActivos > 0 ? Math.round((online / totalActivos) * 100) : 0;
      return { online, offline, warning, errorCnt, weakSignal, totalActivos, totalRegistrados: items.length, pct };
    }, [items, statusById]);

    const visibleItems = items.filter((device) => {
      const live = statusById.get(device.id_dispositivo) ?? device;
      if (estadoFilter === 'ALL') return true;
      if (estadoFilter === 'WEAK_SIGNAL') {
        const rssi = live.rssi_dbm ?? device.rssi_dbm;
        return rssi !== null && rssi !== undefined && rssi < -80;
      }
      return (live.estado ?? device.estado) === estadoFilter;
    });

    const detailStatus = detailDevice ? statusById.get(detailDevice.id_dispositivo) : undefined;

    const handleCopy = (key: string, value: string) => {
      navigator.clipboard?.writeText(value);
      setCopiedField(key);
      setTimeout(() => setCopiedField(null), 1800);
    };

    const handleCreateSubmit = async (e: React.FormEvent) => {
      e.preventDefault();
      setCreateError('');

      if (!newNombre.trim() || newNombre.trim().length < 2) {
        setCreateError('El nombre del nodo es obligatorio (mínimo 2 caracteres).');
        return;
      }
      if (!isValidMacFormat(newMac)) {
        setCreateError(INVALID_MAC_MESSAGE);
        return;
      }
      if (!newFirmware.trim()) {
        setCreateError('La versión de firmware es obligatoria.');
        return;
      }
      if (!newUbicacion.trim()) {
        setCreateError('La ubicación asignada es obligatoria.');
        return;
      }

      setSubmittingCreate(true);
      try {
        const res = await createDispositivo({
          nombre: newNombre.trim(),
          mac_address: newMac.trim().toUpperCase(),
          tipo: newTipo,
          firmware_version: newFirmware.trim(),
          ubicacion_id: newUbicacion.trim(),
        });
        setShowAddModal(false);
        setNewNombre('');
        setNewMac('');
        setCreatedCreds(res.mqtt_credentials_once);
        setBrokerDisponible(res.mqtt_broker_disponible);
        setBrokerMensaje(res.mqtt_broker_mensaje);
        onNotify?.(res.message, 'success');
        await loadInventory();
      } catch (err: any) {
        setCreateError(err?.message || 'Error al registrar el dispositivo.');
      } finally {
        setSubmittingCreate(false);
      }
    };

    const openDetailModal = async (dev: DispositivoDTO) => {
      setEditError('');
      setConfirmSaveOpen(false);
      setConfirmReassignOpen(false);
      setReassignMotivo('');
      setLoadingDetail(true);
      setDetailDevice(dev);
      try {
        const [res, histRes, senRes] = await Promise.all([
          fetchDispositivoDetail(dev.id_dispositivo),
          fetchHistorialUbicaciones(dev.id_dispositivo),
          fetchSensoresByDispositivo(dev.id_dispositivo),
        ]);
        const fresh = res.dispositivo;
        setDetailDevice(fresh);
        setDeviceHistorial(histRes.items);
        setDeviceSensores(senRes.items);
        setEditNombre(fresh.nombre);
        setEditMac(fresh.mac_address);
        setEditTipo(fresh.tipo);
        setEditFirmware(fresh.firmware_version);
        setEditUbicacion(fresh.ubicacion_id || '');
        setReassignTargetUbiId(fresh.ubicacion_id || '');
        setEditObs(fresh.observacion_tecnica || '');
      } catch (err: any) {
        setEditError(err?.message || 'Error al cargar el detalle.');
      } finally {
        setLoadingDetail(false);
      }
    };

    const handleConfirmReassign = async () => {
      if (!detailDevice || !reassignTargetUbiId) return;
      setReassigning(true);
      setEditError('');
      try {
        const res = await assignDispositivoUbicacion(
          detailDevice.id_dispositivo,
          reassignTargetUbiId,
          reassignMotivo.trim() || undefined
        );
        onNotify?.(res.message, 'success');
        setConfirmReassignOpen(false);
        await openDetailModal(detailDevice);
        await loadInventory();
      } catch (err: any) {
        setEditError(err?.message || 'No se pudo reasignar la ubicación.');
        setConfirmReassignOpen(false);
      } finally {
        setReassigning(false);
      }
    };

    const handleSaveEdit = async () => {
      if (!detailDevice) return;
      setEditError('');
      if (!editNombre.trim() || !editFirmware.trim() || !editUbicacion.trim()) {
        setEditError('Todos los campos requeridos deben estar completos.');
        setConfirmSaveOpen(false);
        return;
      }
      if (!isValidMacFormat(editMac)) {
        setEditError(INVALID_MAC_MESSAGE);
        setConfirmSaveOpen(false);
        return;
      }

      setSavingEdit(true);
      try {
        const res = await updateDispositivo(detailDevice.id_dispositivo, {
          nombre: editNombre.trim(),
          mac_address: editMac.trim().toUpperCase(),
          tipo: editTipo,
          firmware_version: editFirmware.trim(),
          ubicacion_id: editUbicacion.trim(),
          observacion_tecnica: editObs.trim() || undefined,
        });
        setDetailDevice(res.dispositivo);
        setConfirmSaveOpen(false);
        onNotify?.(res.message, 'success');
        await loadInventory();
      } catch (err: any) {
        setEditError(err?.message || 'No se pudo actualizar el dispositivo.');
        setConfirmSaveOpen(false);
      } finally {
        setSavingEdit(false);
      }
    };

    const handleConfirmDeactivate = async () => {
      if (!deactivateTarget) return;
      setDeactivating(true);
      try {
        const res = await deactivateDispositivo(deactivateTarget.id_dispositivo);
        setDeactivateTarget(null);
        if (detailDevice?.id_dispositivo === res.dispositivo.id_dispositivo) {
          setDetailDevice(res.dispositivo);
        }
        onNotify?.(res.message, 'success');
        await loadInventory();
      } catch (err: any) {
        onNotify?.(err?.message || 'Error al desactivar el dispositivo.', 'alert');
      } finally {
        setDeactivating(false);
      }
    };

    return (
      <div className="space-y-6">
        <ModuleHeader
          title="Dispositivos"
          description="Comprueba la conexión de los equipos y asigna cada uno a una zona."
          icon={<Cpu className="w-5 h-5" />}
          actions={
            <>
              <button
                type="button"
                onClick={loadInventory}
                className="simoa-btn-secondary px-4 py-2 text-xs cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                Actualizar
              </button>
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => {
                    setCreateError('');
                    setShowAddModal(true);
                  }}
                  className="simoa-btn-primary px-5 py-2 text-xs cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  Nuevo dispositivo
                </button>
              )}
            </>
          }
          subTabs={[
            {
              id: 'inventory',
              label: 'Inventario y conectividad',
              badge: items.length,
              icon: <Cpu className="w-3.5 h-3.5" />,
            },
            {
              id: 'mqtt',
              label: 'Servicio de comunicación',
              icon: <Radio className="w-3.5 h-3.5" />,
            },
            {
              id: 'simulator',
              label: 'Simulador IoT y Metadatos',
              icon: <Radio className="w-3.5 h-3.5" />,
            },
          ]}
          activeSubTab={activeSection}
          onSelectSubTab={(id) => setActiveSection(id as 'inventory' | 'mqtt' | 'simulator')}
        />

        {/* Estado real del Broker MQTT (sin simulación) */}
        {brokerMensaje && (
          <div
            className={`p-4 rounded-[18px] border flex items-start gap-3 text-xs shadow-2xs ${
              brokerDisponible
                ? 'bg-[#fafbf6] border-[#86efac] text-[#26332D]'
                : 'bg-[#fffdf7] border-[#d3b76b] text-[#634606]'
            }`}
          >
            {brokerDisponible ? (
              <Wifi className="w-4 h-4 text-[#164734] shrink-0 mt-0.5" />
            ) : (
              <WifiOff className="w-4 h-4 text-[#9a5b04] shrink-0 mt-0.5" />
            )}
            <div>
              <span className="font-semibold">Estado del servicio de mensajería: </span>
              <span>{brokerMensaje}</span>
            </div>
          </div>
        )}

        {activeSection === 'simulator' ? (
          <VirtualSimulatorPanel
            userRole={currentUserRole}
            locations={locations}
            onNotify={onNotify}
          />
        ) : activeSection === 'mqtt' ? (
          <MqttMonitorPanel userRole={currentUserRole} />
        ) : (
          <>
            {/* KPI: Contador Global de Conectividad (RF-19) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <StatKpiCard
                label="Equipos conectados"
                value={stats.online}
                unit={`/ ${stats.totalActivos} activos`}
                subtitle={stats.totalActivos === 0 ? 'Sin equipos activos registrados' : `${stats.pct}% de disponibilidad`}
                badgeText={stats.online > 0 ? 'En línea' : 'En espera'}
                icon={<Wifi className="w-5 h-5" />}
                tone="connectivity"
              />
              <StatKpiCard
                label="Desconectados"
                value={stats.offline}
                unit="equipos"
                subtitle="Sin respuesta reciente"
                icon={<WifiOff className="w-5 h-5" />}
                tone={stats.offline > 0 ? 'danger' : 'neutral'}
              />
              <StatKpiCard
                label="Advertencia o fallo"
                value={stats.warning + stats.errorCnt}
                unit="equipos"
                subtitle="Retraso de envío o error"
                icon={<ShieldAlert className="w-5 h-5" />}
                tone={stats.warning + stats.errorCnt > 0 ? 'warning' : 'neutral'}
              />
              <StatKpiCard
                label="Señal débil"
                value={stats.weakSignal}
                unit="equipos"
                subtitle="Intensidad inferior a -80 dBm"
                badgeText="Preventivo"
                icon={<Clock className="w-5 h-5" />}
                tone={stats.weakSignal > 0 ? 'warning' : 'neutral'}
              />
            </div>

            {/* Barra de Búsqueda y Filtros */}
            <ResponsiveFilters>
              <div className="bg-white border border-[#D5DDD0] rounded-xl shadow-[0_1px_3px_rgba(22,71,52,0.04)] p-4 sm:p-5 grid grid-cols-1 md:grid-cols-4 gap-3">
                <div className="md:col-span-2 relative">
                  <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                  <input
                    type="text"
                    placeholder="Buscar por nombre, código, MAC o zona..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="apple-pill-input w-full pl-10 pr-4 py-2 text-sm bg-white"
                  />
                </div>

                <CustomSelect
                  value={estadoFilter}
                  onChange={(e) => setEstadoFilter(e.target.value)}
                  className="apple-pill-select py-2 text-sm bg-white"
                  aria-label="Filtrar por estado"
                >
                  <option value="ALL">Todos los estados</option>
                  <option value="ONLINE">Conectados (ONLINE)</option>
                  <option value="ADVERTENCIA">Con retraso (ADVERTENCIA)</option>
                  <option value="OFFLINE">Desconectados (OFFLINE)</option>
                  <option value="ERROR">Con error (ERROR)</option>
                  <option value="PENDIENTE">Pendiente de activación</option>
                  <option value="INACTIVO">Inactivos</option>
                  <option value="WEAK_SIGNAL">Señal débil (&lt; -80 dBm)</option>
                </CustomSelect>

                <CustomSelect
                  value={tipoFilter}
                  onChange={(e) => setTipoFilter(e.target.value)}
                  className="apple-pill-select py-2 text-sm bg-white"
                  aria-label="Filtrar por tipo"
                >
                  <option value="ALL">Todos los tipos</option>
                  <option value="ESP32">ESP32</option>
                  <option value="ESP8266">ESP8266</option>
                  <option value="Gateway">Gateway</option>
                </CustomSelect>
              </div>
            </ResponsiveFilters>

            {/* Error de carga */}
            {loadError && (
              <div className="p-4 rounded-[18px] bg-[#fdecec] border border-[#e2a6ac] text-[#7f1621] text-sm flex items-center gap-2.5">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{hasLoaded ? `No se pudo actualizar. Los datos mostrados pueden estar desactualizados. ${loadError}` : loadError}</span>
              </div>
            )}

            {/* Inventario Responsive */}
            {!hasLoaded && loading ? (
              <div className="p-10 flex items-center justify-center gap-3 text-[#405b4b] text-sm bg-[#fafbf6] rounded-[20px] border border-[#b3c9b8]/80">
                <Loader2 className="w-5 h-5 animate-spin text-[#164734]" />
                <span>Consultando dispositivos registrados...</span>
              </div>
            ) : !hasLoaded && loadError ? null : visibleItems.length === 0 ? (
              <EmptyStateCard
                icon={<Cpu className="w-6 h-6" />}
                title="No hay dispositivos para mostrar"
                description="No se encontraron equipos registrados con los filtros actuales."
                action={
                  isAdmin ? (
                    <button
                      type="button"
                      onClick={() => {
                        setCreateError('');
                        setShowAddModal(true);
                      }}
                      className="simoa-btn-primary px-5 py-2 text-xs cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                      Registrar primer dispositivo
                    </button>
                  ) : undefined
                }
              />
            ) : (
              <div className="simoa-table-wrap">
                <table role="table" className="simoa-records inventory w-full text-left border-collapse text-sm">
                  <thead role="rowgroup">
                    <tr role="row">
                      <th scope="col" role="columnheader" className="py-3.5 px-4">Dispositivo</th>
                      <th scope="col" role="columnheader" className="py-3.5 px-4">Código</th>
                      <th scope="col" role="columnheader" className="py-3.5 px-4">MAC / Tipo</th>
                      <th scope="col" role="columnheader" className="py-3.5 px-4">Zona</th>
                      <th scope="col" role="columnheader" className="py-3.5 px-4">Señal WiFi (RSSI)</th>
                      <th scope="col" role="columnheader" className="py-3.5 px-4">Estado / Último contacto</th>
                      <th scope="col" role="columnheader" className="py-3.5 px-4 text-right">Acciones</th>
                    </tr>
                  </thead>
                  <tbody role="rowgroup" className="divide-y divide-[#eaf4e7]">
                  {visibleItems.map((dev) => {
                    const live = statusById.get(dev.id_dispositivo);
                    const effectiveState = live?.estado ?? dev.estado;
                    const effectiveRssi = live?.rssi_dbm ?? dev.rssi_dbm;
                    const effectivePing = live?.ultimo_ping ?? dev.ultimo_ping;
                    return (
                      <tr role="row" key={dev.id_dispositivo} className="hover:bg-obsidian-shell/60 transition-colors">
                        <td data-label="Dispositivo" role="cell" className="py-3.5 px-4">
                          <div className="font-medium text-pure-white">{dev.nombre}</div>
                          <div className="text-[11px] text-slate-text font-mono">
                            FW {dev.firmware_version || '—'} · {dev.historial_mediciones_count} lecturas
                          </div>
                        </td>
                        <td data-label="Código" role="cell" className="py-3.5 px-4 font-mono text-xs text-neon-pulse">
                          {dev.codigo || dev.id_dispositivo}
                        </td>
                        <td data-label="MAC / Tipo" role="cell" className="py-3.5 px-4 text-xs">
                          <div className="font-mono text-pure-white">{dev.mac_address}</div>
                          <div className="text-[11px] text-slate-text">{dev.tipo}</div>
                        </td>
                        <td data-label="Zona" role="cell" className="py-3.5 px-4 text-xs text-slate-text">{dev.ubicacion}</td>
                        <td data-label="Señal WiFi (RSSI)" role="cell" className="py-3.5 px-4">
                          <DeviceRssiBadge
                            rssi={effectiveRssi}
                            isOffline={effectiveState === 'OFFLINE'}
                          />
                        </td>
                        <td data-label="Estado / Último contacto" role="cell" className="py-3.5 px-4">
                          <DeviceConnectivityBadge state={effectiveState} />
                          <p
                            className="mt-1 text-[11px] text-slate-text font-mono"
                            title={`Último ping registrado: ${formatLastContact(effectivePing)}`}
                          >
                            {formatRelativeTime(effectivePing)}
                          </p>
                          {effectiveState === 'ADVERTENCIA' && (
                            <p className="text-xs text-signal-yellow">Retraso en la comunicación</p>
                          )}
                          {effectiveState === 'OFFLINE' && (
                            <p className="text-xs text-emerald-300">Comunicación interrumpida</p>
                          )}
                        </td>
                        <td data-label="Acciones" role="cell" className="py-3.5 px-4 text-right">
                          <div className="simoa-row-actions-grid">
                            <button
                              type="button"
                              onClick={() => handleOpenFicha(dev.id_dispositivo)}
                              title="Ver ficha técnica detallada e historial por dispositivo"
                              className="simoa-action-btn bg-emerald-50 border border-emerald-200 text-[#164734] hover:bg-emerald-100 cursor-pointer"
                            >
                              <FileText className="w-3.5 h-3.5 shrink-0" />
                              <span>Ficha técnica</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => openDetailModal(dev)}
                              className="simoa-action-btn bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 hover:border-slate-300 cursor-pointer"
                            >
                              <Eye className="w-3.5 h-3.5 shrink-0" />
                              <span>{isAdmin ? 'Editar' : 'Ver detalle'}</span>
                            </button>
                            {isAdmin && (
                              (live?.estado ?? dev.estado) !== 'INACTIVO' ? (
                                <button
                                  type="button"
                                  onClick={() => setDeactivateTarget(dev)}
                                  className="simoa-action-btn bg-red-50 border border-red-200 text-red-700 hover:bg-red-100 cursor-pointer"
                                >
                                  <PowerOff className="w-3.5 h-3.5 shrink-0" />
                                  <span>Desactivar</span>
                                </button>
                              ) : (
                                <span
                                  aria-hidden="true"
                                  className="simoa-action-btn border border-slate-100 bg-slate-50 text-slate-400 cursor-default"
                                >
                                  Inactivo
                                </span>
                              )
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}

        {/* Modal: Nuevo Dispositivo */}
        {showAddModal && (
          <RecordDialog titleId="devices-form-title" onDismiss={() => setShowAddModal(false)}>
            <div className="bg-deep-abyss border border-graphite-fill rounded-[20px] w-full max-w-lg p-6 space-y-5 text-pure-white">
              <div className="flex items-center justify-between">
                <div>
                  <p className="sauce-eyebrow text-neon-pulse">REGISTRO DE HARDWARE</p>
                  <h2 id="devices-form-title" className="text-lg font-medium mt-0.5">Nuevo dispositivo IoT</h2>
                </div>
                <button aria-label="Cerrar formulario"
                  onClick={() => setShowAddModal(false)}
                  className="text-slate-text hover:text-pure-white cursor-pointer"
                >
                  ✕
                </button>
              </div>

              <form onSubmit={handleCreateSubmit} noValidate className="space-y-4 text-sm">
                <div>
                  <label htmlFor="devices-name" className="block text-xs text-slate-text mb-1">Nombre del nodo *</label>
                  <input id="devices-name"
                    type="text"
                    required
                    value={newNombre}
                    onChange={(e) => setNewNombre(e.target.value)}
                    placeholder="Ej. Nodo Invernadero Norte"
                    className="apple-pill-input w-full py-2.5"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="devices-mac" className="block text-xs text-slate-text mb-1">
                      Dirección MAC (AA:BB:CC:DD:EE:FF) *
                    </label>
                    <input id="devices-mac"
                      type="text"
                      required
                      value={newMac}
                      onChange={(e) => {
                        setNewMac(e.target.value);
                        if (createError) setCreateError('');
                      }}
                      placeholder="24:6F:28:B1:C0:04"
                      className="apple-pill-input w-full py-2.5 font-mono uppercase"
                    />
                  </div>

                  <div>
                    <label htmlFor="devices-type" className="block text-xs text-slate-text mb-1">Tipo de dispositivo *</label>
                    <CustomSelect id="devices-type"
                      value={newTipo}
                      onChange={(e) => setNewTipo(e.target.value as DispositivoTipo)}
                      className="apple-pill-select w-full py-2.5"
                    >
                      <option value="ESP32">ESP32</option>
                      <option value="ESP8266">ESP8266</option>
                      <option value="Gateway">Gateway</option>
                    </CustomSelect>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="devices-firmware" className="block text-xs text-slate-text mb-1">Versión de firmware *</label>
                    <input id="devices-firmware"
                      type="text"
                      required
                      value={newFirmware}
                      onChange={(e) => setNewFirmware(e.target.value)}
                      placeholder="v2.4.0"
                      className="apple-pill-input w-full py-2.5 font-mono"
                    />
                  </div>

                  <div>
                    <label htmlFor="devices-zone" className="block text-xs text-slate-text mb-1">Ubicación asignada (catálogo activo) *</label>
                    <CustomSelect id="devices-zone"
                      required
                      value={newUbicacion}
                      onChange={(e) => setNewUbicacion(e.target.value)}
                      className="apple-pill-select w-full py-2.5"
                    >
                      {activeUbicaciones.map((u) => (
                        <option key={u.ubicacion_id} value={u.ubicacion_id}>
                          {u.nombre} ({u.codigo_area})
                        </option>
                      ))}
                    </CustomSelect>
                  </div>
                </div>

                <div className="p-3 rounded-[10px] bg-obsidian-shell border border-graphite-fill text-xs text-slate-text flex items-center gap-2">
                  <Clock className="w-4 h-4 text-signal-yellow shrink-0" />
                  <span>
                    El nodo se registrará en estado <strong className="text-signal-yellow">PENDIENTE</strong> hasta confirmar conexión real con el broker MQTT.
                  </span>
                </div>

                {createError && (
                  <div
                    role="alert"
                    className="p-3 rounded-[10px] bg-[#15803d]/15 border border-[#15803d]/50 text-[#bbf7d0] text-xs flex items-center gap-2"
                  >
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{createError}</span>
                  </div>
                )}

                <div className="flex justify-end gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowAddModal(false)}
                    className="px-4 py-2 rounded-[56px] border border-graphite-fill text-slate-text hover:text-pure-white text-xs cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={submittingCreate}
                    className="sauce-btn-primary px-5 py-2 text-xs inline-flex items-center gap-2 cursor-pointer"
                  >
                    {submittingCreate && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    Guardar dispositivo
                  </button>
                </div>
              </form>
            </div>
          </RecordDialog>
        )}

        {/* Modal: Credenciales MQTT generadas una única vez */}
        {createdCreds && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-charcoal/80 backdrop-blur-sm">
            <div className="bg-deep-abyss border border-neon-pulse/60 rounded-[20px] w-full max-w-lg p-6 space-y-4 text-pure-white">
              <div className="flex items-center gap-2.5">
                <Key className="w-5 h-5 text-neon-pulse" />
                <h3 className="text-lg font-medium">Credenciales MQTT generadas</h3>
              </div>
              <p className="text-xs text-signal-yellow">
                Copia y guarda la contraseña MQTT ahora: por seguridad, el servidor solo almacena su hash bcrypt y no volverá a mostrarla.
              </p>

              <div className="space-y-2.5 text-xs font-mono">
                {[
                  { k: 'codigo', label: 'Código', val: createdCreds.codigo },
                  { k: 'client', label: 'Client ID', val: createdCreds.mqtt_client_id },
                  { k: 'topic', label: 'Tópico', val: createdCreds.mqtt_topic },
                  { k: 'user', label: 'Usuario MQTT', val: createdCreds.mqtt_username },
                  { k: 'pass', label: 'Contraseña MQTT', val: createdCreds.mqtt_password },
                ].map((row) => (
                  <div
                    key={row.k}
                    className="flex items-center justify-between gap-2 p-2.5 rounded-[10px] bg-obsidian-shell border border-graphite-fill"
                  >
                    <div className="truncate">
                      <span className="text-slate-text block text-[10px] uppercase">{row.label}</span>
                      <span className="text-pure-white">{row.val}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleCopy(row.k, row.val)}
                      className="p-1.5 rounded-[8px] bg-deep-abyss border border-graphite-fill text-neon-pulse cursor-pointer shrink-0"
                    >
                      {copiedField === row.k ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                ))}
              </div>

              <div className="flex justify-end pt-2">
                <button
                  onClick={() => setCreatedCreds(null)}
                  className="sauce-btn-primary px-5 py-2 text-xs cursor-pointer"
                >
                  Entendido, cerrar
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Modal: Detalle y Edición */}
        {detailDevice && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-charcoal/80 backdrop-blur-sm">
            <div className="bg-deep-abyss border border-graphite-fill rounded-[20px] w-full max-w-xl p-6 space-y-5 text-pure-white max-h-[90vh] overflow-y-auto">
              <div className="flex items-center justify-between">
                <div>
                  <p className="sauce-eyebrow text-neon-pulse">
                    {detailDevice.codigo || detailDevice.id_dispositivo}
                  </p>
                  <h2 className="text-lg font-medium mt-0.5">Detalle del dispositivo IoT</h2>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => {
                      const id = detailDevice.id_dispositivo;
                      setDetailDevice(null);
                      handleOpenFicha(id);
                    }}
                    title="Abrir Ficha Técnica Detallada"
                    className="px-3 py-1.5 rounded-[56px] bg-emerald-500/15 border border-emerald-500/40 text-console-accent hover:bg-emerald-500/25 text-xs inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    <span>Ficha Técnica</span>
                  </button>
                  <button
                    onClick={() => setDetailDevice(null)}
                    className="text-slate-text hover:text-pure-white cursor-pointer p-1"
                  >
                    ✕
                  </button>
                </div>
              </div>

              {loadingDetail ? (
                <div className="py-8 flex items-center justify-center gap-2 text-slate-text text-sm">
                  <Loader2 className="w-4 h-4 animate-spin text-neon-pulse" />
                  <span>Cargando detalle desde MySQL...</span>
                </div>
              ) : (
                <div className="space-y-4 text-sm">
                  <div className="grid grid-cols-2 gap-3 p-3.5 rounded-[12px] bg-obsidian-shell border border-graphite-fill text-xs">
                    <div>
                      <span className="text-slate-text block">Estado</span>
                      <DeviceConnectivityBadge state={detailStatus?.estado ?? detailDevice.estado} />
                      <p className="mt-1 text-slate-text font-mono">
                        Último contacto: {formatRelativeTime(detailStatus?.ultimo_ping ?? detailDevice.ultimo_ping)}
                      </p>
                      <p className="text-[10px] text-slate-text font-mono">
                        {formatLastContact(detailStatus?.ultimo_ping ?? detailDevice.ultimo_ping)}
                      </p>
                    </div>

                    <div>
                      <span className="text-slate-text block">Intensidad WiFi (RSSI)</span>
                      <div className="mt-1 flex items-center gap-1.5">
                        <DeviceRssiBadge
                          rssi={detailStatus?.rssi_dbm ?? detailDevice.rssi_dbm}
                          isOffline={(detailStatus?.estado ?? detailDevice.estado) === 'OFFLINE'}
                        />
                      </div>
                      {(detailStatus?.rssi_dbm ?? detailDevice.rssi_dbm) !== null &&
                        (detailStatus?.rssi_dbm ?? detailDevice.rssi_dbm) !== undefined &&
                        (detailStatus?.rssi_dbm ?? detailDevice.rssi_dbm)! < -80 && (
                          <p className="mt-1 text-signal-yellow text-[10px] font-mono">
                            Advertencia: &lt; -80 dBm (cobertura débil)
                          </p>
                        )}
                    </div>

                    <div>
                      <span className="text-slate-text block">Historial de mediciones</span>
                      <span className="font-mono font-medium text-neon-pulse">
                        {detailDevice.historial_mediciones_count} registros
                      </span>
                    </div>

                    <div>
                      <span className="text-slate-text block">Silencio Transcurrido</span>
                      <span className="font-mono text-pure-white">
                        {(detailStatus?.silencio_segundos ?? detailDevice.silencio_segundos) !== null &&
                        (detailStatus?.silencio_segundos ?? detailDevice.silencio_segundos) !== undefined
                          ? `${detailStatus?.silencio_segundos ?? detailDevice.silencio_segundos} segundos`
                          : 'Sin silencio registrado'}
                      </span>
                    </div>

                    <div className="col-span-2">
                      <span className="text-slate-text block">Tópico MQTT</span>
                      <span className="font-mono text-pure-white break-all">
                        {detailDevice.mqtt_topic || '—'}
                      </span>
                    </div>
                    <div className="col-span-2">
                      <span className="text-slate-text block">Client ID MQTT</span>
                      <span className="font-mono text-pure-white break-all">
                        {detailDevice.mqtt_client_id || '—'}
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs text-slate-text mb-1">Nombre</label>
                      <input
                        type="text"
                        disabled={!isAdmin}
                        value={editNombre}
                        onChange={(e) => setEditNombre(e.target.value)}
                        className="apple-pill-input w-full py-2 disabled:opacity-60"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-slate-text mb-1">MAC</label>
                      <input
                        type="text"
                        disabled={!isAdmin}
                        value={editMac}
                        onChange={(e) => setEditMac(e.target.value)}
                        className="apple-pill-input w-full py-2 font-mono uppercase disabled:opacity-60"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-slate-text mb-1">Tipo</label>
                      <CustomSelect
                        disabled={!isAdmin}
                        value={editTipo}
                        onChange={(e) => setEditTipo(e.target.value as DispositivoTipo)}
                        className="apple-pill-select w-full py-2 disabled:opacity-60"
                      >
                        <option value="ESP32">ESP32</option>
                        <option value="ESP8266">ESP8266</option>
                        <option value="Gateway">Gateway</option>
                      </CustomSelect>
                    </div>
                    <div>
                      <label className="block text-xs text-slate-text mb-1">Firmware</label>
                      <input
                        type="text"
                        disabled={!isAdmin}
                        value={editFirmware}
                        onChange={(e) => setEditFirmware(e.target.value)}
                        className="apple-pill-input w-full py-2 font-mono disabled:opacity-60"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-xs text-slate-text mb-1">Ubicación asignada (catálogo activo)</label>
                      <CustomSelect
                        disabled={!isAdmin || detailDevice.estado === 'INACTIVO'}
                        value={editUbicacion}
                        onChange={(e) => setEditUbicacion(e.target.value)}
                        className="apple-pill-select w-full py-2 disabled:opacity-60"
                      >
                        {activeUbicaciones.map((u) => (
                          <option key={u.ubicacion_id} value={u.ubicacion_id}>
                            {u.nombre} ({u.codigo_area})
                          </option>
                        ))}
                      </CustomSelect>
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-xs text-slate-text mb-1">Observación técnica</label>
                      <input
                        type="text"
                        disabled={!isAdmin}
                        value={editObs}
                        onChange={(e) => setEditObs(e.target.value)}
                        className="apple-pill-input w-full py-2 disabled:opacity-60"
                      />
                    </div>
                  </div>

                  {editError && (
                    <div className="p-3 rounded-[10px] bg-[#15803d]/15 border border-[#15803d]/50 text-[#bbf7d0] text-xs flex items-center gap-2">
                      <AlertCircle className="w-4 h-4 shrink-0" />
                      <span>{editError}</span>
                    </div>
                  )}

                  {/* RF-03: Reasignación dedicada con confirmación Actual -> Nueva */}
                  {isAdmin && detailDevice.estado !== 'INACTIVO' && (
                    <div className="p-3.5 rounded-[12px] bg-obsidian-shell border border-graphite-fill space-y-2.5 text-xs">
                      <div className="font-medium text-pure-white">
                        Reasignar ubicación física
                      </div>
                      <div className="text-slate-text">
                        Ubicación actual:{' '}
                        <strong className="text-neon-pulse">
                          {detailDevice.ubicacion} ({detailDevice.codigo_area || detailDevice.ubicacion_id})
                        </strong>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <CustomSelect
                          value={reassignTargetUbiId}
                          onChange={(e) => {
                            setReassignTargetUbiId(e.target.value);
                            setConfirmReassignOpen(false);
                          }}
                          className="apple-pill-select py-2 text-xs"
                        >
                          {activeUbicaciones.map((u) => (
                            <option key={u.ubicacion_id} value={u.ubicacion_id}>
                              {u.nombre} ({u.codigo_area})
                            </option>
                          ))}
                        </CustomSelect>
                        <input
                          type="text"
                          value={reassignMotivo}
                          onChange={(e) => setReassignMotivo(e.target.value)}
                          placeholder="Motivo del traslado (opcional)"
                          className="apple-pill-input py-2 text-xs"
                        />
                      </div>

                      {reassignTargetUbiId &&
                        reassignTargetUbiId !== detailDevice.ubicacion_id &&
                        !confirmReassignOpen && (
                          <button
                            type="button"
                            onClick={() => setConfirmReassignOpen(true)}
                            className="px-4 py-1.5 rounded-[56px] bg-neon-pulse text-console-on-solid font-medium cursor-pointer"
                          >
                            Cambiar ubicación
                          </button>
                        )}

                      {confirmReassignOpen && (
                        <div className="p-3 rounded-[10px] bg-signal-yellow/15 border border-signal-yellow/50 space-y-2">
                          <p className="text-signal-yellow">
                            Confirmar traslado: <strong>{detailDevice.ubicacion}</strong> →{' '}
                            <strong>
                              {activeUbicaciones.find((u) => u.ubicacion_id === reassignTargetUbiId)?.nombre}
                            </strong>
                          </p>
                          <div className="flex justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => setConfirmReassignOpen(false)}
                              className="px-3 py-1 rounded-[56px] border border-graphite-fill text-pure-white cursor-pointer"
                            >
                              Cancelar
                            </button>
                            <button
                              type="button"
                              disabled={reassigning}
                              onClick={handleConfirmReassign}
                              className="sauce-btn-primary px-4 py-1 text-xs inline-flex items-center gap-1 cursor-pointer"
                            >
                              {reassigning && <Loader2 className="w-3 h-3 animate-spin" />}
                              Confirmar traslado
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {/* RF-03: Historial de Cambios de Ubicación */}
                  <div className="p-3.5 rounded-[12px] bg-obsidian-shell border border-graphite-fill space-y-2 text-xs">
                    <div className="font-medium text-pure-white">
                      Historial de ubicaciones ({deviceHistorial.length})
                    </div>
                    {deviceHistorial.length === 0 ? (
                      <p className="text-slate-text">Sin cambios registrados.</p>
                    ) : (
                      <div className="space-y-1.5 max-h-36 overflow-y-auto">
                        {deviceHistorial.map((h) => (
                          <div
                            key={h.id_historial}
                            className="p-2 rounded-[8px] bg-deep-abyss border border-graphite-fill/60 flex flex-col gap-0.5"
                          >
                            <div className="text-pure-white">
                              {h.ubicacion_anterior_nombre ? `${h.ubicacion_anterior_nombre} → ` : 'Inicial → '}
                              <span className="text-neon-pulse font-medium">
                                {h.ubicacion_nueva_nombre} ({h.ubicacion_nueva_codigo})
                              </span>
                            </div>
                            <div className="text-[11px] text-slate-text font-mono">
                              {new Date(h.fecha_cambio).toLocaleString()} · {h.usuario_responsable_correo}
                              {h.motivo ? ` · ${h.motivo}` : ''}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* RF-04: Sensores Asociados en MySQL */}
                  <div className="p-3.5 rounded-[12px] bg-obsidian-shell border border-graphite-fill space-y-2 text-xs">
                    <div className="font-medium text-pure-white">
                      Sensores asociados ({deviceSensores.length})
                    </div>
                    {deviceSensores.length === 0 ? (
                      <p className="text-slate-text">
                        No hay sensores vinculados a este dispositivo todavía.
                      </p>
                    ) : (
                      <div className="space-y-1.5 max-h-36 overflow-y-auto">
                        {deviceSensores.map((s) => (
                          <div
                            key={s.id_sensor}
                            className="p-2 rounded-[8px] bg-deep-abyss border border-graphite-fill/60 flex items-center justify-between gap-2"
                          >
                            <div>
                              <div className="text-neon-pulse font-medium">
                                {s.nombre || s.identificador}
                                <span className="ml-1.5 text-[11px] font-mono text-slate-text">
                                  ({s.identificador} · {s.modelo})
                                </span>
                              </div>
                              <div className="text-[11px] text-slate-text">
                                {s.variables_medidas.map((v) => `${v.variable} (${v.unidad})`).join(', ')}
                              </div>
                            </div>
                            <span className="font-mono text-[11px] text-pure-white">{s.estado}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {isAdmin && confirmSaveOpen && (
                    <div className="p-3.5 rounded-[12px] bg-signal-yellow/15 border border-signal-yellow/50 text-xs space-y-3">
                      <p className="text-signal-yellow font-medium">
                        ¿Confirmas guardar los cambios en MySQL para este dispositivo?
                      </p>
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setConfirmSaveOpen(false)}
                          className="px-3 py-1.5 rounded-[56px] border border-graphite-fill text-pure-white cursor-pointer"
                        >
                          Cancelar
                        </button>
                        <button
                          type="button"
                          disabled={savingEdit}
                          onClick={handleSaveEdit}
                          className="sauce-btn-primary px-4 py-1.5 text-xs inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          {savingEdit && <Loader2 className="w-3 h-3 animate-spin" />}
                          Confirmar guardado
                        </button>
                      </div>
                    </div>
                  )}

                  <div className="flex justify-end gap-3 pt-2">
                    <button
                      type="button"
                      onClick={() => setDetailDevice(null)}
                      className="px-4 py-2 rounded-[56px] border border-graphite-fill text-slate-text hover:text-pure-white text-xs cursor-pointer"
                    >
                      Cerrar
                    </button>
                    {isAdmin && !confirmSaveOpen && (
                      <button
                        type="button"
                        onClick={() => setConfirmSaveOpen(true)}
                        className="sauce-btn-primary px-5 py-2 text-xs cursor-pointer"
                      >
                        Guardar cambios
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Modal: Confirmación de Desactivación Lógica (RN-03) */}
        {deactivateTarget && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-charcoal/80 backdrop-blur-sm">
            <div className="bg-deep-abyss border border-[#15803d]/50 rounded-[20px] w-full max-w-md p-6 space-y-4 text-pure-white">
              <div className="flex items-center gap-2.5 text-[#bbf7d0]">
                <ShieldAlert className="w-5 h-5" />
                <h3 className="text-lg font-medium">Desactivar dispositivo</h3>
              </div>
              <p className="text-xs text-slate-text leading-relaxed">
                El dispositivo <strong className="text-pure-white">{deactivateTarget.nombre}</strong> ({deactivateTarget.mac_address}) pasará a estado <strong className="text-pure-white">INACTIVO</strong>. No se eliminará físicamente y conservará sus{' '}
                <strong className="text-neon-pulse">{deactivateTarget.historial_mediciones_count}</strong> mediciones y relaciones históricas.
              </p>
              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setDeactivateTarget(null)}
                  className="px-4 py-2 rounded-[56px] border border-graphite-fill text-slate-text hover:text-pure-white text-xs cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={deactivating}
                  onClick={handleConfirmDeactivate}
                  className="px-5 py-2 rounded-[56px] bg-[#15803d] text-pure-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {deactivating && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  Confirmar desactivación
                </button>
              </div>
            </div>
          </div>
        )}
        {/* Modal: Ficha Técnica e Historial (RF-20 / RN-22) */}
        {fichaModalOpen && selectedFichaDeviceId && (
          <DeviceFichaTecnicaModal
            deviceId={selectedFichaDeviceId}
            isOpen={fichaModalOpen}
            onClose={() => {
              setFichaModalOpen(false);
              setSelectedFichaDeviceId(null);
            }}
            currentUserRole={currentUserRole}
            locations={activeUbicaciones}
            onNotify={onNotify}
            onDeviceUpdated={() => void loadInventory()}
          />
        )}
      </div>
    );
  }
);
