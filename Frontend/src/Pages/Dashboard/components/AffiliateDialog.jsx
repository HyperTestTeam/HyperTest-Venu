import { useLayoutEffect, useId, useRef } from 'react';

let activeDialogCount = 0;
let lockedBaseStyles = null;

export default function AffiliateDialog({ title, children, onClose, className = '', hideTitle = false, closeIcon = '×', restoreFocusTo = null, describedBy, closeLabel = 'Close dialog' }) {
  const ref = useRef(null);
  const titleId = useId();

  useLayoutEffect(() => {
    const previous = document.activeElement;
    const preferredRestoreTarget = restoreFocusTo?.current;
    const dialog = ref.current;
    const root = document.documentElement;
    const body = document.body;
    if (activeDialogCount === 0) {
      lockedBaseStyles = {
        rootOverflow: root.style.overflow,
        bodyOverflow: body.style.overflow,
        bodyPadding: body.style.paddingRight,
      };
      const scrollbarWidth = window.innerWidth - root.clientWidth;
      if (scrollbarWidth) body.style.paddingRight = `${parseFloat(getComputedStyle(body).paddingRight) + scrollbarWidth}px`;
      root.style.overflow = 'hidden';
      body.style.overflow = 'hidden';
    }
    activeDialogCount += 1;
    if (!dialog.open) dialog.showModal();
    return () => {
      if (dialog.open) dialog.close();
      activeDialogCount = Math.max(0, activeDialogCount - 1);
      if (activeDialogCount === 0 && lockedBaseStyles) {
        root.style.overflow = lockedBaseStyles.rootOverflow;
        body.style.paddingRight = lockedBaseStyles.bodyPadding;
        body.style.overflow = lockedBaseStyles.bodyOverflow;
        lockedBaseStyles = null;
      }
      const restoreTarget = preferredRestoreTarget?.isConnected && !preferredRestoreTarget.disabled
        ? preferredRestoreTarget
        : previous;
      if (restoreTarget?.isConnected && !restoreTarget.disabled) restoreTarget.focus({ preventScroll: true });
    };
  }, [restoreFocusTo]);

  return (
    <dialog ref={ref} className={`af-dialog ${className}`} aria-modal="true" aria-labelledby={titleId} aria-describedby={describedBy}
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
      <button type="button" className="af-close" aria-label={closeLabel} onClick={onClose}>{closeIcon}</button>
      {!hideTitle && <h2 id={titleId}>{title}</h2>}
      {typeof children === 'function' ? children(titleId) : children}
    </dialog>
  );
}
