import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import {
  COUPON_TICKET_CLIP_PATH,
  computeCoinTransitionStep,
  EARNINGS_LOADING_TIMINGS,
  shouldStartBalanceTransition,
} from '../src/Pages/MyEarnings/earningsLoadingMotion.js';

const artworkSrc = await readFile(new URL('../src/Pages/MyEarnings/EarningsRewardArtwork.jsx', import.meta.url), 'utf8');
const earningsSrc = await readFile(new URL('../src/Pages/MyEarnings/MyEarnings.jsx', import.meta.url), 'utf8');
const copySrc = await readFile(new URL('../src/Pages/MyEarnings/CouponCopy.jsx', import.meta.url), 'utf8');
const cssSrc = await readFile(new URL('../src/Pages/MyEarnings/MyEarnings.css', import.meta.url), 'utf8');
const couponSvg = await readFile(new URL('../src/assets/icons/zaylope-golden-coupon-v2.svg', import.meta.url), 'utf8');

test('earnings loading timings match spec and clip path matches the real coupon SVG', () => {
  assert.equal(EARNINGS_LOADING_TIMINGS.activationDelayMs, 150);
  assert.equal(EARNINGS_LOADING_TIMINGS.coinCycleMs, 1600);
  assert.deepEqual(EARNINGS_LOADING_TIMINGS.coinDelaysMs, [0, 800]);
  assert.equal(EARNINGS_LOADING_TIMINGS.stackBounceMs, 150);
  assert.equal(EARNINGS_LOADING_TIMINGS.stackSparkleMs, 200);
  assert.equal(EARNINGS_LOADING_TIMINGS.stackRippleMs, 300);
  assert.equal(EARNINGS_LOADING_TIMINGS.couponScanMs, 1800);
  assert.ok(EARNINGS_LOADING_TIMINGS.valueFadeMs >= 150 && EARNINGS_LOADING_TIMINGS.valueFadeMs <= 200);
  assert.ok(EARNINGS_LOADING_TIMINGS.balanceTransitionMs >= 300 && EARNINGS_LOADING_TIMINGS.balanceTransitionMs <= 400);
  assert.ok(couponSvg.includes(`d="${COUPON_TICKET_CLIP_PATH}"`), 'Clip path must match zaylope-golden-coupon-v2.svg');
});

test('balance transition helpers stay exact, safe, and reduced-motion aware', () => {
  assert.equal(shouldStartBalanceTransition({ from: 250, to: 150, reducedMotion: false }), true);
  assert.equal(shouldStartBalanceTransition({ from: 250, to: 250, reducedMotion: false }), false);
  assert.equal(shouldStartBalanceTransition({ from: 250, to: 150, reducedMotion: true }), false);
  assert.equal(shouldStartBalanceTransition({ from: null, to: 150, reducedMotion: false }), false);
  assert.equal(shouldStartBalanceTransition({ from: 250, to: undefined, reducedMotion: false }), false);

  assert.equal(computeCoinTransitionStep(250, 150, 0), 250);
  assert.equal(computeCoinTransitionStep(250, 150, 1), 150);
  assert.equal(computeCoinTransitionStep(250, 150, 1.5), 150);
  const mid = computeCoinTransitionStep(250, 150, 0.5);
  assert.ok(Number.isSafeInteger(mid) && mid < 250 && mid > 150);
  assert.equal(computeCoinTransitionStep(0, 0, 0.5), 0);
});

test('pending text announces a stable message and request-bound artwork settles cleanly', async () => {
  const React = (await import('react')).default;
  const { renderToStaticMarkup } = await import('react-dom/server');
  const { createServer } = await import('vite');
  const server = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', logLevel: 'error' });
  try {
    const { CouponLoadingText, CoinStackArtwork, CouponTicketArtwork } = await server.ssrLoadModule('/src/Pages/MyEarnings/EarningsRewardArtwork.jsx');
    for (const label of ['Loading coins', 'Loading coupon', 'Generating coupon']) {
      const markup = renderToStaticMarkup(React.createElement(CouponLoadingText, null, label));
      assert.ok(markup.includes(`aria-label="${label}..."`));
      assert.match(markup, /role="status" aria-live="polite" aria-atomic="true"/);
      assert.match(markup, /aria-hidden="true"/);
      assert.equal((markup.match(/<i>\.<\/i>/g) || []).length, 3);
    }
    const collecting = renderToStaticMarkup(React.createElement(CoinStackArtwork, { loading: true }));
    assert.equal((collecting.match(/ep-incoming-coin ep-incoming-coin--/g) || []).length, 2);
    assert.equal((collecting.match(/<g class="ep-coin-stack-layer"/g) || []).length, 2);
    assert.match(collecting, /animation-delay:800ms/);
    assert.match(collecting, /<path class="ep-coin-sparkle" d="M19 14/);
    assert.match(collecting, /<circle cx="71" cy="40" r="33"/);
    assert.doesNotMatch(renderToStaticMarkup(React.createElement(CoinStackArtwork)), /is-collecting|ep-incoming-coin/);
    assert.match(renderToStaticMarkup(React.createElement(CouponTicketArtwork, { scanning: true })), /clip-path="url\(#ep-coupon-clip-/);
    assert.doesNotMatch(renderToStaticMarkup(React.createElement(CouponTicketArtwork)), /is-scanning|ep-coupon-scan-overlay/);
  } finally { await server.close(); }
});

test('reward artwork reuses approved SVGs with accessible hiding, pausing, shimmer, and reduced motion', () => {
  assert.match(artworkSrc, /zaylope-golden-coins\.svg/);
  assert.match(artworkSrc, /zaylope-golden-coupon-v2\.svg/);
  assert.match(artworkSrc, /aria-hidden="true"/);
  assert.match(artworkSrc, /data-motion-paused=/);
  assert.match(artworkSrc, /useDelayedActive/);
  assert.match(artworkSrc, /cancelAnimationFrame/);
  assert.match(artworkSrc, /ep-sr/);

  assert.match(earningsSrc, /CoinStackArtwork/);
  assert.match(earningsSrc, /CouponTicketArtwork/);
  assert.match(earningsSrc, /AnimatedCoinCount/);
  assert.match(earningsSrc, /postGenBalanceRef/);
  assert.match(earningsSrc, /IntersectionObserver/);
  assert.match(earningsSrc, /visibilitychange/);
  assert.match(earningsSrc, /CouponLoadingText>Generating coupon/);
  assert.match(earningsSrc, /CouponLoadingText>Loading coins/);
  assert.match(earningsSrc, /CouponLoadingText>Loading coupon/);
  assert.doesNotMatch(earningsSrc, /generation\?\.eligible === true/);
  assert.match(earningsSrc, /disabled aria-label="Copy coupon code"/);
  assert.match(copySrc, /Copied!/);

  assert.match(cssSrc, /ep-coin-arrive-left/);
  assert.match(cssSrc, /ep-coin-arrive-right/);
  assert.doesNotMatch(cssSrc, /ep-coin-arrive-center/);
  assert.match(cssSrc, /ep-coin-stack-layer \{ animation: ep-coin-stack-bounce 1600ms/);
  assert.match(cssSrc, /\.ep-coin-stack-base, \.ep-coin-stack-base > svg \{ display: block; width: 64px; height: 64px; \}/);
  assert.match(cssSrc, /1800ms/);
  assert.match(cssSrc, /animation-play-state:\s*paused/);
  assert.match(cssSrc, /ep-skeleton-shimmer/);
  assert.match(cssSrc, /ep-coupon-scan-overlay[\s\S]*display:\s*none\s*!important/);
});
