import test from 'node:test';
import assert from 'node:assert/strict';
import axios from 'axios';
import API, { refreshAuthSession, withSessionLock } from '../src/Services/api.js';
import { saveAuthSession, readStoredAuthSession, clearAuthSessionStorage, AUTH_RECORD_KEY, getStoredAuthToken } from '../src/Services/authSession.js';
import { invalidateRequests } from '../src/auth/contract.js';
import { createAuthLifecycle } from '../src/auth/lifecycle.js';
const memory = () => { const values = new Map(); return {
  getItem: key => values.get(key) || null, setItem: (key, value) => values.set(key, String(value)), removeItem: key => values.delete(key),
}; };
const expired = { access_token: 'access-old', refresh_token: 'refresh-old', expires_at: '2000-01-01T00:00:00Z', email: 'a@example.test', session_id: 'session-a' };
const rotated = { ...expired, access_token: 'access-new', refresh_token: 'refresh-new', expires_at: '2099-01-01T00:00:00Z' };
async function fixture(work) {
  const previous = Object.getOwnPropertyDescriptors(globalThis);
  const adapter = axios.defaults.adapter;
  let queue = Promise.resolve(), events = [];
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { locks: {
    request: (_name, options, callback) => { const next = queue.then(callback || options); queue = next.catch(() => {}); return next; },
  } } });
  globalThis.localStorage = memory(); globalThis.sessionStorage = memory();
  globalThis.window = { dispatchEvent: event => events.push(event.type) };
  saveAuthSession(expired);
  try { await work(events); } finally {
    axios.defaults.adapter = adapter;
    for (const key of ['navigator', 'localStorage', 'sessionStorage', 'window']) {
      if (previous[key]) Object.defineProperty(globalThis, key, previous[key]); else delete globalThis[key];
    }
  }
}
test('concurrent expired requests share exactly one refresh and retry with persisted rotation', () => fixture(async () => {
  let rotations = 0, requests = 0;
  axios.defaults.adapter = async config => {
    rotations++; assert.equal(JSON.parse(config.data).refresh_token, 'refresh-old');
    await new Promise(resolve => setTimeout(resolve, 10));
    return { config, status: 200, data: rotated };
  };
  const adapter = async config => { requests++; assert.equal(config.headers.Authorization, 'Token access-new'); return { config, status: 200, data: {} }; };
  await Promise.all(Array.from({ length: 8 }, () => API.get('applicants/my-account/', { adapter })));
  assert.equal(rotations, 1); assert.equal(requests, 8); assert.equal(readStoredAuthSession().refreshToken, 'refresh-new');
}));
test('a queued refresh reuses the rotation completed by another tab', () => fixture(async () => {
  let release;
  navigator.locks.request('zaylope:session', () => new Promise(resolve => { release = resolve; }));
  await Promise.resolve();
  const pending = refreshAuthSession('access-old');
  const { updateRefreshedAuthTokens } = await import('../src/Services/authSession.js');
  updateRefreshedAuthTokens(rotated); release();
  assert.equal(await pending, 'access-new');
}));
test('logout tombstone defeats delayed refresh and revokes newly rotated credentials', () => fixture(async () => {
  let complete, calls = 0;
  axios.defaults.adapter = config => {
    calls++;
    if (config.url.endsWith('/refresh/')) return new Promise(resolve => { complete = () => resolve({ config, status: 200, data: rotated }); });
    assert.equal(JSON.parse(config.data).refresh_token, 'refresh-new');
    return Promise.resolve({ config, status: 200, data: { logged_out: true } });
  };
  const pending = refreshAuthSession('access-old'); await new Promise(resolve => setTimeout(resolve, 0));
  clearAuthSessionStorage(); invalidateRequests(); complete();
  await assert.rejects(pending, /Session changed/);
  assert.equal(getStoredAuthToken(), ''); assert.equal(calls, 2);
  assert.equal(JSON.parse(localStorage.getItem(AUTH_RECORD_KEY)).refreshToken, undefined);
}));
test('late refresh cannot overwrite a newly signed-in account', () => fixture(async () => {
  let complete;
  axios.defaults.adapter = config => config.url.endsWith('/refresh/') ? new Promise(resolve => {
    complete = () => resolve({ config, status: 200, data: rotated });
  }) : Promise.resolve({ config, status: 200, data: { logged_out: true } });
  const pending = refreshAuthSession('access-old'); await new Promise(resolve => setTimeout(resolve, 0));
  saveAuthSession({ ...rotated, token: 'b', access_token: 'b', email: 'b@example.test', refresh_token: 'b-refresh' });
  complete(); await assert.rejects(pending, /Session changed/);
  assert.equal(readStoredAuthSession().email, 'b@example.test'); assert.equal(getStoredAuthToken(), 'b');
}));
test('network, throttling, server failures and unrelated refresh 403 preserve credentials', () => fixture(async () => {
  for (const status of [undefined, 401, 403, 429, 500, 502, 503, 504]) {
    axios.defaults.adapter = async config => { throw Object.assign(new Error('temporary'), { config, response: status ? { status, data: {} } : undefined }); };
    await assert.rejects(refreshAuthSession('access-old'), /temporarily unavailable/);
    assert.equal(readStoredAuthSession().refreshToken, 'refresh-old');
  }
}));
test('only verified permanent refresh error codes notify session invalidation', () => fixture(async events => {
  for (const code of ['invalid_refresh_token', 'session_expired', 'session_revoked', 'user_inactive']) {
    axios.defaults.adapter = async config => { throw Object.assign(new Error(code), { config, response: { status: 401, data: { code } } }); };
    await assert.rejects(refreshAuthSession('access-old'));
  }
  assert.equal(events.filter(event => event === 'zaylope:auth-invalid').length, 4);
}));
test('missing Web Locks fails closed without sending a competing refresh', () => fixture(async () => {
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: {} });
  let calls = 0; axios.defaults.adapter = async () => { calls++; };
  await assert.rejects(refreshAuthSession('access-old'), /Web Locks/);
  assert.equal(calls, 0); assert.equal(readStoredAuthSession().refreshToken, 'refresh-old');
}));

