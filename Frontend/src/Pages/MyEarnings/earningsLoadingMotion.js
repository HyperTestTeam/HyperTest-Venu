export const EARNINGS_LOADING_TIMINGS = Object.freeze({
  activationDelayMs: 150,
  coinCycleMs: 1600,
  coinDelaysMs: Object.freeze([0, 800]),
  coinTravelMs: 460,
  stackBounceMs: 150,
  stackSparkleMs: 200,
  stackRippleMs: 300,
  couponScanMs: 1800,
  valueFadeMs: 180,
  balanceTransitionMs: 350,
  couponRevealMs: 420,
});

// Exact outer ticket silhouette copied from src/assets/icons/zaylope-golden-coupon-v2.svg (viewBox 0 0 80 52).
export const COUPON_TICKET_CLIP_PATH = 'M3 3H77V15A7 7 0 0 0 77 29V45H3V29A7 7 0 0 0 3 15Z';

export function computeCoinTransitionStep(from, to, rawProgress) {
  if (!Number.isSafeInteger(from) || !Number.isSafeInteger(to)) return to;
  const clamped = Math.max(0, Math.min(1, Number.isFinite(rawProgress) ? rawProgress : 1));
  if (clamped >= 1 || from === to) return to;
  const eased = 1 - Math.pow(1 - clamped, 3);
  return Math.round(from + (to - from) * eased);
}

export function shouldStartBalanceTransition({ from, to, reducedMotion = false }) {
  return !reducedMotion && Number.isSafeInteger(from) && Number.isSafeInteger(to) && from !== to;
}
