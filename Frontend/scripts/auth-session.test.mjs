import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AUTH_EMAIL_KEY,
  AUTH_EXPIRES_AT_KEY,
  AUTH_REFRESH_EXPIRES_AT_KEY,
  AUTH_REFRESH_TOKEN_KEY,
  AUTH_SESSION_ID_KEY,
  AUTH_TOKEN_KEY,
  AUTH_USER_NAME_KEY,
  clearAuthSessionStorage,
  getStoredAuthToken,
  getStoredRefreshToken,
  isAccessTokenExpiringSoon,
  isSessionRefreshExpired,
  readStoredAuthSession,
  saveAuthSession,
  updateRefreshedAuthTokens,
} from '../src/Services/authSession.js';

function createMemoryStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => map.set(key, String(value)),
    removeItem: (key) => map.delete(key),
    size: () => map.size,
  };
}

test('persistent auth session survives browser reopen via localStorage and clears cleanly on logout', () => {
  const persistentStorage = createMemoryStorage();
  const tabSessionStorage = createMemoryStorage();

  saveAuthSession(
    {
      access_token: 'acc-1',
      refresh_token: 'ref-1',
      expires_at: '2026-12-11T12:30:00Z',
      refresh_expires_at: '2027-01-10T12:30:00Z',
      session_id: 'sess-uuid-1',
      email: 'member@example.test',
      user: { full_name: 'Member Name' },
    },
    { persistentStorage, sessionStorage: tabSessionStorage },
  );

  assert.equal(persistentStorage.getItem(AUTH_TOKEN_KEY), 'acc-1');
  assert.equal(persistentStorage.getItem(AUTH_REFRESH_TOKEN_KEY), 'ref-1');
  assert.equal(persistentStorage.getItem(AUTH_SESSION_ID_KEY), 'sess-uuid-1');
  assert.equal(persistentStorage.getItem(AUTH_EMAIL_KEY), 'member@example.test');
  assert.equal(persistentStorage.getItem(AUTH_USER_NAME_KEY), 'Member Name');
  assert.equal(tabSessionStorage.getItem(AUTH_TOKEN_KEY), 'acc-1');

  // Simulate reopening browser (tab sessionStorage wiped, localStorage retained).
  const reopenedTabStorage = createMemoryStorage();
  assert.equal(reopenedTabStorage.getItem(AUTH_TOKEN_KEY), null);
  assert.equal(getStoredAuthToken(persistentStorage), 'acc-1');
  assert.equal(getStoredRefreshToken(persistentStorage), 'ref-1');

  const restored = readStoredAuthSession(persistentStorage);
  assert.equal(restored.token, 'acc-1');
  assert.equal(restored.refreshToken, 'ref-1');
  assert.equal(restored.email, 'member@example.test');
  assert.equal(restored.name, 'Member Name');

  // Rotate tokens on refresh.
  updateRefreshedAuthTokens(
    {
      access_token: 'acc-2',
      refresh_token: 'ref-2',
      expires_at: '2026-12-11T13:30:00Z',
      refresh_expires_at: '2027-01-10T12:30:00Z',
    },
    { persistentStorage, sessionStorage: reopenedTabStorage },
  );
  assert.equal(persistentStorage.getItem(AUTH_TOKEN_KEY), 'acc-2');
  assert.equal(persistentStorage.getItem(AUTH_REFRESH_TOKEN_KEY), 'ref-2');
  assert.equal(reopenedTabStorage.getItem(AUTH_TOKEN_KEY), 'acc-2');

  // Logout clears both storages.
  clearAuthSessionStorage(persistentStorage);
  clearAuthSessionStorage(reopenedTabStorage);
  assert.equal(getStoredAuthToken(persistentStorage), '');
  assert.equal(persistentStorage.size(), 2); // Nonsecret tombstone and fence prevent legacy resurrection.
  assert.equal(getStoredAuthToken(reopenedTabStorage), '');
});

test('expiry helpers detect approaching access token expiry and expired persistent sessions', () => {
  const storage = createMemoryStorage({
    [AUTH_EXPIRES_AT_KEY]: '2026-12-11T12:00:20Z',
    [AUTH_REFRESH_EXPIRES_AT_KEY]: '2026-12-12T12:00:00Z',
  });

  const beforeBuffer = Date.parse('2026-12-11T11:59:00Z');
  const insideBuffer = Date.parse('2026-12-11T12:00:00Z');
  const afterSessionExpiry = Date.parse('2026-12-12T12:00:01Z');

  assert.equal(isAccessTokenExpiringSoon(storage, beforeBuffer), false);
  assert.equal(isAccessTokenExpiringSoon(storage, insideBuffer), true);
  assert.equal(isSessionRefreshExpired(storage, insideBuffer), false);
  assert.equal(isSessionRefreshExpired(storage, afterSessionExpiry), true);
});
