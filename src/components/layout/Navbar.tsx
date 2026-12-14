import React from 'react';
import {
  LogOut,
  Shield,
  Wrench,
  User as UserIcon,
  Bell,
  Radio,
  SlidersHorizontal,
  ClipboardCheck,
  Menu,
  Info,
} from 'lucide-react';
import { Usuario, UserRole } from '../../types/iot';
import { ThemeToggle } from '../common/ThemeToggle';
import { SimoaLogo } from '../common/SimoaLogo';

export interface ModuleSubOption {
  id: string;
  label: string;
}

interface NavbarProps {
  currentUser: Usuario;
  onLogout: () => void;
  activeAlertCount: number;
  onOpenAlerts: () => void;
  onOpenSimulator?: () => void;
  onOpenPerformanceMonitor: () => void;
  activeTab: string;
  onTabChange: (tab: string) => void;
  isStreaming: boolean;
  onToggleStreaming?: () => void;
  onBackToLanding: () => void;
  mobileSidebarOpen?: boolean;
  onOpenMobileSidebar?: () => void;
  subOptions?: ModuleSubOption[];
  activeSubOption?: string;
  onSelectSubOption?: (id: string) => void;
  hasSimulatedData?: boolean;
}

const MODULE_TITLES: Record<string, { title: string; subtitle: string }> = {
  platform: { title: 'Plataforma SIMOA', subtitle: 'Gestión comercial de organizaciones, licencias, soporte y auditoría' },
  dashboard: { title: 'Mediciones', subtitle: 'Temperatura y humedad por zona' },
  locations: { title: 'Invernaderos', subtitle: 'Invernaderos y zonas de cultivo registradas' },
  devices: { title: 'Dispositivos', subtitle: 'Equipos instalados, calidad de la señal y sensores' },
  sensors: { title: 'Sensores', subtitle: 'Sensores activos y rangos ideales de temperatura y humedad' },
  alerts: { title: 'Alertas', subtitle: 'Problemas detectados y seguimiento de atención' },
  analytics: { title: 'Mediciones', subtitle: 'Consulta de lecturas anteriores y evolución del clima' },
  ai: { title: 'Mediciones', subtitle: 'Recomendaciones y cambios fuera de lo normal' },
  users: { title: 'Usuarios', subtitle: 'Personas con acceso y permisos por invernadero' },
  settings: { title: 'Configuración', subtitle: 'Rangos ideales, apariencia y autorización de soporte' },
  help: { title: 'Ayuda', subtitle: 'Guía rápida para entender y usar SIMOA paso a paso' },
  simulator: { title: 'Pruebas de Sensores', subtitle: 'Simulador controlado en entorno de desarrollo' },
};

