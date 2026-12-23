import { createPortal } from 'react-dom';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { CircleCheck, X } from 'lucide-react';
import { affiliatePath } from '../DashboardCompat';

const DISMISS_AFTER_MS = 5000;

function getToastPortalTarget() {
  if (typeof document === 'undefined' || !document.body) return null;
  const modals = document.querySelectorAll('dialog[open][aria-modal="true"]');
  return modals.item(modals.length - 1) || document.body;
}

export default function CopyLinkNotice({ toast, onDismiss }) {
  const [portalTarget, setPortalTarget] = useState(getToastPortalTarget);
  const hasToast = Boolean(toast);
  const toastId = toast?.id;
  const noticeRef = useRef(null);
  const timerRef = useRef(null);
  const startedAtRef = useRef(0);
  const remainingRef = useRef(DISMISS_AFTER_MS);
  const pauseReasonsRef = useRef(new Set());

  useLayoutEffect(() => {
    if (!hasToast || !document.body) return undefined;
    const syncPortalTarget = () => {
      const target = getToastPortalTarget();
      setPortalTarget(current => current === target ? current : target);
    };
    const observer = new MutationObserver(syncPortalTarget);
    observer.observe(document.body, {
      attributes: true,
      attributeFilter: ['open'],
      subtree: true,
    });
    syncPortalTarget();
    return () => observer.disconnect();
  }, [hasToast]);

  const startTimer = useCallback(() => {
    if (!hasToast || timerRef.current || pauseReasonsRef.current.size) return;
    startedAtRef.current = Date.now();
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      remainingRef.current = DISMISS_AFTER_MS;
      onDismiss();
    }, remainingRef.current);
  }, [hasToast, onDismiss]);

  const pauseTimer = useCallback((reason) => {
    if (pauseReasonsRef.current.has(reason)) return;
    pauseReasonsRef.current.add(reason);
    if (!timerRef.current) return;
    window.clearTimeout(timerRef.current);
    timerRef.current = null;
    remainingRef.current = Math.max(0, remainingRef.current - (Date.now() - startedAtRef.current));
  }, []);

  const resumeTimer = useCallback((reason) => {
    pauseReasonsRef.current.delete(reason);
    startTimer();
  }, [startTimer]);

  useEffect(() => {
    if (!hasToast) return undefined;
    if (timerRef.current) window.clearTimeout(timerRef.current);
    timerRef.current = null;
    remainingRef.current = DISMISS_AFTER_MS;
    pauseReasonsRef.current.clear();
    startTimer();
    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
      timerRef.current = null;
    };
  }, [hasToast, toastId, startTimer]);

  useLayoutEffect(() => {
    const notice = noticeRef.current;
    if (!notice || !hasToast) return undefined;

    const placeNotice = () => {
      if (!notice.isConnected) return;
      notice.style.removeProperty('--copy-success-toast-bottom');
      const viewportWidth = window.innerWidth;
      const viewportHeight = window.innerHeight;
      const activeDialog = notice.parentElement?.matches('dialog[open][aria-modal="true"]')
        ? notice.parentElement
        : null;
      const dialogRect = activeDialog?.getBoundingClientRect();
      const containerRect = dialogRect
        ? { left: dialogRect.left, bottom: dialogRect.bottom, width: dialogRect.width, height: dialogRect.height }
        : { left: 0, bottom: viewportHeight, width: viewportWidth, height: viewportHeight };
      const noticeRect = notice.getBoundingClientRect();
      const isMobile = viewportWidth <= 600;
      const left = isMobile ? (containerRect.width - noticeRect.width) / 2 : containerRect.width - noticeRect.width - 24;
      const noticeStyle = window.getComputedStyle(notice);
      const safeAreaBottom = Number.parseFloat(noticeStyle.getPropertyValue('--copy-success-toast-safe-area')) || 0;
      let bottom = Math.max(0, (Number.parseFloat(noticeStyle.bottom) || 24) - safeAreaBottom);

      const getNoticeRect = () => ({
        left: containerRect.left + left,
        right: containerRect.left + left + noticeRect.width,
        top: containerRect.bottom - bottom - safeAreaBottom - noticeRect.height,
        bottom: containerRect.bottom - bottom - safeAreaBottom,
      });
      const intersects = (first, second) => first.left < second.right &&
        first.right > second.left && first.top < second.bottom && first.bottom > second.top;
      const blockers = activeDialog ? [] : [
        ...document.querySelectorAll('.back-to-top, .af-bottom'),
      ].filter(element => {
        const style = window.getComputedStyle(element);
        return style.position === 'fixed' && style.visibility !== 'hidden' &&
          style.display !== 'none' && Number(style.opacity) > 0;
      });
      const lowerCornerControls = activeDialog ? [] : [...document.querySelectorAll('button, a, [role="button"]')].filter(element => {
        if (notice.contains(element)) return false;
        const style = window.getComputedStyle(element);
        if (!['absolute', 'fixed', 'sticky'].includes(style.position) ||
          style.visibility === 'hidden' || style.display === 'none' || Number(style.opacity) === 0) return false;
        const rect = element.getBoundingClientRect();
        return rect.right > viewportWidth - 240 && rect.bottom > viewportHeight - 180 &&
          rect.left < viewportWidth && rect.top < viewportHeight;
      });
      const sharingControls = [...(activeDialog?.querySelectorAll('.zp-details-share-controls') || [])].filter(element => {
        const style = window.getComputedStyle(element);
        return element.getClientRects().length > 0 && style.visibility !== 'hidden' &&
          style.display !== 'none' && Number(style.opacity) > 0;
      });

      for (const blocker of [...new Set([...blockers, ...lowerCornerControls, ...sharingControls])]) {
        const rect = blocker.getBoundingClientRect();
        if (intersects(getNoticeRect(), rect)) {
          bottom = Math.max(bottom, containerRect.bottom - rect.top + 12 - safeAreaBottom);
        }
      }

      const footer = document.querySelector('.af-shared-footer');
      if (footer && !activeDialog) {
        const rect = footer.getBoundingClientRect();
        if (rect.width && rect.height && intersects(getNoticeRect(), rect)) {
          bottom = Math.max(bottom, viewportHeight - rect.top + 12);
        }
      }

      bottom = Math.min(bottom, containerRect.height - noticeRect.height - 12 - safeAreaBottom);
      notice.style.setProperty('--copy-success-toast-bottom', `${Math.max(12, bottom)}px`);
    };

    placeNotice();
    window.addEventListener('resize', placeNotice);
    window.addEventListener('scroll', placeNotice, true);
    window.visualViewport?.addEventListener('resize', placeNotice);
    window.visualViewport?.addEventListener('scroll', placeNotice);
    return () => {
      window.removeEventListener('resize', placeNotice);
      window.removeEventListener('scroll', placeNotice, true);
      window.visualViewport?.removeEventListener('resize', placeNotice);
      window.visualViewport?.removeEventListener('scroll', placeNotice);
    };
  }, [hasToast, toastId, portalTarget]);

  if (!toast || !portalTarget) return null;

  return createPortal(
    <div
      ref={noticeRef}
      className="af-copy-success-toast"
      role="status"
      aria-live="polite"
      aria-atomic="true"
      onMouseEnter={() => pauseTimer('pointer')}
      onMouseLeave={() => resumeTimer('pointer')}
      onFocusCapture={() => pauseTimer('focus')}
      onBlurCapture={event => {
        if (!event.currentTarget.contains(event.relatedTarget)) resumeTimer('focus');
      }}
    >
      <CircleCheck className="af-copy-success-icon" size={25} strokeWidth={2.6} aria-hidden="true" />
      <div className="af-copy-success-content">
        <strong>Link copied successfully</strong>
        <span>Share your link to earn commission on eligible purchases.</span>
        <div className="af-copy-success-action-slot">
          {toast.confirmed && !toast.isDemo && <CopyLinkActivityAction />}
        </div>
      </div>
      <button type="button" className="af-copy-success-close" aria-label="Dismiss notification" onClick={onDismiss}>
        <X size={17} strokeWidth={2.25} aria-hidden="true" />
      </button>
    </div>,
    portalTarget,
  );
}

export function CopyLinkActivityAction() {
  return <Link className="af-copy-success-action" to={affiliatePath('activity')}>View My Activity</Link>;
}
