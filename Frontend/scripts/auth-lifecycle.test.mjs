import test from 'node:test';
import assert from 'node:assert/strict';
import { createAuthLifecycle } from '../src/auth/lifecycle.js';
import { onboardingRequired, safeReturnPath } from '../src/auth/contract.js';
import API from '../src/Services/api.js';
import { invalidateRequests } from '../src/auth/contract.js';
const profile = { email: 'a@example.com', email_verified: true, mobile_number: '9876543210', membership_id: 'ZP-MEM-000001' };
function fixture(validate = async () => profile) {
  let credentials = { token: 'test-token', email: profile.email };
  let resets = 0, broadcasts = 0;
  const store = createAuthLifecycle({ read: () => credentials, write: next => { credentials = next; },
    clear: () => { credentials = {}; }, validate, resetCaches: () => { resets++; }, changed: () => { broadcasts++; } });
  return { store, credentials: () => credentials, resets: () => resets, broadcasts: () => broadcasts };
}
test('StrictMode initialization is single flight and hides profile until backend validates', async () => {
  let resolve, calls = 0;
  const f = fixture(() => { calls++; return new Promise(done => { resolve = done; }); });
  const first = f.store.restore();
  assert.equal(first, f.store.restore());
  assert.equal(f.store.getSnapshot().profile, null);
  await Promise.resolve(); resolve(profile); await first;
  assert.equal(calls, 1); assert.equal(f.store.getSnapshot().status, 'AUTHENTICATED');
  await f.store.restore(); assert.equal(calls, 1);
});

