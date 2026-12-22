import { useEffect, useId, useState } from 'react';
import { Check } from 'lucide-react';
import goldenCoins from '../../assets/icons/zaylope-golden-coins.svg';
import goldenCoinsMarkup from '../../assets/icons/zaylope-golden-coins.svg?raw';
import goldenCoupon from '../../assets/icons/zaylope-golden-coupon-v2.svg';
import { prefersReducedMotion } from './couponCelebrationMotion';
import {
  COUPON_TICKET_CLIP_PATH,
  computeCoinTransitionStep,
  EARNINGS_LOADING_TIMINGS,
  shouldStartBalanceTransition,
} from './earningsLoadingMotion';

export function CouponLoadingText({ children }) {
  return <span className="ep-coupon-loading-text" role="status" aria-live="polite" aria-atomic="true" aria-label={`${children}...`}>
    <span aria-hidden="true">{children}<span className="ep-coupon-loading-ellipsis"><i>.</i><i>.</i><i>.</i></span></span>
  </span>;
}

export function useDelayedActive(active, delayMs = EARNINGS_LOADING_TIMINGS.activationDelayMs) {
  const [elapsed, setElapsed] = useState(false);

  useEffect(() => {
    if (!active) {
      const reset = window.setTimeout(() => setElapsed(false), 0);
      return () => window.clearTimeout(reset);
    }
    const timer = window.setTimeout(() => setElapsed(true), delayMs);
    return () => window.clearTimeout(timer);
  }, [active, delayMs]);

  return Boolean(active && elapsed);
}

