import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import SelectOptionList from './SelectOptionList';

export default function MobileSelectSheet({
  open,
  sheetTitle,
  listboxId,
  label,
  options,
  value,
  query,
  onQueryChange,
  searchPlaceholder,
  searchable = true,
  activeIndex,
  onHoverIndex,
  onSelect,
  onClose,
  onKeyDown,
  searchInputRef,
  listRef,
  loading = false,
  emptyMessage,
}) {
  const sheetRef = useRef(null);
  const titleId = useId();
  const [viewportStyle, setViewportStyle] = useState({});

  // Background scroll lock
  useEffect(() => {
    if (!open || typeof document === 'undefined') return undefined;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [open]);

  // Adapt to mobile virtual keyboard & dynamic visual viewport
  useEffect(() => {
    if (!open || typeof window === 'undefined') return undefined;
    const vv = window.visualViewport;
    if (!vv) return undefined;

    const syncViewport = () => {
      const keyboardOffset = Math.max(0, Math.round(window.innerHeight - (vv.height + vv.offsetTop)));
      const maxH = Math.max(240, Math.round(vv.height * 0.88));
      setViewportStyle({
        maxHeight: `${maxH}px`,
        marginBottom: keyboardOffset > 0 ? `${keyboardOffset}px` : undefined,
      });
    };

    syncViewport();
    vv.addEventListener('resize', syncViewport);
    vv.addEventListener('scroll', syncViewport);
    return () => {
      vv.removeEventListener('resize', syncViewport);
      vv.removeEventListener('scroll', syncViewport);
    };
  }, [open]);

  // Modal Escape and focus trap
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        onClose(true);
        return;
      }
      if (event.key === 'Tab' && sheetRef.current) {
        const focusables = [...sheetRef.current.querySelectorAll('button:not(:disabled), input:not(:disabled)')]
          .filter((el) => el.getClientRects().length > 0);
        if (!focusables.length) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
  }, [open, onClose]);

  if (!open || typeof document === 'undefined') return null;

  return createPortal(
    <div
      className="zp-select-sheet-backdrop"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose(true);
      }}
    >
      <div
        ref={sheetRef}
        className="zp-select-sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        style={viewportStyle}
      >
        <div className="zp-select-sheet-grabber" aria-hidden="true" />
        <header className="zp-select-sheet-header">
          <h3 id={titleId}>{sheetTitle || label || 'Select option'}</h3>
          <button
            type="button"
            className="zp-select-sheet-close"
            aria-label={`Close ${sheetTitle || label || 'selector'}`}
            onClick={() => onClose(true)}
          >
            <X size={20} strokeWidth={2} aria-hidden="true" />
          </button>
        </header>
        <SelectOptionList
          listboxId={listboxId}
          label={label}
          options={options}
          value={value}
          query={query}
          onQueryChange={onQueryChange}
          searchPlaceholder={searchPlaceholder}
          searchable={searchable}
          activeIndex={activeIndex}
          onHoverIndex={onHoverIndex}
          onSelect={onSelect}
          onKeyDown={onKeyDown}
          searchInputRef={searchInputRef}
          listRef={listRef}
          loading={loading}
          emptyMessage={emptyMessage}
        />
      </div>
    </div>,
    document.body,
  );
}
