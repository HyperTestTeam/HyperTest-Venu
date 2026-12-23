import { createPortal } from 'react-dom';
import { useCallback, useEffect, useLayoutEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { CircleCheck, X } from 'lucide-react';
import { affiliatePath } from '../DashboardCompat';

const DISMISS_AFTER_MS = 5000;

export default function CopyLinkNotice({ toast, onDismiss }) {
  const noticeRef = useRef(null);
  const timerRef = useRef(null);
  const startedAtRef = useRef(0);
  const remainingRef = useRef(DISMISS_AFTER_MS);
  const pauseReasonsRef = useRef(new Set());

  const startTimer = useCallback(() => {
    if (!toast || timerRef.current || pauseReasonsRef.current.size) return;
    startedAtRef.current = Date.now();
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      remainingRef.current = DISMISS_AFTER_MS;
      onDismiss();
    }, remainingRef.current);
  }, [onDismiss, toast?.id]);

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
    if (!toast) return undefined;
    if (timerRef.current) window.clearTimeout(timerRef.current);
    timerRef.current = null;
    remainingRef.current = DISMISS_AFTER_MS;
    pauseReasonsRef.current.clear();
    startTimer();
    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
      timerRef.current = null;
    };
  }, [toast?.id, startTimer]);

  useLayoutEffect(() => {
    const notice = noticeRef.current;
    if (!notice || !toast) return undefined;

    const placeNotice = () => {
      if (!notice.isConnected) return;
      notice.style.removeProperty('--copy-success-toast-bottom');
      const viewportWidth = window.innerWidth;
      const viewportHeight = window.innerHeight;
      const noticeRect = notice.getBoundingClientRect();
      const isMobile = viewportWidth <= 600;
      const left = isMobile ? (viewportWidth - noticeRect.width) / 2 : viewportWidth - noticeRect.width - 24;
      let bottom = Number.parseFloat(window.getComputedStyle(notice).bottom) || 24;

      const getNoticeRect = () => ({
        left,
        right: left + noticeRect.width,
        top: viewportHeight - bottom - noticeRect.height,
        bottom: viewportHeight - bottom,
      });
      const intersects = (first, second) => first.left < second.right &&
        first.right > second.left && first.top < second.bottom && first.bottom > second.top;
      const blockers = [
        ...document.querySelectorAll('.back-to-top, .af-bottom'),
      ].filter(element => {
        const style = window.getComputedStyle(element);
        return style.position === 'fixed' && style.visibility !== 'hidden' &&
          style.display !== 'none' && Number(style.opacity) > 0;
      });
      const lowerCornerControls = [...document.querySelectorAll('button, a, [role="button"]')].filter(element => {
        if (notice.contains(element)) return false;
        const style = window.getComputedStyle(element);
        if (!['absolute', 'fixed', 'sticky'].includes(style.position) ||
          style.visibility === 'hidden' || style.display === 'none' || Number(style.opacity) === 0) return false;
        const rect = element.getBoundingClientRect();
        return rect.right > viewportWidth - 240 && rect.bottom > viewportHeight - 180 &&
          rect.left < viewportWidth && rect.top < viewportHeight;
      });

      for (const blocker of [...new Set([...blockers, ...lowerCornerControls])]) {
        const rect = blocker.getBoundingClientRect();
        if (intersects(getNoticeRect(), rect)) {
          bottom = Math.max(bottom, viewportHeight - rect.top + 12);
        }
      }

      const footer = document.querySelector('.af-shared-footer');
      if (footer) {
        const rect = footer.getBoundingClientRect();
        if (rect.width && rect.height && intersects(getNoticeRect(), rect)) {
          bottom = Math.max(bottom, viewportHeight - rect.top + 12);
        }
      }

      bottom = Math.min(bottom, viewportHeight - noticeRect.height - 12);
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
  }, [toast?.id]);

  if (!toast || typeof document === 'undefined' || !document.body) return null;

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
        <strong>Affiliate link copied</strong>
        <span>Share your link to earn commission.</span>
        <div className="af-copy-success-action-slot">
          {toast.confirmed && !toast.isDemo && <CopyLinkActivityAction />}
        </div>
      </div>
      <button type="button" className="af-copy-success-close" aria-label="Dismiss notification" onClick={onDismiss}>
        <X size={17} strokeWidth={2.25} aria-hidden="true" />
      </button>
    </div>,
    document.body,
  );
}

export function CopyLinkActivityAction() {
  return <Link className="af-copy-success-action" to={affiliatePath('activity')}>View My Activity</Link>;
}
