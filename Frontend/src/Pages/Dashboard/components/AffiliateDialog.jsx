import { useLayoutEffect, useId, useRef } from 'react';

export default function AffiliateDialog({ title, children, onClose, className = '', hideTitle = false }) {
  const ref = useRef(null);
  const titleId = useId();

  useLayoutEffect(() => {
    const previous = document.activeElement;
    const dialog = ref.current;
    const root = document.documentElement;
    const body = document.body;
    const saved = { rootOverflow: root.style.overflow, bodyOverflow: body.style.overflow, bodyPadding: body.style.paddingRight };
    const scrollbarWidth = window.innerWidth - root.clientWidth;
    if (scrollbarWidth) body.style.paddingRight = `${parseFloat(getComputedStyle(body).paddingRight) + scrollbarWidth}px`;
    root.style.overflow = 'hidden';
    body.style.overflow = 'hidden';
    dialog.showModal();
    return () => {
      dialog.close();
      root.style.overflow = saved.rootOverflow;
      body.style.paddingRight = saved.bodyPadding;
      body.style.overflow = saved.bodyOverflow;
      if (previous?.isConnected) previous.focus({ preventScroll: true });
    };
  }, []);

  return (
    <dialog ref={ref} className={`af-dialog ${className}`} aria-modal="true" aria-labelledby={titleId}
      onCancel={event => { event.preventDefault(); onClose(); }}
      onKeyDown={event => {
        if (event.key === 'Escape') {
          event.preventDefault();
          onClose();
          return;
        }
        if (event.key === 'Tab') {
          if (event.defaultPrevented) return;
          const focusables = [...event.currentTarget.querySelectorAll(
            'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
          )].filter(el => el.getClientRects().length > 0);
          if (!focusables.length) {
            event.preventDefault();
            return;
          }
          const first = focusables[0];
          const last = focusables[focusables.length - 1];
          if (event.shiftKey) {
            if (document.activeElement === first || !event.currentTarget.contains(document.activeElement)) {
              event.preventDefault();
              last.focus();
            }
          } else if (document.activeElement === last || !event.currentTarget.contains(document.activeElement)) {
            event.preventDefault();
            first.focus();
          }
        }
      }}
      onClick={event => {
        if (event.target !== event.currentTarget) return;
        const bounds = event.currentTarget.getBoundingClientRect();
        if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) onClose();
      }}>
      <button type="button" className="af-close" aria-label="Close dialog" onClick={onClose}>×</button>
      {!hideTitle && <h2 id={titleId}>{title}</h2>}
      {typeof children === 'function' ? children(titleId) : children}
    </dialog>
  );
}
