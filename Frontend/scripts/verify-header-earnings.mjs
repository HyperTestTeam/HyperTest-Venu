import assert from 'node:assert/strict';
import { mkdir, writeFile, readFile, rm } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import os from 'node:os';
import { build } from 'vite';
import react from '@vitejs/plugin-react';

const playwrightPath = process.env.PLAYWRIGHT_MODULE || pathToFileURL(path.join(os.homedir(), '.agents/skills/gstack/node_modules/playwright/index.mjs')).href;
const { chromium } = await import(playwrightPath);
const frontendDir = path.resolve(import.meta.dirname, '..');
const runId = String(process.pid) + '-' + Date.now();
const entryHtml = path.join(frontendDir, '.tmp-header-earnings-' + runId + '.html');
const entryJsx = path.join(frontendDir, '.tmp-header-earnings-' + runId + '.jsx');
const distDir = path.join(os.tmpdir(), 'zaylope-header-earnings-' + runId);
if (path.dirname(distDir) !== path.resolve(os.tmpdir()) || !path.basename(distDir).startsWith('zaylope-header-earnings-')) throw new Error('Invalid test output cleanup path');
const base = 'https://header.test/';
await writeFile(entryHtml, `<!doctype html><html><body><div id="root"></div><script type="module" src="/${path.basename(entryJsx)}"></script></body></html>`);
await writeFile(entryJsx, `
import React, { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import Layout from './src/Pages/Dashboard/layouts/AffiliateDashboardLayout';
import MyEarnings from './src/Pages/MyEarnings/MyEarnings';
import SupportPage from './src/Pages/Dashboard/support/SupportPage';
import { authSession } from './src/auth/session';
import { saveAuthSession, readStoredAuthSession } from './src/Services/authSession';
import { earningsSessionStore } from './src/Pages/Dashboard/services/earningsSessionStore';
import './src/index.css';
import './src/App.css';
window.fixtureLogin = async account => {
  sessionStorage.setItem('fixtureAccount', account);
  saveAuthSession({ token: 'header-fixture-' + account, email: account + '@example.test' });
  await authSession.restore({ force: true });
};
window.fixtureUpdate = raw => {
  const { token, email } = readStoredAuthSession();
  earningsSessionStore.updateEarningsCache({ token, email }, raw);
};
window.fixtureRefreshStart = () => { window.fixtureRefresh = earningsSessionStore.loadEarnings({ force: true }).catch(() => null); };
window.fixtureEnd = () => authSession.end();
await window.fixtureLogin(sessionStorage.getItem('fixtureAccount') || 'first');
createRoot(document.getElementById('root')).render(<StrictMode><BrowserRouter><Routes>
  <Route path="/dashboard" element={<Layout />}>
    <Route index element={<SupportPage />} />
    <Route path="support" element={<SupportPage />} />
    <Route path="earnings" element={<MyEarnings />} />
  </Route>
  <Route path="/login" element={<h1>Sign in</h1>} />
</Routes></BrowserRouter></StrictMode>);
`);
await build({ root: frontendDir, configFile: false, plugins: [react()], define: { __DEV_SERVER__: 'false' }, logLevel: 'error', publicDir: false,
  build: { outDir: distDir, emptyOutDir: true, rollupOptions: { input: entryHtml } } });
