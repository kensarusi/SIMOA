import { useEffect, useRef, type ReactNode } from 'react';
import { ChevronDown, SlidersHorizontal } from 'lucide-react';

export function ResponsiveFilters({ children, label = 'Filtros' }: { children: ReactNode; label?: string }) {
  const panel = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    const desktop = window.matchMedia('(min-width: 768px)');
    const sync = () => {
      if (panel.current) panel.current.open = desktop.matches;
    };
    sync();
    desktop.addEventListener('change', sync);
    return () => desktop.removeEventListener('change', sync);
  }, []);

  return (
    <details ref={panel} className="simoa-filters group" open>
      <summary className="simoa-filter-trigger md:hidden">
        <SlidersHorizontal size={16} aria-hidden="true" />
        {label}
        <ChevronDown size={16} className="ml-auto group-open:rotate-180" aria-hidden="true" />
      </summary>
      {children}
    </details>
  );
}
