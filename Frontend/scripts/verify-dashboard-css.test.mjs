import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateCss, assertUnconditionalStyles, requiredSelectors } from './verify-dashboard-css.mjs';
const base = requiredSelectors.map(selector => `${selector}{display:flex}`).join('');
test('accepts unconditional base styles plus valid responsive overrides', () => {
  assert.doesNotThrow(() => assertUnconditionalStyles([validateCss(`${base}@media(max-width:359px){.reward-store{display:grid}}`, 'valid.css')]));
});
test('rejects an authored media query missing its closing brace', () => {
  assert.throws(() => validateCss('@media(max-width:359px){.af-app{display:flex}', 'unclosed.css'), /Unclosed block/);
});
test('rejects the deployed failure: balanced bundle with all base styles under 359px', () => {
  const root = validateCss(`@media(max-width:359px){${base}}`, 'bad-bundle.css');
  assert.throws(() => assertUnconditionalStyles([root]), /Missing unconditional .reward-store/);
});
test('rejects missing product styles even if reward styles load', () => {
  const root = validateCss(requiredSelectors.filter(s => s !== '.zp-potential').map(s => `${s}{display:block}`).join(''), 'missing.css');
  assert.throws(() => assertUnconditionalStyles([root]), /Missing unconditional .zp-potential/);
});
test('rejects malformed media query parentheses', () => {
  assert.throws(() => validateCss('@media(max-width:359px{.af-app{display:flex}}', 'bad-media.css'), /Malformed @media query/);
});
test('checks across split CSS assets without requiring duplicate imports', () => {
  assert.doesNotThrow(() => assertUnconditionalStyles(requiredSelectors.map(s => validateCss(`${s}{display:flex}`, 'split.css'))));
});
