import axios from 'axios';
import { AUTH_EVENT, authEpoch } from '../auth/contract.js';
import { AUTH_RESTORE_TIMEOUT_MS } from '../auth/lifecycle.js';
import { getStoredAuthToken, getStoredRefreshToken, readStoredAuthSession,
  updateRefreshedAuthTokens, isAccessTokenExpiringSoon, authVersion } from './authSession.js';
export const API_BASE_URL = import.meta.env?.VITE_API_URL || 'https://hypertest-venu.onrender.com/api/v1/';
const API = axios.create({ baseURL: API_BASE_URL, timeout: 75000, headers: { 'Content-Type': 'application/json' } });
const OPTIONAL_AUTH_PATHS = new Set(['applicants/auth/session/', 'applicants/auth/refresh/', 'applicants/auth/logout/']);
const missingCapabilities = new Map();
export const AUTH_CAPABILITY_RETRY_MS = 60_000;
// Memory-only, API-base-scoped negative caching. An upgrade is discovered without rebuilding the frontend.
export async function optionalAuthRequest(path, request, now = Date.now()) {
  if (!OPTIONAL_AUTH_PATHS.has(path)) throw new Error('Unknown optional authentication endpoint.');
  const key = `${API_BASE_URL}:${path}`;
  if ((missingCapabilities.get(key) || 0) > now) return null;
  try {
    const response = await request();
    missingCapabilities.delete(key);
    return response;
  } catch (error) {
    if (error.response?.status !== 404) throw error;
    missingCapabilities.set(key, now + AUTH_CAPABILITY_RETRY_MS);
    return null;
  }
}
export function recheckAuthCapabilities() { missingCapabilities.clear(); }
export const AUTH_VALIDATION_REQUEST_TIMEOUT_MS = AUTH_RESTORE_TIMEOUT_MS;
let authProfileLoader = (_credentials, config) => API.get('applicants/my-account/', config).then(response => response.data);
export function configureAuthProfileLoader(loader) { authProfileLoader = loader; }
let validationFlight = null;
export function validateAuthProfile(_credentials, { signal } = {}) {
  const identity = `${authEpoch()}:${authVersion()}`;
  if (validationFlight?.identity === identity) return validationFlight.promise;
  const config = { signal, timeout: AUTH_VALIDATION_REQUEST_TIMEOUT_MS, _authValidation: true };
  const credentials = _credentials || readStoredAuthSession();
  const flight = { identity, promise: null };
  flight.promise = (async () => {
    // My Account uses the backend authenticator in both contracts and returns membership eligibility.
    // One authoritative request replaces the redundant status-then-profile waterfall.
    const profile = await authProfileLoader(credentials, config);
    if (!profile?.email || profile.email.trim().toLowerCase() !== credentials.email?.trim().toLowerCase()) throw new Error('Session profile was not confirmed.');
    return profile;
  })().finally(() => { if (validationFlight === flight) validationFlight = null; });
  validationFlight = flight;
  return flight.promise;
}
const publicRequest = config => config.skipAuth || config._skipAuthRefresh ||
  /^(?:health\/|applicants\/(?:login\/|otp\/|auth\/(?:refresh|logout)\/|$))/.test(config.url || '');
