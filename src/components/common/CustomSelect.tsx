import React, { Children, isValidElement, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

type OptionProps = React.OptionHTMLAttributes<HTMLOptionElement> & { children?: React.ReactNode };
type Item = { value: string; label: React.ReactNode; text: string; disabled: boolean; hidden: boolean };
type Props = React.SelectHTMLAttributes<HTMLSelectElement>;

function textOf(node: React.ReactNode): string {
  return Children.toArray(node).map((child) => {
    if (typeof child === 'string' || typeof child === 'number') return String(child);
    if (isValidElement<{ children?: React.ReactNode }>(child)) return textOf(child.props.children);
    return '';
  }).join('');
}

function getItems(children: React.ReactNode): Item[] {
  const items: Item[] = [];
  Children.forEach(children, (child) => {
    if (!isValidElement<OptionProps>(child)) return;
    if (child.type === 'option') {
      const text = textOf(child.props.children);
      items.push({
        value: String(child.props.value ?? text),
        label: child.props.children,
        text,
        disabled: Boolean(child.props.disabled),
        hidden: Boolean(child.props.hidden),
      });
    } else if (child.type === React.Fragment) {
      items.push(...getItems(child.props.children));
    }
  });
  return items;
}

/** Select-only combobox with a real select for form data and existing change handlers. */
export function CustomSelect({
  children, className = '', id, value, defaultValue, onChange, disabled, required,
  name, form, title, 'aria-label': ariaLabel, 'aria-labelledby': ariaLabelledBy,
  'aria-describedby': ariaDescribedBy, ...selectProps
}: Props) {
  const listId = useId();
  const selectRef = useRef<HTMLSelectElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef({ text: '', at: 0 });
  const [open, setOpen] = useState(false);
  const [highlighted, setHighlighted] = useState(0);
  const [invalid, setInvalid] = useState(false);
  const [uncontrolledValue, setUncontrolledValue] = useState(() => String(defaultValue ?? ''));
  const [position, setPosition] = useState<React.CSSProperties>({});
  const [portalTarget, setPortalTarget] = useState<HTMLElement | null>(null);
  const items = getItems(children);
  const currentValue = String(value ?? uncontrolledValue);
  const current = items.find((item) => item.value === currentValue) ?? items[0];
  const visible = items.filter((item) => !item.hidden);
  const enabled = visible.map((item, index) => !item.disabled ? index : -1).filter((index) => index >= 0);
  const wrapperClasses = className.split(/\s+/).filter((part) => /^(?:(?:sm|md|lg|xl|2xl):)?(?:w-|min-w-|max-w-|flex-)/.test(part)).join(' ');

  const updatePosition = () => {
    const rect = triggerRef.current?.getBoundingClientRect();
    if (!rect) return;
    const margin = 8;
    const below = window.innerHeight - rect.bottom - margin;
    const above = rect.top - margin;
    const upwards = below < 180 && above > below;
    const maxHeight = Math.max(80, Math.min(288, upwards ? above - 6 : below - 6));
    const width = Math.min(window.innerWidth - margin * 2, Math.max(rect.width, 240));
    setPosition({ position: 'fixed', left: Math.max(margin, Math.min(rect.left, window.innerWidth - width - margin)), width,
      fontSize: triggerRef.current ? getComputedStyle(triggerRef.current).fontSize : undefined,
      maxHeight, ...(upwards ? { bottom: window.innerHeight - rect.top + 6 } : { top: rect.bottom + 6 }) });
  };

  const show = () => {
    if (disabled || !enabled.length) return;
    const selected = visible.findIndex((item) => item.value === currentValue && !item.disabled);
    setHighlighted(selected >= 0 ? selected : enabled[0]);
    setPortalTarget(triggerRef.current?.closest('dialog[open]') ?? document.body);
    updatePosition();
    setOpen(true);
  };

  const choose = (index: number) => {
    const item = visible[index];
    const select = selectRef.current;
    if (!item || item.disabled || !select) return;
    setOpen(false);
    setInvalid(false);
    if (item.value !== currentValue) {
      if (value === undefined) setUncontrolledValue(item.value);
      select.value = item.value;
      select.dispatchEvent(new Event('change', { bubbles: true }));
    }
    triggerRef.current?.focus();
  };

  useLayoutEffect(() => {
    if (!open) return;
    updatePosition();
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);
    return () => {
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const closeOutside = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!triggerRef.current?.contains(target) && !menuRef.current?.contains(target)) setOpen(false);
    };
    document.addEventListener('pointerdown', closeOutside);
    return () => document.removeEventListener('pointerdown', closeOutside);
  }, [open]);

  useEffect(() => {
    if (open) menuRef.current?.querySelector<HTMLElement>('[data-highlighted="true"]')?.scrollIntoView({ block: 'nearest' });
  }, [open, highlighted]);

  const keyDown = (event: React.KeyboardEvent<HTMLButtonElement>) => {
    if (disabled) return;
    if (event.key === 'Escape' && open) { event.preventDefault(); setOpen(false); return; }
    if (event.key === 'Tab') { setOpen(false); return; }
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      if (open) choose(highlighted); else show();
      return;
    }
    if (['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) {
      event.preventDefault();
      if (!open) { show(); return; }
      const currentIndex = enabled.indexOf(highlighted);
      const next = event.key === 'Home' ? 0 : event.key === 'End' ? enabled.length - 1
        : event.key === 'ArrowDown' ? Math.min(enabled.length - 1, currentIndex + 1)
          : Math.max(0, currentIndex - 1);
      if (enabled[next] !== undefined) setHighlighted(enabled[next]);
      return;
    }
    if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
      const now = Date.now();
      searchRef.current.text = (now - searchRef.current.at < 700 ? searchRef.current.text : '') + event.key.toLocaleLowerCase();
      searchRef.current.at = now;
      const match = enabled.find((i) => visible[i].text.trim().toLocaleLowerCase().startsWith(searchRef.current.text));
      if (match !== undefined) { event.preventDefault(); if (!open) show(); setHighlighted(match); }
    }
  };

  return (
    <span className={`simoa-select ${wrapperClasses}`}>
      <select {...selectProps} ref={selectRef} name={name} form={form} value={value === undefined ? undefined : value}
        defaultValue={value === undefined ? defaultValue : undefined} disabled={disabled} required={required}
        tabIndex={-1} aria-hidden="true" onChange={onChange}
        onInvalid={(event) => { event.preventDefault(); setInvalid(true); triggerRef.current?.focus(); }}
        style={{ position: 'absolute', width: 1, height: 1, opacity: 0, pointerEvents: 'none' }}>
        {children}
      </select>
      <button ref={triggerRef} id={id} type="button" role="combobox" className={`simoa-select-trigger ${className}`}
        title={title} disabled={disabled} aria-label={ariaLabel} aria-labelledby={ariaLabelledBy}
        aria-describedby={ariaDescribedBy} aria-required={required || undefined} aria-invalid={invalid || undefined}
        aria-haspopup="listbox" aria-expanded={open} aria-controls={open ? listId : undefined}
        aria-activedescendant={open ? `${listId}-option-${highlighted}` : undefined}
        onClick={() => open ? setOpen(false) : show()} onKeyDown={keyDown}>
        <span className="simoa-select-value">{current?.label}</span>
        <svg className="simoa-select-chevron" width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <path d="m4 6 4 4 4-4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      {open && portalTarget && createPortal(
        <div ref={menuRef} id={listId} role="listbox" aria-label={ariaLabel} className="simoa-select-menu" style={position}>
          {visible.map((item, index) => (
            <div key={`${item.value}-${index}`} id={`${listId}-option-${index}`} role="option"
              aria-selected={item.value === currentValue} aria-disabled={item.disabled || undefined}
              data-highlighted={highlighted === index} className="simoa-select-option"
              onPointerMove={() => { if (!item.disabled) setHighlighted(index); }}
              onPointerDown={(event) => event.preventDefault()} onClick={() => choose(index)}>
              {item.label}
            </div>
          ))}
        </div>, portalTarget,
      )}
    </span>
  );
}