test('waiting for a suspended tab lock is bounded and cancelled without running stale work', () => fixture(async () => {
  let called = false;
  navigator.locks.request = (_key, { signal }) => new Promise((_, reject) => {
    signal.addEventListener('abort', () => reject(new Error('Lock wait cancelled')), { once: true });
  });
  await assert.rejects(withSessionLock(() => { called = true; }, { timeoutMs: 10 }), /cancelled/);
  assert.equal(called, false); assert.equal(readStoredAuthSession().refreshToken, 'refresh-old');
}));
test('new login replaces old refresh metadata rather than retaining another account credentials', () => fixture(async () => {
  saveAuthSession({ token: 'legacy-b', email: 'b@example.test' });
  assert.equal(readStoredAuthSession().refreshToken, '');
  assert.equal(readStoredAuthSession().sessionId, '');
}));
test('authoritative logout record overrides stale legacy mirrors in a surviving tab', () => fixture(async () => {
  const staleRecord = localStorage.getItem(AUTH_RECORD_KEY);
  clearAuthSessionStorage(); sessionStorage.setItem('zaylopeToken', 'stale-access');
  // Even a write racing after the logout commit is fenced out.
  localStorage.setItem(AUTH_RECORD_KEY, staleRecord);
  assert.equal(getStoredAuthToken(sessionStorage), '');
}));
test('cross-tab replacement invalidates pending lifecycle validation', async () => {
  let complete;
  const lifecycle = createAuthLifecycle({ read: () => ({ token: 'old', email: 'a@example.test' }), write() {}, clear() {},
    validate: () => new Promise(resolve => { complete = resolve; }) });
  const pending = lifecycle.restore(); await Promise.resolve();
  lifecycle.supersede('UNAUTHENTICATED'); complete({ email: 'a@example.test' }); await pending;
  assert.equal(lifecycle.getSnapshot().status, 'UNAUTHENTICATED'); assert.equal(lifecycle.getSnapshot().profile, null);
});
