import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';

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
  assert.match(component, /Discover\. Share\. Earn\. Grow\./);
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
