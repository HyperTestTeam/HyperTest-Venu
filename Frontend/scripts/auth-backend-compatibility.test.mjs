import test from 'node:test';
import assert from 'node:assert/strict';
import API, { optionalAuthRequest, recheckAuthCapabilities, validateAuthProfile, revokeCredentials,
  refreshAuthSession, AUTH_CAPABILITY_RETRY_MS } from '../src/Services/api.js';
import axios from 'axios';
import { saveAuthSession, readStoredAuthSession } from '../src/Services/authSession.js';
const profile = { email: 'member@example.test', membership_id: 'ZP-MEM-1', email_verified: true, mobile_number: '9876543210' };
const failure = (status, config) => Object.assign(new Error(`HTTP ${status}`), { config, response: { status, data: {} } });
const storage = () => { const map = new Map(); return { getItem: key => map.get(key) || null,
  setItem: (key, value) => map.set(key, String(value)), removeItem: key => map.delete(key) }; };
async function fixture(work) {
  const old = Object.getOwnPropertyDescriptors(globalThis), adapter = API.defaults.adapter, rawAdapter = axios.defaults.adapter;
  globalThis.localStorage = storage(); globalThis.sessionStorage = storage();
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { locks: { request: (_key, options, callback) => Promise.resolve().then(callback || options) } } });
  recheckAuthCapabilities(); saveAuthSession({ token: 'issued-legacy-fixture', email: profile.email });
  try { await work(); } finally {
    recheckAuthCapabilities(); API.defaults.adapter = adapter; axios.defaults.adapter = rawAdapter;
    for (const key of ['localStorage', 'sessionStorage', 'navigator']) {
      if (old[key]) Object.defineProperty(globalThis, key, old[key]); else delete globalThis[key];
    }
  }
}
test('missing session endpoint validates legacy credentials using authenticated My Account', () => fixture(async () => {
  const calls = [];
  API.defaults.adapter = async config => {
    calls.push(config.url); assert.equal(config.headers.Authorization, 'Token issued-legacy-fixture');
    if (config.url.endsWith('/session/')) throw failure(404, config);
    return { config, status: 200, data: profile };
  };
  assert.deepEqual(await validateAuthProfile(), profile); assert.deepEqual(await validateAuthProfile(), profile);
  assert.deepEqual(calls, ['applicants/auth/session/', 'applicants/my-account/', 'applicants/my-account/']);
  assert.equal(readStoredAuthSession().refreshToken, ''); assert.equal(readStoredAuthSession().expiresAt, '');
}));
test('modern status and profile are both validated', () => fixture(async () => {
  const calls = [];
  API.defaults.adapter = async config => { calls.push(config.url); return { config, status: 200,
    data: config.url.endsWith('/session/') ? { authenticated: true } : profile }; };
  assert.deepEqual(await validateAuthProfile(), profile); assert.equal(calls.length, 2);
}));
test('404 capability cache expires and recognizes upgrade without a new frontend deployment', async () => {
  recheckAuthCapabilities(); let calls = 0;
  assert.equal(await optionalAuthRequest('applicants/auth/session/', async () => { calls++; throw failure(404); }, 1000), null);
  assert.equal(await optionalAuthRequest('applicants/auth/session/', async () => { calls++; }, 1001), null);
  assert.equal(await optionalAuthRequest('applicants/auth/session/', async () => { calls++; return 'modern'; }, 1000 + AUTH_CAPABILITY_RETRY_MS), 'modern');
  assert.equal(calls, 2); recheckAuthCapabilities();
});
test('modern login evidence can immediately recheck negatively cached endpoints', async () => {
  recheckAuthCapabilities(); await optionalAuthRequest('applicants/auth/session/', async () => { throw failure(404); });
  recheckAuthCapabilities();
  assert.equal(await optionalAuthRequest('applicants/auth/session/', async () => 'modern'), 'modern');
});
test('session outages and auth failures never downgrade to unverified legacy authentication', () => fixture(async () => {
  for (const status of [401, 403, 429, 500, 503]) {
    let calls = 0;
    API.defaults.adapter = async config => { calls++; throw failure(status, config); };
    await assert.rejects(validateAuthProfile(), new RegExp(`HTTP ${status}`)); assert.equal(calls, 1);
  }
}));
test('My Account 404 or rejected token is never accepted as a capability fallback', () => fixture(async () => {
  for (const status of [404, 401]) {
    API.defaults.adapter = async config => { throw failure(config.url.endsWith('/session/') ? 404 : status, config); };
    await assert.rejects(validateAuthProfile(), new RegExp(`HTTP ${status}`));
  }
}));
test('malformed modern confirmation does not expose profile data', () => fixture(async () => {
  let calls = 0; API.defaults.adapter = async config => { calls++; return { config, status: 200, data: {} }; };
  await assert.rejects(validateAuthProfile(), /not confirmed/); assert.equal(calls, 1);
}));
test('legacy logout never claims server revocation; missing logout is negatively cached', () => fixture(async () => {
  let calls = 0; axios.defaults.adapter = async config => { calls++; throw failure(404, config); };
  assert.deepEqual(await revokeCredentials({ token: 'legacy' }), { revoked: false, unsupported: true });
  assert.deepEqual(await revokeCredentials({ token: 'legacy' }), { revoked: false, unsupported: true });
  assert.equal(calls, 1);
}));
test('missing refresh preserves modern credentials without repeatedly calling the missing route', () => fixture(async () => {
  saveAuthSession({ token: 'modern', refresh_token: 'issued-refresh', email: profile.email });
  let calls = 0; axios.defaults.adapter = async config => { calls++; throw failure(404, config); };
  await assert.rejects(refreshAuthSession('modern'), /temporarily unavailable/);
  await assert.rejects(refreshAuthSession('modern'), /temporarily unavailable/);
  assert.equal(calls, 1); assert.equal(readStoredAuthSession().refreshToken, 'issued-refresh');
}));
test('arbitrary API paths cannot participate in authentication capability detection', async () => {
  await assert.rejects(optionalAuthRequest('products/', async () => ({})), /Unknown optional/);
});

