import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import {
  buildCouponParticles,
  COUPON_MODAL_TIMINGS,
  COUPON_PARTICLE_COLORS,
  COUPON_PARTICLE_COUNT,
  COUPON_PARTICLE_SHAPES,
  couponModalCssVars,
  prefersReducedMotion,
} from '../src/Pages/MyEarnings/couponCelebrationMotion.js';

const burstSource = await readFile(new URL('../src/Pages/MyEarnings/CouponSuccessBurst.jsx', import.meta.url), 'utf8');
const copySource = await readFile(new URL('../src/Pages/MyEarnings/CouponCopy.jsx', import.meta.url), 'utf8');
const earningsSource = await readFile(new URL('../src/Pages/MyEarnings/MyEarnings.jsx', import.meta.url), 'utf8');
const earningsCss = await readFile(new URL('../src/Pages/MyEarnings/MyEarnings.css', import.meta.url), 'utf8');

test('coupon celebration uses centralized coordinated two-second motion configuration', () => {
  assert.deepEqual(COUPON_MODAL_TIMINGS, {
    buttonHoverMs: 150,
    buttonPressMs: 100,
    modalEntranceMs: 200,
    modalExitMs: 150,
    checkmarkMs: 400,
    celebrationMs: 2000,
    fadeOutMs: 500,
    copiedFeedbackMs: 2000,
  });

  const vars = couponModalCssVars();
  assert.equal(vars['--ep-success-modal-duration'], '200ms');
  assert.equal(vars['--ep-success-modal-exit-duration'], '150ms');
  assert.equal(vars['--ep-success-icon-duration'], '400ms');
  assert.equal(vars['--ep-success-burst-duration'], '2000ms');
});

test('particle configuration generates 24-28 multi-shape brand particles finishing at 2,000ms without overlapping coupon code', () => {
  const particles = buildCouponParticles();
  assert.ok(COUPON_PARTICLE_COUNT >= 24 && COUPON_PARTICLE_COUNT <= 28);
  assert.equal(particles.length, COUPON_PARTICLE_COUNT);

  const shapes = new Set(particles.map(item => item.shape));
  for (const expectedShape of COUPON_PARTICLE_SHAPES) {
    assert.ok(shapes.has(expectedShape), `Missing particle shape ${expectedShape}`);
  }

  const colors = new Set(particles.map(item => item.color));
  for (const expectedColor of COUPON_PARTICLE_COLORS) {
    assert.ok(colors.has(expectedColor), `Missing brand particle color ${expectedColor}`);
  }

  for (const p of particles) {
    assert.ok(p.size >= 3 && p.size <= 7, `Particle size ${p.size}px outside 3-7px spec`);
    assert.equal(p.delay + p.duration, 2000, 'Every particle completes within 2,000ms celebration');
    assert.ok(p.fy <= 36, `Downward spread ${p.fy}px must stay above coupon code`);
  }
});

test('prefersReducedMotion handles missing matchMedia and emulated media queries safely', () => {
  assert.equal(prefersReducedMotion(null), false);
  assert.equal(prefersReducedMotion({}), false);
  assert.equal(prefersReducedMotion({ matchMedia: query => ({ matches: query === '(prefers-reduced-motion: reduce)' }) }), true);
  assert.equal(prefersReducedMotion({ matchMedia: () => ({ matches: false }) }), false);
});

test('CouponSuccessBurst and CouponDialog guard triggers, Strict Mode cleanup, reduced motion, and copy duration', () => {
  // Stable per-generation celebrationId increments only after confirmed POST success
  assert.match(earningsSource, /couponCelebrationSeq\.current \+= 1/);
  assert.match(earningsSource, /setCouponResult\(\{ coupon: data\.coupon, celebrationId: couponCelebrationSeq\.current \}\)/);
  assert.match(earningsSource, /<CouponSuccessBurst key=\{celebrationId\} closing=\{closing\} \/>/);

  // Timer cleanup in CouponSuccessBurst & exit cleanup in CouponDialog preserve React Strict Mode
  assert.match(burstSource, /return \(\) => clearTimeout\(cleanupTimer\)/);
  assert.match(burstSource, /aria-hidden="true"/);
  assert.match(burstSource, /prefersReducedMotion/);

  // Clipboard feedback uses centralized 2000ms token without mutating coupon history reads
  assert.match(copySource, /COUPON_MODAL_TIMINGS\.copiedFeedbackMs/);

  // Reduced-motion disables modal entrance/exit, checkmark draw, and particle burst
  assert.match(earningsCss, /@media \(prefers-reduced-motion: reduce\)/);
  assert.match(earningsCss, /\.ep-coupon-success-dialog \.ep-success-burst \{ display: none; \}/);
  assert.match(earningsCss, /--ep-success-burst-duration:\s*2000ms/);
});
