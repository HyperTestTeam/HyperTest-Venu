import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { pathToFileURL } from 'node:url';
import { runInNewContext } from 'node:vm';
import { createServer } from 'vite';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';

test('summary loading keeps the wallet, disabled withdrawal and KPIs visible; refresh retains confirmed financial data', async () => {
 const server = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', logLevel: 'error' });
 const previous = { localStorage: globalThis.localStorage, sessionStorage: globalThis.sessionStorage, online: Object.getOwnPropertyDescriptor(navigator, 'onLine') };
 const memory = () => { const values = new Map();return { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value), removeItem: key => values.delete(key) }; };
 globalThis.localStorage = memory();globalThis.sessionStorage = memory();Object.defineProperty(navigator, 'onLine', { configurable: true, value: true });
 try {
  const { saveAuthSession } = await server.ssrLoadModule('/src/Services/authSession.js');
  const { default: Earnings } = await server.ssrLoadModule('/src/Pages/MyEarnings/MyEarnings.jsx');
  const { earningsSessionStore: store } = await server.ssrLoadModule('/src/Pages/Dashboard/services/earningsSessionStore.js');
  const { default: API } = await server.ssrLoadModule('/src/Services/api.js');
  const credentials = { token: 'controlled-summary', email: 'summary@example.test' };saveAuthSession(credentials);
  const render = () => renderToStaticMarkup(React.createElement(MemoryRouter, { initialEntries: ['/dashboard/earnings'] }, React.createElement(Earnings)));
  const initial = render();assert.match(initial, /aria-label="Loading balance\.\.\."/);assert.equal((initial.match(/data-metric=/g) || []).length, 4);
  assert.match(initial, /ep-withdraw-button[^>]+disabled/);assert.doesNotMatch(initial, /₹0\.00|No withdrawable balance yet|Loading your earnings|Checking your balance/);
  assert.match(initial, /class="ep-label">Available balance<\/div>/);
  const raw = { total_earnings: '1234.50', available_balance: '200.00', pending_withdrawal: '20.00', withdrawn_balance: '180.00' };
  store.updateEarningsCache(credentials, raw);const loaded = render();assert.match(loaded, /₹200\.00/);assert.match(loaded, /Data unavailable/);assert.doesNotMatch(loaded, /ep-balance-pending|ep-metric is-loading/);
  for (const pending_commission of [undefined, null, '', 'invalid', 0, '0.00']) {
    store.updateEarningsCache(credentials, { ...raw, pending_commission });
    const metric = render().match(/data-metric="pending_commission"[\s\S]*?<\/dd>/)[0];
    if (pending_commission === 0 || pending_commission === '0.00') { assert.match(metric, /₹0\.00/);assert.doesNotMatch(metric, /Data unavailable/); }
    else { assert.match(metric, /Data unavailable/);assert.doesNotMatch(metric, /₹0\.00/); }
  }
  store.updateEarningsCache(credentials, raw);
  let release, calls = 0;API.defaults.adapter = config => { calls++;return new Promise(resolve => { release = data => resolve({ config, status: 200, data }); }); };
  const refresh = store.loadEarnings({ ...credentials, force: true });await new Promise(done => setImmediate(done));
  const during = render();assert.match(during, /₹200\.00/);assert.match(during, /ep-spinning/);assert.match(during, /ep-withdraw-button[^>]+disabled/);assert.doesNotMatch(during, /ep-balance-pending/);
  release(raw);await refresh;assert.equal(calls, 1);
  if (process.env.EARNINGS_SUMMARY_VISUAL === '1') await visuals([initial, loaded]);
 } finally { globalThis.localStorage = previous.localStorage;globalThis.sessionStorage = previous.sessionStorage;if (previous.online) Object.defineProperty(navigator, 'onLine', previous.online);else delete navigator.onLine;await server.close(); }
});

test('repeated refresh activation shares one set of requests and unlocks after settlement', async () => {
 const source = await fs.readFile(new URL('../src/Pages/MyEarnings/MyEarnings.jsx', import.meta.url), 'utf8');
 const callback = source.match(/const refresh = useCallback\((\(\) => \{[\s\S]*?\}), \[load\]\);/)[1];
 let release, calls = 0;const pending = new Promise(done => { release = done; });
 const refresh = runInNewContext(`(${callback})`, { refreshFlight: { current: null }, load: () => { calls++;return pending; } });
 const first = refresh();assert.equal(first, refresh());assert.equal(calls, 4);release();await first;await refresh();assert.equal(calls, 8);
});

