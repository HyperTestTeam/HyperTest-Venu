import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {
  buildEcosystemPath,
  chooseEcosystemCardPlacement,
  guidePairVisible,
  LAYOUT_TRANSITION_FALLBACK_MS,
  LAYOUT_TRANSITION_MS,
  TOUR_DURATION_MS,
  TOUR_TIMINGS,
} from '../src/Pages/Dashboard/dashboard-home/ecosystemLayout.js';

test('all 8 ecosystem SVG assets exist and contain safe markup', async () => {
  const expected = [
    'ecosystem-store.svg',
    'ecosystem-deals.svg',
    'ecosystem-share.svg',
    'ecosystem-earnings.svg',
    'ecosystem-activity.svg',
    'ecosystem-learning.svg',
    'ecosystem-background.svg',
    'ecosystem-connections.svg',
  ];
  const files = await fs.readdir(new URL('../src/assets/ecosystem/', import.meta.url));
  for (const name of expected) {
    assert.ok(files.includes(name), `Missing ecosystem SVG: ${name}`);
    const svg = await fs.readFile(new URL(`../src/assets/ecosystem/${name}`, import.meta.url), 'utf8');
    assert.match(svg, /<svg[^>]+viewBox=/);
    assert.doesNotMatch(svg, /<script|foreignObject|\bon\w+=|<image/i);
  }
});

test('ZayloPeEcosystem links to verified routes, uses decorative empty alt, and follows Today’s top deals', async () => {
  const component = await fs.readFile(new URL('../src/Pages/Dashboard/dashboard-home/ZayloPeEcosystem.jsx', import.meta.url), 'utf8');
  for (const route of ["route: 'store'", "route: 'flash-deals'", "route: 'earnings'", "route: 'activity'", "route: 'learning'"]) {
    assert.ok(component.includes(route), `Missing verified route: ${route}`);
  }
  assert.match(component, /<SectionHeader title="Explore ZayloPe" \/>/);
  assert.doesNotMatch(component, /The ZayloPe Ecosystem/);
  assert.match(component, /Discover products\. Share links\. Earn commission\./);
  assert.match(component, /BrandLogo linked=\{false\}/);
  assert.match(component, /alt=""/);
  assert.match(component, /aria-hidden="true"/);

  const home = await fs.readFile(new URL('../src/Pages/Dashboard/dashboard-home/DashboardHomePage.jsx', import.meta.url), 'utf8');
  const topDealsIdx = home.indexOf('Today’s top deals');
  const ecoIdx = home.indexOf('<ZayloPeEcosystem />');
  assert.ok(topDealsIdx !== -1 && ecoIdx > topDealsIdx, 'ZayloPeEcosystem must appear after Today’s top deals');

  const css = await fs.readFile(new URL('../src/Pages/Dashboard/dashboard-home/ZayloPeEcosystem.css', import.meta.url), 'utf8');
  assert.match(css, /prefers-reduced-motion:\s*reduce/);
});

