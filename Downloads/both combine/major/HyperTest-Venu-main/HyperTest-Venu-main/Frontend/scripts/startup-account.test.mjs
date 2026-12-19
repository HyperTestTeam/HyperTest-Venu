import test from 'node:test';
import assert from 'node:assert/strict';
import { createAuthLifecycle } from '../src/auth/lifecycle.js';
import { createAccountSessionStore } from '../src/Pages/MyAccount/accountSessionStore.js';
import { configureAuthProfileLoader, validateAuthProfile } from '../src/Services/api.js';
import { createAccountResources } from '../src/Pages/MyAccount/accountResource.js';
import { mergeProfileData } from '../src/Pages/MyAccount/accountSessionStore.js';
const profile = { email: 'member@example.test', full_name: 'Member', membership_id: 'ZP-MEM-1', mobile_number: '9876543210', email_verified: true };
const credentials = { token: 'fixture', email: profile.email };
test('startup, account and sidebar consumers share profile work; fresh cache never substitutes for new authorization', async () => {
  let requests = 0, complete, config;
  const memory = new Map([['zaylopeToken', credentials.token], ['zaylopeEmail', credentials.email]]);
  const storage = { getItem: key => memory.get(key) || null, setItem: (key, value) => memory.set(key, value), removeItem: key => memory.delete(key) };
  const store = createAccountSessionStore({ getStorage: () => storage,
    apiGet: (_path, options) => { requests++; config = options; return new Promise(resolve => { complete = () => resolve({ data: profile }); }); } });
  configureAuthProfileLoader((creds, options) => store.loadProfile({ ...creds, force: true, requestConfig: options }));
  const lifecycle = createAuthLifecycle({ read: () => credentials, write() {}, clear() {}, validate: validateAuthProfile });
  const startup = lifecycle.restore(); await Promise.resolve();
  const account = store.loadProfile(credentials);
  const sidebar = store.loadProfile(credentials);
  assert.equal(requests, 1); assert.equal(config.timeout, 10000); assert.equal(config._authValidation, true);
  complete(); await Promise.all([startup, account, sidebar]);
  assert.equal(lifecycle.getSnapshot().status, 'AUTHENTICATED');
  await store.loadProfile(credentials); assert.equal(requests, 1);
  const verify = lifecycle.restore({ force: true }); await Promise.resolve();
  assert.equal(requests, 2); complete(); await verify;
});
test('a first-time visitor is synchronously unauthenticated and starts no protected work', async () => {
  let requests = 0;
  const lifecycle = createAuthLifecycle({ read: () => ({}), write() {}, clear() {}, validate: async () => { requests++; return profile; } });
  assert.equal(lifecycle.getSnapshot().status, 'UNAUTHENTICATED');
  await lifecycle.restore(); await lifecycle.restore(); assert.equal(requests, 0);
});
test('an authorization consumer joining profile work uses raw server membership, never concurrent client cache edits', async () => {
  let complete;
  const resources = createAccountResources(() => new Promise(resolve => { complete = resolve; }));
  const endpoint = 'applicants/my-account/';
  resources.update('account', endpoint, profile);
  const normal = resources.load('account', endpoint, profile.email, { force: true, merge: mergeProfileData });
  resources.update('account', endpoint, { ...profile, full_name: 'Latest client edit', membership_id: 'client-cached-active-id' });
  const authorization = resources.load('account', endpoint, profile.email, { force: true, authoritative: true });
  complete({ data: { ...profile, membership_id: '', membership_status: 'INACTIVE' } });
  assert.equal((await authorization).membership_id, '');
  assert.equal((await authorization).full_name, profile.full_name);
  assert.equal((await normal).full_name, 'Latest client edit');
  assert.equal(resources.peek('account', endpoint).full_name, 'Latest client edit');
  assert.equal(resources.peek('account', endpoint).membership_status, 'INACTIVE');
});
