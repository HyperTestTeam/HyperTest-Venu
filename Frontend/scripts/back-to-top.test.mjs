import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const component = await readFile(new URL('../src/Components/BackToTop.jsx', import.meta.url), 'utf8');
const footer = await readFile(new URL('../src/Components/Footer/Footer.jsx', import.meta.url), 'utf8');
const styles = await readFile(new URL('../src/Components/BackToTop.css', import.meta.url), 'utf8');

test('BackToTop owns the actual scroll container and replaces the footer-only implementation', () => {
  assert.match(component, /scrollContainerRef/);
  assert.match(component, /footerRef/);
  assert.match(component, /ResizeObserver/);
  assert.match(component, /button\.style\.bottom/);
  assert.match(component, /owner\.scrollTo\(\{ top: 0/);
  assert.doesNotMatch(footer, /footer-back-top/);
  assert.match(footer, /<BackToTop/);
  assert.match(styles, /width:\s*48px/);
  assert.match(styles, /prefers-reduced-motion/);
});

test('document progress handles each quarter, dynamic height, overscroll and short pages', async () => {
  const { documentScrollProgress } = await import('../src/Components/floatingControlPosition.js');
  for (const fraction of [0, .25, .5, .75, 1]) {
    assert.equal(documentScrollProgress(2400 * fraction, 3200, 800), fraction);
  }
  assert.equal(documentScrollProgress(1200, 5600, 800), .25);
  assert.equal(documentScrollProgress(-20, 3200, 800), 0);
  assert.equal(documentScrollProgress(4000, 3200, 800), 1);
  assert.equal(documentScrollProgress(0, 800, 800), 0);
  assert.equal(documentScrollProgress(0, 400, 800), 0);
});

test('mobile positions honor safe-area edges and clear footer controls', async () => {
  const { findFloatingPosition } = await import('../src/Components/floatingControlPosition.js');
  assert.deepEqual(findFloatingPosition(390, 844, 44, 44, 16, [], 16), { bottom: 16, right: 16 });
  assert.deepEqual(findFloatingPosition(390, 844, 44, 44, 50, [], 24), { bottom: 50, right: 24 });
  const footer = { left: 0, right: 390, top: 700, bottom: 844, width: 390, height: 144 };
  const position = findFloatingPosition(390, 844, 44, 44, 16, [footer], 16);
  assert.ok(844 - position.bottom <= footer.top - 12);
});

test('floating control clears activity actions, navigation and stacked obstacles', async () => {
  const { findFloatingPosition } = await import('../src/Components/floatingControlPosition.js');
  assert.deepEqual(findFloatingPosition(1440, 900, 48, 48, 24), { bottom: 24, right: 24 });
  const controls = [{ left: 1300, right: 1430, top: 800, bottom: 880, width: 130, height: 80 }, { left: 1300, right: 1430, top: 700, bottom: 790, width: 130, height: 90 }];
  const position = findFloatingPosition(1440, 900, 48, 48, 24, controls);
  assert.ok(900 - position.bottom < 700);
  const mobile = findFloatingPosition(320, 700, 48, 48, 80, [{ left: 0, right: 320, top: 630, bottom: 700, width: 320, height: 70 }]);
  assert.ok(mobile.bottom >= 80);
});

test('BackToTop clears product card actions, error notes, pagination and sticky header on dashboard pages', async () => {
  assert.match(component, /\.zp-card-actions-wrap/);
  assert.match(component, /\.zp-earnings-box/);
  assert.match(component, /\.zp-copy-error-note/);
  assert.match(component, /\.zp-link-reason/);
  assert.match(component, /\.zp-copy-manual-dialog\[open\]/);
  assert.match(component, /\.af-header/);
  assert.match(component, /MutationObserver/);
  const { findFloatingPosition } = await import('../src/Components/floatingControlPosition.js');
  // Mobile 390x844 with sticky header, bottom nav, and product card action block + error text.
  const position = findFloatingPosition(390, 844, 48, 48, 80, [
    { left: 0, right: 390, top: 0, bottom: 108, width: 390, height: 108 },
    { left: 16, right: 374, top: 620, bottom: 760, width: 358, height: 140 },
    { left: 0, right: 390, top: 780, bottom: 844, width: 390, height: 64 },
  ]);
  const top = 844 - position.bottom - 48;
  assert.ok(top + 48 <= 620 - 12 || top >= 760 + 12, `expected button clear of card actions (top=${top})`);
  assert.ok(top >= 108 + 12, `expected button below sticky header (top=${top})`);
});

test('BackToTop stays anchored bottom-right and never switches to the left side', async () => {
  const { findFloatingPosition } = await import('../src/Components/floatingControlPosition.js');
  // Even when the entire right edge is blocked vertically, right stays locked to edge.
  const fullHeightBlocker = { left: 1000, right: 1440, top: 0, bottom: 900, width: 440, height: 900 };
  assert.deepEqual(findFloatingPosition(1440, 900, 48, 48, 24, [fullHeightBlocker], 24), { bottom: 24, right: 24 });
  const stackedRightWall = [
    { left: 1200, right: 1440, top: 500, bottom: 900, width: 240, height: 400 },
    { left: 1200, right: 1440, top: 0, bottom: 520, width: 240, height: 520 },
  ];
  assert.deepEqual(findFloatingPosition(1440, 900, 48, 48, 24, stackedRightWall, 24), { bottom: 24, right: 24 });
  // Obstacles outside the right-edge button column (e.g. sidebar) never trigger vertical movement.
  const sidebarObstacle = { left: 0, right: 260, top: 0, bottom: 900, width: 260, height: 900 };
  assert.deepEqual(findFloatingPosition(1440, 900, 48, 48, 24, [sidebarObstacle], 24), { bottom: 24, right: 24 });
  // Horizontal position is owned purely by CSS safe-area rules, never mutated to left.
  assert.doesNotMatch(component, /button\.style\.right/);
  assert.doesNotMatch(component, /button\.dataset\.side/);
  assert.match(component, /createPortal\(button,\s*document\.body\)/);
  assert.match(styles, /right:\s*calc\(24px\s*\+\s*env\(safe-area-inset-right,\s*0px\)\)/);
  assert.match(styles, /bottom:\s*calc\(24px\s*\+\s*env\(safe-area-inset-bottom,\s*0px\)\)/);
  assert.match(styles, /right:\s*calc\(16px\s*\+\s*env\(safe-area-inset-right,\s*0px\)\)/);
  assert.match(styles, /bottom:\s*calc\(16px\s*\+\s*env\(safe-area-inset-bottom,\s*0px\)\)/);
  assert.doesNotMatch(styles, /data-side="left"/);
});