test('ZayloPeEcosystem includes guided exploration controls and lifecycle-safe animation hooks', async () => {
  const component = await fs.readFile(new URL('../src/Pages/Dashboard/dashboard-home/ZayloPeEcosystem.jsx', import.meta.url), 'utf8');
  assert.match(component, /getTotalLength/);
  assert.match(component, /requestAnimationFrame/);
  assert.match(component, /visibilitychange/);
  assert.match(component, /IntersectionObserver/);
  assert.match(component, /You're ready to explore!/);
  assert.match(component, /Replay exploration/);
  assert.match(component, /Discover products to promote and share with your audience/);
  assert.match(component, /Start ZayloPe guided exploration/);
  assert.match(component, /Stop ZayloPe guided exploration/);
});

test('ZayloPeEcosystem includes account-scoped first-time spotlight and temporary feature locking', async () => {
  const component = await fs.readFile(new URL('../src/Pages/Dashboard/dashboard-home/ZayloPeEcosystem.jsx', import.meta.url), 'utf8');
  assert.match(component, /ecosystem-guide:v1/);
  assert.match(component, /zp-ecosystem-spotlight-mask/);
  assert.match(component, /Start exploring/);
  assert.match(component, /Discover how ZayloPe works/);
  assert.match(component, /Quick tour · 6 features/);
  assert.match(component, /Skip guide/);
  assert.match(component, /zp-ecosystem-attention-ripple-two/);
  assert.match(component, /dismissSpotlight/);
  assert.match(component, /tabIndex=\{spotlightVisible \? -1 : undefined\}/);
  assert.match(component, /aria-disabled=\{spotlightVisible \? 'true' : undefined\}/);

  const css = await fs.readFile(new URL('../src/Pages/Dashboard/dashboard-home/ZayloPeEcosystem.css', import.meta.url), 'utf8');
  assert.match(css, /inset:\s*0/);
  assert.match(css, /eco-attention-ripple/);
  assert.match(css, /prefers-reduced-motion:\s*reduce/);
  assert.match(css, /zp-ecosystem-spotlight-dismiss/);
});

test('measured card placement rejects protected content and insufficient canvas space', () => {
  const active = { left: 20, top: 30, right: 80, bottom: 90 };
  const card = { width: 240, height: 150 };
  const result = chooseEcosystemCardPlacement({ width: 800, height: 400, card, active, obstacles: [active] });
  assert.ok(result);
  assert.ok(result.left >= active.right + 12 || result.top >= active.bottom + 12);
  assert.equal(chooseEcosystemCardPlacement({ width: 300, height: 180, card, active, obstacles: [{ left: 0, right: 300, top: 0, bottom: 180 }] }), null);
  assert.equal(chooseEcosystemCardPlacement({ width: 200, height: 120, card, active, obstacles: [] }), null);
});

test('tour preserves readable dwell time and fits the requested total without per-frame React state', async () => {
  assert.equal(TOUR_TIMINGS.reading, 2700);
  assert.ok(TOUR_DURATION_MS >= 20000 && TOUR_DURATION_MS <= 24000);
  const component = await fs.readFile(new URL('../src/Pages/Dashboard/dashboard-home/ZayloPeEcosystem.jsx', import.meta.url), 'utf8');
  assert.match(component, /hubGroupRef/);
  assert.match(component, /ResizeObserver/);
  assert.match(component, /document\.fonts/);
  assert.match(component, /zp-ecosystem-bottom/);
  assert.doesNotMatch(component, /const cardWidth = 220|const cardHeight = 158|setCountdown\(percent\)/);
});

test('side candidates clamp beside the target and stay inside the actual visible viewport', () => {
  const active = { left: 180, right: 260, top: 33, bottom: 113 };
  const hub = { left: 400, right: 600, top: 185, bottom: 255 };
  const result = chooseEcosystemCardPlacement({ width: 1000, height: 440, card: { width: 236, height: 152 }, active, obstacles: [active, hub, { left: 0, right: 260, top: 125, bottom: 440 }], visible: { left: 0, right: 1000, top: 0, bottom: 440 } });
  assert.ok(result);
  assert.equal(result.side, 'right');
  assert.ok(result.top >= 12 && result.top + 152 <= hub.top - 12);
  assert.equal(chooseEcosystemCardPlacement({ width: 1000, height: 440, card: { width: 236, height: 152 }, active, obstacles: [], visible: { left: 0, right: 1000, top: 400, bottom: 440 } }), null);
});

test('automatic reading pauses for clipped pairs and floating control collisions', () => {
  const visible = { left: 0, right: 1000, top: 72, bottom: 700 };
  const feature = { left: 10, right: 90, top: 100, bottom: 180 };
  const card = { left: 110, right: 346, top: 100, bottom: 260 };
  assert.equal(guidePairVisible(card, feature, visible), true);
  assert.equal(guidePairVisible({ ...card, bottom: 710 }, feature, visible), false);
  assert.equal(guidePairVisible(card, { ...feature, top: 60 }, visible), false);
  assert.equal(guidePairVisible(card, feature, visible, [{ left: 300, right: 350, top: 210, bottom: 270 }]), false);
});

test('buildEcosystemPath connects hub and target centers accurately and layout transition stays within 200-250ms', async () => {
  assert.equal(buildEcosystemPath({ x: 500, y: 180 }, { x: 220, y: 60 }), 'M500 180 Q220 180 220 60');
  assert.equal(buildEcosystemPath({ x: 500, y: 180 }, { x: 900, y: 180 }), 'M500 180 Q900 180 900 180');
  assert.equal(buildEcosystemPath(null, { x: 10, y: 20 }), '');
  assert.ok(LAYOUT_TRANSITION_MS >= 200 && LAYOUT_TRANSITION_MS <= 250);
  assert.ok(LAYOUT_TRANSITION_FALLBACK_MS > LAYOUT_TRANSITION_MS);

  const component = await fs.readFile(new URL('../src/Pages/Dashboard/dashboard-home/ZayloPeEcosystem.jsx', import.meta.url), 'utf8');
  assert.match(component, /hasGuide = isRunning \|\| completionVisible/);
  assert.match(component, /transitionend/);
  assert.match(component, /LAYOUT_TRANSITION_FALLBACK_MS/);
  assert.match(component, /buildEcosystemPath/);
  assert.doesNotMatch(component, /forceRail|chooseEcosystemCardPlacement/);

  const css = await fs.readFile(new URL('../src/Pages/Dashboard/dashboard-home/ZayloPeEcosystem.css', import.meta.url), 'utf8');
  assert.match(css, /\.zp-ecosystem-workspace\.has-guide/);
  assert.match(css, /grid-template-columns:\s*minmax\(0,\s*1fr\)\s*0px/);
  assert.match(css, /220ms cubic-bezier/);
});
