import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { INTERACTIVE_LETTER_COLORS, interactiveLetterColorAt } from '../src/Components/InteractiveBrandText/interactiveBrandPalette.js';

const componentPath = new URL('../src/Components/InteractiveBrandText/InteractiveBrandText.jsx', import.meta.url);
const cssPath = new URL('../src/Components/InteractiveBrandText/InteractiveBrandText.css', import.meta.url);
const homePath = new URL('../src/Pages/Home/HomeSections.jsx', import.meta.url);
const restingColor = '#142820';
const sectionBackground = '#f5f8f2';

function luminance(hex) {
  const channels = hex.match(/[a-f\d]{2}/gi).map((channel) => parseInt(channel, 16) / 255);
  const linear = channels.map((channel) =>
    channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4
  );
  return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
}

function contrastRatio(first, second) {
  const values = [luminance(first), luminance(second)].sort((a, b) => b - a);
  return (values[0] + 0.05) / (values[1] + 0.05);
}

test('interactive brand text component exposes an accessible heading and character spans', async () => {
  const source = await readFile(componentPath, 'utf8');
  assert.match(source, /aria-label=\{heading\}/);
  assert.match(source, /aria-hidden="true"/);
  assert.match(source, /Intl\.Segmenter/);
  assert.match(source, /IntersectionObserver/);
  assert.match(source, /threshold: 0\.4/);
});

test('interactive brand text uses one-shot reveal and independent pointer/touch animation', async () => {
  const source = await readFile(componentPath, 'utf8');
  assert.match(source, /animatedOnceRef/);
  assert.match(source, /onPointerEnter/);
  assert.match(source, /onPointerLeave/);
  assert.match(source, /onPointerUp/);
  assert.match(source, /onPointerCancel/);
  assert.match(source, /interactive-brand-glyph/);
  assert.match(source, /duration: 300/);
  assert.match(source, /800/);
  assert.doesNotMatch(source, /duration: 400/);
  assert.doesNotMatch(source, /}, 650\)/);
  assert.match(source, /prefers-reduced-motion/);
  assert.match(source, /observer\.disconnect/);
  assert.match(source, /timers\.forEach/);
});

test('each character receives a distinct accessible palette color used by active CSS states', async () => {
  const [componentSource, cssSource] = await Promise.all([
    readFile(componentPath, 'utf8'),
    readFile(cssPath, 'utf8'),
  ]);
  const assignedColors = Array.from({ length: 20 }, (_, index) =>
    interactiveLetterColorAt(index)
  );

  assert.deepEqual(INTERACTIVE_LETTER_COLORS, [
    '#C1121F',
    '#2563EB',
    '#007A50',
    '#B45309',
    '#7C3AED',
    '#0369A1',
    '#BE185D',
    '#527A10',
  ]);
  assert.equal(new Set(assignedColors).size, 8);
  assert.equal(interactiveLetterColorAt(8), interactiveLetterColorAt(0));
  assert.notEqual(interactiveLetterColorAt(0), restingColor);
  assert.match(componentSource, /currentIndex = wordCharacterStarts\[wordIndex\] \+ characterOffset/);
  assert.match(componentSource, /"--letter-color": interactiveLetterColorAt\(currentIndex\)/);
  assert.match(cssSource, /\.interactive-brand-char--seq,\s*\.interactive-brand-char--hover\s*\{\s*color: var\(--letter-color\);/);
  assert.match(cssSource, /\.interactive-brand-glyph\s*\{[^}]*pointer-events:\s*none;/);
  assert.match(cssSource, /\.interactive-brand-char--hover\s*\{[^}]*transition-duration:\s*80ms;/);
  assert.ok(INTERACTIVE_LETTER_COLORS.every((color) => contrastRatio(color, sectionBackground) >= 4.5));
});

test('interactive brand section is inserted after Connected Commerce', async () => {
  const [homeSource, cssSource] = await Promise.all([
    readFile(homePath, 'utf8'),
    readFile(cssPath, 'utf8'),
  ]);
  assert.match(homeSource, /<OurPartners \/>[\s\S]*<InteractiveBrandText \/>[\s\S]*<FinalMembershipCTA \/>/);
  assert.match(cssSource, /h2\.interactive-brand-heading/);
  assert.match(cssSource, /gap: 0\.045em/);
  assert.match(cssSource, /gap: 0\.035em/);
  assert.match(cssSource, /gap: 0\.025em/);
  assert.match(cssSource, /font-size: clamp\(100px, 7vw, 140px\)/);
  assert.match(cssSource, /max-width: 280px/);
  assert.match(cssSource, /prefers-reduced-motion: reduce/);
});