export const Navbar: React.FC<NavbarProps> = ({
  currentUser,
  onLogout,
  activeAlertCount,
  onOpenAlerts,
  onOpenSimulator,
  isStreaming,
  onToggleStreaming,
  onBackToLanding,
  activeTab,
  mobileSidebarOpen = false,
  onOpenMobileSidebar,
  subOptions,
  activeSubOption,
  onSelectSubOption,
  hasSimulatedData = false,
}) => {
  const roleIcons: Record<UserRole, React.ReactNode> = {
    superadmin: <Shield className="w-3.5 h-3.5 text-brand-forest" />,
    admin: <Shield className="w-3.5 h-3.5 text-brand-forest" />,
    cliente: <UserIcon className="w-3.5 h-3.5 text-brand-forest" />,
  };

  const roleLabels: Record<UserRole, string> = {
    superadmin: 'Superadministrador',
    admin: 'Administrador',
    cliente: 'Operador',
  };

  const moduleMeta = MODULE_TITLES[activeTab] || {
    title: 'Consola SIMOA',
    subtitle: 'Monitoreo ambiental de invernaderos',
  };

  return (
    <div className="simoa-console-header sticky top-0 z-30 font-sans">
      {/* Top Navigation — AgroTech Ivory/White & Deep Forest Dark */}
      <header className="flex items-center justify-between gap-1.5 px-3 sm:px-6 h-16 sm:h-[72px] bg-white/95 dark:bg-[#1D2B23]/95 backdrop-blur-md border-b border-[#D5DDD0] dark:border-[#35483C] transition-colors duration-200">
        {/* Left: Mobile Sidebar Toggle + Brand Logo + Active Module Title */}
        <div className="flex items-center gap-1.5 sm:gap-3 min-w-0">
          {onOpenMobileSidebar && (
            <button
              type="button"
              onClick={onOpenMobileSidebar}
              aria-label="Abrir menú lateral"
              aria-expanded={mobileSidebarOpen}
              aria-controls="simoa-console-sidebar"
              className="grid size-11 shrink-0 place-items-center md:hidden rounded-lg border border-[#D5DDD0] dark:border-[#35483C] bg-[#F7F8F3] dark:bg-[#24372C] text-[#26332D] dark:text-[#EDF2E9] cursor-pointer"
            >
              <Menu className="w-4 h-4" />
            </button>
          )}

          <button
            onClick={onBackToLanding}
            title="Volver a la página principal SIMOA"
            className="flex min-w-0 items-center gap-2.5 focus:outline-none cursor-pointer group sm:shrink-0"
          >
            <SimoaLogo
              className="w-[clamp(4.375rem,22vw,7.875rem)] sm:w-[144px] max-w-full h-auto object-contain transition-transform duration-150 group-hover:scale-[1.02]"
            />
          </button>

          <div className="hidden sm:flex flex-col border-l border-[#D5DDD0] dark:border-[#35483C] pl-3.5 min-w-0">
            <span className="font-display text-sm font-bold text-[#26332D] dark:text-[#EDF2E9] truncate leading-tight">
              {moduleMeta.title}
            </span>
            <span className="text-xs text-slate dark:text-[#B4C5B9] truncate leading-tight">
              {moduleMeta.subtitle}
            </span>
          </div>
        </div>

        {/* Center: Subopciones únicamente del módulo seleccionado (cuando existan) */}
        {subOptions && subOptions.length > 0 && onSelectSubOption ? (
          <nav
            aria-label="Subopciones del módulo"
            className="simoa-module-nav flex flex-wrap items-center gap-1 bg-garden-mint dark:bg-[#283A30] p-1 border border-garden-border dark:border-[#435e4d] xl:rounded-full"
          >
            {subOptions.map((sub) => {
              const isSubActive = activeSubOption === sub.id;
              return (
                <button
                  key={sub.id}
                  type="button"
                  onClick={() => onSelectSubOption(sub.id)}
                  aria-current={isSubActive ? 'page' : undefined}
                  className={`min-h-10 px-3 py-1.5 rounded-full text-xs transition-all cursor-pointer ${
                    isSubActive
                      ? 'bg-brand-forest text-white dark:bg-[#B9D99F] dark:text-[#141D19] font-semibold shadow-xs'
                      : 'text-brand-forest font-medium hover:bg-white dark:text-[#EDF2E9] dark:hover:bg-[#35483C]'
                  }`}
                >
                  {sub.label}
                </button>
              );
            })}
          </nav>
        ) : null}

        {/* Right: Actions & Authenticated Profile */}
        <div className="simoa-console-actions flex items-center gap-1 sm:gap-2.5 shrink-0">
          {hasSimulatedData && import.meta.env.MODE !== "demo" && (
            <span
              role="status"
              title="Entorno con dispositivos y lecturas simuladas para demostración académica"
              className="hidden md:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-50 dark:bg-[#FCD34D]/15 border border-amber-200 dark:border-[#FCD34D]/35 text-[var(--text-warning)] text-[11px] font-semibold"
            >
              <Info className="w-3.5 h-3.5 shrink-0" />
              <span>Datos simulados</span>
            </span>
          )}
          {onToggleStreaming && currentUser.rol !== 'superadmin' && (
            <button
              onClick={onToggleStreaming}
              title={isStreaming ? 'Pausar transmisión en vivo' : 'Reanudar transmisión en vivo'}
              className="hidden sm:flex items-center gap-2 px-3 py-1.5 text-[12px] rounded-full border border-[#C8E6C9] dark:border-[#35483C] bg-white dark:bg-[#283A30] text-[var(--text-link)] hover:bg-[#E8F5E9] dark:hover:bg-[#31473B] transition-colors cursor-pointer font-medium"
            >
              <Radio
                className={`w-3.5 h-3.5 ${
                  isStreaming ? 'text-[var(--text-success)]' : 'text-[var(--text-muted)]'
                }`}
              />
              <span>{isStreaming ? 'En línea' : 'Pausado'}</span>
            </button>
          )}

          {onOpenSimulator && currentUser.rol === 'admin' && (
            <button
              onClick={onOpenSimulator}
              className="apple-blue-pill flex items-center gap-2 px-3.5 py-1.5 text-[12px] font-semibold cursor-pointer"
              title="Abrir Simulador de Sensores"
            >
              <SlidersHorizontal className="w-3.5 h-3.5 text-white" />
              <span className="hidden md:inline">Simulador</span>
            </button>
          )}

          {currentUser.rol !== 'superadmin' && (
            <button
              onClick={onOpenAlerts}
              className="relative p-2 text-[#0D3B1E] dark:text-[#EDF2E9] hover:bg-[#E8F5E9] dark:hover:bg-[#24372C] rounded-full border border-[#C8E6C9] dark:border-[#35483C] bg-white dark:bg-[#24372C] transition-colors cursor-pointer"
              title="Ver alertas"
            >
              <Bell className="w-4 h-4 text-[#1B5E20] dark:text-[#A8C58F]" />
              {activeAlertCount > 0 && (
                <span className="absolute -top-1 -right-1 px-1.5 py-0.5 text-[10px] font-bold text-white bg-[#DC2626] rounded-full font-mono tabular-nums leading-none">
                  {activeAlertCount}
                </span>
              )}
            </button>
          )}

          {/* Theme Toggle */}
          <ThemeToggle />

          {/* Authenticated User Badge */}
          <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-full border border-[#C8E6C9] dark:border-[#35483C] bg-[#F2F8F4] dark:bg-[#24372C]">
            <div className="w-7 h-7 rounded-full bg-[#1B5E20] dark:bg-[#A8C58F] flex items-center justify-center font-bold text-[12px] text-white dark:text-[#141D19] shrink-0">
              {currentUser.nombre.charAt(0)}
            </div>
            <div className="hidden sm:flex flex-col">
              <span className="text-[12px] font-semibold text-[#0D3B1E] dark:text-[#EDF2E9] whitespace-nowrap leading-tight">
                {currentUser.nombre}
              </span>
              <span className="text-[11px] text-[#3B694C] dark:text-[#B4C5B9] flex items-center gap-1 font-medium">
                {roleIcons[currentUser.rol]}
                {roleLabels[currentUser.rol]}
              </span>
            </div>
          </div>

          {/* Logout Button */}
          <button
            onClick={onLogout}
            title="Cerrar sesión"
            aria-label="Cerrar sesión"
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-[#C8E6C9] dark:border-[#35483C] bg-white dark:bg-[#24372C] text-[#1B5E20] dark:text-[#EDF2E9] hover:bg-[#E8F5E9] dark:hover:bg-[#2D4336] text-[12px] font-medium transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span className="hidden md:inline">Salir</span>
          </button>
        </div>
      </header>
    </div>
  );
};