test('startup and successful sign-in select distinct loading contexts without delaying readiness', async () => {
  let resolve, calls = 0;
  const f = fixture(() => { calls++; return new Promise(done => { resolve = done; }); });
  assert.equal(f.store.getSnapshot().initializationReason, undefined);
  const startup = f.store.restore();
  assert.equal(f.store.getSnapshot().initializationReason, undefined);
  await Promise.resolve(); resolve(profile); await startup;
  const login = f.store.signIn({ token: 'new-token', email: profile.email });
  assert.equal(f.store.getSnapshot().status, 'INITIALIZING');
  assert.equal(f.store.getSnapshot().initializationReason, 'sign-in');
  await Promise.resolve(); resolve(profile); await login;
  assert.equal(f.store.getSnapshot().status, 'AUTHENTICATED');
  assert.equal(f.store.getSnapshot().initializationReason, undefined);
  assert.equal(calls, 2);
});
test('refresh restores from credentials without registration, payments or welcome side effects', async () => {
  const f = fixture(); await f.store.restore();
  assert.equal(f.store.getSnapshot().profile, profile);
  assert.equal(f.broadcasts(), 0); assert.equal(f.resets(), 0);
});
test('outages, timeouts, 403 and 429 retain credentials and allow explicit retry', async () => {
  for (const status of [undefined, 403, 429, 500, 503]) {
    let fail = true;
    const f = fixture(async () => { if (fail) throw { response: { status } }; return profile; });
    await f.store.restore(); assert.equal(f.store.getSnapshot().status, 'TEMPORARILY_UNAVAILABLE');
    assert.equal(f.credentials().token, 'test-token'); assert.equal(f.store.getSnapshot().profile, null);
    fail = false; await f.store.restore({ force: true }); assert.equal(f.store.getSnapshot().status, 'AUTHENTICATED');
  }
});
test('revoked tokens clear credentials and caches and expose expired state', async () => {
  const f = fixture(async () => { throw { response: { status: 401 } }; });
  await f.store.restore(); assert.equal(f.store.getSnapshot().status, 'UNAUTHENTICATED');
  assert.equal(f.credentials().token, undefined); assert.equal(f.broadcasts(), 1);
});
test('logout and account switching ignore late validation', async () => {
  let resolve;
  const f = fixture(() => new Promise(done => { resolve = done; }));
  const old = f.store.restore(); await Promise.resolve(); f.store.end(); resolve(profile); await old;
  assert.equal(f.store.getSnapshot().status, 'UNAUTHENTICATED');
  assert.equal(f.store.getSnapshot().profile, null);
  const switched = fixture(async ({ email }) => ({ ...profile, email }));
  await switched.store.restore(); await switched.store.signIn({ token: 'second', email: 'b@example.com' });
  assert.equal(switched.store.getSnapshot().profile.email, 'b@example.com'); assert.equal(switched.resets(), 1);
});
test('mismatched profiles fail closed without exposing private data', async () => {
  const f = fixture(async () => ({ ...profile, email: 'other@example.com' }));
  await f.store.restore(); assert.equal(f.store.getSnapshot().status, 'TEMPORARILY_UNAVAILABLE');
  assert.equal(f.store.getSnapshot().profile, null);
});
test('membership and verification restrictions use validated profile fields', () => {
  assert.equal(onboardingRequired(profile), false);
  for (const change of [{ membership_id: '' }, { email_verified: false }, { mobile_number: '' }]) assert.equal(onboardingRequired({ ...profile, ...change }), true);
});
test('return paths allow dashboard deep links and reject external or ambiguous destinations', () => {
  assert.equal(safeReturnPath('/dashboard/account?tab=bank'), '/dashboard/account?tab=bank');
  for (const path of ['//evil.example', 'https://evil.example', '/login', '/dashboardevil', '/dashboard/\\evil', '/dashboard/\n']) assert.equal(safeReturnPath(path), '/dashboard');
});
test('API never replays unsafe requests and rejects responses after session change', async () => {
  let calls = 0;
  await assert.rejects(API.post('payments/verify/', {}, { adapter: async config => {
    calls++; invalidateRequests(); return { data: {}, status: 200, config };
  } }), /Session changed/);
  assert.equal(calls, 1);
});
test('API preserves permission/outage failures without retrying payments', async () => {
  for (const status of [403, 429, 500]) {
    let calls = 0;
    await assert.rejects(API.post('payments/create/', {}, { adapter: async config => {
      calls++; throw Object.assign(new Error('failure'), { config, response: { status } });
    } }), /failure/);
    assert.equal(calls, 1);
  }
});
test('failed storage writes clear partial credentials and leave initialization', async () => {
  let cleared = 0;
  const store = createAuthLifecycle({ read: () => ({}), write: () => { throw new Error('Storage blocked'); },
    clear: () => { cleared++; }, validate: async () => profile });
  await assert.rejects(store.signIn({ token: 'fixture', email: profile.email }), /Storage blocked/);
  assert.equal(store.getSnapshot().status, 'UNAUTHENTICATED'); assert.equal(cleared, 2);
});
test('concurrent token failures invalidate once and cancel later stale failures', async () => {
  const originalStorage = globalThis.sessionStorage, originalWindow = globalThis.window;
  let events = 0;
  globalThis.sessionStorage = { getItem: () => 'fixture-token' };
  globalThis.window = { dispatchEvent: () => { events++; invalidateRequests(); } };
  try {
    const adapter = async config => { await Promise.resolve(); throw Object.assign(new Error('Rejected'), { config, response: { status: 401 } }); };
    const results = await Promise.allSettled([API.get('applicants/my-account/', { adapter }), API.get('applicants/address/', { adapter })]);
    assert.ok(results.every(result => result.status === 'rejected'));
    assert.equal(events, 1);
  } finally { globalThis.sessionStorage = originalStorage; globalThis.window = originalWindow; }
});
test('background validation preserves mounted authenticated screens while checking', async () => {
  let pending = false, complete;
  const f = fixture(() => pending ? new Promise(resolve => { complete = resolve; }) : Promise.resolve(profile));
  await f.store.restore(); pending = true;
  const work = f.store.restore({ force: true, background: true });
  assert.equal(f.store.getSnapshot().status, 'AUTHENTICATED');
  await Promise.resolve(); complete(profile); await work;
  assert.equal(f.store.getSnapshot().status, 'AUTHENTICATED');
});

