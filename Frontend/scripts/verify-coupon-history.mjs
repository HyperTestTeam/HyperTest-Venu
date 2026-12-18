import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { createServer } from 'vite';

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'file:///C:/Users/DELL/.agents/skills/gstack/node_modules/playwright/index.mjs');
const server = await createServer({ server: { host: '127.0.0.1', port: 5192, strictPort: true, hmr: false } });
await server.listen();
const base = server.resolvedUrls.local[0];
console.log('QA server:', base);
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const output = process.env.COUPON_HISTORY_QA_OUTPUT || 'design/coupon-history-qa';
await mkdir(output, { recursive: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
const errors = [];
page.on('pageerror', error => errors.push(error.message));

function makeCoupons(count) {
  const now = Date.UTC(2026, 11, 18, 12, 0, 0);
  return Array.from({ length: count }, (_, index) => {
    const id = count - index;
    return {
      id,
      coupon_code: `ZP-QA${String(id).padStart(6, '0')}`,
      created_at: new Date(now - index * 60_000).toISOString(),
    };
  });
}

let coupons = makeCoupons(9);
let failHistory = false;
let historyDelay = 0;
let couponReads = 0;
let resolveFirstRead;
const firstReadStarted = new Promise(resolve => { resolveFirstRead = resolve; });
const verified = [];
const historyRequests = [];

await page.route('**/*', async route => {
  const url = route.request().url();
  if (!url.includes('/api/v1/')) {
    const local = new URL(url).origin === new URL(base).origin;
    return local ? route.continue() : route.abort();
  }
  const path = new URL(url).pathname;
  if (path.includes('/auth/session/') || path.includes('/auth/refresh/')) return route.fulfill({ status: 404, json: {} });
  if (path.includes('/my-account/')) return route.fulfill({ json: {
    email: 'coupon-history@example.test', full_name: 'Coupon History QA', email_verified: true,
    mobile_number: '9876543210', membership_id: 'ZP-MEM-QA', membership_status: 'ACTIVE', id: 1,
  } });
  if (path.includes('/earnings/')) return route.fulfill({ json: {
    total_earnings: '0.00', available_balance: '0.00', pending_withdrawal: '0.00', withdrawn_balance: '0.00',
  } });
  if (path.includes('/coupon-coins/')) return route.fulfill({ json: { success: true, balance: 0, balance_integrity: 'reconciled', transactions: [] } });
  if (path.includes('/coupons/generate/')) return route.fulfill({ status: 500, json: { success: false, message: 'Generation is not part of this read-only history test.' } });
  if (path.includes('/coupons/')) {
    couponReads += 1;
    const requestUrl = new URL(url);
    historyRequests.push({ method: route.request().method(), search: requestUrl.search, size: coupons.length });
    resolveFirstRead();
    if (historyDelay) await new Promise(resolve => setTimeout(resolve, historyDelay));
    if (failHistory) return route.fulfill({ status: 503, json: { success: false, message: 'Coupon history service is temporarily unavailable.' } });
    return route.fulfill({ json: { success: true, coupons, generation: { eligible: true, coin_cost: 0, supports_idempotency: true } } });
  }
  if (path.includes('/withdrawals/')) return route.fulfill({ json: { success: true, withdrawals: [] } });
  return route.fulfill({ json: {} });
});

const historyButton = () => page.getByRole('button', { name: 'Coupon History', exact: true });
const dialog = () => page.getByRole('dialog', { name: 'Coupon History' });
const rows = () => page.locator('.ep-history-dialog .ep-coupon-history-row');
const range = () => page.locator('.ep-history-dialog .ep-history-range');
const historyGet = () => page.waitForResponse(response => response.url().includes('/coupons/') && !response.url().includes('/coupons/generate/') && response.request().method() === 'GET');
const refreshButton = () => page.getByRole('button', { name: 'Refresh', exact: true });

async function waitForResourceReady() {
  await page.waitForFunction(() => document.querySelector('.ep-coupon-history-scroll')?.getAttribute('aria-busy') === 'false');
}

async function openHistory() {
  await historyButton().click();
  await dialog().waitFor();
  await waitForResourceReady();
  await page.locator('.ep-history-dialog').evaluate(element => Promise.all(
    element.getAnimations().map(animation => animation.finished.catch(() => {})),
  ));
}

async function closeHistory() {
  await page.getByRole('button', { name: 'Close dialog' }).click();
  await dialog().waitFor({ state: 'detached' });
}

async function setHistory(count) {
  coupons = makeCoupons(count);
  const response = historyGet();
  await refreshButton().click();
  await response;
  await page.waitForFunction(expected => {
    const code = document.querySelector('.ep-coupon-code code')?.textContent;
    const empty = document.querySelector('.ep-coupon-empty')?.textContent;
    return expected === 0 ? empty === 'No coupons generated yet.' : code === `ZP-QA${String(expected).padStart(6, '0')}`;
  }, count);
}

async function inspectViewport(width, height, suffix) {
  await page.setViewportSize({ width, height });
  await openHistory();
  const metrics = await page.locator('.ep-history-dialog').evaluate(element => {
    const rect = element.getBoundingClientRect();
    const body = element.querySelector('.ep-coupon-history-scroll');
    const rowHeights = [...element.querySelectorAll('.ep-coupon-history-row')].map(row => Math.round(row.getBoundingClientRect().height));
    return {
      width: Math.round(rect.width), height: Math.round(rect.height), left: Math.round(rect.left), top: Math.round(rect.top),
      maxWidth: getComputedStyle(element).maxWidth, maxHeight: getComputedStyle(element).maxHeight,
      rowHeights, bodyClientHeight: body.clientHeight, bodyScrollHeight: body.scrollHeight,
      bodyOverflowY: getComputedStyle(body).overflowY, scrollbarWidth: getComputedStyle(body).scrollbarWidth,
    };
  });
  assert.ok(metrics.left >= 0 && metrics.left + metrics.width <= width, `history modal fits at ${width}px`);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, `no page overflow at ${width}px`);
  await page.screenshot({ path: `${output}/coupon-history-${suffix}.png` });
  await closeHistory();
  return metrics;
}

try {
  await page.goto(base + 'dashboard-preview/earnings');
  await page.evaluate(async () => {
    const auth = await import('/src/Services/authSession.js');
    auth.saveAuthSession({ token: 'history-read-only-qa', email: 'coupon-history@example.test' });
    sessionStorage.setItem('af-intro-seen', '1');
  });
  historyDelay = 700;
  await page.goto(base + 'dashboard/earnings');
  await page.locator('.ep-page').waitFor();
  await firstReadStarted;
  await historyButton().click();
  await dialog().waitFor();
  await page.locator('.ep-history-icon-skeleton').first().waitFor();
  assert.equal(await page.locator('.ep-history-dialog .ep-coupon-history-list[aria-hidden="true"] li').count(), 5, 'initial loading uses compact skeleton rows');
  assert.equal(await page.locator('.ep-history-dialog .ep-coupon-history-info code').count(), 0, 'initial loading never renders false coupon records');
  assert.equal(await page.locator('.ep-coupon-history-footer').getAttribute('class').then(value => value.includes('ep-history-footer-loading')), true);
  await page.locator('.ep-coupon-history-list:not([aria-hidden="true"]) .ep-coupon-history-row').first().waitFor({ timeout: 5000 });
  await waitForResourceReady();
  historyDelay = 0;
  assert.equal(await rows().count(), 5, 'the all-record API response is sliced into five frontend rows');
  assert.match(await range().innerText(), /Showing 1–5 of 9/);
  assert.equal(await page.locator('.ep-history-pagination').getAttribute('aria-label'), 'Coupon history pagination');
  assert.equal(await page.getByRole('button', { name: 'Previous page' }).isDisabled(), true);
  assert.equal(await page.getByRole('button', { name: 'Next page' }).isEnabled(), true);
  assert.equal(await page.locator('.ep-history-page-numbers [aria-current="page"]').innerText(), '1');
  const newestCode = makeCoupons(9)[0].coupon_code;
  assert.equal(await page.locator('.ep-coupon-history-row').first().locator('.ep-history-latest').innerText(), 'Latest');
  assert.equal(await page.locator('.ep-coupon-history-row').first().locator('code').innerText(), newestCode);
  assert.equal(await page.locator('.ep-history-dialog .ep-history-latest').count(), 1, 'only the authoritative newest coupon is marked Latest');
  const dateTime = await page.locator('.ep-coupon-history-row').first().locator('time').getAttribute('datetime');
  assert.ok(Number.isFinite(Date.parse(dateTime)), 'dates come from the actual API timestamp');
  verified.push('complete API response, newest ordering, five-record page and authoritative Latest label');

  await page.getByRole('button', { name: 'Next page' }).click();
  await page.waitForFunction(() => document.querySelector('.ep-history-range')?.textContent.includes('Showing 6–9 of 9'));
  assert.equal(await rows().count(), 4);
  assert.equal(await page.locator('.ep-history-dialog .ep-history-latest').count(), 0, 'the first row of page two is not marked Latest');
  assert.equal(await page.getByRole('button', { name: 'Next page' }).isDisabled(), true);
  assert.equal(await page.getByRole('button', { name: 'Previous page' }).isEnabled(), true);
  await page.getByRole('button', { name: 'Previous page' }).click();
  await page.waitForFunction(() => document.querySelector('.ep-history-range')?.textContent.includes('Showing 1–5 of 9'));
  await page.getByRole('button', { name: 'Next page' }).click();
  await closeHistory();
  assert.equal(await historyButton().evaluate(button => button === document.activeElement), true, 'close restores focus to the Coupon History trigger');
  await openHistory();
  assert.equal(await page.locator('.ep-history-page-numbers [aria-current="page"]').innerText(), '1', 'reopening resets pagination to page one');
  assert.equal(await rows().count(), 5);
  verified.push('accurate ranges, pagination boundaries, latest-only page one and reset on reopen');

  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  const copyRow = page.locator('.ep-coupon-history-row').filter({ hasText: newestCode });
  const copyButton = copyRow.getByRole('button', { name: `Copy coupon ${newestCode}` });
  const originalWidth = await copyButton.evaluate(button => button.getBoundingClientRect().width);
  const readsBeforeCopy = couponReads;
  await copyButton.click();
  const copiedButton = page.getByRole('button', { name: `Copied coupon ${newestCode}` });
  await copiedButton.waitFor();
  assert.equal(await page.evaluate(() => navigator.clipboard.readText()), newestCode, 'clipboard receives the exact selected code');
  assert.ok(Math.abs(originalWidth - await copiedButton.evaluate(button => button.getBoundingClientRect().width)) < 1, 'copy feedback does not shift button width');
  assert.equal(couponReads, readsBeforeCopy, 'copy does not make API requests');
  assert.equal(await dialog().isVisible(), true, 'copy leaves history open');
  await page.evaluate(() => Object.defineProperty(navigator, 'clipboard', {
    configurable: true, value: { writeText: async () => { throw new Error('simulated clipboard denial'); } },
  }));
  await copyRow.getByRole('button', { name: `Copied coupon ${newestCode}` }).click();
  await page.getByText('Select and copy the code.', { exact: true }).waitFor();
  assert.equal(couponReads, readsBeforeCopy, 'clipboard failure does not make API requests');
  assert.equal(await dialog().isVisible(), true);
  await closeHistory();
  verified.push('clipboard success, failure, independent row state, stable button width and no API reads');

  const countCases = [0, 1, 4, 5, 6, 9, 10, 50];
  const countResults = {};
  for (const count of countCases) {
    await setHistory(count);
    await openHistory();
    const expectedRows = Math.min(count, 5);
    assert.equal(await rows().count(), expectedRows, `${count} records render ${expectedRows} rows on page one`);
    assert.equal(await page.locator('.ep-history-pagination').count(), count > 5 ? 1 : 0, `${count} records show only necessary pagination`);
    assert.equal(await page.locator('.ep-history-dialog .ep-history-latest').count(), count ? 1 : 0, `${count} records identify one latest item when present`);
    assert.equal((await page.locator('.ep-history-dialog .ep-coupon-count').innerText()).trim(), `${count.toLocaleString('en-IN')} ${count === 1 ? 'coupon' : 'coupons'} generated`);
    assert.match(await range().innerText(), count ? new RegExp(`Showing 1–${Math.min(count, 5)} of ${count}`) : /^Showing 0 of 0$/);
    if (count === 0) {
      assert.equal(await page.getByRole('heading', { name: 'No coupons generated yet' }).count(), 1);
      assert.equal(await page.getByText('Coupons you generate will appear here.').count(), 1);
    }
    if (count === 50) {
      assert.equal(await page.getByRole('button', { name: 'Previous page' }).isDisabled(), true);
      assert.equal(await page.getByRole('button', { name: 'Page 10' }).count(), 1);
      assert.equal(await page.locator('.ep-history-page-gap').count(), 1, 'large collections use compact ellipsis pagination');
      await page.getByRole('button', { name: 'Page 10' }).click();
      await page.waitForFunction(() => document.querySelector('.ep-history-range')?.textContent.includes('Showing 46–50 of 50'));
      assert.equal(await rows().count(), 5);
      assert.equal(await page.getByRole('button', { name: 'Next page' }).isDisabled(), true);
      await page.getByRole('button', { name: 'Previous page' }).click();
      await page.waitForFunction(() => document.querySelector('.ep-history-range')?.textContent.includes('Showing 41–45 of 50'));
    }
    countResults[count] = { rows: expectedRows, range: await range().innerText() };
    await closeHistory();
  }
  verified.push('zero, one, four, five, six, nine, ten and 50-record pagination/empty-state cases');

  await setHistory(9);
  failHistory = true;
  const failedRefresh = historyGet();
  await refreshButton().click();
  await failedRefresh;
  await openHistory();
  await page.locator('.ep-history-refresh-issue').waitFor();
  assert.equal(await rows().count(), 5, 'background request failure retains confirmed coupons');
  assert.match(await page.locator('.ep-history-refresh-issue').innerText(), /Coupon history service is temporarily unavailable/);
  failHistory = false;
  const retryResponse = historyGet();
  await page.locator('.ep-history-refresh-issue').getByRole('button', { name: 'Retry' }).click();
  await retryResponse;
  await page.locator('.ep-history-refresh-issue').waitFor({ state: 'detached' });
  assert.equal(await rows().count(), 5, 'successful retry preserves the list and selected page');
  verified.push('background refresh errors preserve confirmed rows and Retry revalidates successfully');
  await closeHistory();

  const viewportMetrics = {};
  for (const [width, height, suffix] of [
    [320, 720, '320'], [375, 812, '375'], [390, 844, 'mobile'], [768, 900, '768'],
    [1024, 900, '1024'], [1366, 900, '1366'], [1440, 1000, 'desktop'], [1920, 1080, '1920'],
  ]) {
    viewportMetrics[width] = await inspectViewport(width, height, suffix);
  }
  assert.ok(viewportMetrics[1440].width <= 540, 'desktop modal stays within the 540px maximum');
  assert.ok(viewportMetrics[1440].height < 600, 'five records fit in a compact content-driven dialog on desktop');
  assert.equal(viewportMetrics[1440].bodyScrollHeight <= viewportMetrics[1440].bodyClientHeight, true, 'five records do not force internal scrolling on desktop');
  verified.push('responsive modal geometry, compact five-row fit, scroll containment and no horizontal overflow');

  // A very short viewport must leave the header and footer visible while only the list scrolls.
  await page.setViewportSize({ width: 390, height: 480 });
  await openHistory();
  const shortViewport = await page.locator('.ep-history-dialog').evaluate(element => {
    const rect = element.getBoundingClientRect();
    const list = element.querySelector('.ep-coupon-history-scroll');
    const header = element.querySelector('.ep-coupon-history-heading').getBoundingClientRect();
    const footer = element.querySelector('.ep-coupon-history-footer').getBoundingClientRect();
    return { modalHeight: Math.round(rect.height), headerTop: Math.round(header.top), footerBottom: Math.round(footer.bottom), clientHeight: list.clientHeight, scrollHeight: list.scrollHeight };
  });
  assert.ok(shortViewport.modalHeight <= 480, 'short viewport modal stays onscreen');
  assert.ok(shortViewport.footerBottom <= 480, 'pagination footer remains visible');
  assert.ok(shortViewport.scrollHeight > shortViewport.clientHeight, 'only the list scrolls when five records exceed the short viewport budget');
  await page.screenshot({ path: `${output}/coupon-history-short-mobile.png` });
  await page.keyboard.press('Escape');
  await dialog().waitFor({ state: 'detached' });
  assert.equal(await historyButton().evaluate(button => button === document.activeElement), true, 'Escape closes and restores focus');
  assert.equal(await page.evaluate(() => document.documentElement.style.overflow), '', 'closing releases the document scroll lock');
  verified.push('short-height mobile scrolling, keyboard dismissal, focus restoration and scroll-lock cleanup');

  assert.ok(historyRequests.every(request => !new URLSearchParams(request.search).has('page') && !new URLSearchParams(request.search).has('page_size')), 'no unsupported pagination parameters are sent');
  assert.deepEqual(errors, []);
  await writeFile(`${output}/results.json`, JSON.stringify({
    apiContract: 'GET returns the complete coupons array ordered newest first; no pagination parameters or metadata',
    recordCounts: countResults,
    viewportMetrics,
    shortViewport,
    historyReads: couponReads,
    historyRequests,
    errors,
    verified,
  }, null, 2));
} finally {
  await browser.close();
  await server.close();
}
