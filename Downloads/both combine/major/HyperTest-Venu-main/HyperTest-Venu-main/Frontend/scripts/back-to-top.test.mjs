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
  assert.match(component, /back-to-top-bottom/);
  assert.match(component, /owner\.scrollTo\(\{ top: 0/);
  assert.doesNotMatch(footer, /footer-back-top/);
  assert.match(footer, /<BackToTop/);
  assert.match(styles, /width:\s*48px/);
  assert.match(styles, /prefers-reduced-motion/);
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