test('forced revalidation of the same account keeps the confirmed dashboard mounted by default', async () => {
  let complete, checking = false;
  const f = fixture(() => checking ? new Promise(resolve => { complete = resolve; }) : Promise.resolve(profile));
  await f.store.restore(); checking = true;
  const pending = f.store.restore({ force: true });
  assert.equal(f.store.getSnapshot().profile, profile);
  await Promise.resolve(); complete(profile); await pending;
});

test('temporary background validation failure preserves the confirmed account and credentials', async () => {
  let fail = false;
  const f = fixture(async () => { if (fail) throw new Error('Offline'); return profile; });
  await f.store.restore(); fail = true;
  await f.store.restore({ force: true, background: true });
  assert.equal(f.store.getSnapshot().status, 'AUTHENTICATED');
  assert.equal(f.store.getSnapshot().profile, profile);
  assert.equal(f.credentials().token, 'test-token');
});

test('startup has a total validation deadline and timed-out work cannot overwrite a successful retry', async () => {
  let complete, fail = true;
  const f = createAuthLifecycle({ read: () => ({ token: 'fixture', email: profile.email }), write() {}, clear() {},
    validationTimeoutMs: 15, validate: () => fail ? new Promise(resolve => { complete = resolve; }) : Promise.resolve(profile) });
  const finished = await Promise.race([f.restore().then(() => true), new Promise(resolve => setTimeout(() => resolve(false), 100))]);
  assert.equal(finished, true);
  assert.equal(f.getSnapshot().status, 'TEMPORARILY_UNAVAILABLE');
  fail = false; await f.restore({ force: true }); complete({ ...profile, full_name: 'stale' }); await Promise.resolve();
  assert.equal(f.getSnapshot().profile, profile);
});

test('rapid visibility revalidation is throttled while explicit retry can bypass the interval', async () => {
  let calls = 0;
  const f = fixture(async () => { calls++; return profile; });
  await f.store.restore();
  await f.store.restore({ force: true, background: true, minimumAgeMs: 30000 });
  assert.equal(calls, 1);
  await f.store.restore({ force: true }); assert.equal(calls, 2);
});

test('duplicate BroadcastChannel and storage logout deliveries clear and navigate once', async () => {
  const { createLogoutReceiver } = await import('../src/auth/contract.js');
  let calls = 0;
  const receive = createLogoutReceiver(() => { calls++; });
  receive({ type: 'logout', id: 'first' });
  receive(JSON.parse('{"type":"logout","id":"first"}'));
  assert.equal(calls, 1);
  receive(null); receive({ type: 'logout' }); receive({ type: 'other', id: 'second' });
  assert.equal(calls, 1);
  receive({ type: 'logout', id: 'second' });
  assert.equal(calls, 2);
});
test('main health warm-up remains single flight, credentialless and throttled', async () => {
  const { warmUpBackend, getApiErrorMessage } = await import('../src/Services/api.js');
  const previousAdapter = API.defaults.adapter, previousStorage = globalThis.sessionStorage;
  let calls = 0;
  globalThis.sessionStorage = { getItem: () => 'fixture-token' };
  API.defaults.adapter = async config => {
    calls++;
    assert.equal(config.url, 'health/');
    assert.equal(config.authToken, '');
    assert.equal(config.headers.Authorization, undefined);
    return { status: 200, data: { status: 'ok' }, config };
  };
  try {
    const first = warmUpBackend(); assert.equal(first, warmUpBackend());
    await first; await warmUpBackend(); assert.equal(calls, 1);
    assert.match(getApiErrorMessage({ code: 'ECONNABORTED' }), /waking up/);
    assert.equal(getApiErrorMessage({ response: { data: { error: 'OTP rejected' } } }), 'OTP rejected');
  } finally { API.defaults.adapter = previousAdapter; globalThis.sessionStorage = previousStorage; }
});

