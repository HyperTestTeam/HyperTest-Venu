import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { pathToFileURL } from 'node:url';
import { createServer } from 'vite';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

test('history receipts replace initial rows, retain headings and preserve confirmed records while refreshing', async () => {
 const server = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', logLevel: 'error' });
 try {
  const { TransactionHistory } = await server.ssrLoadModule('/src/Pages/MyEarnings/MyEarnings.jsx');
  const pending = { loading: true, data: null, error: '' };
  const render = (tab, resource = pending) => renderToStaticMarkup(React.createElement(TransactionHistory, { tab, setTab() {}, withdrawals: resource, wallet: resource, load() {}, online: true, preview: false }));
  const variants = [];
  for (const tab of ['withdrawals', 'coins']) {
   const markup = render(tab);variants.push(markup);
   assert.match(markup, /colSpan="4"|colspan="4"/);
   assert.match(markup, /ep-history-loading-row/);
   assert.match(markup, new RegExp(`aria-label="Loading ${tab === 'coins' ? 'coupon history' : 'withdrawals'}\\.\\.\\."`));
   assert.doesNotMatch(markup, /ep-row-skeleton/);
   assert.equal((markup.match(/class="ep-receipt-line /g) || []).length, 3);
   assert.equal(markup.includes('ep-receipt-clock-hand'), tab === 'withdrawals');
   assert.equal(markup.includes('ep-receipt-coupon'), tab === 'coins');
   assert.ok(markup.includes(tab === 'coins' ? 'Balance after' : 'Method / reference'));
   const data = tab === 'coins' ? { transactions: [{ id: 1, type: 'CREDIT', amount: 50, balance_after: 2000, description: 'Confirmed credit', created_at: '2026-12-19T10:00:00Z' }] } : { withdrawals: [{ id: 1, amount: '10.00', status: 'SUCCESS', payment_method: 'UPI', created_at: '2026-12-19T10:00:00Z' }] };
   const cached = render(tab, { loading: true, data, error: '' });
   assert.doesNotMatch(cached, /ep-history-loading-row|ep-history-receipt/);
   assert.ok(cached.includes(tab === 'coins' ? 'Confirmed credit' : '₹10.00'));
   assert.doesNotMatch(render(tab, { loading: false, data: tab === 'coins' ? { transactions: [] } : { withdrawals: [] }, error: '' }), /ep-history-receipt/);
  }
  const { default: CouponHistoryDialog } = await server.ssrLoadModule('/src/Pages/MyEarnings/CouponHistoryDialog.jsx');
  const dialog = (resource, coupons) => renderToStaticMarkup(React.createElement(CouponHistoryDialog, { resource, coupons, revision: 0, online: true, onRetry() {}, onClose() {} }));
  assert.match(dialog(pending, []), /ep-history-receipt/);
  const confirmedCoupon = { id: 1, coupon_code: 'CONFIRMED-COUPON', created_at: '2026-12-19T10:00:00Z' };
  const refreshing = dialog({ loading: true, data: { coupons: [confirmedCoupon] }, error: '' }, [confirmedCoupon]);
  assert.match(refreshing, /CONFIRMED-COUPON/);assert.doesNotMatch(refreshing, /ep-history-receipt/);
  const empty = dialog({ loading: true, data: { coupons: [] }, error: '' }, []);
  assert.match(empty, /No coupons generated yet/);assert.doesNotMatch(empty, /ep-history-receipt/);
  if (process.env.HISTORY_VISUAL === '1') await verifyVisuals(variants);
 } finally { await server.close(); }
});

async function verifyVisuals(variants) {
 const root = path.resolve(import.meta.dirname, '..'), out = path.join(root, 'artifacts/history-loading');await fs.mkdir(out, { recursive: true });
 const css = (await Promise.all(['src/index.css', 'src/Pages/MyEarnings/MyEarnings.css', 'src/Pages/MyEarnings/history-loading.css'].map(file => fs.readFile(path.join(root, file), 'utf8')))).join('\n');
 const coupon = `data:image/svg+xml;base64,${(await fs.readFile(path.join(root, 'src/assets/icons/zaylope-golden-coupon-v2.svg'))).toString('base64')}`;
 const { chromium } = await import(pathToFileURL(path.join(os.homedir(), '.agents/skills/gstack/node_modules/playwright/index.mjs')).href);
 const browser = await chromium.launch({ channel: 'chrome', headless: true });
 try {
  const page = await browser.newPage();const measurements = [];
  for (let index = 0; index < variants.length; index++) for (const width of [1100, 390, 320]) {
   await page.setViewportSize({ width, height: 600 });
   const table = variants[index].slice(variants[index].indexOf('<table'), variants[index].indexOf('</table>') + 8).replaceAll('/src/assets/icons/zaylope-golden-coupon-v2.svg', coupon);
   await page.setContent(`<style>${css}</style><main class="ep-page" style="padding:16px"><section class="ep-panel ep-history">${table}</section></main>`);
   const m = await page.evaluate(() => {
    const loader = document.querySelector('.ep-history-loading'), art = loader.querySelector('svg'), body = loader.closest('td');
    const rect = e => { const r = e.getBoundingClientRect();return { x: r.x, y: r.y, width: r.width, height: r.height }; };
    const main = art.querySelector('path'), before = rect(main);const animations = loader.getAnimations({ subtree: true });animations.forEach(a => { a.pause();a.currentTime = 1100; });
    return { viewport: innerWidth, art: rect(art), cell: rect(body), gap: getComputedStyle(loader).gap, height: rect(loader).height, mainBefore: before, mainAfter: rect(main), cycle: getComputedStyle(loader.querySelector('.ep-receipt-line')).animationDuration, overflow: document.documentElement.scrollWidth > innerWidth };
   });
   assert.equal(m.art.width, 116);assert.equal(m.art.height, 116);assert.equal(m.gap, '16px');assert.equal(m.cycle, '2.2s');assert.equal(m.overflow, false);
   assert.ok(Math.abs(m.art.x + m.art.width / 2 - m.cell.x - m.cell.width / 2) <= 2, JSON.stringify(m));assert.deepEqual(m.mainBefore, m.mainAfter);measurements.push({ variant: index ? 'coupon' : 'withdrawal', ...m });
   if (width !== 320) await page.screenshot({ path: path.join(out, `${index ? 'coupon' : 'withdrawal'}-${width}.png`) });
  }
  await page.emulateMedia({ reducedMotion: 'reduce' });assert.equal(await page.locator('.ep-receipt-line').first().evaluate(e => getComputedStyle(e).animationName), 'none');
  await fs.writeFile(path.join(out, 'measurements.json'), JSON.stringify(measurements, null, 2));console.log(`Visual checks passed: ${measurements.length} receipt layouts; reduced motion verified.`);
 } finally { await browser.close(); }
}
