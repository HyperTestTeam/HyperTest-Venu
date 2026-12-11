import { readFile, readdir } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { resolve, join } from 'node:path';
import { pathToFileURL } from 'node:url';

// Reuse Vite's CSS parser; no additional dependency or CSS rewriting.
const viteRequire = createRequire(import.meta.resolve('vite'));
const { parse } = viteRequire('postcss');
export const requiredSelectors = [
  '.reward-store', '.reward-banner', '.reward-track', '.reward-page',
  '.zp-trending-section', '.zp-potential', '.af-product', '.af-tutorial-track',
];

function hasBalancedParens(text) {
  let depth = 0;
  for (const ch of text) {
    if (ch === '(') depth += 1;
    else if (ch === ')') {
      depth -= 1;
      if (depth < 0) return false;
    }
  }
  return depth === 0;
}

export function validateCss(css, from) {
  const root = parse(css, { from }); // Reject an unclosed block before CSS files are concatenated.
  root.walkAtRules('media', rule => {
    const params = rule.params.trim();
    if (!params || !hasBalancedParens(params)) {
      throw new Error(`Malformed @media query "${rule.params}" in ${from}`);
    }
  });
  return root;
}
export function assertUnconditionalStyles(roots) {
  for (const selector of requiredSelectors) {
    const found = roots.some(root => root.nodes.some(rule => rule.type === 'rule' && rule.selectors.includes(selector)));
    if (!found) throw new Error(`Missing unconditional ${selector} rule. Check for an unclosed media query or a missing stylesheet import.`);
  }
}
async function cssFiles(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  return (await Promise.all(entries.map(entry => entry.isDirectory()
    ? cssFiles(join(directory, entry.name))
    : entry.name.endsWith('.css') ? [join(directory, entry.name)] : []))).flat();
}
export async function verifyDashboardCss(directory) {
  const files = await cssFiles(resolve(directory));
  if (!files.length) throw new Error(`No CSS assets found in ${directory}`);
  const roots = await Promise.all(files.map(async file => validateCss(await readFile(file, 'utf8'), file)));
  assertUnconditionalStyles(roots);
  console.log(`Dashboard CSS verified: ${files.length} files parsed; ${requiredSelectors.length} required base selectors are unconditional.`);
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  await verifyDashboardCss(process.argv[2] || 'src');
}
