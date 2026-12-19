import { revokeCredentials, withSessionLock, validateAuthProfile, recheckAuthCapabilities, configureAuthProfileLoader } from '../Services/api.js';
import { readStoredAuthSession, saveAuthSession, clearAuthSessionStorage,
  syncAuthSessionMirror, AUTH_RECORD_KEY, authVersion, subscribeAuthSession } from '../Services/authSession.js';
import { createAuthLifecycle } from './lifecycle.js';
import { AUTH_EVENT, CLEAR_EVENT, invalidateRequests } from './contract.js';
import { accountSessionStore, clearAccountSessionState } from '../Pages/MyAccount/accountSessionStore.js';
import { clearEarningsSessionState } from '../Pages/Dashboard/services/earningsSessionStore.js';
import { clearEarningsReadCache } from '../Pages/Dashboard/services/earningsService.js';
import { clearAffiliateLinkSessionState } from '../Pages/Dashboard/services/affiliateLinkService.js';
const resetCaches = () => { clearAccountSessionState(); clearEarningsSessionState(); clearEarningsReadCache(); clearAffiliateLinkSessionState(); };
let logoutNotice = false;
configureAuthProfileLoader((credentials, config) => accountSessionStore.loadProfile({
  token: credentials.token, email: credentials.email, force: true, requestConfig: config,
}));
function clearPrivateTabData() {
  const email = readStoredAuthSession().email;
  try {
    for (const key of ['zaylope:account_profile_display:v1', 'zaylopeEarningsCache', 'zaylope:introduction:login-pending:v1']) sessionStorage.removeItem(key);
    for (const key of [`zaylopeNotifications:${email}`, `zaylopeNotificationSeen:${email}`]) localStorage.removeItem(key);
  } catch { /* Restricted storage. */ }
}
const lifecycle = createAuthLifecycle({
  read: () => { syncAuthSessionMirror(); return readStoredAuthSession(); },
  write: data => {
    logoutNotice = false;
    if (data.refresh_token) recheckAuthCapabilities(); // A modern login response is new deployment evidence.
    saveAuthSession(data, { email: data.email, name: data.name });
  },
  clear: () => { invalidateRequests(); clearPrivateTabData(); clearAuthSessionStorage(); },
  resetCaches,
  onValidated: (_, profile) => {
    const credentials = readStoredAuthSession();
    if (!accountSessionStore.peekProfile(credentials)) accountSessionStore.updateProfileCache(credentials, profile);
  },
  validate: validateAuthProfile,
});
let logoutPromise = null;
export const authSession = { ...lifecycle,
  getLogoutNotice: () => logoutNotice,
  clearLogoutNotice: () => { logoutNotice = false; },
  logout() {
    if (logoutPromise) return logoutPromise;
    const credentials = readStoredAuthSession();
    lifecycle.end('LOGGING_OUT'); // Immediately invalidate pending requests, all tabs and caches.
    const version = authVersion();
    const revoke = () => revokeCredentials(credentials);
    // Serializing with refresh allows its late-response cleanup to finish first.
    logoutPromise = (globalThis.navigator?.locks ? withSessionLock(revoke) : revoke())
      .catch(() => ({ revoked: false }))
      .then(result => {
        if (version === authVersion()) { logoutNotice = !result.revoked; lifecycle.transition('UNAUTHENTICATED'); }
        return result;
      })
      .finally(() => { logoutPromise = null; });
    return logoutPromise;
  },
};
if (typeof window !== 'undefined') {
  // Migrate an existing tab/static-token session once; authoritative tombstones prevent resurrection.
  try {
    if (!localStorage.getItem(AUTH_RECORD_KEY)) {
      const existing = readStoredAuthSession();
      if (existing.token || existing.refreshToken) saveAuthSession({ ...existing, refresh_token: existing.refreshToken,
        expires_at: existing.expiresAt, refresh_expires_at: existing.refreshExpiresAt, session_id: existing.sessionId }, existing);
    }
  } catch { /* Validation remains fail closed if persistence is unavailable. */ }
  syncAuthSessionMirror();
  let observedVersion = authVersion();
  subscribeAuthSession(() => { observedVersion = authVersion(); });
  window.addEventListener(AUTH_EVENT, () => lifecycle.end());
  window.addEventListener(CLEAR_EVENT, () => lifecycle.end());
  window.addEventListener('zaylope:refresh', event => {
    if (event.detail === 'start' && lifecycle.getSnapshot().status === 'AUTHENTICATED') lifecycle.transition('REFRESHING');
    if (event.detail === 'success' && lifecycle.getSnapshot().status === 'REFRESHING') lifecycle.transition('AUTHENTICATED');
    if (event.detail === 'failure' && lifecycle.getSnapshot().status === 'REFRESHING') lifecycle.transition('AUTHENTICATED');
  });
  window.addEventListener('storage', event => {
    // The fence is written before the atomic record. It invalidates requests,
    // but is not itself a committed logout/account-change notification.
    if (event.key !== AUTH_RECORD_KEY) return;
    syncAuthSessionMirror();
    const version = authVersion();
    const current = readStoredAuthSession();
    if (observedVersion === version && (current.token || current.refreshToken || lifecycle.getSnapshot().status === 'UNAUTHENTICATED')) return;
    if (!current.token && !current.refreshToken && event.newValue) {
      try {
        const incoming = JSON.parse(event.newValue);
        if ((incoming.token || incoming.refreshToken) && incoming.version !== version) return; // Incomplete or superseded write.
      } catch { /* An invalid committed record fails closed below. */ }
    }
    observedVersion = version;
    if (!current.token && !current.refreshToken) {
      invalidateRequests(); clearPrivateTabData(); resetCaches(); lifecycle.supersede('UNAUTHENTICATED');
    } else {
      invalidateRequests(); clearPrivateTabData(); resetCaches();
      // A different account must be validated before its content is mounted.
      lifecycle.supersede('INITIALIZING'); void lifecycle.restore({ force: true });
    }
  });
  window.addEventListener('online', () => {
    const snapshot = lifecycle.getSnapshot();
    if (snapshot.status === 'TEMPORARILY_UNAVAILABLE' || snapshot.validationError) void lifecycle.restore({ force: true, background: true });
  });
  window.addEventListener('pageshow', event => { if (event.persisted) void lifecycle.restore({ force: true, background: true, minimumAgeMs: 30_000 }); });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && readStoredAuthSession().token) void lifecycle.restore({ force: true, background: true, minimumAgeMs: 30_000 });
  });
}
