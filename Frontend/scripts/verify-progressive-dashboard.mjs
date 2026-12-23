// Isolated production-build tests. Controlled responses are not part of application code.
import { preview } from 'vite';
import { writeFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { PRODUCT_API_ORIGIN } from '../src/Services/productAPI.js';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'file:///C:/Users/DELL/.agents/skills/gstack/node_modules/playwright/index.mjs');
const server = await preview({ preview: { host: '127.0.0.1', port: 5204, strictPort: true } });
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const report = { kind: 'Local production build; intercepted API fixtures', checks: [], errors: [] };
const profile = { email: 'progressive@example.test', full_name: 'Progressive Member', email_verified: true, mobile_number: '9876543210', membership_id: 'ZP-MEM-1', membership_status: 'ACTIVE' };
let context, release;
try {
  for (const failEarnings of [false, true]) {
    context = await browser.newContext(); let failed = failEarnings, earningsCalls = 0, mutated = false, withdrawalReads = 0;
    const withdrawals = new Promise(resolve => { release = resolve; });
    await context.addInitScript(() => { localStorage.setItem('zaylopeToken', 'fixture'); localStorage.setItem('zaylopeEmail', 'progressive@example.test'); });
    await context.route('**/api/v1/**', async route => {
      const url = route.request().url();
      if (url.includes('/my-account/')) return route.fulfill({ json: profile });
      if (url.includes('/earnings/')) {
        earningsCalls++; await new Promise(resolve => setTimeout(resolve, 150));
        return route.fulfill({ status: failed ? 503 : 200, json: { total_earnings: '123.45', available_balance: '100', pending_withdrawal: '0', withdrawn_balance: '23.45' } });
      }
      if (url.includes('/withdrawals/')) {
        if (route.request().method() === 'POST') { mutated = true; return route.fulfill({ json: { withdrawal: { status: 'SUCCESS' } } }); }
        withdrawalReads++; if (!mutated) assert.ok(url.includes('sync=0'));
        await withdrawals; return route.fulfill({ json: { withdrawals: [] } });
      }
      if (url.includes('/coupon-coins/')) return route.fulfill({ json: { balance: 42, transactions: [] } });
      return route.fulfill({ json: { coupons: [] } });
    });
    const page = await context.newPage(); page.on('pageerror', error => report.errors.push(error.message));
    await page.goto('http://127.0.0.1:5204/dashboard/earnings'); await page.locator('.af-app').waitFor();
    await page.locator('.z-coupon-card h3').filter({ hasText: '42' }).waitFor();
    await page.getByRole('region', { name: 'Loading withdrawal history', exact: true }).waitFor();
    if (failed) {
      const error = page.locator('.zp-section-error').filter({ hasText: 'Unable to load earnings' }); await error.waitFor();
      report.checks.push('Earnings failure preserves successful Coupon Coin content and pending withdrawal section');
      failed = false; await error.getByRole('button', { name: 'Retry', exact: true }).click();
      await page.locator('.z-earnings-card h3').filter({ hasText: '123.45' }).waitFor();
      report.checks.push('A failed section can retry successfully while an independent section is still pending');
    } else {
      await page.locator('.z-earnings-card h3').filter({ hasText: '123.45' }).waitFor();
      assert.equal(earningsCalls, 1);
      report.checks.push('Earnings and Coupon Coins render before the stalled withdrawal response; header/page share one earnings request');
      await page.locator('.z-withdrawal-form input[type="number"]').fill('1');
      await page.locator('.z-withdrawal-form').getByRole('button', { name: 'Withdraw', exact: true }).click();
      await page.getByText('Withdrawal completed successfully in test mode. No real money was transferred.', { exact: true }).waitFor();
    }
    release(); await page.getByText('No withdrawal requests found.', { exact: true }).waitFor();
    if (!failEarnings) {
      await page.locator('.z-withdrawal-form').getByRole('button', { name: 'Withdraw', exact: true }).waitFor();
      assert.equal(withdrawalReads, 2);
      report.checks.push('A fixture-only withdrawal during initial loading queues exactly one fresh history/balance refresh');
    }
    report.checks.push('Read-only initial withdrawal request completes with the existing empty-history state');
    await context.close(); context = null;
  }
  context = await browser.newContext(); let failProducts = true;
  await context.addInitScript(() => { localStorage.setItem('zaylopeToken', 'fixture'); localStorage.setItem('zaylopeEmail', 'progressive@example.test'); });
  await context.route('**/api/v1/**', route => route.fulfill({ json: route.request().url().includes('/my-account/') ? profile : {} }));
  await context.route(`${PRODUCT_API_ORIGIN}/api/**`, route => route.fulfill({ status: failProducts ? 503 : 200, json: { results: [] } }));
  const page = await context.newPage(); page.on('pageerror', error => report.errors.push(error.message));
  await page.goto('http://127.0.0.1:5204/dashboard'); await page.locator('.zp-coming-soon.is-error').first().waitFor();
  await page.getByRole('heading', { name: 'Learn how to earn', exact: true }).waitFor();
  assert.equal(await page.locator('.af-app').count(), 1);
  failProducts = false; await page.locator('.zp-coming-soon.is-error').first().getByRole('button', { name: 'Retry', exact: true }).click();
  await page.locator('.zp-coming-soon[data-state="empty"]').first().waitFor();
  report.checks.push('Product failure leaves the authorized dashboard and Learning Centre available; manual product retry reaches empty state');
  await context.close();
  context = await browser.newContext();
  let confirm;
  const confirmation = new Promise(resolve => { confirm = resolve; });
  await context.addInitScript(() => { localStorage.setItem('zaylopeToken', 'fixture'); localStorage.setItem('zaylopeEmail', 'progressive@example.test'); });
  await context.route('**/api/v1/**', async route => {
    if (route.request().url().includes('/my-account/')) { await confirmation; return route.fulfill({ json: profile }); }
    return route.fulfill({ json: {} });
  });
  await context.route(`${PRODUCT_API_ORIGIN}/api/**`, route => route.fulfill({ json: { results: [] } }));
  const registration = await context.newPage();
  await registration.goto('http://127.0.0.1:5204/register');
  await registration.locator('.navbar-wrapper').waitFor(); await registration.locator('.auth-registration-loading').waitFor();
  assert.equal(await registration.locator('.auth-dashboard-shell,.af-app').count(), 0);
  confirm(); await registration.waitForURL('**/dashboard');
  report.checks.push('Public registration navigation renders during verification; the form remains gated until verified onboarding/membership state is known');
  assert.deepEqual(report.errors, []);
} catch (error) { report.failure = error.stack; process.exitCode = 1; }
finally {
  release?.(); await context?.close(); await browser.close(); await new Promise(resolve => server.httpServer.close(resolve));
  report.passed = report.checks.length; report.failed = report.failure ? 1 : 0;
  await writeFile('docs/perf-progressive-browser.json', JSON.stringify(report, null, 2)); console.log(JSON.stringify(report, null, 2));
}
