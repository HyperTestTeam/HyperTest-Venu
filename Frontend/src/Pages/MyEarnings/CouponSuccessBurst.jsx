import { useEffect, useMemo, useState } from 'react';
import {
  buildCouponParticles,
  COUPON_MODAL_TIMINGS,
  COUPON_PARTICLE_COLORS,
  COUPON_PARTICLE_COUNT,
  prefersReducedMotion,
} from './couponCelebrationMotion';

function particleStyle(particle) {
  return {
    '--particle-bx': `${particle.bx}px`,
    '--particle-by': `${particle.by}px`,
    '--particle-mx': `${particle.mx}px`,
    '--particle-my': `${particle.my}px`,
    '--particle-x': `${particle.fx}px`,
    '--particle-y': `${particle.fy}px`,
    '--particle-color': particle.color,
    '--particle-rotation': `${particle.rotation}deg`,
    '--particle-delay': `${particle.delay}ms`,
    '--particle-size': `${particle.size}px`,
    '--particle-duration': `${particle.duration}ms`,
  };
}

export default function CouponSuccessBurst({
  count = COUPON_PARTICLE_COUNT,
  durationMs = COUPON_MODAL_TIMINGS.celebrationMs,
  colors = COUPON_PARTICLE_COLORS,
  closing = false,
}) {
  const [reducedMotion] = useState(() => prefersReducedMotion());
  const [active, setActive] = useState(() => !reducedMotion);

  const particles = useMemo(
    () => buildCouponParticles({ count, durationMs, colors }),
    [count, durationMs, colors],
  );

  useEffect(() => {
    if (reducedMotion || closing || !active) return undefined;
    const totalMs = particles.reduce(
      (maxMs, item) => Math.max(maxMs, item.delay + item.duration),
      durationMs,
    );
    const cleanupTimer = setTimeout(() => setActive(false), totalMs + 30);
    return () => clearTimeout(cleanupTimer);
  }, [active, closing, durationMs, particles, reducedMotion]);

  const shouldRender = active && !closing && !reducedMotion;

  return (
    <span className="ep-success-burst" aria-hidden="true">
      {shouldRender && particles.map(particle => {
        if (particle.shape === 'sparkle') {
          return (
            <svg
              key={particle.id}
              className="ep-success-particle ep-success-particle-sparkle"
              style={particleStyle(particle)}
              viewBox="0 0 12 12"
              width={particle.size + 2}
              height={particle.size + 2}
              fill="none"
              aria-hidden="true"
            >
              <path
                d="M6 0L7.35 4.65L12 6L7.35 7.35L6 12L4.65 7.35L0 6L4.65 4.65L6 0Z"
                fill="currentColor"
              />
            </svg>
          );
        }
        return (
          <span
            key={particle.id}
            className={`ep-success-particle ep-success-particle-${particle.shape}`}
            style={particleStyle(particle)}
          />
        );
      })}
    </span>
  );
}
