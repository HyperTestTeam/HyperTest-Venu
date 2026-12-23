import { useCallback, useLayoutEffect, useRef } from 'react';

export function constrainInspection(pose, dimensions) {
  const scale = Math.min(4, Math.max(1, pose.scale));
  const limitX = Math.max(0, (dimensions.imageWidth * scale - dimensions.width) / 2);
  const limitY = Math.max(0, (dimensions.imageHeight * scale - dimensions.height) / 2);
  return { scale, x: Math.max(-limitX, Math.min(limitX, pose.x)), y: Math.max(-limitY, Math.min(limitY, pose.y)) };
}

// Image-only transforms: no React updates or document zoom during inspection.
export default function useImageInspection({ open, src, onPrevious, onNext }) {
  const mediaRef = useRef(null);
  const pose = useRef({ scale: 1, x: 0, y: 0 });
  const dimensions = useRef({ width: 0, height: 0, imageWidth: 0, imageHeight: 0 });
  const pointers = useRef(new Map());
  const gesture = useRef(null);
  const start = useRef(null);
  const suppressClick = useRef(false);
  const pinched = useRef(false);
  const frame = useRef(0);

  const apply = useCallback(next => {
    pose.current = constrainInspection(next, dimensions.current);
    if (frame.current) return;
    frame.current = requestAnimationFrame(() => {
      frame.current = 0;
      const media = mediaRef.current;
      if (!media) return;
      const { scale, x, y } = pose.current;
      const zoomed = scale > 1.01;
      const image = media.querySelector('img');
      if (image) image.style.transform = `translate3d(${x}px, ${y}px, 0) scale(${scale})`;
      media.dataset.zoomed = String(zoomed);
      media.dataset.scale = String(scale);
      const button = media.querySelector('button');
      button?.setAttribute('aria-pressed', String(zoomed));
      button?.setAttribute('aria-label', zoomed ? 'Zoom out product image' : 'Zoom product image');
    });
  }, []);

  useLayoutEffect(() => {
    if (!open || !mediaRef.current) return undefined;
    const media = mediaRef.current;
    pointers.current.clear();
    gesture.current = null;
    start.current = null;
    pose.current = { scale: 1, x: 0, y: 0 };
    const measure = () => {
      const image = media.querySelector('img');
      dimensions.current = { width: media.clientWidth, height: media.clientHeight, imageWidth: image?.offsetWidth || 0, imageHeight: image?.offsetHeight || 0 };
      apply(pose.current);
    };
    const observer = new ResizeObserver(measure);
    observer.observe(media);
    const image = media.querySelector('img');
    if (image) observer.observe(image);
    measure();
    return () => { observer.disconnect(); cancelAnimationFrame(frame.current); frame.current = 0; };
  }, [open, src, apply]);

  const point = event => {
    const bounds = mediaRef.current.getBoundingClientRect();
    return { x: event.clientX - bounds.left - bounds.width / 2, y: event.clientY - bounds.top - bounds.height / 2 };
  };
  const pinch = () => {
    const [a, b] = [...pointers.current.values()];
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, distance: Math.hypot(a.x - b.x, a.y - b.y) };
  };
  const toggle = p => {
    if (pose.current.scale > 1.01) apply({ scale: 1, x: 0, y: 0 });
    else apply({ scale: 2.5, x: -p.x * 1.5, y: -p.y * 1.5 });
  };

  return {
    ref: mediaRef,
    onClick: event => {
      if (event.nativeEvent?.pointerType === 'touch') return;
      if (suppressClick.current && event.detail !== 0) { suppressClick.current = false; return; }
      suppressClick.current = false;
      toggle(event.detail ? point(event) : { x: 0, y: 0 });
    },
    onPointerDown: event => {
      if (event.button !== 0) return;
      const p = point(event);
      if (!pointers.current.size) { start.current = p; pinched.current = false; suppressClick.current = false; }
      pointers.current.set(event.pointerId, p);
      event.currentTarget.setPointerCapture(event.pointerId);
      if (pointers.current.size === 2) { gesture.current = pinch(); pinched.current = true; suppressClick.current = true; }
    },
    onPointerMove: event => {
      const previous = pointers.current.get(event.pointerId);
      const p = point(event);
      if (previous) pointers.current.set(event.pointerId, p);
      if (pointers.current.size === 2) {
        const current = pinch(), old = gesture.current;
        if (old?.distance > 0) {
          const scale = Math.min(4, Math.max(1, pose.current.scale * current.distance / old.distance));
          const ratio = scale / pose.current.scale;
          apply({ scale, x: current.x - (old.x - pose.current.x) * ratio, y: current.y - (old.y - pose.current.y) * ratio });
        }
        gesture.current = current;
      } else if (pose.current.scale > 1.01 && event.pointerType === 'mouse') {
        const d = dimensions.current;
        apply({ ...pose.current, x: -p.x / Math.max(1, d.width) * Math.max(0, d.imageWidth * pose.current.scale - d.width), y: -p.y / Math.max(1, d.height) * Math.max(0, d.imageHeight * pose.current.scale - d.height) });
      } else if (previous && pose.current.scale > 1.01) {
        apply({ ...pose.current, x: pose.current.x + p.x - previous.x, y: pose.current.y + p.y - previous.y });
        if (start.current && Math.hypot(p.x - start.current.x, p.y - start.current.y) > 6) suppressClick.current = true;
      }
    },
    onPointerUp: event => {
      const p = point(event), first = start.current;
      const swipe = !pinched.current && pose.current.scale === 1 && pointers.current.size === 1 && first;
      if (event.pointerType === 'touch' && !pinched.current && pointers.current.size === 1 && first && Math.hypot(p.x - first.x, p.y - first.y) <= 6) {
        toggle(p);
        suppressClick.current = true;
      }
      if (swipe && Math.abs(p.x - first.x) >= 36 && Math.abs(p.x - first.x) > Math.abs(p.y - first.y) * 1.2) {
        suppressClick.current = true;
        if (p.x < first.x) onNext(); else onPrevious();
      }
      pointers.current.delete(event.pointerId);
      gesture.current = null;
    },
    onPointerCancel: () => { pointers.current.clear(); gesture.current = null; start.current = null; suppressClick.current = true; },
  };
}
