import React from 'react';

export type ToneVariant =
  | 'forest'
  | 'temperature'
  | 'humidity'
  | 'connectivity'
  | 'warning'
  | 'danger'
  | 'ai'
  | 'neutral';

export interface SubTabOption {
  id: string;
  label: string;
  badge?: string | number | null;
  icon?: React.ReactNode;
}

interface ModuleHeaderProps {
  eyebrow?: string;
  title: string;
  description: string;
  icon?: React.ReactNode;
  actions?: React.ReactNode;
  subTabs?: SubTabOption[];
  activeSubTab?: string;
  onSelectSubTab?: (id: string) => void;
}

export const ModuleHeader: React.FC<ModuleHeaderProps> = ({
  eyebrow,
  title,
  description,
  icon,
  actions,
  subTabs,
  activeSubTab,
  onSelectSubTab,
}) => {
  return (
    <section className="rounded-2xl bg-white dark:bg-[#1D2B23] border border-[#D5DDD0] dark:border-[#35483C] shadow-[0_1px_3px_rgba(22,71,52,0.04)] p-3 sm:p-6 space-y-3 sm:space-y-4 font-sans transition-colors duration-200">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="flex items-start gap-3.5 min-w-0">
          {icon && (
            <div className="w-10 h-10 rounded-xl bg-[#164734] dark:bg-[#A8C58F] text-white dark:text-[#141D19] flex items-center justify-center shrink-0">
              {icon}
            </div>
          )}
          <div className="min-w-0 space-y-1">
            {eyebrow && eyebrow !== title && (
              <span className="hidden sm:inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.08em] text-[#52683f] dark:text-[#A8C58F]">
                {eyebrow}
              </span>
            )}
            <h2 className="font-display text-xl sm:text-2xl font-bold text-[#26332D] dark:text-[#F1F5EF] tracking-tight leading-snug">
              {title}
            </h2>
            <p className="hidden sm:block text-sm text-[#4F5D56] dark:text-[#B8C9BE] max-w-3xl leading-relaxed">
              {description}
            </p>
          </div>
        </div>

        {actions && (
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {actions}
          </div>
        )}
      </div>

      {subTabs && subTabs.length > 0 && onSelectSubTab && (
        <nav
          aria-label={`Opciones de ${title}`}
          className="pt-3 border-t border-[#E6EBE1] dark:border-[#35483C] flex flex-wrap items-center gap-1.5 pb-0.5"
        >
          {subTabs.map((tab) => {
            const isActive = activeSubTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onSelectSubTab(tab.id)}
                className={`inline-flex min-h-11 items-center gap-2 px-3 py-2 rounded-lg text-left text-xs font-semibold transition-colors duration-150 cursor-pointer ${
                  isActive
                    ? 'bg-[#164734] text-white dark:bg-[#A8C58F] dark:text-[#141D19]'
                    : 'bg-[#F7F8F3] text-[#26332D] border border-[#D5DDD0] hover:bg-[#EBF2E4] hover:border-[#A8C58F] dark:bg-[#283A30] dark:text-[#F1F5EF] dark:border-[#35483C] dark:hover:bg-[#31473B]'
                }`}
              >
                {tab.icon}
                <span>{tab.label}</span>
                {tab.badge !== undefined && tab.badge !== null && tab.badge !== '' && (
                  <span
                    className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold tabular-nums ${
                      isActive
                        ? 'bg-white/15 text-white dark:bg-[#141D19]/15 dark:text-[#141D19]'
                        : 'bg-white text-[#164734] border border-[#D5DDD0] dark:bg-[#1D2B23] dark:text-[#A8C58F] dark:border-[#35483C]'
                    }`}
                  >
                    {tab.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      )}
    </section>
  );
};

const TONE_MAP: Record<
  ToneVariant,
  { card: string; iconBg: string; value: string; accentBar: string; badge: string }
> = {
  forest: {
    card: 'bg-white border-[#D5DDD0] dark:bg-[#1D2B23] dark:border-[#35483C]',
    iconBg: 'bg-[#EBF2E4] text-[#164734] border border-[#C7D9B7] dark:bg-[#283A30] dark:text-[#A8C58F] dark:border-[#35483C]',
    value: 'text-[#164734] dark:text-[#A8C58F]',
    accentBar: 'bg-[#164734] dark:bg-[#A8C58F]',
    badge: 'bg-[#EBF2E4] text-[#164734] border-[#C7D9B7] dark:bg-[#283A30] dark:text-[#A8C58F] dark:border-[#35483C]',
  },
  temperature: {
    card: 'bg-white border-[#EBD5C5] dark:bg-[#1D2B23] dark:border-[#5C4435]',
    iconBg: 'bg-[#FDF4ED] text-[#B56537] border border-[#EBD5C5] dark:bg-[#FB923C]/15 dark:text-[#FB923C] dark:border-[#FB923C]/30',
    value: 'text-[#9F5328] dark:text-[#FB923C]',
    accentBar: 'bg-[#CB8054] dark:bg-[#FB923C]',
    badge: 'bg-[#FDF4ED] text-[#9F5328] border-[#EBD5C5] dark:bg-[#FB923C]/15 dark:text-[#FB923C] dark:border-[#FB923C]/30',
  },
  humidity: {
    card: 'bg-white border-[#C8DDE3] dark:bg-[#1D2B23] dark:border-[#35525C]',
    iconBg: 'bg-[#EDF5F7] text-[#356D7E] border border-[#C8DDE3] dark:bg-[#60A5FA]/15 dark:text-[#60A5FA] dark:border-[#60A5FA]/30',
    value: 'text-[#2D6070] dark:text-[#60A5FA]',
    accentBar: 'bg-[#43869A] dark:bg-[#60A5FA]',
    badge: 'bg-[#EDF5F7] text-[#2D6070] border-[#C8DDE3] dark:bg-[#60A5FA]/15 dark:text-[#60A5FA] dark:border-[#60A5FA]/30',
  },
  connectivity: {
    card: 'bg-white border-[#C7D9B7] dark:bg-[#1D2B23] dark:border-[#35483C]',
    iconBg: 'bg-[#EBF2E4] text-[#164734] border border-[#A8C58F] dark:bg-[#4ADE80]/15 dark:text-[#4ADE80] dark:border-[#4ADE80]/30',
    value: 'text-[#164734] dark:text-[#4ADE80]',
    accentBar: 'bg-[#738B59] dark:bg-[#4ADE80]',
    badge: 'bg-[#EBF2E4] text-[#164734] border-[#A8C58F] dark:bg-[#4ADE80]/15 dark:text-[#4ADE80] dark:border-[#4ADE80]/30',
  },
  warning: {
    card: 'bg-white border-[#EBD5C5] dark:bg-[#1D2B23] dark:border-[#FBBF24]/35',
    iconBg: 'bg-[#FDF4ED] text-[#B56537] border border-[#EBD5C5] dark:bg-[#FBBF24]/15 dark:text-[#FBBF24] dark:border-[#FBBF24]/30',
    value: 'text-[#9F5328] dark:text-[#FBBF24]',
    accentBar: 'bg-[#CB8054] dark:bg-[#FBBF24]',
    badge: 'bg-[#FDF4ED] text-[#9F5328] border-[#EBD5C5] dark:bg-[#FBBF24]/15 dark:text-[#FBBF24] dark:border-[#FBBF24]/30',
  },
  danger: {
    card: 'bg-white border-red-200 dark:bg-[#1D2B23] dark:border-[#F87171]/35',
    iconBg: 'bg-red-50 text-red-700 border border-red-200 dark:bg-[#F87171]/15 dark:text-[#F87171] dark:border-[#F87171]/30',
    value: 'text-red-700 dark:text-[#F87171]',
    accentBar: 'bg-red-600 dark:bg-[#F87171]',
    badge: 'bg-red-50 text-red-700 border-red-200 dark:bg-[#F87171]/15 dark:text-[#F87171] dark:border-[#F87171]/30',
  },
  ai: {
    card: 'bg-white border-[#C8DDE3] dark:bg-[#1D2B23] dark:border-[#35525C]',
    iconBg: 'bg-[#EDF5F7] text-[#356D7E] border border-[#C8DDE3] dark:bg-[#60A5FA]/15 dark:text-[#60A5FA] dark:border-[#60A5FA]/30',
    value: 'text-[#2D6070] dark:text-[#60A5FA]',
    accentBar: 'bg-[#43869A] dark:bg-[#60A5FA]',
    badge: 'bg-[#EDF5F7] text-[#2D6070] border-[#C8DDE3] dark:bg-[#60A5FA]/15 dark:text-[#60A5FA] dark:border-[#60A5FA]/30',
  },
  neutral: {
    card: 'bg-white border-[#D5DDD0] dark:bg-[#1D2B23] dark:border-[#35483C]',
    iconBg: 'bg-[#F7F8F3] text-[#4F5D56] border border-[#D5DDD0] dark:bg-[#283A30] dark:text-[#B8C9BE] dark:border-[#35483C]',
    value: 'text-[#26332D] dark:text-[#F1F5EF]',
    accentBar: 'bg-[#738B59] dark:bg-[#A8C58F]',
    badge: 'bg-[#F7F8F3] text-[#4F5D56] border-[#D5DDD0] dark:bg-[#283A30] dark:text-[#B8C9BE] dark:border-[#35483C]',
  },
};

interface StatKpiCardProps {
  label: string;
  value: string | number;
  unit?: string;
  subtitle?: string;
  badgeText?: string;
  icon: React.ReactNode;
  tone?: ToneVariant;
}

export const StatKpiCard: React.FC<StatKpiCardProps> = ({
  label,
  value,
  unit,
  subtitle,
  badgeText,
  icon,
  tone = 'forest',
}) => {
  const styles = TONE_MAP[tone];
  return (
    <div
      className={`h-full relative overflow-hidden rounded-xl border p-4 sm:p-5 shadow-[0_1px_3px_rgba(22,71,52,0.04)] transition-all duration-200 hover:border-[#A8C58F] flex flex-col justify-between font-sans ${styles.card}`}
    >
      <div className={`absolute top-0 left-0 right-0 h-[3px] ${styles.accentBar}`} />
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-1.5 min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#4F5D56] dark:text-[#B8C9BE]">
            {label}
          </p>
          <div className="flex items-baseline gap-1.5 flex-wrap">
            <span className={`font-display text-2xl sm:text-3xl font-bold tracking-tight tabular-nums ${styles.value}`}>
              {value}
            </span>
            {unit && (
              <span className="text-xs font-semibold text-[#4F5D56] dark:text-[#B8C9BE]">
                {unit}
              </span>
            )}
          </div>
        </div>
        <div className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${styles.iconBg}`}>
          {icon}
        </div>
      </div>

      {(subtitle || badgeText) && (
        <div className="mt-3 pt-2.5 border-t border-[#E6EBE1] dark:border-[#35483C] flex items-center justify-between gap-2 flex-wrap">
          {subtitle && (
            <span className="text-[11px] text-[#4F5D56] dark:text-[#B8C9BE] leading-snug">
              {subtitle}
            </span>
          )}
          {badgeText && (
            <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-md border ${styles.badge}`}>
              {badgeText}
            </span>
          )}
        </div>
      )}
    </div>
  );
};

interface SectionCardProps {
  title?: string;
  description?: string;
  icon?: React.ReactNode;
  headerActions?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  tone?: 'default' | 'tinted';
}

export const SectionCard: React.FC<SectionCardProps> = ({
  title,
  description,
  icon,
  headerActions,
  children,
  className = '',
  tone = 'default',
}) => {
  const bg =
    tone === 'tinted'
      ? 'bg-[#F7F8F3] dark:bg-[#283A30]'
      : 'bg-white dark:bg-[#1D2B23]';

  return (
    <section
      className={`h-full rounded-2xl ${bg} border border-[#D5DDD0] dark:border-[#35483C] shadow-[0_1px_3px_rgba(22,71,52,0.04)] dark:shadow-none p-3 sm:p-6 font-sans ${className}`}
    >
      {(title || description || headerActions) && (
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pb-3 mb-3 sm:gap-3 sm:pb-4 sm:mb-4 border-b border-[#E6EBE1] dark:border-[#35483C]">
          <div className="flex items-start gap-3 min-w-0">
            {icon && (
              <div className="w-8 h-8 rounded-lg bg-[#EBF2E4] dark:bg-[#283A30] border border-[#C7D9B7] dark:border-[#35483C] text-[#164734] dark:text-[#A8C58F] flex items-center justify-center shrink-0 mt-0.5">
                {icon}
              </div>
            )}
            <div className="min-w-0">
              {title && (
                <h3 className="font-display text-base font-bold text-[#26332D] dark:text-[#F1F5EF] leading-snug">
                  {title}
                </h3>
              )}
              {description && (
                <p className="text-xs text-[#4F5D56] dark:text-[#B8C9BE] mt-0.5 leading-relaxed">
                  {description}
                </p>
              )}
            </div>
          </div>
          {headerActions && (
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {headerActions}
            </div>
          )}
        </div>
      )}
      {children}
    </section>
  );
};

interface EmptyStateCardProps {
  icon: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
}

export const EmptyStateCard: React.FC<EmptyStateCardProps> = ({
  icon,
  title,
  description,
  action,
}) => {
  return (
    <div className="rounded-xl border border-dashed border-[#A8C58F] dark:border-[#35483C] bg-[#F7F8F3] dark:bg-[#283A30] p-5 sm:p-10 text-center flex flex-col items-center justify-center gap-3 font-sans">
      <div className="w-11 h-11 rounded-xl bg-white dark:bg-[#1D2B23] border border-[#D5DDD0] dark:border-[#35483C] text-[#164734] dark:text-[#A8C58F] flex items-center justify-center">
        {icon}
      </div>
      <div className="space-y-1 max-w-md">
        <h4 className="font-display text-sm sm:text-base font-bold text-[#26332D] dark:text-[#F1F5EF]">{title}</h4>
        <p className="text-xs sm:text-sm text-[#4F5D56] dark:text-[#B8C9BE] leading-relaxed">{description}</p>
      </div>
      {action && <div className="pt-1">{action}</div>}
    </div>
  );
};
