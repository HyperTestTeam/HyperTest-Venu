import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  INTERACTIVE_LETTER_COLORS,
  nextInteractiveLetterColor,
} from '../src/Components/InteractiveBrandText/interactiveBrandPalette.js';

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

test('interactive brand text preserves the exact copy and exposes accessible letter spans', async () => {
  const source = await readFile(componentPath, 'utf8');
  assert.match(source, /eyebrow = "THE ZAYLOPE WAY"/);
  assert.match(source, /heading = "Discover\. Share\. Earn\."/);
  assert.match(source, /description = "Share what you love\. Earn rewards on eligible purchases\."/);
  assert.match(source, /aria-label=\{heading\}/);
  assert.match(source, /aria-hidden="true"/);
  assert.match(source, /Intl\.Segmenter/);
  assert.match(source, /onPointerEnter/);
  assert.match(source, /onPointerLeave/);
});

test('each pointer entry chooses a different accessible accent for that letter', async () => {
  const source = await readFile(componentPath, 'utf8');
  assert.deepEqual(INTERACTIVE_LETTER_COLORS, [
    '#006644',
    '#006D77',
    '#1D4ED8',
    '#805500',
  ]);
  assert.equal(new Set(INTERACTIVE_LETTER_COLORS).size, 4);

  for (const previousColor of INTERACTIVE_LETTER_COLORS) {
    const color = nextInteractiveLetterColor(previousColor, () => 0);
    assert.ok(INTERACTIVE_LETTER_COLORS.includes(color));
    assert.notEqual(color, previousColor);
  }
  assert.equal(nextInteractiveLetterColor(undefined, () => 0), INTERACTIVE_LETTER_COLORS[0]);
  assert.ok(INTERACTIVE_LETTER_COLORS.every(
    (color) => contrastRatio(color, sectionBackground) >= 4.5
  ));
  assert.match(source, /previousColorsRef = useRef\(new Map\(\)\)/);
  assert.match(source, /previousColorsRef\.current\.set\(letter, color\)/);
  assert.match(source, /letter\.classList\.add\("is-hovered"\)/);
  assert.match(source, /classList\.remove\("is-hovered"\)/);
  assert.match(source, /event\.pointerType !== "mouse"/);
});

test('interactive brand typography uses natural spacing and the responsive display scale', async () => {
  const css = await readFile(cssPath, 'utf8');
  assert.match(css, /font-size: clamp\(36px, 7vw, 104px\)/);
  assert.match(css, /font-weight: 600/);
  assert.match(css, /letter-spacing: -0\.02em/);
  assert.match(css, /line-height: 1\.08/);
  assert.match(css, /margin: 0 0 22px/);
  assert.match(css, /margin: 22px auto 0/);
  assert.match(css, /\.interactive-brand-word\s*\{\s*white-space: nowrap;/);
  assert.doesNotMatch(css, /\.interactive-brand-word\s*\{[^}]*gap:/);
  assert.doesNotMatch(css, /\.interactive-brand-char\s*\{[^}]*margin:|\.interactive-brand-char\s*\{[^}]*padding:/);
  assert.doesNotMatch(css, /(?:^|[\s;])(?:min-height|height|overflow)\s*:/);
  assert.match(css, /prefers-reduced-motion: reduce/);
});

test('interactive brand section remains after the partner section', async () => {
  const homeSource = await readFile(homePath, 'utf8');
  assert.match(homeSource, /<OurPartners \/>[\s\S]*<InteractiveBrandText \/>[\s\S]*<FinalMembershipCTA \/>/);
});
