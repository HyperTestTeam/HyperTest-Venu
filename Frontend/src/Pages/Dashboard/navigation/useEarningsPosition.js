import { useLayoutEffect } from 'react';

// Coordinates are viewport CSS pixels, including CSS zoom. The hook converts
// the result back into the trigger wrapper's layout coordinate space.
export function earningsPlacement({ triggerLeft, triggerWidth, popupWidth, viewportLeft = 0, viewportWidth, marginLeft = 16, marginRight = 16 }) {
  const idealLeft = triggerLeft + triggerWidth / 2 - popupWidth / 2;
  const left = Math.max(viewportLeft + marginLeft, Math.min(idealLeft, viewportLeft + viewportWidth - marginRight - popupWidth));
  return { left, collision: Math.abs(left - idealLeft) > 0.5 };
}

export default function useEarningsPosition(open, triggerRef, popupRef, { minWidth = 260 } = {}) {
  useLayoutEffect(() => {
    if (!open) return undefined;
    const trigger = triggerRef.current;
    const popup = popupRef.current;
    const wrapper = trigger?.parentElement;
    if (!trigger || !popup || !wrapper) return undefined;
    let frame;
    const position = () => {
      const anchor = trigger.getBoundingClientRect();
      const parent = wrapper.getBoundingClientRect();
      const scale = wrapper.offsetWidth ? parent.width / wrapper.offsetWidth : 1;
      const viewport = window.visualViewport;
      const viewportLeft = viewport?.offsetLeft || 0;
      const viewportWidth = viewport?.width || document.documentElement.clientWidth;
      const viewportBottom = (viewport?.offsetTop || 0) + (viewport?.height || window.innerHeight);
      const styles = getComputedStyle(popup);
      const marginLeft = (16 + (parseFloat(styles.getPropertyValue('--earnings-safe-left')) || 0)) * scale;
      const marginRight = (16 + (parseFloat(styles.getPropertyValue('--earnings-safe-right')) || 0)) * scale;
      const bottomMargin = (16 + (parseFloat(styles.getPropertyValue('--earnings-safe-bottom')) || 0)) * scale;
      // Clamp to the visual viewport as well as the stylesheet's normal limit.
      popup.style.maxWidth = `${Math.max(0, viewportWidth - marginLeft - marginRight) / scale}px`;
      popup.style.minWidth = `${Math.min(minWidth, Math.max(0, viewportWidth - marginLeft - marginRight) / scale)}px`;
      popup.style.maxHeight = `${Math.max(0, viewportBottom - anchor.bottom - 8 * scale - bottomMargin) / scale}px`;
      const { left, collision } = earningsPlacement({
        triggerLeft: anchor.left, triggerWidth: anchor.width,
        popupWidth: popup.getBoundingClientRect().width,
        viewportLeft, viewportWidth, marginLeft, marginRight,
      });
      popup.style.left = `${(left - parent.left) / scale}px`;
      popup.style.top = `${(anchor.bottom - parent.top) / scale + 8}px`;
      popup.dataset.collision = String(collision);
    };
    const schedule = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(position);
    };
    position();
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(schedule);
    observer?.observe(trigger);
    observer?.observe(popup);
    observer?.observe(document.documentElement);
    window.addEventListener('resize', schedule);
    window.addEventListener('scroll', schedule, true);
    window.visualViewport?.addEventListener('resize', schedule);
    window.visualViewport?.addEventListener('scroll', schedule);
    return () => {
      cancelAnimationFrame(frame);
      observer?.disconnect();
      window.removeEventListener('resize', schedule);
      window.removeEventListener('scroll', schedule, true);
      window.visualViewport?.removeEventListener('resize', schedule);
      window.visualViewport?.removeEventListener('scroll', schedule);
    };
  }, [open, triggerRef, popupRef, minWidth]);
}
