export const COUPON_MODAL_TIMINGS = Object.freeze({
  buttonHoverMs: 150,
  buttonPressMs: 100,
  modalEntranceMs: 200,
  modalExitMs: 150,
  checkmarkMs: 400,
  celebrationMs: 2000,
  fadeOutMs: 500,
  copiedFeedbackMs: 2000,
});

export const COUPON_MODAL_EASING = 'cubic-bezier(0.22, 1, 0.36, 1)';

export const COUPON_PARTICLE_COLORS = Object.freeze([
  '#007D60', // Brand green
  '#76C9A1', // Mint green
  '#D4AB51', // Muted gold
]);

export const COUPON_PARTICLE_SHAPES = Object.freeze([
  'circle',
  'confetti',
  'sparkle',
  'square',
]);

export const COUPON_PARTICLE_COUNT = 26;

// Distributed around upper/side arcs and angled lower corners so celebration particles
// shine around the 56px checkmark without crossing the heading or coupon code below.
const CELEBRATION_ANGLES_DEG = Object.freeze([
  -168, -154, -140, -126, -112, -98, -84, -70, -56, -42, -28, -14,
  -182, -162, -132, -104, -76, -48, -18, 2,
  18, 34, 146, 162, 198, -2,
]);

const FINAL_RADII_PX = Object.freeze([66, 84, 72, 92, 60, 78, 88, 64, 96, 74]);
const BURST_RATIO = 0.38;
const MID_RATIO = 0.72;
const SIZES_PX = Object.freeze([4, 6, 5, 7, 4, 5, 6, 3, 7, 5]);
const DELAYS_MS = Object.freeze([0, 14, 28, 8, 42, 20, 48, 34, 56, 18]);

export function prefersReducedMotion(win = typeof window !== 'undefined' ? window : undefined) {
  if (!win || typeof win.matchMedia !== 'function') return false;
  return Boolean(win.matchMedia('(prefers-reduced-motion: reduce)').matches);
}

export function buildCouponParticles({
  count = COUPON_PARTICLE_COUNT,
  durationMs = COUPON_MODAL_TIMINGS.celebrationMs,
  colors = COUPON_PARTICLE_COLORS,
} = {}) {
  const safeCount = Number.isFinite(count) ? Math.max(1, Math.min(36, Math.floor(count))) : COUPON_PARTICLE_COUNT;
  const safeDuration = Number.isFinite(durationMs) && durationMs > 0 ? durationMs : COUPON_MODAL_TIMINGS.celebrationMs;
  const palette = Array.isArray(colors) && colors.length ? colors : COUPON_PARTICLE_COLORS;

  return Array.from({ length: safeCount }, (_, index) => {
    const baseDeg = CELEBRATION_ANGLES_DEG[index % CELEBRATION_ANGLES_DEG.length];
    const jitterDeg = ((index % 3) - 1) * 3;
    const rad = ((baseDeg + jitterDeg) * Math.PI) / 180;
    const radius = FINAL_RADII_PX[index % FINAL_RADII_PX.length];
    const rawFx = Math.cos(rad) * radius;
    const rawFy = Math.sin(rad) * radius;
    // Cap downward travel so decorative particles stay well above the coupon code box.
    const fy = rawFy > 36 ? 36 : rawFy;
    const fx = rawFx;
    const bx = Math.round(fx * BURST_RATIO);
    const by = Math.round(fy * BURST_RATIO);
    const mx = Math.round(fx * MID_RATIO);
    const my = Math.round(fy * MID_RATIO);
    const shape = COUPON_PARTICLE_SHAPES[index % COUPON_PARTICLE_SHAPES.length];
    const size = SIZES_PX[index % SIZES_PX.length];
    const delay = DELAYS_MS[index % DELAYS_MS.length];
    const particleDuration = Math.max(400, safeDuration - delay);
    const direction = index % 2 === 0 ? 1 : -1;
    const rotation = direction * (95 + (index * 23) % 165);

    return {
      id: index,
      shape,
      color: palette[index % palette.length],
      size,
      delay,
      duration: particleDuration,
      bx,
      by,
      mx,
      my,
      fx: Math.round(fx),
      fy: Math.round(fy),
      rotation,
    };
  });
}

export function couponModalCssVars(timings = COUPON_MODAL_TIMINGS) {
  return {
    '--ep-btn-hover-duration': `${timings.buttonHoverMs}ms`,
    '--ep-btn-press-duration': `${timings.buttonPressMs}ms`,
    '--ep-success-modal-duration': `${timings.modalEntranceMs}ms`,
    '--ep-success-modal-exit-duration': `${timings.modalExitMs}ms`,
    '--ep-success-icon-duration': `${timings.checkmarkMs}ms`,
    '--ep-success-burst-duration': `${timings.celebrationMs}ms`,
    '--ep-success-ease': COUPON_MODAL_EASING,
  };
}