test('a feature API 401 with a valid My Account response cannot terminate authentication', () => fixture(async () => {
  const calls = [];
  API.defaults.adapter = async config => {
    calls.push(config.url);
    if (config.url === 'registrations/coupon-coins/') throw failure(401, config);
    return { config, status: 200, data: config.url.endsWith('/session/') ? { authenticated: true } : profile };
  };
  await assert.rejects(API.get('registrations/coupon-coins/'), error => {
    assert.equal(error.code, 'AUTHORIZATION_REJECTED'); assert.equal(error.cause.response.status, 401);
    assert.equal(error.response, undefined); return true;
  });
  assert.ok(calls.includes('applicants/my-account/'));
  assert.equal(readStoredAuthSession().token, 'issued-legacy-fixture');
}));

test('concurrent feature 401s share one authoritative validation cycle', () => fixture(async () => {
  let validations = 0;
  API.defaults.adapter = async config => {
    if (config.url.startsWith('registrations/')) throw failure(401, config);
    if (config.url.endsWith('/session/')) { validations++; await new Promise(resolve => setTimeout(resolve, 10)); }
    return { config, status: 200, data: config.url.endsWith('/session/') ? { authenticated: true } : profile };
  };
  const results = await Promise.allSettled([API.get('registrations/earnings/'), API.get('registrations/coupon-coins/')]);
  assert.ok(results.every(result => result.reason?.code === 'AUTHORIZATION_REJECTED'));
  assert.equal(validations, 1);
}));

test('feature 401 followed by an authoritative network failure preserves saved credentials', () => fixture(async () => {
  API.defaults.adapter = async config => { if (config.url.startsWith('registrations/')) throw failure(401, config); throw new Error('Offline'); };
  await assert.rejects(API.get('registrations/earnings/'), /temporarily unavailable/);
  assert.equal(readStoredAuthSession().token, 'issued-legacy-fixture');
}));
