import { alertGuidance } from './services/alertGuidance';
/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useCallback, useMemo, useRef, Suspense } from 'react';
import {
  Usuario,
  Ubicacion,
  Dispositivo,
  Sensor,
  Alerta,
  DLQEntry,
} from './types/iot';
import {
  getStoredDispositivos,
  saveStoredDispositivos,
  getStoredSensores,
  saveStoredSensores,
  getStoredAlertas,
  saveStoredAlertas,
  getStoredDLQ,
  saveStoredDLQ,
} from './services/storage';
import { telemetryEngineInstance } from './services/telemetryEngine';
import {
  otelTracer,
  redisCache,
  networkSimulator,
  MobileViewportProfile,
} from './services/performanceEngine';
import { Navbar } from './components/layout/Navbar';
import { Sidebar } from './components/layout/Sidebar';
import { EnvironmentalLandingPage } from './components/landing/EnvironmentalLandingPage';
import { LiveTelemetryView } from './components/dashboard/LiveTelemetryView';
import { HeroSkeleton, CardGridSkeleton } from './components/common/SkeletonLoader';
import { Check, AlertCircle, Smartphone, Loader2, AlertTriangle, AlertOctagon, Volume2, VolumeX, X } from 'lucide-react';
import {
  fetchCurrentUser,
  fetchUserPreferences,
  saveUserPreferences,
  logoutSession,
  getDefaultTabForRole,
  canAccessTab,
} from './services/authService';
import { useTheme } from './context/ThemeContext';
import { fetchUbicaciones } from './services/locationService';
import { useSiteDataVersion, watchSiteData } from './services/siteData';
import { DeviceConnectivity, watchDeviceConnectivity } from './services/deviceService';
import {
  BackendAlertaDTO,
  fetchAlertas,
  LiveAlertRecord,
  mapBackendAlertaToUi,
  mergeAlertsDeduplicated,
} from './services/alertService';

const FIELD_SIMULATOR_ENABLED = import.meta.env.DEV && import.meta.env.VITE_ENABLE_FIELD_SIMULATOR === 'true';

// ErrorBoundary para evitar pantallas vacías si falla un chunk o vista
class SystemErrorBoundary extends React.Component<
  { children: React.ReactNode; onReset: () => void },
  { hasError: boolean }
