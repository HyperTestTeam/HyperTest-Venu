import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { createServer } from 'vite';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'file:///C:/Users/DELL/.agents/skills/gstack/node_modules/playwright/index.mjs');
const server = await createServer({ server: { host: '127.0.0.1', port: 5192, hmr: false } });
await server.listen();
const base = server.resolvedUrls.local[0];
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const output = process.env.EARNINGS_QA_OUTPUT || 'design/earnings-refinement';
await mkdir(output, { recursive: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
const errors = [];
page.on('pageerror', error => errors.push(error.message));
let zero = false, large = false, readDelay = 0, fail = '', withdrawalPosts = 0, couponPosts = 0, unknown = false;
let couponEligibility = true, couponPostDelay = 0, couponReadDelay = 0, couponReject = false, couponRequest = null;
let walletIntegrity = 'reconciled', staleCouponSnapshot = false;
let generated = [], withdrawals = [];
let walletReads = 0, couponReads = 0, coinBalance = 250, coinEntries;
let withdrawalStatus = 'PENDING';
const summary = () => ({ total_earnings: zero ? '0.00' : large ? '123456789012.34' : '15480.75', available_balance: zero ? '0.00' : large ? '123456780000.34' : '12480.25', pending_withdrawal: zero ? '0.00' : '500.50', withdrawn_balance: zero ? '0.00' : '2500.00' });
await page.route('**/*', async route => {
  const url = route.request().url();
  if (url.includes('/api/v1/')) {
    const path = new URL(url).pathname;
    if (fail && path.includes(fail)) return route.fulfill({ status: 500, json: { message: 'Test service unavailable' } });
    if (path.includes('/auth/session/') || path.includes('/auth/refresh/')) return route.fulfill({ status: 404, json: {} });
    let data = {};
    if (path.includes('/my-account/')) data = { email: 'earnings@example.test', full_name: 'Test Member', email_verified: true, mobile_number: '9876543210', membership_id: 'ZP-MEM-000001', membership_status: 'ACTIVE', id: 1 };
    else if (path.includes('/earnings/')) {
      data = route.request().headers().authorization?.includes('qa-second') ? { total_earnings:'42.00', available_balance:'42.00', pending_withdrawal:'0.00', withdrawn_balance:'0.00' } : summary();
      if (readDelay) await new Promise(resolve => setTimeout(resolve, readDelay));
    }
    else if (path.includes('/coupon-coins/')) {
      walletReads++;
      data = { success: true, balance: zero ? 0 : coinBalance, balance_integrity: walletIntegrity, transactions: zero ? [] : coinEntries || [{ id: 1, type: 'CREDIT', amount: 250, balance_after: 250, description: 'Referral reward', created_at: '2026-12-17T10:00:00Z' }] };
    }
    else if (path.includes('/coupons/generate/')) {
      couponPosts++;
      couponRequest = {
        method: route.request().method(),
        body: route.request().postDataJSON(),
        authenticated: Boolean(route.request().headers().authorization),
      };
      if (couponPostDelay) await new Promise(resolve => setTimeout(resolve, couponPostDelay));
      if (couponReject) return route.fulfill({ status: 400, json: { success: false, message: 'Coupon generation was rejected by the test API.' } });
      generated = [{ id: couponPosts, coupon_code: 'ZP-QATEST1234', created_at: '2026-12-18T10:00:00Z' }];
      data = { success: true, message: 'Coupon generated successfully.', coupon: generated[0] };
    } else if (path.includes('/coupons/')) {
      couponReads++;
      const couponSnapshot = staleCouponSnapshot ? [] : generated;
      if (couponReadDelay) await new Promise(resolve => setTimeout(resolve, couponReadDelay));
      data = { success: true, coupons: couponSnapshot };
      if (couponEligibility !== null) data.generation = { eligible: couponEligibility, coin_cost: 0, supports_idempotency: true };
    }
    else if (path.includes('/withdrawals/')) {
      if (route.request().method() === 'POST') {
        withdrawalPosts++;
        if (unknown) return route.abort('timedout');
        const body = route.request().postDataJSON();
        assert.equal(body.amount, '10.25');
        const withdrawal = { id: withdrawalPosts, amount: body.amount, payment_method: body.payment_method, status: withdrawalStatus, payout_reference: 'qa-reference-' + withdrawalPosts, created_at: '2026-12-18T10:00:00Z' };
        withdrawals = [withdrawal, ...withdrawals];
        if (withdrawalStatus === 'FAILED') return route.fulfill({ status: 502, json: { success: false, withdrawal: { ...withdrawal, failure_reason: 'Simulated payout rejection' } } });
        data = { success: true, withdrawal };
      } else data = { success: true, withdrawals };
    }
    return route.fulfill({ json: data });
  }
  return url.startsWith(base) ? route.continue() : route.abort();
});
try {
  await page.goto(base + 'dashboard-preview/earnings');
  await page.evaluate(async () => {
    const auth = await import('/src/Services/authSession.js');
    auth.saveAuthSession({ token: 'local-qa-token', email: 'earnings@example.test' });
    sessionStorage.setItem('af-intro-seen', '1');
    sessionStorage.setItem('af-sidebar-scroll', '200');
  });
  await page.goto(base + 'dashboard/earnings');
  await page.locator('.z-my-earnings').waitFor();
  await page.waitForTimeout(1200);
  assert.equal(await page.locator('.ep-success-particle').count(), 0, 'success particles do not appear on initial page load');
  const before = process.argv.includes('--before');
  for (const width of before ? [1440, 390] : [320, 360, 375, 390, 414, 480, 768, 820, 1024, 1280, 1366, 1440, 1920]) {
    await page.setViewportSize({ width, height: 1000 });
    await page.screenshot({ path: `${output}/${before ? 'before' : 'after'}-${width}.png`, fullPage: true });
    if (!before) assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, `overflow at ${width}`);
  }
  if (!before) {
    await page.getByRole('button', { name: 'Refresh', exact: true }).waitFor();
    const withdraw = () => page.getByRole('button', { name: 'Withdraw', exact: true });
    if (!process.argv.includes('--skip-sidebar-scroll-check')) {
      await page.setViewportSize({ width: 1440, height: 590 });
      await page.locator('.af-sidebar-navigation').evaluate(node => { node.scrollTop = 160; });
      assert.ok(await page.locator('.af-sidebar-navigation').evaluate(node => node.scrollTop > 0));
      assert.ok(await page.locator('.af-sidebar').evaluate(node => {
        const profile = node.querySelector('.af-welcome').getBoundingClientRect();
        const sidebar = node.getBoundingClientRect();
        return profile.top >= sidebar.top && profile.bottom < sidebar.bottom;
      }));
    }
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.locator('.af-earnings-trigger').click();
    const headerValues = await page.locator('.af-earnings-rows').innerText();
    for (const label of ['Withdrawn', 'Available balance', 'Pending withdrawal']) assert.ok(headerValues.includes(label));
    assert.ok(headerValues.includes('₹12,480.25'));
    await page.keyboard.press('Escape');
    await page.getByRole('tab', { name: 'Withdrawals', exact: true }).focus();
    await page.keyboard.press('ArrowRight');
    await page.getByText('Referral reward', { exact: true }).waitFor();
    assert.equal(await page.getByRole('tab', { name: 'Coupon Coins' }).getAttribute('aria-selected'), 'true');
    await page.keyboard.press('Home');
    await page.getByText('No withdrawals yet', { exact: true }).waitFor();
    const refresh = page.getByRole('button', { name: 'Refresh', exact: true });
    const finishRefresh = () => page.waitForFunction(() => document.querySelector('.ep-refresh button')?.getAttribute('aria-busy') !== 'true');
    coinEntries = [{ id: 1, type: 'CREDIT', amount: 250, balance_after: 1, description: 'QA mismatch in detail rows', created_at: '2026-12-17T10:00:00Z' }];
    walletIntegrity = 'reconciled';
    await refresh.click(); await finishRefresh();
    assert.equal(await page.locator('#ep-coupon-wallet-warning').count(), 0, 'a reconciled API state is authoritative over a mismatching display row');
    walletIntegrity = 'review_required';
    await refresh.click(); await finishRefresh();
    assert.match(await page.locator('#ep-coupon-wallet-warning').innerText(), /needs review/);
    assert.equal(await page.locator('.ep-coupon-action button').isEnabled(), true, 'wallet review does not block independent coupon generation');
    walletIntegrity = 'reconciled';
    coinEntries = null;
    couponEligibility = false;
    await refresh.click(); await finishRefresh();
    assert.equal(await page.locator('.ep-coupon-action').getByRole('button', { name: 'Generate Coupon', exact: true }).isDisabled(), true);
    assert.equal(await page.locator('#ep-coupon-ineligible').innerText(), 'Your account is not currently eligible to generate a coupon.');
    couponEligibility = null;
    await refresh.click(); await finishRefresh();
    assert.equal(await page.locator('.ep-coupon-action').getByRole('button', { name: 'Generate Coupon', exact: true }).isEnabled(), true, 'missing optional eligibility metadata does not block the supported POST');

    couponReadDelay = 800;
    staleCouponSnapshot = true;
    const staleCouponRequest = page.waitForRequest(request => request.url().includes('/coupons/') && !request.url().includes('/coupons/generate/') && request.method() === 'GET');
    await page.locator('.ep-coupon-buttons').getByRole('button', { name: 'Coupon History', exact: true }).click();
    await staleCouponRequest;
    await page.getByRole('button', { name: 'Close dialog' }).click();
    couponReadDelay = 0;
    staleCouponSnapshot = false;
    const beforeGeneration = [walletReads, couponReads];
    const generateButton = page.locator('.ep-coupon-action').getByRole('button', { name: 'Generate Coupon', exact: true });
    const couponPostResponse = page.waitForResponse(response => response.url().includes('/coupons/generate/') && response.request().method() === 'POST');
    const couponHistoryRefresh = page.waitForResponse(response => response.url().includes('/coupons/') && !response.url().includes('/coupons/generate/') && response.request().method() === 'GET');
    const walletRefresh = page.waitForResponse(response => response.url().includes('/coupon-coins/') && response.request().method() === 'GET');
    couponPostDelay = 250;
    await generateButton.evaluate(button => { button.click(); button.click(); });
    const generatingButton = page.locator('.ep-coupon-action').getByRole('button', { name: 'Generating…', exact: true });
    await generatingButton.waitFor();
    assert.equal(await generatingButton.isDisabled(), true);
    assert.equal(await page.locator('.ep-coupon-dialog').count(), 0, 'generation has no dismissible preflight dialog');
    assert.equal(couponPosts, 1, 'rapid duplicate clicks submit only one POST');
    await couponPostResponse;
    await page.locator('.ep-coupon-success-dialog').getByRole('heading', { name: 'Coupon generated!' }).waitFor();
    await page.locator('.ep-coupon-success-dialog').getByText('ZP-QATEST1234', { exact: true }).waitFor();
    await page.getByText('Your new coupon is ready to copy.', { exact: true }).waitFor();
    couponPostDelay = 0;
    assert.equal(couponPosts, 1);
    const burstState = await page.locator('.ep-success-burst').evaluate(burst => ({
      count: burst.children.length,
      hiddenFromAssistiveTechnology: burst.getAttribute('aria-hidden') === 'true',
      pointerEvents: getComputedStyle(burst).pointerEvents,
      overflow: getComputedStyle(burst).overflow,
      particleAnimation: getComputedStyle(burst.firstElementChild).animationName,
      particleIterations: getComputedStyle(burst.firstElementChild).animationIterationCount,
      modalAnimation: getComputedStyle(document.querySelector('.ep-coupon-success-dialog')).animationName,
      iconAnimation: getComputedStyle(document.querySelector('.ep-coupon-success-dialog .ep-icon-success')).animationName,
      codeBelowBurst: burst.getBoundingClientRect().bottom <= document.querySelector('.ep-generated-coupon').getBoundingClientRect().top,
    }));
    assert.equal(burstState.count, 26, 'one confirmed generation mounts one 26-particle celebration burst');
    assert.equal(burstState.hiddenFromAssistiveTechnology, true);
    assert.equal(burstState.pointerEvents, 'none');
    assert.equal(burstState.overflow, 'visible');
    assert.equal(burstState.particleAnimation, 'ep-coupon-particle-celebrate');
    assert.equal(burstState.particleIterations, '1');
    assert.equal(burstState.modalAnimation, 'ep-coupon-modal-in');
    assert.equal(burstState.iconAnimation, 'ep-coupon-check-in');
    assert.equal(burstState.codeBelowBurst, true, 'the decorative region stays above the coupon code');
    await page.waitForTimeout(220);
    const visibleParticleOpacity = await page.locator('.ep-success-particle').evaluateAll(particles =>
      Math.max(...particles.map(particle => Number.parseFloat(getComputedStyle(particle).opacity)))
    );
    assert.ok(visibleParticleOpacity > 0.2, 'the burst becomes visibly apparent around the success mark');
    await page.screenshot({ path: `${output}/coupon-success-burst-desktop.png` });
    await Promise.all([couponHistoryRefresh, walletRefresh]);
    await page.getByRole('button', { name: 'Generate Coupon', exact: true }).waitFor();
    assert.equal(couponRequest.method, 'POST');
    assert.equal(couponRequest.authenticated, true);
    assert.match(couponRequest.body.idempotency_key, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i);
    assert.ok(walletReads > beforeGeneration[0], 'generation revalidates wallet integrity and balance');
    assert.ok(couponReads > beforeGeneration[1], 'generation refreshes Coupon History');
    await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
    const dialogCopy = page.locator('.ep-coupon-success-dialog .ep-generated-coupon .ep-copy .ep-button');
    const copyWidth = await dialogCopy.evaluate(button => button.getBoundingClientRect().width);
    await dialogCopy.click();
    await page.getByRole('button', { name: 'Copied coupon ZP-QATEST1234' }).waitFor();
    assert.equal(await page.evaluate(() => navigator.clipboard.readText()), 'ZP-QATEST1234');
    assert.equal(await page.locator('.ep-coupon-success-dialog').isVisible(), true, 'copy keeps the success dialog open');
    assert.match(await dialogCopy.getAttribute('class'), /ep-is-copied/);
    const copiedWidth = await dialogCopy.evaluate(button => button.getBoundingClientRect().width);
    assert.ok(Math.abs(copyWidth - copiedWidth) < 1, 'copy feedback does not change button width');
    await page.screenshot({ path: `${output}/coupon-success-desktop.png` });
    await page.locator('.ep-success-particle').last().waitFor({ state: 'detached', timeout: 3000 });
    assert.equal(await page.locator('.ep-success-particle').count(), 0, 'particles are removed after the 2s celebration finishes');
    await page.locator('.ep-coupon-success-dialog').getByRole('button', { name: 'Done', exact: true }).click();
    await page.locator('.ep-coupon-code code').getByText('ZP-QATEST1234', { exact: true }).waitFor();
    await page.locator('.ep-coupon-result').getByRole('button', { name: 'Copy coupon code' }).waitFor();
    const readsBeforeCopyFailure = [walletReads, couponReads];
    await page.evaluate(() => Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: async () => { throw new Error('simulated clipboard denial'); } },
    }));
    await page.locator('.ep-coupon-result').getByRole('button', { name: 'Copy coupon code' }).click();
    await page.getByText('Select and copy the code.', { exact: true }).waitFor();
    assert.deepEqual([walletReads, couponReads], readsBeforeCopyFailure, 'clipboard failures do not trigger API reads');
    await page.locator('.ep-coupon-buttons').getByRole('button', { name: 'Coupon History', exact: true }).click();
    await page.locator('.ep-history-dialog').getByText('ZP-QATEST1234', { exact: true }).waitFor();
    await page.getByRole('button', { name: 'Close dialog' }).click();
    await page.goto(base + 'dashboard');
    await page.goto(base + 'dashboard/earnings');
    await page.locator('.ep-coupon-code code').getByText('ZP-QATEST1234', { exact: true }).waitFor();
    await page.reload();
    await page.locator('.ep-coupon-code code').getByText('ZP-QATEST1234', { exact: true }).waitFor();
    walletIntegrity = 'review_required';
    await refresh.click(); await finishRefresh();
    assert.match(await page.locator('#ep-coupon-wallet-warning').innerText(), /generation remains available/);
    assert.equal(await page.locator('.ep-coupon-action button').isEnabled(), true);
    await page.screenshot({ path: `${output}/coupon-card-desktop.png` });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.screenshot({ path: `${output}/coupon-card-mobile.png`, fullPage: true });
    await page.setViewportSize({ width: 1440, height: 900 });

    await page.emulateMedia({ reducedMotion: 'reduce' });
    const reducedMotionResponse = page.waitForResponse(response => response.url().includes('/coupons/generate/') && response.request().method() === 'POST');
    await page.locator('.ep-coupon-action').getByRole('button', { name: 'Generate Coupon', exact: true }).click();
    await reducedMotionResponse;
    await page.locator('.ep-coupon-success-dialog').getByRole('heading', { name: 'Coupon generated!' }).waitFor();
    const reducedMotionState = await page.locator('.ep-coupon-success-dialog').evaluate(dialog => ({
      modalAnimation: getComputedStyle(dialog).animationName,
      iconAnimation: getComputedStyle(dialog.querySelector('.ep-icon-success')).animationName,
      burstDisplay: getComputedStyle(dialog.querySelector('.ep-success-burst')).display,
    }));
    assert.deepEqual(reducedMotionState, { modalAnimation: 'none', iconAnimation: 'none', burstDisplay: 'none' });
    await page.screenshot({ path: `${output}/coupon-success-reduced-motion.png` });
    await page.getByRole('button', { name: 'Close dialog' }).click();
    assert.equal(await page.locator('.ep-coupon-action button').evaluate(button => document.activeElement === button), true, 'closing restores focus to Generate Coupon');
    assert.equal(await page.locator('.ep-success-particle').count(), 0, 'closing removes any remaining decoration');
    await page.emulateMedia({ reducedMotion: 'no-preference' });

    couponReject = true;
    await page.locator('.ep-coupon-action').getByRole('button', { name: 'Generate Coupon', exact: true }).click();
    await page.getByText('Coupon generation was rejected by the test API.', { exact: true }).waitFor();
    assert.equal(await page.locator('.ep-coupon-dialog').count(), 0, 'failed generation does not leave a stale dialog open');
    assert.equal(await page.locator('.ep-success-particle').count(), 0, 'failed generation never mounts the success burst');
    couponReject = false;
    if (process.argv.includes('--coupon-only')) {
      await writeFile(`${output}/results.json`, JSON.stringify({
        widths: [320, 360, 375, 390, 414, 480, 768, 820, 1024, 1280, 1366, 1440, 1920],
        errors,
        couponPosts,
        walletReads,
        couponReads,
        verified: [
          'wallet warning follows the authoritative integrity status',
          'wallet review does not block coupon generation',
          'explicit coupon denial blocks while missing metadata allows generation',
          'one authenticated idempotent POST per action',
          'pending state is visible without a dismissible pre-generation modal',
          'stale Coupon History response cannot erase the confirmed coupon',
          'success dialog shows the response coupon and Copy works',
          'success burst, mark and modal animate once in a contained region',
          'particles clean up after animation and dialog dismissal',
          'reduced-motion preference disables all success motion',
          'copy feedback changes icon without changing button width',
          'clipboard failure is handled without API reads',
          'latest coupon remains visible after modal close, route navigation and page refresh',
          'Coupon History contains the newly generated coupon',
          'generation failures show the server message and allow retry',
          'responsive layout has no horizontal overflow at tested widths',
        ],
      }, null, 2));
      assert.deepEqual(errors, []);
    } else {
    await withdraw().click();
    await page.getByLabel('Withdrawal amount (INR)').fill('1.001');
    await page.getByRole('button', { name: 'Continue', exact: true }).click();
    await page.getByText('Enter an amount greater than zero with up to two decimal places.', { exact: true }).waitFor();
    await page.getByLabel('Withdrawal amount (INR)').fill('10.25');
    await page.getByRole('button', { name: 'Continue', exact: true }).click();
    await page.getByLabel('UPI ID', { exact: true }).fill('qa@bank');
    await page.getByRole('button', { name: 'Continue', exact: true }).click();
    await page.getByText('q••••@bank', { exact: true }).waitFor();
    assert.equal(await page.locator('dialog').innerText().then(text => text.includes('qa@bank')), false);
    await page.screenshot({ path: `${output}/withdrawal-review-desktop.png` });
    await page.setViewportSize({ width: 320, height: 480 });
    assert.equal(await page.getByRole('button', {name:'Close dialog'}).evaluate(e => getComputedStyle(e).position), 'absolute');
    await page.screenshot({ path: `${output}/withdrawal-review-mobile.png` });
    assert.ok(await page.locator('dialog').evaluate(e => e.getBoundingClientRect().right <= innerWidth));
    const last = page.getByRole('button', { name: 'Confirm request', exact: true });
    await last.focus(); await page.keyboard.press('Tab');
    assert.equal(await page.evaluate(() => document.activeElement.getAttribute('aria-label')), 'Close dialog');
    await page.getByRole('button', { name: 'Close dialog' }).focus(); await page.keyboard.press('Shift+Tab');
    assert.equal(await page.evaluate(() => document.activeElement.textContent), 'Confirm request');
    await last.evaluate(button => { button.form.requestSubmit(); button.form.requestSubmit(); });
    await page.locator('dialog').getByText('PENDING', { exact: true }).waitFor();
    assert.equal(withdrawalPosts, 1);
    await page.getByRole('button', { name: 'Done', exact: true }).click();
    await page.waitForTimeout(200);
    assert.equal(await withdraw().evaluate(e => e === document.activeElement), true);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.locator('.ep-table').getByText('qa-reference-1', { exact: true }).waitFor();
    assert.equal(await page.locator('.ep-pagination').count(), 0);
    for (const status of ['SUCCESS', 'FAILED']) {
      withdrawalStatus = status;
      await withdraw().click();
      await page.getByLabel('Withdrawal amount (INR)').fill('10.25');
      await page.getByRole('button', { name: 'Continue', exact: true }).click();
      assert.equal(await page.getByRole('radio', { name: /Bank Account/ }).isDisabled(), true);
      await page.getByLabel('UPI ID', { exact: true }).fill('qa@bank');
      await page.getByRole('button', { name: 'Continue', exact: true }).click();
      await page.getByRole('button', { name: 'Confirm request', exact: true }).click();
      await page.locator('dialog').getByText(status, { exact: true }).waitFor();
      await page.getByRole('button', { name: 'Done', exact: true }).click();
      await page.locator('dialog').waitFor({state:'hidden'});
    }
    await page.screenshot({ path: `${output}/populated-desktop.png`, fullPage: true });
    await page.context().setOffline(true);
    await page.getByText('You’re offline.', { exact: false }).waitFor();
    assert.equal(await withdraw().isDisabled(), true);
    assert.equal(await page.locator('.ep-amount').innerText(), '—');
    assert.equal(await page.locator('.af-earnings-total').innerText(), 'Offline');
    await page.screenshot({ path: `${output}/offline.png`, fullPage: true });
    await page.context().setOffline(false);
    await page.waitForFunction(() => document.querySelector('.ep-amount')?.textContent.includes('12,480.25'));
    fail = '/coupon-coins/';
    await page.getByRole('button', { name: 'Refresh', exact: true }).click();
    await page.locator('.ep-coins').getByRole('alert').waitFor();
    assert.match(await page.locator('.ep-amount').innerText(), /12,480\.25/);
    fail = '';
    await page.locator('.ep-coins').getByRole('button', { name: 'Try again' }).click();
    await page.waitForFunction(() => document.querySelector('.ep-coin-amount')?.textContent.includes('250'));
    zero = true;
    await page.getByRole('button', { name: 'Refresh', exact: true }).click();
    await page.waitForFunction(() => document.querySelector('.ep-amount')?.textContent.includes('0.00'));
    assert.equal(await withdraw().isDisabled(), true);
    assert.equal(await page.getByRole('button', { name: 'Generate Coupon', exact: true }).isEnabled(), true);
    await page.screenshot({ path: `${output}/zero-desktop.png`, fullPage: true });
    zero = false;
    await page.getByRole('button', { name: 'Refresh', exact: true }).click();
    await withdraw().waitFor();
    await page.waitForFunction(() => !document.querySelector('.ep-available button').disabled);
    for (const size of [{width:820,height:390},{width:390,height:820},{width:1440,height:900}]) {
      await page.setViewportSize(size);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
    }
    await page.evaluate(() => { document.documentElement.style.zoom = '2'; });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, '200% CSS zoom');
    await page.evaluate(() => {
      document.documentElement.style.zoom = '';
      const nodes = [...document.querySelectorAll('.ep-page, .ep-page *')];
      const sizes = nodes.map(e => parseFloat(getComputedStyle(e).fontSize));
      nodes.forEach((e, i) => { e.dataset.originalFont = e.style.fontSize; e.style.fontSize = `${sizes[i] * 2}px`; });
    });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, 'text resize');
    await page.evaluate(() => { document.querySelectorAll('[data-original-font]').forEach(e => { e.style.fontSize = e.dataset.originalFont; delete e.dataset.originalFont; }); });
    await withdraw().click(); await page.keyboard.press('Escape');
    await page.waitForTimeout(200);
    assert.equal(await page.locator('dialog').count(), 0);
    await withdraw().click(); await page.goBack();
    await page.waitForTimeout(200);
    assert.equal(await page.locator('dialog').count(), 0);
    unknown = true;
    await withdraw().click();
    await page.getByLabel('Withdrawal amount (INR)').fill('10');
    await page.getByRole('button', { name: 'Continue', exact: true }).click();
    await page.getByLabel('UPI ID', { exact: true }).fill('qa@bank');
    await page.getByRole('button', { name: 'Continue', exact: true }).click();
    await page.getByRole('button', { name: 'Confirm request', exact: true }).click();
    await page.getByText('The request outcome is unknown.', { exact: false }).waitFor();
    assert.equal(await page.getByRole('button', { name: 'Confirm request', exact: true }).isDisabled(), true);
    assert.equal(withdrawalPosts, 4);
    await page.getByRole('button', { name: 'Close dialog' }).click();
    await page.waitForTimeout(200);
    await page.reload();
    await page.locator('.ep-page').waitFor();
    assert.equal(await withdraw().isDisabled(), true, 'unknown lock survives reload');
    await page.screenshot({ path: `${output}/unknown-outcome.png`, fullPage: true });
    large = true;
    await page.getByRole('button', { name: 'Refresh', exact: true }).click();
    await page.waitForFunction(() => document.querySelector('.ep-amount')?.textContent.includes('1,23,45,67,80,000.34'));
    await page.setViewportSize({width:320,height:720});
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, 'long currency reflow');
    await page.screenshot({ path: `${output}/long-currency-mobile.png` });
    large = false;
    fail = '/earnings/';
    await page.getByRole('button', { name: 'Refresh', exact: true }).click();
    await page.locator('.ep-summary-section').getByRole('alert').waitFor();
    assert.equal(await page.locator('.ep-amount').innerText(), '—');
    assert.equal(await page.locator('.af-earnings-total').innerText(), 'Unavailable');
    fail = '';
    await page.locator('.ep-summary-section').getByRole('button', {name:'Try again'}).click();
    await page.waitForFunction(() => document.querySelector('.ep-amount')?.textContent.includes('12,480.25'));
    withdrawals = Array.from({length:12}, (_,i) => ({id:i+10,amount:'12.50',payment_method:'BANK',status:i%2?'FAILED':'SUCCESS',payout_reference:'qa-long-reference-'.repeat(10),created_at:'2026-12-18T10:00:00Z'}));
    await page.getByRole('button', { name: 'Refresh', exact: true }).click();
    await page.getByText('Page 1 of 3', {exact:true}).waitFor();
    await page.getByRole('button', {name:'Next',exact:true}).click();
    await page.getByText('Page 2 of 3', {exact:true}).waitFor();
    assert.equal(await page.locator('.ep-table tbody tr').count(),5);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, 'long history references');
    coinBalance = 1000;
    const credit = { id: 1, type: 'CREDIT', amount: 2000, balance_after: 2000, description: 'Membership coins', created_at: '2026-12-17T10:00:00Z' };
    coinEntries = [credit];
    await page.getByRole('button', { name: 'Refresh', exact: true }).click();
    await page.getByText('Your wallet balance differs', { exact: false }).waitFor();
    await page.getByRole('tab', {name:'Coupon Coins'}).click();
    assert.equal(await page.locator('.ep-table tbody tr').count(), 1);
    coinEntries = [credit, { id: 2, type: 'DEBIT', amount: 1000, balance_after: 1000, description: 'Recorded redemption', created_at: '2026-12-18T10:00:00Z' }];
    await page.getByRole('button', { name: 'Refresh', exact: true }).click();
    await page.getByText('Recorded redemption', {exact:true}).waitFor();
    assert.match(await page.locator('.ep-table tbody tr').first().innerText(), /−1,000/);
    assert.equal(await page.getByText('Your wallet balance differs', {exact:false}).count(), 0);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.locator('.ep-history').scrollIntoViewIfNeeded();
    await page.screenshot({ path: `${output}/after-mobile-history.png` });
    // Slow old-account data cannot replace the next account's balance.
    readDelay = 500;
    await page.getByRole('button', { name: 'Refresh', exact: true }).click();
    await page.evaluate(async () => { const auth = await import('/src/Services/authSession.js'); auth.saveAuthSession({ token:'qa-second', email:'second@example.test' }); });
    await page.waitForFunction(() => document.querySelector('.ep-amount')?.textContent === '₹42.00');
    await page.waitForTimeout(700);
    assert.equal(await page.locator('.ep-amount').innerText(),'₹42.00');
    await page.evaluate(async () => { const auth = await import('/src/Pages/Dashboard/DashboardCompat.jsx'); auth.clearAuthSession(); });
    await page.waitForTimeout(250);
    assert.equal(await page.locator('.ep-amount').count(),0,'logout removes financial page');
    await writeFile(`${output}/results.json`, JSON.stringify({
      widths: [320,360,375,390,414,480,768,820,1024,1280,1440,1920], errors, withdrawalPosts, couponPosts,
      verified: ['no horizontal page overflow', 'portrait and landscape', '200% CSS zoom and doubled module text',
        'long currency and transaction references', 'sidebar profile remains visible while navigation scrolls',
        'navbar and page balance labels and values', 'zero balance eligibility', 'independent errors and retry',
        'coupon generation with missing optional eligibility metadata, explicit denial and backend rejection',
        'authenticated idempotent POST, duplicate-click prevention, history revalidation and clipboard', 'coin ledger mismatch, credit and debit',
        'amount validation and masked review', 'unavailable bank method', 'single POST on repeated submit',
        'PENDING, SUCCESS and FAILED server responses', 'unknown outcome lock across reload',
        'keyboard tabs and dialog focus containment', 'Escape and focus restoration', 'browser Back', 'offline and reconnect',
        'history pagination with single-page controls hidden', 'account switching with stale response', 'logout']
    }, null, 2));
    assert.deepEqual(errors, []);
    }
  }
} finally { await browser.close(); await server.close(); }