const output = path.resolve(process.env.EARNINGS_QA_OUTPUT || 'artifacts/earnings-centered');
await mkdir(output, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
page.setDefaultTimeout(12000);
const errors = [];
const requests = [];
let account = 'first';
let delayEarnings = false, failEarnings = false, releaseEarnings;
let values = { total_earnings: '174.14', withdrawn_balance: '142.04', available_balance: '26.16', pending_withdrawal: '12.34', pending_commission: '5.94' };
page.on('pageerror', error => errors.push(error.message));
await page.route('**/*', async route => {
  const url = route.request().url();
  if (url.includes('/api/v1/')) {
    const endpoint = new URL(url).pathname;
    requests.push(endpoint);
    let data = {};
    if (endpoint.includes('/my-account/')) data = { id: account === 'first' ? 41 : 42, email: account + '@example.test', full_name: 'Test Member', email_verified: true, mobile_number: '9876543210', membership_id: 'ZP-TEST-' + account, membership_status: 'ACTIVE' };
    else if (endpoint.endsWith('/earnings/')) {
      const response = { ...values };
      if (delayEarnings) await new Promise(resolve => { releaseEarnings = resolve; });
      if (failEarnings) return route.fulfill({ status: 503, json: { message: 'Fixture refresh failure' } });
      data = response;
    } else if (endpoint.includes('/coupon-coins/')) data = { success: true, balance: 0, transactions: [] };
    else if (endpoint.includes('/withdrawals/')) data = { success: true, withdrawals: [] };
    else if (endpoint.includes('/coupons/')) data = { success: true, coupons: [] };
    else if (endpoint.includes('/products')) data = { products: [], results: [] };
    else if (endpoint.includes('/notifications/')) data = { notifications: [], results: [], count: 0, unread_count: 0 };
    return route.fulfill({ json: data });
  }
  if (!url.startsWith(base)) return route.abort();
  const pathname = new URL(url).pathname;
  const file = pathname.startsWith('/assets/') ? path.join(distDir, pathname)
    : pathname.startsWith('/affiliate/') || pathname.startsWith('/fonts/') ? path.join(frontendDir, 'public', pathname)
      : path.join(distDir, path.basename(entryHtml));
  try {
    const body = await readFile(file);
    const extension = path.extname(file);
    const contentType = { '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2', '.woff': 'font/woff' }[extension] || 'text/html';
    return route.fulfill({ body, contentType });
  } catch { return route.fulfill({ status: 404, body: '' }); }
});
const trigger = page.locator('.af-earnings-trigger');
const popover = page.getByRole('region', { name: 'Earnings breakdown' });
const rowValues = () => page.locator('.af-earnings-value').allTextContents();
const update = raw => page.evaluate(raw => window.fixtureUpdate(raw), raw);
const refresh = () => page.evaluate(() => window.fixtureRefreshStart());
const open = async () => {
  if (await trigger.getAttribute('aria-expanded') !== 'true') await trigger.click();
  await popover.waitFor();
  await page.waitForTimeout(190);
};
const measure = () => popover.evaluate(el => {
  const r = el.getBoundingClientRect();
  const t = document.querySelector('.af-earnings-trigger').getBoundingClientRect();
  const rows = [...el.querySelectorAll('.af-earnings-row')];
  const bounds = node => { const b = node.getBoundingClientRect(); return { left: b.left, right: b.right, top: b.top, bottom: b.bottom, width: b.width, height: b.height }; };
  const iconContainers = [...el.querySelectorAll('.af-earnings-icon')].map(bounds);
  const controls = [...document.querySelectorAll('.af-search,.af-header-earnings,.af-header-notifications,.af-header-profile')].map(bounds);
  return {
    zoom: Number(getComputedStyle(document.documentElement).zoom) || 1, viewport: [innerWidth, innerHeight], width: r.width, height: r.height, left: r.left, right: r.right,
    triggerCenter: t.left + t.width / 2, dropdownCenter: r.left + r.width / 2, centerDelta: Math.abs(t.left + t.width / 2 - r.left - r.width / 2), triggerWidth: t.width, gap: r.top - t.bottom, rightAligned: Math.abs(r.right - t.right) < 1,
    inViewport: r.left >= 12 && r.right <= innerWidth - 12 && r.top >= 0 && r.bottom <= innerHeight,
    overflow: document.documentElement.scrollWidth > innerWidth,
    rowOverflow: rows.some(row => row.scrollWidth > row.clientWidth + 1),
    valueOverflow: rows.some(row => { const v = row.querySelector('dd'); return v.scrollWidth > v.clientWidth + 1; }),
    overlap: rows.some(row => { const label = bounds(row.querySelector('dt > span:last-child')); const value = bounds(row.querySelector('dd')); return label.bottom > value.top + 1 && label.right > value.left + 1; }),
    icons: [...el.querySelectorAll('.af-earnings-icon svg')].map(svg => [bounds(svg).width, bounds(svg).height, getComputedStyle(svg).color, svg.getAttribute('aria-hidden')]),
    separators: rows.map(row => getComputedStyle(row).borderTopWidth),
    collision: el.dataset.collision === 'true',
    transform: getComputedStyle(el).transform,
    logicalCenterFits: t.left + t.width / 2 - r.width / 2 >= 16 && t.left + t.width / 2 + r.width / 2 <= innerWidth - 16,
    rowHeights: rows.map(row => row.getBoundingClientRect().height),
    iconContainers: iconContainers.map(box => [box.width, box.height]),
    controlsOverlap: controls.some((a,i) => controls.some((b,j) => j > i && a.left < b.right - 1 && a.right > b.left + 1 && a.top < b.bottom - 1 && a.bottom > b.top + 1)),
  };
});

try {
  delayEarnings = true;
  await page.goto(base + 'dashboard/support');
  await trigger.waitFor();
  await open();
  assert.equal(await trigger.getAttribute('aria-label'), 'Total earnings: Loading…');
  assert.deepEqual(await rowValues(), ['Loading', 'Loading', 'Loading']);
  assert.equal(await popover.getAttribute('aria-busy'), 'true');
  delayEarnings = false;
  await page.waitForFunction(() => document.querySelector('.af-earnings-skeleton'));
  assert.ok(releaseEarnings);
  releaseEarnings();
  await page.waitForFunction(() => document.querySelector('.af-earnings-total')?.textContent === '₹174.14');
  assert.deepEqual(await rowValues(), ['₹142.04', '₹26.16', '₹5.94']);
  assert.deepEqual(await page.locator('.af-earnings-label > span:last-child').allTextContents(), ['Withdrawn', 'Approved', 'Pending']);
  assert.equal(await popover.locator('button, [role="menuitem"]').count(), 0);
  assert.equal(await popover.locator('.af-pending-icon circle').count(), 1);
  assert.equal(await popover.locator('.af-pending-icon rect').count(), 1);
  assert.equal(await popover.locator('.af-pending-icon path[stroke-linecap="round"]').count(), 1);
  assert.equal(await popover.locator('.af-approved-icon').getAttribute('stroke-width'), '2.8');
  assert.equal(await popover.locator('.af-approved-icon').getAttribute('stroke-linecap'), 'round');
  assert.equal(await popover.locator('[aria-label="Approved: Available balance"]').count(), 1);
  assert.equal(await popover.locator('[aria-label="Pending: Pending commission"]').count(), 1);
  const semantics = await trigger.evaluate(el => ({
    controls: document.getElementById(el.getAttribute('aria-controls'))?.getAttribute('role'),
    wallet: el.querySelector('.af-earnings-wallet')?.getBoundingClientRect().width,
    height: el.getBoundingClientRect().height, radius: getComputedStyle(el).borderRadius,
    focus: document.activeElement === el,
  }));
  assert.equal(semantics.controls, 'region');
  assert.equal(semantics.wallet, 24);
  assert.equal(semantics.height, 44);
  assert.equal(semantics.radius, '9999px');
  assert.equal(semantics.focus, true);

  const requestBaseline = requests.length;
  for (let i = 0; i < 3; i++) { await trigger.click(); await trigger.click(); }
  assert.equal(requests.length, requestBaseline);
  await page.keyboard.press('Escape');
  await popover.waitFor({ state: 'detached' });
  assert.equal(await trigger.evaluate(el => el === document.activeElement), true);
  await page.keyboard.press('Enter');
  await popover.waitFor();
  await page.keyboard.press('Space');
  await popover.waitFor({ state: 'detached' });
  await open();
  await page.getByRole('link', { name: 'ZayloPe dashboard home', exact: true }).click();
  await popover.waitFor({ state: 'detached' });
  await open();
  await page.locator('main').click({ position: { x: 10, y: 10 } });
  await popover.waitFor({ state: 'detached' });

  // New normalized commission field: confirmed zero versus backend omission.
  await open();
  await update({ ...values, pending_commission: '0.00' });
  assert.equal((await rowValues())[2], '₹0.00');
  const missing = { ...values }; delete missing.pending_commission;
  await update(missing);
  assert.equal((await rowValues())[2], '—Unavailable');
  await update(values);

  if (process.env.EARNINGS_CAPTURE_BEFORE === '1') {
    const before = [];
    for (const width of [320, 768, 1440, 1920]) {
      await page.setViewportSize({ width, height: width === 320 ? 568 : 900 });
      await open();
      before.push(await measure());
      await page.screenshot({ path: path.join(output, `before-${width}.png`) });
    }
    await writeFile(path.join(output, 'before.json'), JSON.stringify(before, null, 2));
    console.log(JSON.stringify(before.map(({viewport,width,height,centerDelta,gap})=>({viewport,width,height,centerDelta,gap})), null, 2));
  } else {
  const responsive = [], largeAmounts = [], zoomChecks = [];
  const assertPlacement = result => {
    assert.ok(result.inViewport && !result.overflow && !result.rowOverflow && !result.valueOverflow && !result.overlap && !result.controlsOverlap, JSON.stringify(result));
    if (result.logicalCenterFits) assert.ok(result.centerDelta / result.zoom <= 2, JSON.stringify(result));
    assert.ok(Math.abs(result.gap / result.zoom - 8) <= 1, JSON.stringify(result));
    assert.equal(result.transform, 'none');
  };
  for (const [width, height] of [[320,568],[360,640],[375,667],[390,844],[412,915],[430,932],[768,1024],[820,1180],[1024,768],[1280,720],[1366,768],[1440,900],[1536,864],[1920,1080],[2560,1440],[320,320],[667,375],[844,390],[768,280],[320,240]]) {
    await page.setViewportSize({ width, height });
    await open();
    const result = await measure();
    assertPlacement(result);
    assert.deepEqual(result.iconContainers, [[24,24],[24,24],[24,24]]);
    assert.ok(result.rowHeights.every(height => height >= 52 && height <= 56), JSON.stringify(result));
    assert.deepEqual(result.icons.map(icon => icon.slice(0,2)), [[24,24],[24,24],[24,24]]);
    assert.deepEqual(result.icons.map(icon => icon[2]), ['rgb(80, 143, 240)', 'rgb(0, 158, 120)', 'rgb(240, 109, 137)']);
    assert.deepEqual(result.icons.map(icon => icon[3]), ['true','true','true']);
    assert.deepEqual(result.separators, ['0px','1px','1px']);
    if ((width === 320 && height === 568) || width === 1440) await page.screenshot({ path: path.join(output, `after-${width}.png`) });
    responsive.push(result);
  }

  for (const amount of ['0.00', '100000.00', '1234567890.12', '90071992547409.91']) {
    const large = { total_earnings: amount, available_balance: amount, withdrawn_balance: amount, pending_commission: amount, pending_withdrawal: '12.34' };
    await update(large);
    for (const width of [320, 768, 1024, 1280, 1440]) {
      await page.setViewportSize({ width, height: 800 });
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      const result = await measure();
      assertPlacement(result);
      largeAmounts.push({amount,...result});
    }
  }
  await update(values);
  await page.setViewportSize({ width: 1440, height: 900 });
  for (const zoom of [.8, 1, 1.25, 1.5, 2]) {
    await page.evaluate(zoom => { document.documentElement.style.zoom = zoom; }, zoom);
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    const result = await measure();
    assert.ok(!result.overflow && !result.rowOverflow && !result.valueOverflow && !result.overlap, JSON.stringify({ zoom, result }));
    if (!result.collision) assert.ok(result.centerDelta / zoom <= 2, JSON.stringify(result));
    assert.ok(Math.abs(result.gap / zoom - 8) <= 1, JSON.stringify(result));
    zoomChecks.push(result);
  }
  await page.evaluate(() => { document.documentElement.style.zoom = ''; });
  // Position remains fixed while the 150ms opacity animation runs.
  await trigger.click();
  await trigger.click();
  const animationFrames = [];
  for (let frame = 0; frame < 12; frame++) {
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(resolve)));
    const result = await measure();
    if (result.logicalCenterFits) assert.ok(result.centerDelta / result.zoom <= 2, JSON.stringify(result));
    assert.equal(result.transform, 'none');
    assert.ok(Math.abs(result.gap / result.zoom - 8) <= 1, JSON.stringify(result));
    animationFrames.push(result);
  }
  assert.equal(await popover.evaluate(el => getComputedStyle(el).animationDuration), '0.15s');
  await page.keyboard.press('Tab');
  assert.equal(await page.locator('.af-bell-btn').evaluate(el => el === document.activeElement), true);
  await page.keyboard.press('Escape');
  assert.equal(await trigger.evaluate(el => el === document.activeElement), true);
  await open();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await trigger.click(); await trigger.click();
  assert.equal(await popover.evaluate(el => getComputedStyle(el).animationName), 'none');
  await page.emulateMedia({ reducedMotion: 'no-preference' });

  // Shared cache refresh retains confirmed figures, including when refresh fails.
  delayEarnings = true;
  await refresh();
  await page.waitForFunction(() => document.querySelector('[aria-label="Earnings breakdown"]')?.getAttribute('aria-busy') === 'true');
  assert.deepEqual(await rowValues(), ['₹142.04', '₹26.16', '₹5.94']);
  failEarnings = true; delayEarnings = false; releaseEarnings();
  await page.evaluate(() => window.fixtureRefresh);
  assert.deepEqual(await rowValues(), ['₹142.04', '₹26.16', '₹5.94']);
  assert.equal(await trigger.getAttribute('title'), 'Unable to refresh. Showing last confirmed earnings.');
  failEarnings = false;
  await update(values);

  // The real My Earnings page keeps all metrics and reads the same cache.
  await page.setViewportSize({ width: 1440, height: 900 });
  const earningsRequests = requests.filter(url => url.endsWith('/earnings/')).length;
  await page.locator('.af-sidebar a[href="/dashboard/earnings"]').click();
  await page.locator('.ep-metrics').waitFor();
  assert.equal(await popover.count(), 0);
  assert.equal(await page.locator('.ep-metrics').getByText('Pending withdrawal', { exact: true }).count(), 1);
  assert.equal(requests.filter(url => url.endsWith('/earnings/')).length, earningsRequests);
  await update({ ...values, available_balance: '1000.00' });
  await page.locator('.ep-available .ep-amount').getByText('₹1,000.00', { exact: true }).waitFor();
  await open();
  assert.equal((await rowValues())[1], '₹1,000.00');
  const pageRequestBaseline = requests.length;
  await trigger.click(); await trigger.click();
  assert.equal(requests.length, pageRequestBaseline);

  // Logout removes the region; a different account never inherits old balances.
  await page.evaluate(() => window.fixtureEnd());
  await page.waitForURL('**/login*');
  assert.equal(await popover.count(), 0);
  account = 'second';
  values = { total_earnings: '42.00', withdrawn_balance: '0.00', available_balance: '42.00', pending_withdrawal: '0.00', pending_commission: '0.00' };
  await page.evaluate(() => window.fixtureLogin('second'));
  await page.goto(base + 'dashboard/support');
  await trigger.waitFor();
  await page.waitForFunction(() => document.querySelector('.af-earnings-total')?.textContent === '₹42.00');
  assert.equal(await popover.count(), 0);
  await open();
  assert.deepEqual(await rowValues(), ['₹0.00', '₹42.00', '₹0.00']);
  assert.deepEqual(errors, []);
  const results = { semantics, responsive, largeAmounts, zoomChecks, animationFrames, noRequestsOnToggle: true, myEarningsSync: true, pendingWithdrawalPreserved: true, backgroundRefreshPreserved: true, requestCount: requests.length, earningsRequests: requests.filter(url => url.endsWith('/earnings/')).length, errors };
  await writeFile(path.join(output, 'results.json'), JSON.stringify(results, null, 2));
  console.log(JSON.stringify(results, null, 2));
  }
} finally {
  await browser.close();
  await rm(entryHtml, { force: true });
  await rm(entryJsx, { force: true });
  await rm(distDir, { recursive: true, force: true });
}