const stale = () => new axios.CanceledError('Session changed.');
const refreshState = detail => {
  if (typeof window !== 'undefined' && typeof CustomEvent !== 'undefined') window.dispatchEvent(new CustomEvent('zaylope:refresh', { detail }));
};
function invalid() {
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(AUTH_EVENT));
}
export function withSessionLock(work, { timeoutMs = 5000 } = {}) {
  if (globalThis.navigator?.locks?.request) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    return navigator.locks.request('zaylope:session', { signal: controller.signal }, async () => {
      clearTimeout(timer); return work();
    }).finally(() => clearTimeout(timer));
  }
  // Storage leases cannot guarantee exclusion when a tab is suspended.
  return Promise.reject(new Error('Session renewal requires a browser supporting Web Locks over HTTPS.'));
}
let refreshPromise = null;
export function refreshAuthSession(failedToken = '') {
  if (refreshPromise) return refreshPromise;
  const version = authVersion(), generation = authEpoch();
  refreshPromise = withSessionLock(async () => {
    if (version !== authVersion() || generation !== authEpoch()) throw stale();
    const current = readStoredAuthSession();
    if (failedToken && current.token !== failedToken) return current.token;
    if (!failedToken && current.token && !isAccessTokenExpiringSoon()) return current.token;
    if (!current.refreshToken) { invalid(); throw stale(); }
    refreshState('start');
    try {
      const response = await optionalAuthRequest('applicants/auth/refresh/', () => axios.post(`${API_BASE_URL}applicants/auth/refresh/`,
        { refresh_token: current.refreshToken }, { timeout: 30000 }));
      if (!response) throw new Error('The backend session renewal endpoint is unavailable.');
      const { data } = response;
      if (!data?.access_token || !data?.refresh_token) throw new Error('Invalid session refresh response.');
      if (version !== authVersion() || generation !== authEpoch()) {
        // A terminated/replaced session must never be restored by a late response.
        try { await revokeCredentials({ token: data.access_token, refreshToken: data.refresh_token }); } catch { /* Revocation remains unconfirmed. */ }
        throw stale();
      }
      updateRefreshedAuthTokens(data);
      refreshState('success');
      return data.access_token;
    } catch (error) {
      const permanent = ['invalid_refresh_token', 'session_expired', 'session_revoked', 'user_inactive'].includes(error.response?.data?.code);
      if (version === authVersion() && generation === authEpoch()) {
        if (permanent) invalid();
        else refreshState('failure');
      }
      if (permanent || error.code === 'ERR_CANCELED') throw error;
      throw new Error('Session renewal is temporarily unavailable. Please retry.', { cause: error });
    }
  }).finally(() => { refreshPromise = null; });
  return refreshPromise;
}
export async function revokeCredentials({ token, refreshToken }) {
  if (!token && !refreshToken) return { revoked: false };
  const response = await optionalAuthRequest('applicants/auth/logout/', () => axios.post(`${API_BASE_URL}applicants/auth/logout/`,
    refreshToken ? { refresh_token: refreshToken } : {},
    { timeout: 8000, headers: token ? { Authorization: `Token ${token}` } : {} }));
  if (!response) return { revoked: false, unsupported: true };
  return { revoked: response.data?.logged_out === true };
}
API.interceptors.request.use(async config => {
  const publicAuth = publicRequest(config);
  const generation = authEpoch(), version = authVersion();
  if (!publicAuth && getStoredRefreshToken() && (!getStoredAuthToken() || isAccessTokenExpiringSoon())) await refreshAuthSession();
  if (generation !== authEpoch() || version !== authVersion()) throw stale();
  config.authGeneration = generation;
  config.authVersion = version;
  config.authToken = publicAuth ? '' : getStoredAuthToken();
  if (config.authToken) config.headers.Authorization = `Token ${config.authToken}`;
  else delete config.headers.Authorization;
  if (typeof FormData !== 'undefined' && config.data instanceof FormData) {
    if (typeof config.headers?.delete === 'function') config.headers.delete('Content-Type');
    else if (config.headers) delete config.headers['Content-Type'];
  }
  return config;
});
function assertCurrent(config) {
  if (config && (config.authGeneration !== authEpoch() || config.authVersion !== authVersion())) throw stale();
}
async function rejectOrVerifySession(error) {
  const config = error.config;
  if (config._authValidation || ['applicants/auth/session/', 'applicants/my-account/'].includes(config.url)) {
    invalid(); assertCurrent(config); throw error;
  }
  // A feature API's 401 is not sufficient evidence to terminate a valid session.
  try { await validateAuthProfile(); } catch (validationError) {
    assertCurrent(config);
    throw new Error('Session verification is temporarily unavailable. Please retry.', { cause: validationError });
  }
  assertCurrent(config);
  // Keep the original HTTP failure in cause; page-level legacy 401 handlers must not clear a confirmed session.
  throw Object.assign(new Error(getApiErrorMessage(error, 'This request was rejected. Please try again.'), { cause: error }), { code: 'AUTHORIZATION_REJECTED' });
}
API.interceptors.response.use(response => { assertCurrent(response.config); return response; }, async error => {
  const config = error.config;
  assertCurrent(config);
  if (config?.authToken && error.response?.status === 401 && !config._retry) {
    if (getStoredRefreshToken()) {
      const token = await refreshAuthSession(config.authToken);
      assertCurrent(config);
      const method = String(config.method || 'get').toLowerCase();
      const safeToReplay = ['get', 'head', 'options'].includes(method);
      if (token && safeToReplay) { config._retry = true; return API(config); }
    } else return rejectOrVerifySession(error);
  } else if (config?.authToken && config._retry && error.response?.status === 401) {
    if (config.authToken !== getStoredAuthToken()) throw stale();
    return rejectOrVerifySession(error);
  }
  return Promise.reject(error);
});
let lastWarmUpAt = 0;
let warmUpPromise = null;

export function warmUpBackend() {
    const now = Date.now();
    if (warmUpPromise || now - lastWarmUpAt < 60_000) {
        return warmUpPromise || Promise.resolve();
    }
    lastWarmUpAt = now;
    warmUpPromise = API.get("health/", { timeout: 65000 })
        .catch(() => {})
        .finally(() => {
            warmUpPromise = null;
        });
    return warmUpPromise;
}

export function getApiErrorMessage(error, fallbackMessage = "Something went wrong. Please try again.") {
    if (error?.code === 'AUTHORIZATION_REJECTED') return error.message;
    const data = error?.response?.data;

    if (typeof data === "string") {
        const trimmed = data.trim();
        if (trimmed && !trimmed.startsWith("<")) {
            return trimmed;
        }
    }

    if (data && typeof data === "object") {
        if (typeof data.error === "string" && data.error.trim()) {
            return data.error.trim();
        }
        if (typeof data.message === "string" && data.message.trim()) {
            return data.message.trim();
        }
        if (typeof data.detail === "string" && data.detail.trim()) {
            return data.detail.trim();
        }
        const fieldMessages = Object.entries(data)
            .map(([field, messages]) => {
                const details = Array.isArray(messages)
                    ? messages.join(", ")
                    : String(messages);
                return `${field.replaceAll("_", " ")}: ${details}`;
            })
            .filter(Boolean);
        if (fieldMessages.length > 0) {
            return fieldMessages.join(" | ");
        }
    }

    if (error?.code === "ECONNABORTED" || /timeout/i.test(error?.message || "")) {
        return "The server is taking longer than expected to respond (it may be waking up). Please try again in a moment.";
    }

    if (!error?.response) {
        return "Unable to connect to the server. Please check your internet connection and try again.";
    }

    if (error.response.status >= 500) {
        return "The server encountered an error. Please try again in a moment.";
    }

    return error?.message || fallbackMessage;
}


export default API;