// Single golden Z coin geometry extracted directly from src/assets/icons/zaylope-golden-coins.svg.
function GoldenZCoin({ gradientId }) {
  return (
    <svg viewBox="0 0 76 76" width="22" height="22" fill="none" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={gradientId} x1="8" y1="8" x2="68" y2="68" gradientUnits="userSpaceOnUse">
          <stop stopColor="#FFF1A8" />
          <stop offset="0.45" stopColor="#F5CB55" />
          <stop offset="1" stopColor="#D99A20" />
        </linearGradient>
      </defs>
      <circle cx="40" cy="40" r="33" fill="#B77B16" stroke="#A76F12" />
      <circle cx="36" cy="36" r="33" fill={`url(#${gradientId})`} stroke="#C68B20" strokeWidth="1.5" />
      <circle cx="36" cy="36" r="27" stroke="#FFF0A2" strokeWidth="2" />
      <circle cx="36" cy="36" r="24" stroke="#C28A21" strokeWidth="1" />
      <path
        d="M25 24h23L25 49h23"
        stroke="#FFF0A2"
        strokeWidth="6"
        strokeLinecap="round"
        strokeLinejoin="round"
        transform="translate(0 1.5)"
      />
      <path
        d="M25 24h23L25 49h23"
        stroke="#A76F12"
        strokeWidth="5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

const INCOMING_COINS = Object.freeze([
  { id: 'left', delayMs: EARNINGS_LOADING_TIMINGS.coinDelaysMs[0] },
  { id: 'right', delayMs: EARNINGS_LOADING_TIMINGS.coinDelaysMs[1] },
]);

export function CoinStackArtwork({ loading = false, paused = false }) {
  const uid = useId().replace(/:/g, '');
  if (!loading) {
    return <img className="ep-golden-coins" src={goldenCoins} width={64} height={64} alt="" aria-hidden="true" />;
  }

  // Preserve the original geometry; animate only its two stack groups and sparkles.
  const artwork = goldenCoinsMarkup
    .replace(/<g /g, '<g class="ep-coin-stack-layer" ')
    .replace('<path d="M19 14', '<path class="ep-coin-sparkle" d="M19 14')
    .replace(/id="(face|edge|top)"/g, (_, id) => `id="ep-stack-${uid}-${id}"`)
    .replace(/url\(#(face|edge|top)\)/g, (_, id) => `url(#ep-stack-${uid}-${id})`);

  return (
    <span
      className="ep-coin-visual is-collecting"
      data-loading="true"
      data-motion-paused={paused ? 'true' : 'false'}
      aria-hidden="true"
    >
      <span className="ep-coin-stack-base" dangerouslySetInnerHTML={{ __html: artwork }} />
      {INCOMING_COINS.map(({ id, delayMs }) => (
        <span
          key={id}
          className={`ep-incoming-coin ep-incoming-coin--${id}`}
          style={{ animationDelay: `${delayMs}ms` }}
        >
          <GoldenZCoin gradientId={`ep-coin-face-${uid}-${id}`} />
        </span>
      ))}
    </span>
  );
}

export function CouponTicketArtwork({ scanning = false, revealing = false, paused = false }) {
  const uid = useId().replace(/:/g, '');
  const clipId = `ep-coupon-clip-${uid}`;
  const gradId = `ep-coupon-scan-${uid}`;

  if (!scanning && !revealing) {
    return <img className="ep-golden-coupon" src={goldenCoupon} width={80} height={52} alt="" />;
  }

  return (
    <span
      className={`ep-coupon-visual${scanning ? ' is-scanning' : ''}${revealing ? ' is-revealing' : ''}`}
      data-scanning={scanning ? 'true' : 'false'}
      data-revealing={revealing ? 'true' : 'false'}
      data-motion-paused={paused ? 'true' : 'false'}
    >
      <img className="ep-golden-coupon" src={goldenCoupon} width={80} height={52} alt="" />
      {scanning && (
        <svg className="ep-coupon-scan-overlay" viewBox="0 0 80 52" aria-hidden="true" focusable="false">
          <defs>
            <clipPath id={clipId}>
              <path d={COUPON_TICKET_CLIP_PATH} />
            </clipPath>
            <linearGradient id={gradId} x1="0" y1="0" x2="1" y2="0.2">
              <stop offset="0%" stopColor="#FFF7C8" stopOpacity="0" />
              <stop offset="40%" stopColor="#FFF7C8" stopOpacity="0.58" />
              <stop offset="60%" stopColor="#FFE07A" stopOpacity="0.32" />
              <stop offset="100%" stopColor="#FFF7C8" stopOpacity="0" />
            </linearGradient>
          </defs>
          <g clipPath={`url(#${clipId})`}>
            <rect className="ep-coupon-scan-beam" x="-34" y="0" width="34" height="52" fill={`url(#${gradId})`} />
            <path d="M11 8H69" className="ep-coupon-specular" stroke="#FFFFFF" strokeWidth="1.6" strokeLinecap="round" />
          </g>
        </svg>
      )}
      {revealing && (
        <>
          <span className="ep-coupon-success-ripple" aria-hidden="true" />
          <span className="ep-coupon-success-badge" aria-hidden="true">
            <Check size={10} strokeWidth={3} />
          </span>
        </>
      )}
    </span>
  );
}

export function AnimatedCoinCount({ value, transition, formatter, onComplete }) {
  const active = Boolean(transition && shouldStartBalanceTransition({
    from: transition.from,
    to: value,
    reducedMotion: prefersReducedMotion(),
  }));
  const [displayValue, setDisplayValue] = useState(value);

  useEffect(() => {
    if (!active) return undefined;
    const from = transition.from;
    const to = value;
    const duration = EARNINGS_LOADING_TIMINGS.balanceTransitionMs;
    const start = performance.now();
    let frame = 0;

    const tick = (now) => {
      const progress = Math.min(1, (now - start) / duration);
      const next = computeCoinTransitionStep(from, to, progress);
      setDisplayValue(next);
      if (progress >= 1) {
        onComplete?.();
        return;
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [active, onComplete, transition, value]);

  if (!active) {
    return formatter(value);
  }

  return (
    <>
      <span className="ep-sr">{formatter(value)}</span>
      <span className="ep-coin-num" aria-hidden="true">{formatter(displayValue)}</span>
    </>
  );
}
