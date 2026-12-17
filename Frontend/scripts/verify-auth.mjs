// Real isolated Chrome process restart. All backend responses below are test fixtures.
const { chromium } = await import(process.argv[2] || 'file:///C:/Users/DELL/.agents/skills/gstack/node_modules/playwright/index.mjs');
import { createServer } from 'vite';
import { mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import assert from 'node:assert/strict';
const server = await createServer({ server: { host: '127.0.0.1', port: 5198, strictPort: true }, logLevel: 'error' });
const base = 'http://127.0.0.1:5198';
const report = { kind: 'Real headless Chrome process restart with on-disk profile; intercepted backend fixtures, no live OTP/OAuth/payments', checks: [], errors: [] };
let context, refreshes = 0, logouts = 0, status = 200, delay = 0, legacy = false, sessionCalls = 0;
let access = 'fixture-access-1', refresh = 'fixture-refresh-1', active = true;
let member = { email: 'fixture@example.test', full_name: 'Fixture Member', email_verified: true, mobile_number: '9876543210', membership_id: 'ZP-MEM-000001', id: 1 };
const payload = () => legacy ? { token: access, email: member.email, user: { full_name: member.full_name, email: member.email } } : ({ token: access, access_token: access, refresh_token: refresh, email: member.email,
  session_id: 'fixture-session', expires_at: new Date(Date.now() + 3600000).toISOString(), refresh_expires_at: new Date(Date.now() + 86400000).toISOString() });
const profileDir = await mkdtemp(join(tmpdir(), 'zaylope-auth-browser-'));
async function launch() {
  context = await chromium.launchPersistentContext(profileDir, { channel: 'chrome', headless: true, viewport: { width: 1440, height: 900 } });
  context.setDefaultTimeout(12000);
  context.setDefaultNavigationTimeout(15000);
  context.on('page', page => page.on('pageerror', error => report.errors.push(error.message)));
  await context.route('**/api/v1/**', async route => {
    const url = route.request().url(), data = route.request().postDataJSON();
    if (url.includes('/login/otp/verify/')) { active = true; return route.fulfill({ json: payload() }); }
    if (url.includes('/auth/refresh/')) {
      refreshes++;
      if (legacy) return route.fulfill({ status: 404, json: { detail: 'Not found' } });
      if (!active || data.refresh_token !== refresh) return route.fulfill({ status: 401, json: { code: 'invalid_refresh_token' } });
      access = `fixture-access-${refreshes + 1}`; refresh = `fixture-refresh-${refreshes + 1}`;
      return route.fulfill({ json: payload() });
    }
    if (url.includes('/auth/logout/')) {
      logouts++;
      if (legacy) return route.fulfill({ status: 404, json: { detail: 'Not found' } });
      active = false; return route.fulfill({ json: { logged_out: true } });
    }
    if (url.includes('/auth/session/') || url.includes('/my-account/')) {
      if (url.includes('/auth/session/')) {
        sessionCalls++;
        if (legacy) return route.fulfill({ status: 404, json: { detail: 'Not found' } });
      }
      if (delay) await new Promise(resolve => setTimeout(resolve, delay));
      const code = active ? status : 401;
      return route.fulfill({ status: code, json: code !== 200 ? { detail: 'Unavailable or revoked' } : url.includes('/auth/session/') ? { ...payload(), authenticated: true } : member });
    }
    return route.fulfill({ json: {} });
  });
  return context.pages()[0] || await context.newPage();
}
const dashboard = page => page.locator('.af-app').waitFor();
try {
  await server.listen();
  let page = await launch();
  await page.goto(base + '/dashboard/earnings'); await page.waitForURL('**/login');
  await page.getByLabel('Email Address', { exact: true }).fill(member.email);
  await page.getByRole('button', { name: 'Send OTP', exact: true }).click();
  await page.getByLabel('Enter OTP', { exact: true }).fill('123456');
  await page.getByRole('button', { name: 'Verify OTP', exact: true }).click();
  await page.waitForURL('**/dashboard/earnings'); await dashboard(page);
  report.checks.push('OTP login restores the requested protected earnings deep link');
  await page.reload(); await dashboard(page); report.checks.push('Refresh restores session');
  await page.close(); page = await context.newPage(); await page.goto(base + '/dashboard/account'); await dashboard(page);
  report.checks.push('Tab close and reopen restores session');
  await page.evaluate(async () => {
    const s = await import('/src/Services/authSession.js'), current = s.readStoredAuthSession();
    s.updateRefreshedAuthTokens({ access_token: current.token, refresh_token: current.refreshToken, expires_at: '2000-01-01T00:00:00Z', refresh_expires_at: current.refreshExpiresAt });
  });
  await context.close(); context = null;
  page = await launch(); await page.goto(base + '/dashboard/account'); await dashboard(page);
  report.checks.push('Entire Chrome process closed and relaunched with same persistent profile; expired access refreshed and session restored');
  delay = 800; await page.reload(); await page.locator('.auth-dashboard-shell').waitFor();
  assert.equal(await page.locator('.af-app').count(), 0); await dashboard(page); delay = 0;
  report.checks.push('Private content withheld during validation');
  status = 503; await page.reload(); await page.getByRole('button', { name: 'Try again', exact: true }).waitFor();
  for (const width of [320, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
    assert.ok((await page.getByRole('button', { name: 'Try again', exact: true }).boundingBox()).height >= 44);
    assert.ok((await page.getByRole('link', { name: 'Back to Home', exact: true }).boundingBox()).height >= 44);
  }
  await page.locator('.auth-shell-status').focus(); await page.keyboard.press('Tab');
  assert.equal(await page.evaluate(() => document.activeElement.textContent), 'Try again');
  report.checks.push('Recovery controls are keyboard reachable, at least 44px tall, and do not overflow at 320/768/1440px');
  assert.ok(await page.evaluate(() => JSON.parse(localStorage.getItem('zaylope:session:v2')).refreshToken));
  status = 200; await page.getByRole('button', { name: 'Try again', exact: true }).click(); await dashboard(page);
  report.checks.push('503 retains credentials and retry recovers');
  await page.locator('.af-app').evaluate(element => { element.dataset.validationContinuity = 'mounted'; });
  const navigationValidations = sessionCalls;
  for (const path of ['/dashboard/earnings', '/dashboard/account', '/dashboard']) {
    await page.locator(`a[href="${path}"]`).first().click();
    await page.waitForURL(`**${path}`);
    assert.equal(await page.locator('.af-app').getAttribute('data-validation-continuity'), 'mounted');
    assert.equal(await page.locator('.auth-session-status').count(), 0);
  }
  assert.equal(sessionCalls, navigationValidations);
  report.checks.push('Dashboard navigation including earnings preserves layout and performs no session revalidation');
  delay = 500;
  const validationStarted = page.waitForRequest(request => request.url().includes('/my-account/'));
  const background = page.evaluate(async () => { const { authSession } = await import('/src/auth/session.js'); await authSession.restore({ force: true }); });
  await validationStarted;
  assert.equal(await page.locator('.af-app').getAttribute('data-validation-continuity'), 'mounted');
  assert.equal(await page.locator('.auth-session-status').count(), 0);
  await background; delay = 0;
  report.checks.push('Forced background validation preserves the mounted authenticated dashboard');
  // Abort fixture requests to simulate a network outage without an artificial 401.
  await context.route('**/api/v1/applicants/my-account/', route => route.abort('internetdisconnected'));
  await page.evaluate(async () => { const { authSession } = await import('/src/auth/session.js'); await authSession.restore({ force: true }); });
  await dashboard(page);
  assert.equal(await page.locator('.af-app').getAttribute('data-validation-continuity'), 'mounted');
  assert.equal(await page.locator('.auth-session-status').count(), 0);
  assert.ok(await page.evaluate(() => JSON.parse(localStorage.getItem('zaylope:session:v2')).token));
  await context.unroute('**/api/v1/applicants/my-account/');
  await page.evaluate(() => window.dispatchEvent(new Event('online'))); await dashboard(page);
  report.checks.push('Network failure preserves credentials; online event recovers');
  delay = 12000;
  await page.reload();
  await page.getByRole('button', { name: 'Try again', exact: true }).waitFor({ timeout: 25000 });
  assert.ok(await page.evaluate(() => JSON.parse(localStorage.getItem('zaylope:session:v2')).token));
  assert.equal(logouts, 0);
  delay = 0; await page.getByRole('button', { name: 'Try again', exact: true }).click(); await dashboard(page);
  report.checks.push('Stalled startup validation times out, retains credentials, offers a working retry and never invokes logout');
  const tab = await context.newPage(); await tab.goto(base + '/dashboard/account'); await dashboard(tab);
  report.checks.push('Independent tab restores shared session');
  await page.evaluate(async () => {
    const s = await import('/src/Services/authSession.js'), current = s.readStoredAuthSession();
    s.updateRefreshedAuthTokens({ access_token: current.token, refresh_token: current.refreshToken,
      expires_at: '2000-01-01T00:00:00Z', refresh_expires_at: current.refreshExpiresAt });
  });
  const before = refreshes;
  await page.locator('.af-app').evaluate(element => { element.dataset.authRefreshContinuity = 'preserved'; });
  await Promise.all([page, tab].map(target => target.evaluate(async () => {
    const { default: api } = await import('/src/Services/api.js');
    await Promise.all([api.get('applicants/my-account/'), api.get('applicants/my-account/')]);
  })));
  assert.equal(refreshes - before, 1);
  assert.equal(await page.locator('.af-app').getAttribute('data-auth-refresh-continuity'), 'preserved');
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('zaylope:session:v2')).refreshToken), refresh);
  report.checks.push('Four requests in two tabs perform one refresh and persist rotated credentials');
  member = { ...member, membership_id: '' }; await page.reload(); await page.waitForURL('**/register');
  await page.getByRole('heading', { name: 'Payment Details', exact: true }).waitFor();
  report.checks.push('Inactive membership remains restricted to registration/payment');
  member = { ...member, email_verified: false }; await page.goto(base + '/dashboard'); await page.waitForURL('**/register');
  await page.getByRole('button', { name: 'Email OTP', exact: true }).waitFor();
  assert.equal(await page.getByRole('heading', { name: 'Payment Details', exact: true }).count(), 0);
  report.checks.push('Unverified membership cannot enter payment or protected dashboard');
  member = { ...member, membership_id: 'ZP-MEM-000002', email_verified: true, email: 'second@example.test', full_name: 'Second Account' };
  access = 'second-access'; refresh = 'second-refresh';
  await page.evaluate(async data => { const { authSession } = await import('/src/auth/session.js'); await authSession.signIn(data); }, payload());
  await page.goto(base + '/dashboard/account'); await dashboard(page); await dashboard(tab);
  await tab.waitForFunction(() => sessionStorage.getItem('zaylopeEmail') === 'second@example.test');
  assert.equal(await page.evaluate(async () => (await import('/src/auth/session.js')).authSession.getSnapshot().profile.email), member.email);
  assert.equal(await tab.evaluate(async () => (await import('/src/auth/session.js')).authSession.getSnapshot().profile.email), member.email);
  assert.ok(!(await page.locator('.af-app').innerText()).includes('ZP-MEM-000001'));
  report.checks.push('Account switch synchronizes validated identity and removes previous membership data');
  active = false; await page.reload(); await page.waitForURL('**/login'); await tab.waitForURL('**/login');
  report.checks.push('Revoked session and invalid refresh require login in both tabs');
  active = true;
  await page.evaluate(async data => { const { authSession } = await import('/src/auth/session.js'); await authSession.signIn(data); }, payload());
  await page.goto(base + '/dashboard/account'); await dashboard(page); await dashboard(tab);
  await page.getByRole('button', { name: 'Profile menu', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Logout', exact: true }).click();
  await page.waitForURL('**/login'); await tab.waitForURL('**/login');
  assert.ok(logouts > 0);
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('zaylope:session:v2')).token || ''), '');
  await page.goBack(); assert.equal(await page.locator('.af-app').count(), 0);
  await page.goto(base + '/dashboard/account'); await page.waitForURL('**/login');
  assert.equal(await page.locator('.af-app').count(), 0);
  report.checks.push('Existing Logout calls backend, clears both tabs and blocks browser back');
  for (const width of [390, 768]) {
    await page.setViewportSize({ width, height: 900 }); await page.goto(base + '/login');
    await page.getByLabel('Email Address', { exact: true }).waitFor(); report.checks.push(`${width}px login renders`);
  }
  // Same UI and same lifecycle against the verified historical static-token contract.
  await context.close(); context = null; legacy = true; active = true;
  access = 'legacy-fixture-issued';
  page = await launch(); await page.goto(base + '/login');
  const beforeLoginCalls = sessionCalls;
  await page.getByLabel('Email Address', { exact: true }).fill(member.email);
  assert.equal(sessionCalls, beforeLoginCalls);
  report.checks.push('No credentials: localhost login renders without protected validation requests');
  await page.getByRole('button', { name: 'Send OTP', exact: true }).click();
  await page.getByLabel('Enter OTP', { exact: true }).fill('123456');
  await page.getByRole('button', { name: 'Verify OTP', exact: true }).click();
  await dashboard(page);
  assert.equal(await page.evaluate(async () => (await import('/src/Services/authSession.js')).readStoredAuthSession().refreshToken), '');
  const probes = sessionCalls;
  await page.evaluate(async () => { const { authSession } = await import('/src/auth/session.js'); await authSession.restore({ force: true }); await authSession.restore({ force: true }); });
  assert.equal(sessionCalls, probes);
  report.checks.push('Legacy token-only OTP response succeeds through authenticated profile; missing status is not repeatedly probed');
  const beforeFeatureFailure = logouts;
  await context.route('**/api/v1/registrations/coupon-coins/', route => route.fulfill({ status: 401, json: { detail: 'Feature request rejected' } }));
  const featureFailure = await page.evaluate(async () => {
    const { default: api } = await import('/src/Services/api.js');
    try { await api.get('registrations/coupon-coins/'); } catch (error) { return error.code; }
  });
  assert.equal(featureFailure, 'AUTHORIZATION_REJECTED');
  assert.equal(logouts, beforeFeatureFailure);
  assert.equal(await page.evaluate(async () => (await import('/src/auth/session.js')).authSession.getSnapshot().status), 'AUTHENTICATED');
  await dashboard(page); await context.unroute('**/api/v1/registrations/coupon-coins/');
  report.checks.push('Feature API 401 with a verified legacy profile preserves authentication and never calls logout');
  await page.reload(); await dashboard(page);
  await page.close(); page = await context.newPage(); await page.goto(base + '/dashboard/account'); await dashboard(page);
  await context.close(); context = null; page = await launch(); await page.goto(base + '/dashboard/account'); await dashboard(page);
  report.checks.push('Legacy authentication survives page refresh, tab close, and real Chrome process restart');
  status = 503; await page.reload(); await page.getByRole('button', { name: 'Try again', exact: true }).waitFor();
  await page.getByRole('link', { name: 'Go to login', exact: true }).click();
  await page.getByLabel('Email Address', { exact: true }).waitFor();
  assert.equal(await page.evaluate(async () => (await import('/src/Services/authSession.js')).readStoredAuthSession().token), access);
  report.checks.push('Temporary legacy outage preserves credentials and public login remains accessible');
  status = 200; await page.goto(base + '/dashboard/account'); await dashboard(page);
  const legacyTab = await context.newPage(); await legacyTab.goto(base + '/dashboard/account'); await dashboard(legacyTab);
  const legacyRefreshes = refreshes;
  await page.getByRole('button', { name: 'Profile menu', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Logout', exact: true }).click();
  await page.waitForURL('**/login'); await legacyTab.waitForURL('**/login');
  assert.equal(refreshes, legacyRefreshes); assert.equal(active, true);
  await page.getByText('Signed out on this device. Server revocation could not be confirmed.').waitFor();
  await page.reload();
  assert.equal(await page.getByText('Signed out on this device. Server revocation could not be confirmed.').count(), 0);
  await page.evaluate(() => history.replaceState({ usr: { revocationFailed: true } }, '', '/login?revocation=unconfirmed'));
  await page.reload();
  assert.equal(await page.getByText('Signed out on this device. Server revocation could not be confirmed.').count(), 0);
  report.checks.push('Actual logout warning is shown once; stale history/query flags and login reload do not recreate it');
  await page.goto(base + '/dashboard/account'); await page.waitForURL('**/login');
  report.checks.push('Legacy logout clears both tabs, blocks protected navigation and reports unavailable server revocation');
  active = false;
  await page.evaluate(async data => { const { authSession } = await import('/src/auth/session.js'); await authSession.signIn(data); }, payload());
  await page.getByLabel('Email Address', { exact: true }).waitFor();
  assert.equal(await page.evaluate(async () => (await import('/src/Services/authSession.js')).readStoredAuthSession().token), '');
  report.checks.push('Definitively rejected legacy token requires login and clears credentials');
  active = true; legacy = false; access = 'upgraded-fixture-access'; refresh = 'upgraded-fixture-refresh';
  await page.evaluate(async data => { const { authSession } = await import('/src/auth/session.js'); await authSession.signIn(data); }, payload());
  await dashboard(page);
  assert.equal(await page.evaluate(async () => (await import('/src/Services/authSession.js')).readStoredAuthSession().refreshToken), refresh);
  report.checks.push('Modern login after backend upgrade immediately reenables session capabilities without frontend reload');
  await page.evaluate(async () => {
    const { authSession } = await import('/src/auth/session.js');
    const record = JSON.parse(localStorage.getItem('zaylope:session:v2'));
    const version = 'fixture-cross-tab-committed-generation';
    localStorage.setItem('zaylope:session-generation:v2', version);
    window.dispatchEvent(new StorageEvent('storage', { key: 'zaylope:session-generation:v2', newValue: version }));
    if (authSession.getSnapshot().status !== 'AUTHENTICATED') throw new Error('Incomplete cross-tab write terminated a valid session');
    const newValue = JSON.stringify({ ...record, version });
    localStorage.setItem('zaylope:session:v2', newValue);
    window.dispatchEvent(new StorageEvent('storage', { key: 'zaylope:session:v2', newValue }));
  });
  await dashboard(page);
  assert.equal(await page.evaluate(async () => (await import('/src/auth/session.js')).authSession.getSnapshot().status), 'AUTHENTICATED');
  report.checks.push('Partial cross-tab generation write cannot log out a valid session; committed credentials revalidate successfully');
  await page.evaluate(async () => { const { authSession } = await import('/src/auth/session.js'); await authSession.logout(); });
  assert.deepEqual(report.errors, []);
} catch (error) { report.failure = error.stack; process.exitCode = 1; }
finally {
  await context?.close(); await server.close();
  report.passed = report.checks.length; report.failed = report.failure ? 1 : 0;
  await writeFile('docs/perf-auth-browser.json', JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
}
