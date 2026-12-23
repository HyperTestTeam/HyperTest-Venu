import { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronRight } from 'lucide-react';
import './product-carousel.css';

const DRAG_THRESHOLD_PX = 6;

export default function ProductCarousel({ title, products = [], renderCard }) {
  const trackRef = useRef(null);
  const dragStateRef = useRef({ active: false, dragged: false, pointerId: null, startX: 0, startScrollLeft: 0 });
  const [scrollState, setScrollState] = useState({
    overflow: false,
    canScrollRight: false,
    thumbWidthPct: 100,
    thumbOffsetPct: 0,
  });
  const [dragging, setDragging] = useState(false);

  const syncScrollState = useCallback(() => {
    const el = trackRef.current;
    if (!el) return;
    const maxScroll = Math.max(0, el.scrollWidth - el.clientWidth);
    const overflow = maxScroll > 2;
    if (!overflow) {
      setScrollState(prev => (
        !prev.overflow && !prev.canScrollRight
          ? prev
          : { overflow: false, canScrollRight: false, thumbWidthPct: 100, thumbOffsetPct: 0 }
      ));
      return;
    }
    const thumbWidthPct = Math.max(16, Math.min(80, (el.clientWidth / el.scrollWidth) * 100));
    const progress = Math.max(0, Math.min(1, el.scrollLeft / maxScroll));
    const thumbOffsetPct = progress * (100 - thumbWidthPct);
    const canScrollRight = el.scrollLeft < maxScroll - 2;
    setScrollState({ overflow: true, canScrollRight, thumbWidthPct, thumbOffsetPct });
  }, []);

  useEffect(() => {
    const el = trackRef.current;
    if (!el) return undefined;
    syncScrollState();
    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(syncScrollState) : null;
    observer?.observe(el);
    el.addEventListener('scroll', syncScrollState, { passive: true });
    return () => {
      observer?.disconnect();
      el.removeEventListener('scroll', syncScrollState);
    };
  }, [products.length, syncScrollState]);

  const handleNext = () => {
    const el = trackRef.current;
    if (!el) return;
    const first = el.firstElementChild;
    const gap = parseFloat(getComputedStyle(el).columnGap || '18') || 18;
    const step = first ? first.getBoundingClientRect().width + gap : el.clientWidth * 0.8;
    el.scrollBy({
      left: step,
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
    });
  };

  const handleWheel = event => {
    const el = trackRef.current;
    if (!el || el.scrollWidth <= el.clientWidth + 2) return;
    const horizontalDelta = event.shiftKey && Math.abs(event.deltaY) > Math.abs(event.deltaX)
      ? event.deltaY
      : Math.abs(event.deltaX) > Math.abs(event.deltaY)
        ? event.deltaX
        : 0;
    if (!horizontalDelta) return;
    const maxScroll = el.scrollWidth - el.clientWidth;
    const atStart = el.scrollLeft <= 0 && horizontalDelta < 0;
    const atEnd = el.scrollLeft >= maxScroll - 1 && horizontalDelta > 0;
    if (atStart || atEnd) return;
    event.preventDefault();
    el.scrollLeft += horizontalDelta;
  };

  const handlePointerDown = event => {
    if (event.pointerType !== 'mouse' || event.button !== 0) return;
    const el = trackRef.current;
    if (!el || el.scrollWidth <= el.clientWidth + 2) return;
    dragStateRef.current = {
      active: true,
      dragged: false,
      pointerId: event.pointerId,
      startX: event.clientX,
      startScrollLeft: el.scrollLeft,
    };
  };

  const handlePointerMove = event => {
    const state = dragStateRef.current;
    const el = trackRef.current;
    if (!state.active || !el || state.pointerId !== event.pointerId) return;
    const delta = event.clientX - state.startX;
    if (!state.dragged && Math.abs(delta) >= DRAG_THRESHOLD_PX) {
      state.dragged = true;
      setDragging(true);
    }
    if (state.dragged) {
      el.scrollLeft = state.startScrollLeft - delta;
    }
  };

  const endDrag = () => {
    const state = dragStateRef.current;
    if (!state.active) return;
    state.active = false;
    state.pointerId = null;
    if (state.dragged) {
      setDragging(false);
      // Clear dragged flag right after the synthetic click fires so future clicks work normally.
      setTimeout(() => { dragStateRef.current.dragged = false; }, 0);
    }
  };

  const handleClickCapture = event => {
    if (dragStateRef.current.dragged) {
      event.preventDefault();
      event.stopPropagation();
      dragStateRef.current.dragged = false;
    }
  };

  return (
    <div className="zp-pcarousel" role="region" aria-label={title}>
      <div className="zp-pcarousel-viewport">
        <div
          ref={trackRef}
          className={`zp-pcarousel-track${scrollState.overflow ? ' is-draggable' : ''}${scrollState.canScrollRight ? ' has-right-nav' : ''}${dragging ? ' is-dragging' : ''}`}
          onWheel={handleWheel}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={endDrag}
          onPointerLeave={endDrag}
          onPointerCancel={endDrag}
          onClickCapture={handleClickCapture}
        >
          {products.map(renderCard)}
        </div>
        {scrollState.canScrollRight && (
          <button
            type="button"
            className="zp-pcarousel-next"
            aria-label={`Scroll ${title} right`}
            onClick={handleNext}
          >
            <ChevronRight size={20} strokeWidth={2.3} aria-hidden="true" />
          </button>
        )}
      </div>
      {scrollState.overflow && (
        <div className="zp-pcarousel-progress" aria-hidden="true">
          <span
            className="zp-pcarousel-thumb"
            style={{
              width: `${scrollState.thumbWidthPct}%`,
              transform: `translateX(${(scrollState.thumbOffsetPct / scrollState.thumbWidthPct) * 100}%)`,
            }}
          />
        </div>
      )}
    </div>
  );
}