> {
  constructor(props: { children: React.ReactNode; onReset: () => void }) {
    super(props);
    this.state = { hasError: false };
  }
  static getDerivedStateFromError(_error: Error) {
    return { hasError: true };
  }
  componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
    console.error('SystemErrorBoundary caught error:', error, errorInfo);
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="p-8 bg-[#f0fdf4] border border-[#86efac] rounded-[16px] text-center space-y-4">
          <h3 className="text-lg font-semibold text-[#0d1310]">Ocurrió un error al cargar el módulo</h3>
          <p className="text-sm text-[#14532d]">
            No pudimos mostrar esta pantalla. Intenta volver al inicio o recargarla.
          </p>
          <button
            onClick={() => {
              this.setState({ hasError: false });
              this.props.onReset();
            }}
            className="oryzo-pill-btn px-6 py-2.5 text-xs font-semibold cursor-pointer"
          >
            Volver al inicio
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

// Code-Splitting por página / vista mediante React.lazy() para módulos secundarios
const DeviceManagement = React.lazy(() =>
  import('./components/devices/DeviceManagement').then((m) => ({
    default: m.DeviceManagement,
  }))
);
const SuperadminPlatformView = React.lazy(() =>
  import('./components/platform/SuperadminPlatformView').then((m) => ({
    default: m.SuperadminPlatformView,
  }))
);
const AlertsManager = React.lazy(() =>
  import('./components/alerts/AlertsManager').then((m) => ({
    default: m.AlertsManager,
  }))
);
const HistoricalAnalytics = React.lazy(() =>
  import('./components/analytics/HistoricalAnalytics').then((m) => ({
    default: m.HistoricalAnalytics,
  }))
);
const AiDiagnosticPanel = React.lazy(() =>
  import('./components/ai/AiDiagnosticPanel').then((m) => ({
    default: m.AiDiagnosticPanel,
  }))
);
const FieldSimulatorModal = React.lazy(() =>
  import('./components/simulator/FieldSimulatorModal').then((m) => ({
    default: m.FieldSimulatorModal,
  }))
);
const LoginModal = React.lazy(() =>
  import('./components/auth/LoginModal').then((m) => ({
    default: m.LoginModal,
  }))
);
const PerformanceMonitorModal = React.lazy(() =>
  import('./components/common/PerformanceMonitorModal').then((m) => ({
    default: m.PerformanceMonitorModal,
  }))
);
const LocationCatalogView = React.lazy(() =>
  import('./components/locations/LocationCatalogView').then((m) => ({
    default: m.LocationCatalogView,
  }))
);
const SensorManagementView = React.lazy(() =>
  import('./components/sensors/SensorManagementView').then((m) => ({
    default: m.SensorManagementView,
  }))
);
const UserManagementView = React.lazy(() =>
  import('./components/users/UserManagementView').then((m) => ({
    default: m.UserManagementView,
  }))
);
const SettingsView = React.lazy(() =>
  import('./components/settings/SettingsView').then((m) => ({
    default: m.SettingsView,
  }))
);
const HelpGuideView = React.lazy(() =>
  import('./components/help/HelpGuideView').then((m) => ({
    default: m.HelpGuideView,
  }))
);

export default function App() {
  const { theme, setTheme } = useTheme();
  const prefsHydratedRef = useRef(false);

  useEffect(() => {
    if ('serviceWorker' in navigator && (location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
      navigator.serviceWorker.getRegistrations().then((regs) => {
        regs.forEach((r) => r.unregister());
      }).catch(() => {});
      if ('caches' in window) {
        caches.keys().then((keys) => keys.forEach((k) => caches.delete(k))).catch(() => {});
      }
    }
  }, []);

  // Mode: 'landing' (Página pública de presentación) vs 'system' (Plataforma de gestión IoT)
  const [viewMode, setViewMode] = useState<'landing' | 'system'>(() => {
    if (typeof window !== 'undefined' && (window.location.search.includes('sistema') || window.location.hash === '#sistema')) {
      return 'system';
    }
    return 'landing';
  });


  // Simulador de Viewport Móvil (Desktop / iPhone 15 390px / Android 412px)
  const [viewportProfile, setViewportProfile] = useState<MobileViewportProfile>(
    () => networkSimulator.getViewport()
  );

  useEffect(() => {
    return networkSimulator.subscribe(() => {
      setViewportProfile(networkSimulator.getViewport());
    });
  }, []);

  // App entities & real backend authentication state
  const [currentUser, setCurrentUser] = useState<Usuario | null>(null);
  const [authChecking, setAuthChecking] = useState<boolean>(true);
  const [locations, setLocations] = useState<Ubicacion[]>([]);
  const [selectedLocationId, setSelectedLocationId] = useState('');
  const locationsRevision = useSiteDataVersion('ubicaciones');
  const alertsRevision = useSiteDataVersion('alertas', 'ubicaciones', 'dispositivos', 'sensores');
  const [locationStatus, setLocationStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const locationRequest = useRef(0);

  const loadLocationsFromMySQL = useCallback(async () => {
    const request = ++locationRequest.current;
    try {
      const res = await fetchUbicaciones({ estado: 'ACTIVA' });
      if (request !== locationRequest.current) return;
      const mapped: Ubicacion[] = res.items.map((u) => ({
          id_ubicacion: u.ubicacion_id,
          invernadero_id: u.invernadero_id ?? null,
          nombre: u.nombre,
          descripcion: u.descripcion || u.tipo,
          codigo_area: u.codigo_area,
          temp_optima_min: 18,
          temp_optima_max: 25,
          hum_optima_min: 40,
          hum_optima_max: 70,
        }));
      setLocationStatus("ready");
      setLocations(mapped);
      setSelectedLocationId((prev) =>
        mapped.some((location) => location.id_ubicacion === prev) ? prev : (mapped[0]?.id_ubicacion ?? '')
      );
    } catch {
      if (request === locationRequest.current) setLocationStatus("error");
    }
  }, []);

  useEffect(() => {
    if (currentUser && currentUser.rol !== 'superadmin') return watchSiteData();
    locationRequest.current += 1;
    setLocationStatus("loading");
    setLocations([]);
    setSelectedLocationId('');
  }, [currentUser]);

  useEffect(() => {
    if (currentUser && currentUser.rol !== 'superadmin') void loadLocationsFromMySQL();
  }, [currentUser, locationsRevision, loadLocationsFromMySQL]);

  const [devices, setDevices] = useState<Dispositivo[]>(() => FIELD_SIMULATOR_ENABLED ? getStoredDispositivos() : []);
  const [sensors, setSensors] = useState<Sensor[]>(() => FIELD_SIMULATOR_ENABLED ? getStoredSensores() : []);
  const [connectivity, setConnectivity] = useState<DeviceConnectivity[] | null>(null);
  useEffect(() => {
    setConnectivity(null);
    if (currentUser && currentUser.rol !== 'superadmin') return watchDeviceConnectivity(setConnectivity);
  }, [currentUser]);
  const [alerts, setAlerts] = useState<LiveAlertRecord[]>(() => FIELD_SIMULATOR_ENABLED ? getStoredAlertas() : []);
  const [liveAlertBanner, setLiveAlertBanner] = useState<LiveAlertRecord | null>(null);
  const [alertSoundEnabled, setAlertSoundEnabled] = useState<boolean>(true);
  const notifiedAlertIdsRef = useRef<Set<string>>(new Set());
  const [dlqEntries, setDlqEntries] = useState<DLQEntry[]>(getStoredDLQ);

  // Active navigation tab inside the IoT platform
  const [activeTab, setActiveTab] = useState<string>('dashboard');

  // Modals & Layout state
  const [showSimulator, setShowSimulator] = useState<boolean>(false);
  const [showPerformanceModal, setShowPerformanceModal] = useState<boolean>(false);
  const [selectedAlertForModal, setSelectedAlertForModal] = useState<Alerta | null>(null);
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(false);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState<boolean>(false);

  // Verificar sesión activa contra FastAPI (/api/auth/me) al iniciar
  useEffect(() => {
    let active = true;
    fetchCurrentUser()
      .then((user) => {
        if (active && user) {
          setCurrentUser(user);
          setActiveTab(getDefaultTabForRole(user.rol));
        }
      })
      .finally(() => {
        if (active) setAuthChecking(false);
      });
    return () => {
      active = false;
    };
  }, []);

  // Recuperar preferencias persistentes desde MySQL 8.4 al iniciar sesión
  useEffect(() => {
    if (!currentUser) {
      prefsHydratedRef.current = false;
      return;
    }
    let active = true;
    fetchUserPreferences()
      .then((prefs) => {
        if (!active || !prefs) return;
        if (prefs.tema === 'light' || prefs.tema === 'dark' || prefs.tema === 'auto') {
          setTheme(prefs.tema);
        }
        if (prefs.zona_preferida_id) {
          setSelectedLocationId(prefs.zona_preferida_id);
        }
      })
      .finally(() => {
        if (active) prefsHydratedRef.current = true;
      });
    return () => {
      active = false;
    };
  }, [currentUser?.id_usuario, setTheme]);

  // Persistir cambios de tema o zona preferida en MySQL 8.4
  useEffect(() => {
    if (!currentUser || !prefsHydratedRef.current) return;
    const timer = window.setTimeout(() => {
      void saveUserPreferences({
        tema: theme,
        zona_preferida_id: selectedLocationId || null,
        preferencias_visualizacion: {
          rol_vista:
            currentUser.rol === 'superadmin'
              ? 'superadministrador'
              : currentUser.rol === 'admin'
                ? 'administrador'
                : 'operador',
        },
      }).catch(() => {});
    }, 300);
    return () => window.clearTimeout(timer);
  }, [currentUser, theme, selectedLocationId]);

  // Streaming telemetry state (initialized synchronously so frame 1 is always complete)
  const [isStreaming, setIsStreaming] = useState<boolean>(true);

  // Toast feedback
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [toastType, setToastType] = useState<'success' | 'alert'>('success');

  const showToast = useCallback((msg: string, type: 'success' | 'alert' = 'success') => {
    setToastMessage(msg);
    setToastType(type);
    setTimeout(() => setToastMessage(null), 3800);
  }, []);

  const handleLogout = useCallback(async () => {
    await logoutSession();
    setCurrentUser(null);
    setAlerts([]);
    setLiveAlertBanner(null);
    setSelectedAlertForModal(null);
    notifiedAlertIdsRef.current.clear();
    setViewMode('landing');
    showToast('Sesión cerrada correctamente.');
  }, [showToast]);

  const handleAuthorizedTabChange = useCallback(
    (tab: string) => {
      if (!currentUser) return;
      if (!canAccessTab(currentUser.rol, tab)) {
        showToast('No tiene permisos suficientes para acceder a este módulo.', 'alert');
        setActiveTab(getDefaultTabForRole(currentUser.rol));
        return;
      }
      setActiveTab(tab);
    },
    [currentUser, showToast]
  );

  const handleOpenAlertDetail = useCallback(
    (alert: Alerta) => {
      setSelectedAlertForModal(alert);
      handleAuthorizedTabChange('alerts');
    },
    [handleAuthorizedTabChange]
  );

  // Web Audio Beeper for alerts
  const playAlertSound = useCallback(() => {
    try {
      const audioCtx = new (window.AudioContext || (window as any).webkitAudioContext)();
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(880, audioCtx.currentTime);
      gain.gain.setValueAtTime(0.12, audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.35);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start();
      osc.stop(audioCtx.currentTime + 0.35);
    } catch {
      // AudioContext permitted upon user gesture
    }
  }, []);

  // Lanzar peticiones independientes en paralelo (Promise.all) y cachear en Redis al iniciar
  useEffect(() => {
    let mounted = true;

    const bootstrapParallelData = async () => {
      await otelTracer.traceAsync(
        'ParallelBootstrap:Promise.all(Devices,Sensors,Alerts,Telemetry)',
        'Bootstrap/ParallelLoader',
        async () => {
          const [loadedDevices, loadedSensors, loadedAlerts, loadedDlq] =
            await Promise.all([
              Promise.resolve(FIELD_SIMULATOR_ENABLED ? getStoredDispositivos() : []),
              Promise.resolve(FIELD_SIMULATOR_ENABLED ? getStoredSensores() : []),
              Promise.resolve(FIELD_SIMULATOR_ENABLED ? getStoredAlertas() : []),
              Promise.resolve(getStoredDLQ()),
            ]);

          if (!mounted) return;

          // Cachear en Redis los catálogos más consultados
          redisCache.set('catalog:devices', loadedDevices, 60_000);
          redisCache.set('catalog:sensors', loadedSensors, 60_000);

          setDevices(loadedDevices);
          setSensors(loadedSensors);
          setAlerts(loadedAlerts);
          setDlqEntries(loadedDlq);
        }
      );
    };

    bootstrapParallelData();
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    if (!currentUser || currentUser.rol === 'superadmin') return;
    let active = true;
    fetchAlertas().then((persisted) => {
      if (active) {
        for (const alert of persisted) notifiedAlertIdsRef.current.add(alert.id_alerta);
        setAlerts((previous) => mergeAlertsDeduplicated(previous.filter((alert) => alert.provisional), persisted));
      }
    }).catch(() => {});
    return () => { active = false; };
  }, [currentUser, alertsRevision]);

  // RF-13: Canal SSE en tiempo real para alertas automáticas por desborde de límites
  useEffect(() => {
    if (!currentUser) return;
    const canViewAlerts =
      currentUser.rol === 'admin' ||
      currentUser.rol === 'cliente';
    if (!canViewAlerts) return;

    let active = true;
    if (typeof EventSource === 'undefined') {
      return () => {
        active = false;
      };
    }

    const es = new EventSource('/api/alertas/stream', { withCredentials: true });
    const onSnapshot = (ev: MessageEvent) => {
      if (!active) return;
      try {
        const data = JSON.parse(ev.data) as { alertas?: BackendAlertaDTO[] };
        const mapped = Array.isArray(data.alertas) ? data.alertas.map(mapBackendAlertaToUi) : [];
        for (const a of mapped) {
          notifiedAlertIdsRef.current.add(a.id_alerta);
        }
        setAlerts((prev) => mergeAlertsDeduplicated(prev, mapped));
      } catch {
        // Ignorar payload corrupto
      }
    };

    const onAlert = (ev: MessageEvent) => {
      if (!active) return;
      try {
        const dto = JSON.parse(ev.data) as BackendAlertaDTO;
        const mapped = mapBackendAlertaToUi(dto);
        setAlerts((prev) => mergeAlertsDeduplicated(prev, [mapped]));
        if (!notifiedAlertIdsRef.current.has(mapped.id_alerta)) {
          notifiedAlertIdsRef.current.add(mapped.id_alerta);
          setLiveAlertBanner(mapped);
          if (alertSoundEnabled) {
            playAlertSound();
          }
        }
      } catch {
        // Ignorar payload corrupto
      }
    };

    const onAlertUpdated = (ev: MessageEvent) => {
      if (!active) return;
      try {
        const dto = JSON.parse(ev.data) as BackendAlertaDTO;
        const mapped = mapBackendAlertaToUi(dto);
        notifiedAlertIdsRef.current.add(mapped.id_alerta);
        setAlerts((prev) => mergeAlertsDeduplicated(prev, [mapped]));
      } catch {
        // Ignorar payload corrupto
      }
    };

    es.addEventListener('snapshot', onSnapshot as EventListener);
    es.addEventListener('alerta', onAlert as EventListener);
    es.addEventListener('alerta_actualizada', onAlertUpdated as EventListener);

    return () => {
      active = false;
      es.close();
    };
  }, [currentUser, alertSoundEnabled, playAlertSound]);

  // Interval for real-time telemetry streaming (2.5 seconds)
  useEffect(() => {
    if (!FIELD_SIMULATOR_ENABLED || !isStreaming) return;

    const interval = setInterval(() => {
      telemetryEngineInstance.tick(devices, sensors, (newAlert) => {
        setAlerts((prev) => {
          const updated = [newAlert, ...prev];
          saveStoredAlertas(updated);
          return updated;
        });

        playAlertSound();
        showToast(`¡Alerta detectada!: ${newAlert.mensaje}`, 'alert');
      });

    }, 2500);

    return () => clearInterval(interval);
  }, [isStreaming, devices, sensors, playAlertSound, showToast]);

  // Optimistic UI Handler: Add device (Actualiza la interfaz en 0ms sin esperar al servidor)
  const handleAddDevice = useCallback(
    (device: Dispositivo, sensor: Sensor) => {
      setDevices((prev) => {
        const next = [...prev, device];
        queueMicrotask(() => {
          saveStoredDispositivos(next);
          redisCache.set('catalog:devices', next, 60_000);
        });
        return next;
      });
      setSensors((prev) => {
        const next = [...prev, sensor];
        queueMicrotask(() => {
          saveStoredSensores(next);
          redisCache.set('catalog:sensors', next, 60_000);
        });
        return next;
      });
      showToast(`UI Optimista (0ms): Dispositivo ${device.nombre} dado de alta con éxito.`);
    },
    [showToast]
  );

  // Optimistic UI Handler: Update sensor limits
  const handleUpdateSensorLimits = useCallback(
    (sensorId: string, limits: Sensor['limites']) => {
      setSensors((prev) => {
        const updated = prev.map((s) => (s.id_sensor === sensorId ? { ...s, limites: limits } : s));
        queueMicrotask(() => {
          saveStoredSensores(updated);
          redisCache.set('catalog:sensors', updated, 60_000);
        });
        return updated;
      });
      showToast('UI Optimista (0ms): Umbrales operacionales actualizados instantáneamente.');
    },
    [showToast]
  );

  // Optimistic UI Handler: Toggle device offline
  const handleToggleDeviceOffline = useCallback(
    (deviceId: string) => {
      setDevices((prev) => {
        const updated = prev.map((d) =>
          d.id_dispositivo === deviceId
            ? { ...d, estado: (d.estado === 'ONLINE' ? 'OFFLINE' : 'ONLINE') as any }
            : d
        );
        const dev = updated.find((d) => d.id_dispositivo === deviceId);
        queueMicrotask(() => {
          saveStoredDispositivos(updated);
          redisCache.set('catalog:devices', updated, 60_000);
        });
        showToast(
          dev?.estado === 'ONLINE'
            ? `UI Optimista (0ms): Nodo ${dev.nombre} reconectado.`
            : `UI Optimista (0ms): Nodo ${dev?.nombre} desconectado.`
        );
        return updated;
      });
    },
    [showToast]
  );

  // RF-14: Actualización de estado confirmada desde MySQL
  const handleAlertUpdated = useCallback((updated: LiveAlertRecord) => {
    setAlerts((prev) => mergeAlertsDeduplicated(prev, [updated]));
    setLiveAlertBanner((curr) =>
      curr && curr.id_alerta === updated.id_alerta && updated.estado === 'RESUELTA' ? null : curr
    );
  }, []);

  // Handler: Add to DLQ (Escenario B)
  const handleAddDLQ = useCallback(
    (entry: DLQEntry) => {
      setDlqEntries((prev) => {
        const updated = [entry, ...prev];
        queueMicrotask(() => saveStoredDLQ(updated));
        return updated;
      });
      showToast('Payload corrupto enrutado exitosamente a la Dead Letter Queue (DLQ).');
    },
    [showToast]
  );

  const activeAlertsCount = useMemo(
    () => alerts.filter((a) => a.estado !== 'RESUELTA').length,
    [alerts]
  );

  const moduleSubOptions = useMemo(() => {
    if (!currentUser || currentUser.rol === 'superadmin') return undefined;
    const options = [
        { id: 'dashboard', label: 'En vivo' },
        { id: 'analytics', label: 'Historial' },
        { id: 'ai', label: 'Anomalías' },
    ].filter(item => canAccessTab(currentUser.rol, item.id));
    return options.some(item => item.id === activeTab) ? options : undefined;
  }, [activeTab, currentUser]);

  // Wrapper de simulación móvil cuando el usuario elige probar en celulares (iPhone 15 390px / Android 412px)
  const mobileFrameClass =
    viewportProfile === 'iphone-15'
      ? 'max-w-[390px] mx-auto border-x-4 border-sage-mist  min-h-screen'
      : viewportProfile === 'android-mid'
      ? 'max-w-[412px] mx-auto border-x-4 border-sage-mist  min-h-screen'
      : '';

  return (
    <div className={`bg-cream-paper min-h-screen ${mobileFrameClass}`}>
      {/* Barra superior de Simulación de Celular activa */}
      {viewportProfile !== 'desktop' && (
        <div className="sticky top-0 z-50 bg-canopy text-sheet-white px-4 py-1.5 text-[11px] font-semibold flex items-center justify-between">
          <span className="flex items-center gap-1.5 font-mono">
            <Smartphone className="w-3.5 h-3.5" />
            Simulador Móvil: {viewportProfile === 'iphone-15' ? 'iPhone 15 Pro (390px)' : 'Android Gama Media (412px)'}
          </span>
          <button
            onClick={() => networkSimulator.setViewport('desktop')}
            className="px-2.5 py-0.5 rounded-[8px] bg-sheet-white/25 hover:bg-deep-abyss/55 text-[10px]"
          >
            Salir a Desktop
          </button>
        </div>
      )}

      <Suspense
        fallback={
          <div className="min-h-screen bg-cream-paper p-6 flex flex-col justify-center items-center">
            <HeroSkeleton />
          </div>
        }
      >
        {viewMode === 'landing' ? (
          <EnvironmentalLandingPage
            authenticated={Boolean(currentUser)}
            onEnterSystem={() => {
              if (currentUser) setActiveTab(getDefaultTabForRole(currentUser.rol));
              setViewMode('system');
              window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
            }}
          />
        ) : authChecking ? (
          <div className="min-h-screen bg-[#F7F8F3] dark:bg-[#141D19] text-[#26332D] dark:text-[#EDF2E9] flex flex-col items-center justify-center gap-4">
            <Loader2 className="w-8 h-8 animate-spin text-[#164734] dark:text-[#A8C58F]" />
            <p className="text-sm text-[#4F5D56] dark:text-[#B4C5B9] font-medium">Verificando sesión segura...</p>
          </div>
        ) : !currentUser ? (
          <LoginModal
            isOpen
            fullPage
            onBackToLanding={() => setViewMode('landing')}
            onLoginSuccess={(u) => {
              setCurrentUser(u);
              setActiveTab(getDefaultTabForRole(u.rol));
              showToast(`Sesión iniciada como ${u.nombre}.`);
            }}
          />
        ) : (
          <div className="min-h-screen bg-[#F7F8F3] dark:bg-[#141D19] text-[#26332D] dark:text-[#EDF2E9] flex flex-col font-sans transition-colors duration-200">
            {import.meta.env.MODE === "demo" && <div className="bg-[#164734] text-white text-center text-xs py-2 px-2">Datos simulados · Solo lectura · <a className="underline" href="/#sistema">Cambiar perfil</a></div>}
            {/* Top Navigation Bar con sesión real y cierre de sesión */}
            <Navbar
              currentUser={currentUser}
              onLogout={handleLogout}
              activeAlertCount={activeAlertsCount}
              onOpenAlerts={() => handleAuthorizedTabChange('alerts')}
              onOpenSimulator={FIELD_SIMULATOR_ENABLED ? () => setShowSimulator(true) : undefined}
              onOpenPerformanceMonitor={() => setShowPerformanceModal(true)}
              activeTab={activeTab}
              onTabChange={handleAuthorizedTabChange}
              subOptions={moduleSubOptions}
              activeSubOption={activeTab}
              onSelectSubOption={handleAuthorizedTabChange}
              isStreaming={isStreaming}
              onToggleStreaming={FIELD_SIMULATOR_ENABLED ? () => setIsStreaming(!isStreaming) : undefined}
              onBackToLanding={() => setViewMode('landing')}
              mobileSidebarOpen={mobileSidebarOpen}
              onOpenMobileSidebar={() => setMobileSidebarOpen(true)}
              hasSimulatedData={Boolean(
                connectivity?.some((d) => d.id_dispositivo.startsWith('demo-'))
              )}
            />

            {/* Main Layout Body */}
            <div className="flex-1 flex overflow-hidden">
              {/* Left Sidebar */}
              <Sidebar
                activeTab={activeTab}
                onTabChange={handleAuthorizedTabChange}
                userRole={currentUser.rol}
                alertCount={activeAlertsCount}
                platformEnabled={currentUser.platformEnabled}
                devicesCount={connectivity?.length ?? 0}
                collapsed={sidebarCollapsed}
                onToggleCollapse={() => setSidebarCollapsed((prev) => !prev)}
                mobileOpen={mobileSidebarOpen}
                onCloseMobile={() => setMobileSidebarOpen(false)}
              />

              {/* Content Viewport */}
              <main className="console-content min-w-0 flex-1 overflow-y-auto p-3 sm:p-5 lg:p-7">
                <div key={activeTab} className="max-w-[1520px] mx-auto w-full min-w-0 space-y-4 sm:space-y-6 simoa-module-enter">
                  <SystemErrorBoundary onReset={() => setViewMode('landing')}>
                    <Suspense
                      fallback={<CardGridSkeleton count={4} cols="grid-cols-1 sm:grid-cols-2 lg:grid-cols-4" />}
                    >
                    {activeTab === 'platform' && currentUser.rol === 'superadmin' && (
                      <SuperadminPlatformView onNotify={showToast} />
                    )}

                    {activeTab === "dashboard" && (
                        <LiveTelemetryView
                          locationStatus={locationStatus}
                          retryLocations={loadLocationsFromMySQL}
                          locations={locations}
                          selectedLocationId={selectedLocationId}
                          onSelectLocation={setSelectedLocationId}
                          connectivity={connectivity}
                          activeAlerts={alerts}
                          onOpenAlertModal={handleOpenAlertDetail}
                          userRole={currentUser.rol}
                          onNavigateTab={handleAuthorizedTabChange}
                        />
                      )}

                    {activeTab === 'devices' && (
                      <DeviceManagement
                        devices={devices}
                        sensors={sensors}
                        locations={locations}
                        users={[currentUser]}
                        currentUserRole={currentUser.rol}
                        onAddDevice={handleAddDevice}
                        onUpdateSensorLimits={handleUpdateSensorLimits}
                        onToggleDeviceState={handleToggleDeviceOffline}
                        onNotify={showToast}
                        connectivity={connectivity}
                      />
                    )}

                    {activeTab === 'locations' && (
                      <LocationCatalogView
                        currentUserRole={currentUser.rol}
                        onNotify={showToast}
                        onLocationsChanged={loadLocationsFromMySQL}
                      />
                    )}

                    {activeTab === 'sensors' && (
                      <SensorManagementView
                        currentUserRole={currentUser.rol}
                        onNotify={showToast}
                      />
                    )}

                    {activeTab === 'alerts' && (
                      <AlertsManager
                        alerts={alerts}
                        locations={locations}
                        devices={connectivity ?? []}
                        currentUser={currentUser}
                        onAlertUpdated={handleAlertUpdated}
                        onNotify={showToast}
                        selectedAlertForModal={selectedAlertForModal}
                        onCloseModal={() => setSelectedAlertForModal(null)}
                        onOpenModal={setSelectedAlertForModal}
                      />
                    )}

                    {activeTab === 'analytics' && (
                      <HistoricalAnalytics initialZone={selectedLocationId} userRole={currentUser.rol === 'admin' ? 'admin' : 'cliente'} />
                    )}

                    {activeTab === 'ai' && (
                      <AiDiagnosticPanel initialZone={selectedLocationId} locations={locations} />
                    )}

                    {activeTab === 'users' && currentUser.rol === 'admin' && (
                      <UserManagementView
                        currentUserRole={currentUser.rol}
                        currentUserEmail={currentUser.correo}
                        onNotify={showToast}
                      />
                    )}

                    {activeTab === 'settings' && currentUser.platformEnabled && currentUser.rol === 'admin' && (
                      <SettingsView
                        locations={locations}
                        selectedLocationId={selectedLocationId}
                        onSelectLocation={setSelectedLocationId}
                        userRole={currentUser.rol}
                        onNavigateTab={handleAuthorizedTabChange}
                        onNotify={showToast}
                      />
                    )}

                    {activeTab === 'help' && currentUser.rol !== 'superadmin' && (
                      <HelpGuideView
                        userRole={currentUser.rol}
                        onNavigateTab={handleAuthorizedTabChange}
                      />
                    )}

                    {FIELD_SIMULATOR_ENABLED && activeTab === 'simulator' && (
                      <div className="space-y-6">
                        <div className="bg-sheet-white p-8 rounded-[16px] space-y-4">
                          <span className="garden-badge inline-block">ENTORNO DE PRUEBAS E2E</span>
                          <h3 className="apple-card-heading text-bark">
                            Simulador de Campo &amp; Pruebas de Resiliencia
                          </h3>
                          <p className="apple-body text-slate max-w-2xl">
                            Abra la consola de control para emular microcontroladores ESP32 en condiciones de sobrecalentamiento, desconexión de red o ingesta de paquetes corruptos hacia la Dead Letter Queue (DLQ).
                          </p>
                          <div className="pt-2 flex flex-wrap gap-3">
                            <button
                              onClick={() => setShowSimulator(true)}
                              className="apple-blue-pill px-6 py-2.5 text-xs font-semibold"
                            >
                              Abrir Consola del Simulador Edge
                            </button>
                            <button
                              onClick={() => setShowPerformanceModal(true)}
                              className="apple-white-outline-pill px-6 py-2.5 text-xs font-semibold"
                            >
                              Abrir Consola RUM, 3G y Móvil
                            </button>
                          </div>
                        </div>
                      </div>
                    )}
                    </Suspense>
                  </SystemErrorBoundary>
                </div>
              </main>
            </div>

            {/* Edge Simulator Modal */}
            {FIELD_SIMULATOR_ENABLED && showSimulator && (
              <FieldSimulatorModal
                isOpen={showSimulator}
                onClose={() => setShowSimulator(false)}
                devices={devices}
                sensors={sensors}
                locations={locations}
                dlqEntries={dlqEntries}
                onInjectFault={(sensorId, fault) => {
                  telemetryEngineInstance.injectFault(sensorId, fault);
                  showToast('Falla ambiental inyectada en el sensor seleccionado.');
                }}
                onClearFault={(sensorId) => {
                  telemetryEngineInstance.clearFault(sensorId);
                  showToast('Falla cancelada. Telemetría normalizada.');
                }}
                onAddDLQ={handleAddDLQ}
                onToggleDeviceOffline={handleToggleDeviceOffline}
                activeFaults={telemetryEngineInstance.getActiveFaults()}
              />
            )}
          </div>
        )}

        {/* Consola Global de Rendimiento (RUM, OpenTelemetry, Redis, Load Balancer, 3G/Mobile Simulator) */}
        {showPerformanceModal && (
          <PerformanceMonitorModal
            isOpen={showPerformanceModal}
            onClose={() => setShowPerformanceModal(false)}
          />
        )}
      </Suspense>

      {/* Banner de Alerta Automática en Tiempo Real RF-13 */}
      {liveAlertBanner && (
        <div
          role="alert"
          className="fixed top-20 right-3 left-3 sm:left-auto sm:right-6 z-50 max-w-md rounded-[20px] border border-[#d3b76b] dark:border-[#FCD34D]/40 bg-[#fffdf7]/95 dark:bg-[#1D2B23]/95 text-[var(--text-primary)] p-4 shadow-[0_12px_36px_rgba(18,55,41,0.16)] dark:shadow-[0_12px_36px_rgba(0,0,0,0.45)] backdrop-blur-md transition-all font-sans simoa-module-enter"
        >
          <div className="flex items-start gap-3">
            <AlertOctagon className="w-5 h-5 text-[var(--text-danger)] shrink-0 mt-0.5" />
            <div className="flex-1 min-w-0 space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-mono font-semibold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-[#fff3c9] dark:bg-[#FCD34D]/15 text-[var(--text-warning)] border border-[#d3b76b] dark:border-[#FCD34D]/35">
                  {liveAlertBanner.nivel} · {liveAlertBanner.variable_alterada || 'AMBIENTAL'}
                </span>
                {liveAlertBanner.provisional && (
                  <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[#eaf4e7] dark:bg-[#86EFAC]/15 text-[var(--text-success)] border border-[#b3c9b8] dark:border-[#86EFAC]/35">
                    Sensor IoT
                  </span>
                )}
              </div>
              <p className="text-xs font-semibold text-[var(--text-heading)] leading-snug">
                {liveAlertBanner.mensaje}
                <span className="block mt-1 font-normal">{alertGuidance(liveAlertBanner).action}</span>
              </p>
              <p className="text-[11px] text-[var(--text-secondary)]">
                {liveAlertBanner.ubicacion_nombre || liveAlertBanner.ubicacion_id} ·{' '}
                <span className="text-[var(--text-link)] font-medium">{liveAlertBanner.sensor_nombre || liveAlertBanner.sensor_identificador || liveAlertBanner.sensor_id}</span>
              </p>
              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    handleOpenAlertDetail(liveAlertBanner);
                    setLiveAlertBanner(null);
                  }}
                  className="text-[11px] font-semibold text-[var(--text-link)] hover:underline cursor-pointer"
                >
                  Ver informe
                </button>
                <button
                  type="button"
                  onClick={() => setAlertSoundEnabled((v) => !v)}
                  title={alertSoundEnabled ? 'Silenciar aviso sonoro' : 'Activar aviso sonoro'}
                  className="text-[11px] text-[var(--text-secondary)] hover:text-[var(--text-heading)] inline-flex items-center gap-1 cursor-pointer ml-auto"
                >
                  {alertSoundEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
                  {alertSoundEnabled ? 'Sonido ON' : 'Sonido OFF'}
                </button>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setLiveAlertBanner(null)}
              aria-label="Cerrar notificación de alerta"
              className="text-[var(--text-secondary)] hover:text-[var(--text-heading)] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Notificación Global SIMOA */}
      {toastMessage && (
        <div
          role="status"
          className={`fixed bottom-6 right-3 left-3 sm:left-auto sm:right-6 z-50 flex items-center gap-3 px-5 py-3 rounded-2xl border text-[13px] font-medium shadow-[0_10px_28px_rgba(18,55,41,0.14)] dark:shadow-[0_10px_28px_rgba(0,0,0,0.45)] simoa-module-enter font-sans ${
            toastType === 'success'
              ? 'bg-[#fafbf6] dark:bg-[#1D2B23] border-[#78987e] dark:border-[#86EFAC]/40 text-[var(--text-primary)]'
              : 'bg-[#fffafa] dark:bg-[#1D2B23] border-[#e2a6ac] dark:border-[#FCA5A5]/40 text-[var(--text-danger)]'
          }`}
        >
          {toastType === 'success' ? (
            <span className="w-6 h-6 rounded-full bg-[#eaf4e7] dark:bg-[#86EFAC]/15 text-[var(--text-success)] flex items-center justify-center shrink-0">
              <Check className="w-3.5 h-3.5" />
            </span>
          ) : (
            <span className="w-6 h-6 rounded-full bg-[#fde4e7] dark:bg-[#FCA5A5]/15 text-[var(--text-danger)] flex items-center justify-center shrink-0">
              <AlertCircle className="w-3.5 h-3.5" />
            </span>
          )}
          <span>{toastMessage}</span>
        </div>
      )}
    </div>
  );
}
