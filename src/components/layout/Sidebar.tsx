import React, { useEffect, useRef } from 'react';
import {
  LayoutDashboard,
  Cpu,
  AlertTriangle,
  Thermometer,
  Users,
  Activity,
  Sprout,
  ChevronLeft,
  ChevronRight,
  X,
  Shield,
  Settings,
  HelpCircle,
} from 'lucide-react';
import { UserRole } from '../../types/iot';
import { canAccessTab } from '../../services/authService';

interface SidebarProps {
  activeTab: string;
  onTabChange: (tab: string) => void;
  userRole: UserRole;
  alertCount: number;
  devicesCount: number;
  platformEnabled?: boolean;
  collapsed?: boolean;
  onToggleCollapse?: () => void;
  mobileOpen?: boolean;
  onCloseMobile?: () => void;
}

interface NavItemConfig {
  id: string;
  label: string;
  icon: React.ReactNode;
  badge: string | null;
  badgeStyle?: string;
}

interface NavGroupConfig {
  id: string;
  title: string;
  items: NavItemConfig[];
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeTab,
  onTabChange,
  userRole,
  alertCount,
  devicesCount,
  platformEnabled = false,
  collapsed: desktopCollapsed = false,
  onToggleCollapse,
  mobileOpen = false,
  onCloseMobile,
}) => {
  const collapsed = desktopCollapsed && !mobileOpen;
  const closeButton = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!mobileOpen) return;
    const trigger = document.activeElement;
    closeButton.current?.focus();
    return () => {
      if (trigger instanceof HTMLElement && trigger.getClientRects().length) trigger.focus();
    };
  }, [mobileOpen]);

  const superadminGroups: NavGroupConfig[] = [
    {
      id: 'platform-main',
      title: 'Proveedora SIMOA',
      items: [
        {
          id: 'platform',
          label: 'Plataforma y Clientes',
          icon: <Shield className="w-[18px] h-[18px]" />,
          badge: null,
        },
      ],
    },
  ];

  const navGroups: NavGroupConfig[] =
    userRole === 'superadmin' ? superadminGroups : [
    {
      id: 'main',
      title: 'Menú principal',
      items: [
        {
          id: 'dashboard',
          label: 'Mediciones',
          icon: <LayoutDashboard className="w-[18px] h-[18px]" />,
          badge: null,
        },
        {
          id: 'devices',
          label: 'Dispositivos',
          icon: <Cpu className="w-[18px] h-[18px]" />,
          badge: devicesCount > 0 ? devicesCount.toString() : null,
          badgeStyle: 'bg-white/15 text-white rounded-full',
        },
        {
          id: 'sensors',
          label: 'Sensores',
          icon: <Thermometer size={18} />,
          badge: null,
        },
        {
          id: 'alerts',
          label: 'Alertas',
          icon: <AlertTriangle className="w-[18px] h-[18px]" />,
          badge: alertCount > 0 ? alertCount.toString() : null,
          badgeStyle: 'bg-red-500/20 text-red-200 border border-red-400/30 rounded-full',
        },
      ],
    },
    {
      id: 'secondary',
      title: 'Más opciones',
      items: [
        {
          id: 'locations',
          label: 'Invernaderos',
          icon: <Sprout className="w-[18px] h-[18px]" />,
          badge: null,
        },
        {
          id: 'users',
          label: 'Usuarios',
          icon: <Users className="w-[18px] h-[18px]" />,
          badge: null,
        },
        {
          id: 'settings',
          label: 'Configuración',
          icon: <Settings className="w-[18px] h-[18px]" />,
          badge: null,
        },
        {
          id: 'help',
          label: 'Ayuda',
          icon: <HelpCircle className="w-[18px] h-[18px]" />,
          badge: null,
        },
      ],
    },
  ];

  const [showOptions, setShowOptions] = React.useState(false);
  const visibleGroups = navGroups
    .map((group) => ({
      ...group,
      items: group.items.filter(
        (item) => (item.id !== "settings" || platformEnabled) && canAccessTab(userRole, item.id)
      ),
    }))
    .filter((group) => group.items.length > 0);

  const handleSelect = (id: string) => {
    onTabChange(id);
    onCloseMobile?.();
  };

  return (
    <>
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/50 backdrop-blur-[2px] md:hidden"
          onClick={onCloseMobile}
          aria-hidden="true"
        />
      )}

      <aside
        id="simoa-console-sidebar"
        onKeyDown={(event) => {
          if (mobileOpen && event.key === 'Escape') onCloseMobile?.();
        }}
        className={`${
          mobileOpen ? 'fixed inset-y-0 left-0 z-50 flex max-w-[calc(100vw-3rem)] md:static' : 'hidden md:flex'
        } ${
          collapsed ? 'md:w-[78px] px-2.5' : 'w-[268px] px-4'
        } shrink-0 bg-[#164734] text-[#EBF2E4] border-r border-[#738B59]/30 flex-col justify-between py-5 font-sans transition-all duration-200`}
      >
        <div className="min-h-0 space-y-4 overflow-y-auto overscroll-contain pr-0.5">
          {/* Header & Collapse Toggle */}
          <div className={`flex items-center ${collapsed ? 'justify-center' : 'justify-between px-1.5'}`}>
            {!collapsed && (
              <div className="flex items-center gap-2">
                <Sprout className="w-4 h-4 text-[#A8C58F] shrink-0" aria-hidden="true" />
                <span className="font-display text-[11px] font-bold uppercase tracking-[0.12em] text-[#A8C58F]">
                  {userRole === 'superadmin' ? 'Plataforma SIMOA' : 'Consola Agrícola'}
                </span>
              </div>
            )}
            {onToggleCollapse && (
              <button
                type="button"
                onClick={onToggleCollapse}
                title={collapsed ? 'Expandir menú lateral' : 'Contraer menú lateral'}
                aria-label={collapsed ? 'Expandir menú lateral' : 'Contraer menú lateral'}
                className="hidden md:inline-flex p-1.5 rounded-lg bg-white/10 border border-white/15 text-[#EBF2E4] hover:bg-white/20 hover:text-white transition-colors duration-150 cursor-pointer"
              >
                {collapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
              </button>
            )}
            {mobileOpen && onCloseMobile && (
              <button
                type="button"
                onClick={onCloseMobile}
                ref={closeButton}
                aria-label="Cerrar menú lateral"
                className="grid size-11 place-items-center md:hidden rounded-lg bg-white/10 text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          {/* Grouped Navigation */}
          <nav className="space-y-5" aria-label="Navegación de módulos SIMOA">
            {visibleGroups.map((group, groupIndex) => (
              <div key={group.id} className="space-y-1.5">
                {group.id === 'secondary' && !collapsed ? (
                  <button type="button" aria-expanded={showOptions}
                    onClick={() => setShowOptions(value => !value)}
                    className="flex items-center justify-between px-3 w-full min-h-11 text-sm text-white cursor-pointer hover:bg-white/10 rounded-xl">
                    {group.title}<ChevronRight size={16} className={showOptions ? 'rotate-90' : ''} />
                  </button>
                ) : !collapsed ? (
                  <p className="px-3 text-[11px] font-bold uppercase tracking-[0.12em] text-[#D7E4CE]">
                    {group.title}
                  </p>
                ) : (
                  groupIndex > 0 && <div className="mx-3 border-t border-white/10 my-2" />
                )}

                <div hidden={group.id === 'secondary' && !collapsed && !showOptions} className="space-y-1">
                  {group.items.map((item) => {
                    const isActive =
                      activeTab === item.id ||
                      (item.id === 'dashboard' && ['analytics', 'ai'].includes(activeTab));
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handleSelect(item.id)}
                        title={collapsed ? item.label : undefined}
                        aria-label={item.label}
                        aria-current={isActive ? 'page' : undefined}
                        className={`group relative w-full flex items-center ${
                          collapsed ? 'justify-center px-2' : 'justify-between px-3.5'
                        } min-h-11 py-2.5 rounded-xl text-[13.5px] transition-colors duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A8C58F] ${
                          isActive
                            ? 'bg-[#F7F8F3] text-[#164734] font-bold'
                            : 'text-[#EBF2E4] font-medium hover:bg-white/10 hover:text-white'
                        }`}
                      >
                        {isActive && !collapsed && (
                          <span className="absolute left-1 top-2 bottom-2 w-1 rounded-full bg-[#738B59]" />
                        )}
                        <div className={`flex items-center gap-3 min-w-0 ${isActive && !collapsed ? 'pl-1.5' : ''}`}>
                          <span className={`shrink-0 ${isActive ? 'text-[#164734]' : 'text-[#A8C58F]'}`}>
                            {item.icon}
                          </span>
                          {!collapsed && <span className="truncate">{item.label}</span>}
                        </div>
                        {collapsed && (
                          <span
                            role="tooltip"
                            className="pointer-events-none fixed left-[84px] z-50 hidden md:group-hover:inline-flex md:group-focus-visible:inline-flex items-center rounded-lg bg-[#26332D] px-2.5 py-1.5 text-xs font-semibold text-[#F7F8F3] shadow-md whitespace-nowrap border border-[#738B59]/40"
                          >
                            {item.label}
                          </span>
                        )}
                        {!collapsed && item.badge && (
                          <span
                            className={`px-2 py-0.5 text-[11px] font-semibold tabular-nums shrink-0 ${
                              isActive
                                ? 'bg-[#EBF2E4] text-[#164734] rounded-md'
                                : item.badgeStyle || 'bg-white/15 text-white rounded-md'
                            }`}
                          >
                            {item.badge}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </nav>
        </div>

      </aside>
    </>
  );
};
