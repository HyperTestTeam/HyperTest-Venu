import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import SelectOptionList from './SelectOptionList';
import { computeDropdownPlacement } from './selectOptions';

export default function SearchableSelect({
  open,
  triggerRef,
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
  const popoverRef = useRef(null);
  const [coords, setCoords] = useState(null);

  useLayoutEffect(() => {
    if (!open) return undefined;

    const updatePosition = () => {
      const trigger = triggerRef.current;
      if (!trigger) return;
      const rect = trigger.getBoundingClientRect();
      const headerBottom = document.querySelector('.af-header')?.getBoundingClientRect().bottom || 0;
      const bottomNav = document.querySelector('.af-bottom');
      const bottomRect = bottomNav?.getBoundingClientRect();
      const navPos = bottomNav ? getComputedStyle(bottomNav).position : '';
      const bottomNavTop = bottomRect?.height && (navPos === 'fixed' || navPos === 'sticky') && bottomRect.top > 0
        ? bottomRect.top
        : null;

      setCoords(
        computeDropdownPlacement({
          triggerRect: rect,
          viewportWidth: window.innerWidth,
          viewportHeight: window.innerHeight,
          headerBottom,
          bottomNavTop,
          preferredMaxHeight: 300,
        }),
      );
    };

    updatePosition();
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(updatePosition) : null;
    if (triggerRef.current) observer?.observe(triggerRef.current);
    if (popoverRef.current) observer?.observe(popoverRef.current);
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
    };
  }, [open, triggerRef]);

  useEffect(() => {
    if (!open) return undefined;
    const onPointerDown = (event) => {
      const target = event.target;
      if (triggerRef.current?.contains(target) || popoverRef.current?.contains(target)) {
        return;
      }
      onClose(false);
    };
    const onEscape = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        onClose(true);
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onEscape, true);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onEscape, true);
    };
  }, [open, onClose, triggerRef]);

  if (!open || typeof document === 'undefined') return null;

  const style = coords
    ? {
        position: 'fixed',
        left: `${coords.left}px`,
        width: `${coords.width}px`,
        maxHeight: `${coords.maxHeight}px`,
        ...(coords.top !== undefined ? { top: `${coords.top}px` } : { bottom: `${coords.bottom}px` }),
      }
    : {
        position: 'fixed',
        visibility: 'hidden',
      };

  return createPortal(
    <div
      ref={popoverRef}
      className="zp-select-popover"
      style={style}
      data-placement={coords?.placement || 'bottom'}
      onKeyDown={(event) => {
        if (event.key === 'Tab') {
          onClose(false);
        }
      }}
    >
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
    </div>,
    document.body,
  );
}
