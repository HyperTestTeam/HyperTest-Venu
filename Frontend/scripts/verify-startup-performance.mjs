// Production-build measurements with controlled API latency. Fixtures are confined to this test process.
import { preview } from 'vite';
import { writeFile, readdir, stat } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { PRODUCT_API_ORIGIN } from '../src/Services/productAPI.js';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'file:///C:/Users/DELL/.agents/skills/gstack/node_modules/playwright/index.mjs');
const phase = process.argv[2] || 'after';
const buildRoot = process.env.PERF_BUILD_ROOT || process.cwd();
const port = Number(process.env.PERF_PORT || 5202);
const server = await preview({ root: buildRoot, preview: { host: '127.0.0.1', port, strictPort: true } });
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const report = { phase, kind: 'Local production build; deterministic API fixtures, not live server latency', runs: [], errors: [] };
const member = { email: 'performance@example.test', full_name: 'Performance Test Member', email_verified: true, mobile_number: '9876543210', membership_id: 'ZP-MEM-000001', membership_status: 'ACTIVE', id: 1 };
async function scenario({ name, route = '/dashboard', authenticated = true, delay = 3000, width = 1440, warm = false }) {
  const context = await browser.newContext({ viewport: { width, height: 900 }, reducedMotion: 'reduce' });
  await context.addInitScript(({ authenticated, member }) => {
    if (authenticated && !localStorage.getItem('zaylope:session:v2')) {
      localStorage.setItem('zaylopeToken', 'performance-fixture-only'); localStorage.setItem('zaylopeEmail', member.email);
    }
    window.__timings = { root: null, shell: null, public: null, authorized: null, cls: 0, lcp: null };
    let shiftWindow = 0, firstShift = 0, lastShift = 0;
    try {
      new PerformanceObserver(list => { for (const entry of list.getEntries()) {
        if (entry.hadRecentInput) continue;
        if (entry.startTime - lastShift < 1000 && entry.startTime - firstShift < 5000) shiftWindow += entry.value;
        else { firstShift = entry.startTime; shiftWindow = entry.value; }
        lastShift = entry.startTime; window.__timings.cls = Math.max(window.__timings.cls, shiftWindow);
      } }).observe({ type: 'layout-shift', buffered: true });
      new PerformanceObserver(list => { window.__timings.lcp = list.getEntries().at(-1)?.startTime; }).observe({ type: 'largest-contentful-paint', buffered: true });
    } catch { /* Metric support varies by browser. */ }
    const observer = new MutationObserver(() => {
      const t = window.__timings, now = performance.now();
      if (t.root === null && document.querySelector('#root')?.childElementCount) t.root = now;
      if (t.shell === null && document.querySelector('.auth-dashboard-shell, .af-app')) t.shell = now;
      if (t.public === null && document.querySelector('.home, .zaylope-auth-page')) t.public = now;
      if (t.authorized === null && document.querySelector('.af-app')) t.authorized = now;
    });
    observer.observe(document, { childList: true, subtree: true });
  }, { authenticated, member });
  let requests = [], accountInFlight = 0, maxAccountConcurrent = 0;
  await context.route('**/api/v1/**', async intercepted => {
    const path = new URL(intercepted.request().url()).pathname.replace('/api/v1/', '') + new URL(intercepted.request().url()).search;
    const record = { path, start: Date.now(), duration: null }; requests.push(record);
    let json = {};
    if (path.includes('/auth/session/')) { record.duration = Date.now() - record.start; return intercepted.fulfill({ status: 404, json: {} }); }
    if (path.startsWith('applicants/my-account/')) {
      accountInFlight++; maxAccountConcurrent = Math.max(maxAccountConcurrent, accountInFlight);
      await new Promise(resolve => setTimeout(resolve, delay)); accountInFlight--; json = member;
    } else if (path.startsWith('registrations/earnings/')) json = { total_earnings: '123.45', available_balance: '100', pending_withdrawal: '0', withdrawn_balance: '23.45' };
    else if (path.startsWith('registrations/coupon-coins/')) json = { balance: 12, transactions: [] };
    else if (path.startsWith('registrations/withdrawals/')) json = { withdrawals: [] };
    else if (path.includes('products')) json = { results: [] };
    record.duration = Date.now() - record.start;
    try { await intercepted.fulfill({ json }); } catch { /* A timed-out test request may have been cancelled. */ }
  });
  await context.route(`${PRODUCT_API_ORIGIN}/api/**`, async intercepted => {
    requests.push({ path: 'product:' + new URL(intercepted.request().url()).pathname, duration: 0 });
    await intercepted.fulfill({ json: { results: [] } });
  });
  const page = await context.newPage(); page.on('pageerror', error => report.errors.push(error.message));
  const load = async (cache) => {
    requests = []; maxAccountConcurrent = 0;
    await page.goto(`http://127.0.0.1:${port}` + route);
    let shellCheck = null;
    const publicMember = authenticated && route === '/';
    if (phase === 'after' && authenticated && !publicMember) {
      await page.locator('.auth-dashboard-shell').waitFor();
      shellCheck = await page.evaluate(() => ({ overflow: document.documentElement.scrollWidth > innerWidth,
        privateVisible: Boolean(document.querySelector('.af-app')) || document.body.innerText.includes('Performance Test Member'),
        reducedMotionAnimation: getComputedStyle(document.querySelector('.zp-loading-block')).animationName }));
      assert.equal(shellCheck.overflow, false); assert.equal(shellCheck.privateVisible, false);
      assert.equal(shellCheck.reducedMotionAnimation, 'none');
      if (width === 390 || (width === 1440 && !route.includes('earnings'))) await page.screenshot({ path: `docs/perf-shell-${width}.png`, fullPage: false });
      if (delay >= 3000) await page.getByText('Securely verifying your account. This may take a moment…', { exact: true }).waitFor({ timeout: 2500 });
    }
    await page.locator(authenticated && !publicMember ? '.af-app' : '.home').waitFor({ timeout: 20000 });
    // Observe the existing deferred notification poll and its dependent requests, without delaying application UI.
    await page.waitForTimeout(publicMember ? delay + 300 : 1800);
    if (publicMember) { assert.equal(new URL(page.url()).pathname, '/'); assert.equal(await page.locator('.auth-dashboard-shell,.af-app').count(), 0); }
    const metrics = await page.evaluate(() => ({ ...window.__timings, overflow: document.documentElement.scrollWidth > innerWidth }));
    report.runs.push({ name, width, cache, apiDelayMs: delay, ...metrics, shellCheck, shellAfterReactMs: metrics.shell === null ? null : metrics.shell - metrics.root,
      requests: requests.map(({ path, duration }) => ({ path, duration })), maxAccountConcurrent });
    if (phase === 'after' && authenticated && !publicMember) {
      assert.ok(metrics.shell - metrics.root < 500);
      assert.equal(requests.filter(item => item.path.startsWith('applicants/my-account/')).length, 1);
      assert.equal(maxAccountConcurrent, 1);
    }
    if (!authenticated) assert.ok(!requests.some(item => item.path.startsWith('applicants/my-account/') || item.path.startsWith('registrations/')));
  };
  await load('cold'); if (warm) await load('warm');
  await context.close();
}
try {
  await scenario({ name: 'public-guest', route: '/', authenticated: false, warm: true });
  await scenario({ name: 'member-home-3s', warm: true });
  await scenario({ name: 'member-earnings-3s', route: '/dashboard/earnings' });
  if (phase === 'after') {
    await scenario({ name: 'public-saved-session', route: '/', authenticated: true });
    await scenario({ name: 'member-home-8s', delay: 8000 });
    for (const width of [320, 360, 390, 768, 1024, 1280, 1920]) await scenario({ name: 'responsive-shell', width, delay: 100 });
  }
  const assetDir = join(buildRoot, 'dist/assets');
  report.bundle = await Promise.all((await readdir(assetDir)).filter(name => name.endsWith('.js')).map(async name => ({ name, bytes: (await stat(join(assetDir, name))).size })));
  report.totalJsBytes = report.bundle.reduce((sum, item) => sum + item.bytes, 0);
  assert.deepEqual(report.errors, []);
} catch (error) { report.failure = error.stack; process.exitCode = 1; }
finally {
  await browser.close(); await new Promise(resolve => server.httpServer.close(resolve));
  await writeFile(`docs/perf-${phase}.json`, JSON.stringify(report, null, 2));
  console.log(JSON.stringify({ phase, runs: report.runs.map(({ name, cache, shellAfterReactMs, authorized, requests }) => ({ name, cache, shellAfterReactMs, authorized, requests: requests.length })), failure: report.failure }));
}
