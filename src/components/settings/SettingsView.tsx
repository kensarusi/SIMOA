import { CustomSelect } from '../common/CustomSelect';
import React, { useEffect, useState, useCallback } from 'react';
import {
  Sliders,
  Sun,
  Moon,
  Monitor,
  MapPin,
  ShieldCheck,
  Clock,
  CheckCircle2,
  XCircle,
  Loader2,
  ArrowRight,
  RefreshCw,
  Settings,
} from 'lucide-react';
import { ModuleHeader } from '../common/ConsolePrimitives';
import { Ubicacion, UserRole } from '../../types/iot';
import { useTheme } from '../../context/ThemeContext';
import { buildJsonAuthHeaders } from '../../services/authService';

interface SupportSessionItem {
  id_sesion: string;
  motivo: string;
  recursos_autorizados: string;
  estado: string;
  inicia_en?: string;
  expira_en?: string;
  fecha_creacion?: string;
  superadmin_correo?: string | null;
}

interface SettingsViewProps {
  locations: Ubicacion[];
  selectedLocationId: string;
  onSelectLocation: (id: string) => void;
  userRole: UserRole;
  onNavigateTab: (tab: string) => void;
  onNotify: (msg: string, type?: 'success' | 'alert') => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  locations,
  selectedLocationId,
  onSelectLocation,
  userRole,
  onNavigateTab,
  onNotify,
}) => {
  const { theme, setTheme } = useTheme();
  const [sessions, setSessions] = useState<SupportSessionItem[]>([]);
  const [loadingSessions, setLoadingSessions] = useState(false);
  const [creatingSupport, setCreatingSupport] = useState(false);
  const [motivo, setMotivo] = useState('');
  const [duracionMinutos, setDuracionMinutos] = useState(60);

  const loadSupportSessions = useCallback(async () => {
    if (userRole !== 'admin') return;
    setLoadingSessions(true);
    try {
      const res = await fetch('/api/soporte/sesiones', {
        credentials: 'include',
      });
      if (res.ok) {
        const data = await res.json();
        setSessions(Array.isArray(data.items) ? data.items : []);
      }
    } catch {
      // Silencioso si no hay conexión momentánea
    } finally {
      setLoadingSessions(false);
    }
  }, [userRole]);

  useEffect(() => {
    void loadSupportSessions();
  }, [loadSupportSessions]);

  const handleAuthorizeSupport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (motivo.trim().length < 4) {
      onNotify('Escribe brevemente en qué necesitas ayuda (mínimo 4 caracteres).', 'alert');
      return;
    }
    setCreatingSupport(true);
    try {
      const res = await fetch('/api/soporte/sesiones', {
        method: 'POST',
        credentials: 'include',
        headers: buildJsonAuthHeaders(),
        body: JSON.stringify({
          motivo: motivo.trim(),
          duracion_minutos: duracionMinutos,
          recursos_autorizados: 'lectura_diagnostico',
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.detail || 'No fue posible autorizar el soporte temporal.');
      }
      setMotivo('');
      onNotify('Acceso de soporte temporal autorizado correctamente.', 'success');
      await loadSupportSessions();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Error al autorizar soporte.', 'alert');
    } finally {
      setCreatingSupport(false);
    }
  };

  const handleRevokeSupport = async (sessionId: string) => {
    try {
      const res = await fetch(`/api/soporte/sesiones/${encodeURIComponent(sessionId)}/revocar`, {
        method: 'PATCH',
        credentials: 'include',
        headers: buildJsonAuthHeaders(),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.detail || 'No se pudo cerrar el acceso de soporte.');
      }
      onNotify('Acceso de soporte revocado de inmediato.', 'success');
      await loadSupportSessions();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Error al revocar soporte.', 'alert');
    }
  };

  return (
    <div className="space-y-5 font-sans">
      <ModuleHeader
        eyebrow="Preferencias"
        title="Configuración de mi invernadero"
        description="Ajusta tus rangos ideales, la apariencia de la pantalla y las autorizaciones temporales de soporte."
        icon={<Settings className="w-5 h-5" />}
      />

      {/* Tarjetas principales de configuración */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Rangos ideales */}
        <div className="relative overflow-hidden rounded-2xl bg-white dark:bg-[#1D2B23] border border-[#D5DDD0] dark:border-[#35483C] shadow-[0_1px_3px_rgba(22,71,52,0.04)] p-3 sm:p-5 flex flex-col justify-between gap-4">
          <div className="absolute top-0 left-0 right-0 h-[3px] bg-[#164734] dark:bg-[#A8C58F]" />
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 text-[#164734] dark:text-[#86EFAC] text-xs font-bold uppercase tracking-wider">
              <Sliders className="w-4 h-4" />
              Rangos ideales de cultivo
            </div>
            <h3 className="text-base font-bold text-[#26332D] dark:text-[#EDF2E9]">
              Temperatura y humedad recomendadas
            </h3>
            <p className="text-sm text-[#4D5A52] dark:text-[#98A69E] leading-relaxed">
              Define cuál es la temperatura y la humedad mínima y máxima ideal para tus sensores. Cuando una lectura salga de ese rango, SIMOA te avisará de inmediato.
            </p>
          </div>
          <div className="pt-2">
            <button
              type="button"
              onClick={() => onNavigateTab('sensors')}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#164734] hover:bg-[#1e5c44] text-white text-sm font-semibold transition-colors cursor-pointer"
            >
              Ajustar rangos ideales
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Apariencia y zona inicial */}
        <div className="relative overflow-hidden rounded-2xl bg-white dark:bg-[#1D2B23] border border-[#D5DDD0] dark:border-[#35483C] shadow-[0_1px_3px_rgba(22,71,52,0.04)] p-3 sm:p-5 space-y-5">
          <div className="absolute top-0 left-0 right-0 h-[3px] bg-[#738B59] dark:bg-[#A8C58F]" />
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 text-[#164734] dark:text-[#86EFAC] text-xs font-bold uppercase tracking-wider">
              <Sun className="w-4 h-4" />
              Apariencia y pantalla de inicio
            </div>
            <h3 className="text-base font-bold text-[#26332D] dark:text-[#EDF2E9]">
              Modo de visualización
            </h3>
            <div className="grid grid-cols-3 gap-2 pt-1">
              {[
                { id: 'light' as const, label: 'Claro', icon: <Sun className="w-4 h-4" /> },
                { id: 'dark' as const, label: 'Oscuro', icon: <Moon className="w-4 h-4" /> },
                { id: 'auto' as const, label: 'Automático', icon: <Monitor className="w-4 h-4" /> },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setTheme(opt.id)}
                  className={`flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl border text-xs font-semibold transition-colors cursor-pointer ${
                    theme === opt.id
                      ? 'bg-[#164734] text-white border-[#164734]'
                      : 'bg-white dark:bg-[#1D2B23] text-[#26332D] dark:text-[#EDF2E9] border-[#DDE3D5] dark:border-[#32463A] hover:bg-[#F7F8F3] dark:hover:bg-[#24362C]'
                  }`}
                >
                  {opt.icon}
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2 pt-2 border-t border-[#DDE3D5] dark:border-[#32463A]">
            <label
              htmlFor="preferred-zone-select"
              className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#4D5A52] dark:text-[#98A69E]"
            >
              <MapPin className="w-3.5 h-3.5" />
              Zona que deseas ver primero al entrar
            </label>
            <CustomSelect
              id="preferred-zone-select"
              value={selectedLocationId}
              onChange={(e) => {
                onSelectLocation(e.target.value);
                onNotify('Zona preferida actualizada.', 'success');
              }}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7F8F3] dark:bg-[#1D2B23] border border-[#DDE3D5] dark:border-[#32463A] text-sm text-[#26332D] dark:text-[#EDF2E9] focus:outline-none focus:ring-2 focus:ring-[#164734]"
            >
              {locations.length === 0 ? (
                <option value="">Aún no hay zonas registradas</option>
              ) : (
                locations.map((loc) => (
                  <option key={loc.id_ubicacion} value={loc.id_ubicacion}>
                    {loc.nombre}
                  </option>
                ))
              )}
            </CustomSelect>
          </div>
        </div>
      </div>

      {/* Soporte técnico autorizado (solo Administrador propietario) */}
      {userRole === 'admin' && (
        <div className="relative overflow-hidden rounded-2xl bg-white dark:bg-[#1D2B23] border border-[#C8DDE3] dark:border-[#35525C] shadow-[0_1px_3px_rgba(22,71,52,0.04)] p-3 sm:p-5 space-y-5">
          <div className="absolute top-0 left-0 right-0 h-[3px] bg-[#43869A] dark:bg-[#60A5FA]" />
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="inline-flex items-center gap-2 text-[#164734] dark:text-[#86EFAC] text-xs font-bold uppercase tracking-wider">
                <ShieldCheck className="w-4 h-4" />
                Privacidad y soporte técnico
              </div>
              <h3 className="text-base font-bold text-[#26332D] dark:text-[#EDF2E9] mt-1">
                Autorizar acceso temporal de soporte
              </h3>
              <p className="text-sm text-[#4D5A52] dark:text-[#98A69E] mt-1 max-w-2xl">
                Tus datos son privados. El equipo de soporte de SIMOA solo puede revisar tu invernadero si tú otorgas un permiso temporal aquí, y puedes cerrarlo en cualquier momento.
              </p>
            </div>
            <button
              type="button"
              onClick={() => void loadSupportSessions()}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#DDE3D5] dark:border-[#32463A] text-xs font-semibold text-[#26332D] dark:text-[#EDF2E9] hover:bg-[#F7F8F3] dark:hover:bg-[#1D2B23] cursor-pointer self-start"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingSessions ? 'animate-spin' : ''}`} />
              Actualizar
            </button>
          </div>

          <form onSubmit={handleAuthorizeSupport} className="grid grid-cols-1 md:grid-cols-12 gap-3 pt-1">
            <div className="md:col-span-7">
              <input
                type="text"
                value={motivo}
                onChange={(e) => setMotivo(e.target.value)}
                placeholder="Ej. Revisar un sensor que dejó de enviar lecturas"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7F8F3] dark:bg-[#1D2B23] border border-[#DDE3D5] dark:border-[#32463A] text-sm text-[#26332D] dark:text-[#EDF2E9] focus:outline-none focus:ring-2 focus:ring-[#164734]"
              />
            </div>
            <div className="md:col-span-2">
              <CustomSelect
                value={duracionMinutos}
                onChange={(e) => setDuracionMinutos(Number(e.target.value))}
                className="w-full px-3 py-2.5 rounded-xl bg-[#F7F8F3] dark:bg-[#1D2B23] border border-[#DDE3D5] dark:border-[#32463A] text-sm text-[#26332D] dark:text-[#EDF2E9]"
              >
                <option value={30}>30 minutos</option>
                <option value={60}>1 hora</option>
                <option value={120}>2 horas</option>
                <option value={240}>4 horas</option>
              </CustomSelect>
            </div>
            <div className="md:col-span-3">
              <button
                type="submit"
                disabled={creatingSupport}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#164734] hover:bg-[#1e5c44] disabled:opacity-60 text-white text-sm font-semibold transition-colors cursor-pointer"
              >
                {creatingSupport ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4" />}
                Autorizar soporte
              </button>
            </div>
          </form>

          {sessions.length > 0 && (
            <div className="space-y-2 pt-2">
              <p className="text-xs font-bold uppercase tracking-wider text-[#4D5A52] dark:text-[#98A69E]">
                Solicitudes recientes
              </p>
              <div className="divide-y divide-[#DDE3D5] dark:divide-[#32463A] rounded-xl border border-[#DDE3D5] dark:border-[#32463A] overflow-hidden">
                {sessions.slice(0, 5).map((s) => {
                  const active = s.estado === 'ACTIVA';
                  return (
                    <div
                      key={s.id_sesion}
                      className="p-3.5 bg-white dark:bg-[#18241E] flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                    >
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-2">
                          {active ? (
                            <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                          ) : (
                            <XCircle className="w-4 h-4 text-[#6B7A72] shrink-0" />
                          )}
                          <span className="text-sm font-semibold text-[#26332D] dark:text-[#EDF2E9]">
                            {s.motivo}
                          </span>
                          <span
                            className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${
                              active
                                ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300'
                                : 'bg-slate-100 text-slate-600 dark:bg-white/10 dark:text-slate-300'
                            }`}
                          >
                            {active ? 'Activa' : s.estado}
                          </span>
                        </div>
                        <p className="text-xs text-[#4D5A52] dark:text-[#98A69E] flex items-center gap-1.5 pl-6">
                          <Clock className="w-3.5 h-3.5" />
                          Vence: {s.expira_en ? new Date(s.expira_en).toLocaleString('es-CO') : '—'}
                        </p>
                      </div>
                      {active && (
                        <button
                          type="button"
                          onClick={() => void handleRevokeSupport(s.id_sesion)}
                          className="px-3 py-1.5 rounded-lg border border-red-200 dark:border-red-500/30 bg-red-50 dark:bg-red-500/10 text-red-700 dark:text-red-300 text-xs font-semibold hover:bg-red-100 cursor-pointer self-start sm:self-center"
                        >
                          Cerrar acceso
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