test('AuthGate blocks premature /login mount during restoration and shows unified startup screen', async () => {
  const { readFile } = await import('node:fs/promises');
  const React = (await import('react')).default;
  const { renderToString } = await import('react-dom/server');
  const { createServer } = await import('vite');
  const provider = await readFile(new URL('../src/auth/AuthProvider.jsx', import.meta.url), 'utf8');
  assert.match(provider, /isLoginRoute\s*=\s*location\.pathname\s*===\s*'\/login'/);
  assert.match(provider, /!isLoginRoute/);
  assert.match(provider, /\['INITIALIZING',\s*'REFRESHING',\s*'LOGGING_OUT'\]/);
  assert.match(provider, /TEMPORARILY_UNAVAILABLE.*&&\s*!isLoginRoute/);

  const server = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', logLevel: 'error' });
  try {
    const { default: SessionShell } = await server.ssrLoadModule('/src/auth/SessionShell.jsx');
    const initializing = renderToString(React.createElement(SessionShell, { status: 'INITIALIZING' }));
    assert.match(initializing, /aria-busy="true"/);
    assert.match(initializing, /role="status"/);
    assert.match(initializing, /aria-label="Preparing your workspace\.\.\."/);
    assert.doesNotMatch(initializing, /Opening ZayloPe|Still connecting|zp-app-loading-hint/);
    assert.match(initializing, /zp-app-loading-dots/);
    assert.match(initializing, /zp-brand-logo/);

    const signingIn = renderToString(React.createElement(SessionShell, { initializationReason: 'sign-in' }));
    assert.match(signingIn, /aria-label="Preparing your workspace\.\.\."/);

    const signingOut = renderToString(React.createElement(SessionShell, { status: 'LOGGING_OUT' }));
    assert.match(signingOut, /aria-label="Signing out\.\.\."/);

    const unavailable = renderToString(React.createElement(SessionShell, { unavailable: true }));
    assert.match(unavailable, /aria-busy="false"/);
    assert.match(unavailable, /trouble connecting/);
    assert.match(unavailable, /data-motion-asset="request-error"/);
  } finally {
    await server.close();
  }
});

test('API interceptor never replays unsafe POST mutations after a 401 refresh', async () => {
  const axios = (await import('axios')).default;
  const { saveAuthSession } = await import('../src/Services/authSession.js');
  const old = Object.getOwnPropertyDescriptors(globalThis);
  const rawAdapter = axios.defaults.adapter;
  const map = new Map();
  const mem = { getItem: k => map.get(k) || null, setItem: (k, v) => map.set(k, String(v)), removeItem: k => map.delete(k) };
  globalThis.localStorage = mem; globalThis.sessionStorage = mem;
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { locks: { request: (_k, o, cb) => Promise.resolve().then(cb || o) } } });
  saveAuthSession({ access_token: 'old-access', refresh_token: 'old-refresh', expires_at: '2099-01-01T00:00:00Z', email: 'm@example.test' });
  let posts = 0, refreshes = 0;
  axios.defaults.adapter = async config => {
    refreshes++;
    return { config, status: 200, data: { access_token: 'new-access', refresh_token: 'new-refresh', expires_at: '2099-01-01T00:00:00Z' } };
  };
  try {
    await assert.rejects(API.post('registrations/withdrawals/', { amount: 10 }, {
      adapter: async config => { posts++; throw Object.assign(new Error('expired'), { config, response: { status: 401, data: {} } }); },
    }), /expired/);
    assert.equal(refreshes, 1);
    assert.equal(posts, 1);
  } finally {
    axios.defaults.adapter = rawAdapter;
    for (const k of ['localStorage', 'sessionStorage', 'navigator']) {
      if (old[k]) Object.defineProperty(globalThis, k, old[k]); else delete globalThis[k];
    }
  }
});
