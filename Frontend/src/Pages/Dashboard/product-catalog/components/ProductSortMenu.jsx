import { useEffect, useId, useRef, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';

export default function ProductSortMenu({ options, value, onChange }) {
  const [open, setOpen] = useState(false);
  const root = useRef(null);
  const trigger = useRef(null);
  const menu = useRef(null);
  const id = useId();
  const selected = options.find(option => option.value === value) || options[0];

  const close = restore => {
    setOpen(false);
    if (restore) {
      trigger.current?.focus({ preventScroll: true });
    }
  };

  useEffect(() => {
    if (!open) return undefined;
    const position = () => {
      if (!trigger.current || !menu.current) return;
      const rect = trigger.current.getBoundingClientRect();
      const headerBottom = document.querySelector('.af-header')?.getBoundingClientRect().bottom || 0;
      const bottomNav = document.querySelector('.af-bottom');
      const navBounds = bottomNav?.getBoundingClientRect();
      const navPosition = bottomNav ? getComputedStyle(bottomNav).position : '';
      const hasFixedBottomNav = navBounds?.height && (navPosition === 'fixed' || navPosition === 'sticky') && navBounds.top > 0;
      const bottom = hasFixedBottomNav ? Math.min(window.innerHeight, navBounds.top) : window.innerHeight;
      const gap = 6;
      const edgePad = 8;
      const below = bottom - rect.bottom - gap - edgePad;
      const above = rect.top - headerBottom - gap - edgePad;
      const up = below < Math.min(menu.current.scrollHeight || 220, 220) && above > below;
      const availableHeight = Math.max(44, Math.floor(up ? above : below));
      const maxHeight = Math.min(380, Math.max(44, window.innerHeight - 140), availableHeight);
      menu.current.style.setProperty('--zs-menu-max-height', `${maxHeight}px`);
      menu.current.style.setProperty('--zs-menu-top-position', up ? 'auto' : `calc(100% + ${gap}px)`);
      menu.current.style.setProperty('--zs-menu-bottom-position', up ? `calc(100% + ${gap}px)` : 'auto');
    };
    position();
    const selectedEl = menu.current?.querySelector('[aria-selected="true"]');
    selectedEl?.scrollIntoView?.({ block: 'nearest' });
    selectedEl?.focus({ preventScroll: true });
    const outside = event => {
      if (!root.current?.contains(event.target)) setOpen(false);
    };
    const escape = event => {
      if (event.key === 'Escape') {
        event.preventDefault();
        close(true);
      }
    };
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(position) : null;
    if (trigger.current) observer?.observe(trigger.current);
    if (menu.current) observer?.observe(menu.current);
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', escape);
    window.addEventListener('resize', position);
    window.addEventListener('scroll', position, true);
    return () => {
      observer?.disconnect();
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('keydown', escape);
      window.removeEventListener('resize', position);
      window.removeEventListener('scroll', position, true);
    };
  }, [open]);

  return (
    <div
      className="zs-sort-control"
      ref={root}
      onBlur={event => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
    >
      <button
        type="button"
        className="zs-sort-trigger"
        ref={trigger}
        title={selected?.label || ''}
        aria-label={`Sort products: ${selected?.label || ''}`}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen(current => !current)}
        onKeyDown={event => {
          if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault();
            setOpen(true);
          }
        }}
      >
        <span className="zs-sort-trigger-label">{selected?.label}</span>
        <ChevronDown size={16} aria-hidden="true" />
      </button>
      {open && (
        <div
          id={id}
          ref={menu}
          className="zs-sort-menu"
          role="listbox"
          aria-label="Sort products"
          onKeyDown={event => {
            const items = [...(menu.current?.querySelectorAll('[role="option"]') || [])];
            const index = items.indexOf(document.activeElement);
            let next;
            if (event.key === 'ArrowDown') next = (index + 1) % items.length;
            if (event.key === 'ArrowUp') next = (index - 1 + items.length) % items.length;
            if (event.key === 'Home') next = 0;
            if (event.key === 'End') next = items.length - 1;
            if (next !== undefined) {
              event.preventDefault();
              items[next]?.focus();
            }
          }}
        >
          {options.map(option => {
            const isSelected = value === option.value;
            return (
              <button
                type="button"
                role="option"
                key={option.value}
                className={`zs-sort-option ${isSelected ? 'is-selected' : ''}`.trim()}
                aria-selected={isSelected}
                data-sort-value={option.value}
                onClick={() => {
                  onChange(option.value);
                  close(true);
                }}
              >
                <span className="zs-sort-label" title={option.label}>{option.label}</span>
                <span className="zs-sort-indicator" aria-hidden="true">
                  {isSelected && <Check size={16} />}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