async function visuals(markups) {
 const root = path.resolve(import.meta.dirname, '..'), out = path.join(root, 'artifacts/earnings-summary-loading');await fs.mkdir(out, { recursive: true });
 const css = (await Promise.all(['src/index.css', 'src/Pages/MyEarnings/MyEarnings.css', 'src/Pages/MyEarnings/earnings-summary-motion.css'].map(file => fs.readFile(path.join(root, file), 'utf8')))).join('\n');
 const { chromium } = await import(pathToFileURL(path.join(os.homedir(), '.agents/skills/gstack/node_modules/playwright/index.mjs')).href);
 const browser = await chromium.launch({ channel: 'chrome', headless: true });
 try {
  const page = await browser.newPage();await page.route('**/*', route => route.abort());const samples = [];
  for (const width of [1440, 768, 390, 320]) {
   await page.setViewportSize({ width, height: 1100 });const sizes = [];
   for (let index = 0; index < markups.length; index++) {
    await page.setContent(`<style>${css}</style><main style="padding:16px">${markups[index]}</main>`);
    const sample = await page.evaluate(() => {
     const rect = e => { const r = e.getBoundingClientRect();return { width: r.width, height: r.height }; };
     const wallet = document.querySelector('.ep-wallet-coin'), card = document.querySelector('.ep-available'), art = document.querySelector('.ep-balance-pending > svg'), text = document.querySelector('.ep-balance-pending .ep-coupon-loading-text');
     const punctuation = [...document.querySelectorAll('.ep-metric .ep-coupon-loading-ellipsis')].map(e => [...e.children].map(dot => { const r = dot.getBoundingClientRect();return { left: r.left, right: r.right }; }));
     return { width: innerWidth, overview: rect(document.querySelector('.ep-overview')), cards: [...document.querySelectorAll('.ep-available,.ep-metric')].map(rect), columns: getComputedStyle(document.querySelector('.ep-overview')).gridTemplateColumns, coinCycle: wallet ? getComputedStyle(wallet).animationDuration : null, walletIcons: card.querySelectorAll('svg').length, textGap: art ? text.getBoundingClientRect().top - art.getBoundingClientRect().bottom : null, withdrawTop: card.querySelector('button').getBoundingClientRect().top - card.getBoundingClientRect().top, punctuation, overflow: document.documentElement.scrollWidth > innerWidth };
    });
    assert.equal(sample.overflow, false);assert.equal(sample.walletIcons, 1);
    if (index === 0) { assert.equal(sample.coinCycle, '1.8s');assert.equal(sample.textGap, 8);for (const dots of sample.punctuation) for (let i = 1; i < dots.length; i++) assert.ok(Math.abs(dots[i].left - dots[i - 1].right) < .5); }
    sizes.push(sample);samples.push({ state: index ? 'confirmed' : 'loading', ...sample });
    if (width === 1440 || width === 390) await page.locator('.ep-overview').screenshot({ path: path.join(out, `${index ? 'confirmed' : 'loading'}-${width}.png`) });
   }
   for (let i = 0; i < sizes[0].cards.length; i++) assert.ok(Math.abs(sizes[0].cards[i].height - sizes[1].cards[i].height) <= 2, JSON.stringify({ width, pending: sizes[0], loaded: sizes[1] }));
   assert.ok(Math.abs(sizes[0].withdrawTop - sizes[1].withdrawTop) <= 1, JSON.stringify(sizes));
  }
  await page.setContent(`<style>${css}</style><main>${markups[0]}</main>`);await page.emulateMedia({ reducedMotion: 'reduce' });assert.equal(await page.locator('.ep-wallet-coin').first().evaluate(e => getComputedStyle(e).display), 'none');assert.equal(await page.locator('.ep-metric.is-loading svg path').first().evaluate(e => getComputedStyle(e).animationName), 'none');
  await fs.writeFile(path.join(out, 'measurements.json'), JSON.stringify(samples, null, 2));console.log('Summary visual checks passed: four widths, stable card heights, reduced motion.');
 } finally { await browser.close(); }
}
