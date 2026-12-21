import API from '../../Services/api.js';
import {
  getDefaultAuthStorage,
  readStoredAuthSession,
  setStoredAuthUserName,
} from '../../Services/authSession.js';
import { createAccountResources } from './accountResource.js';

export const PROFILE_ENDPOINT = 'applicants/my-account/';
export const ADDRESS_ENDPOINT = 'applicants/address/';
export const PROFILE_DISPLAY_CACHE_KEY = 'zaylope:account_profile_display:v1';
export const PROFILE_CACHE_VERSION = 1;
export const PROFILE_SESSION_CACHE_TTL_MS = 15 * 60 * 1000;
export const PROFILE_TIMEOUT_MS = 25000;
export const ADDRESS_TIMEOUT_MS = 15000;

export function buildSessionIdentity(token = '', email = '') {
  return `${String(token || '')}:${String(email || '').trim().toLowerCase()}`;
}

export function buildSessionTag(token = '', email = '') {
  const input = `${String(token || '')}::${String(email || '').trim().toLowerCase()}`;
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < input.length; i += 1) {
    const code = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ code, 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ code, 0x85ebca6b) >>> 0;
  }
  return `${h1.toString(16).padStart(8, '0')}${h2.toString(16).padStart(8, '0')}`;
}

export function readAuthSession(storage = getDefaultAuthStorage()) {
  if (!storage) {
    return { token: '', email: '', name: '', identity: ':' };
  }
  const { token, email, name } = readStoredAuthSession(storage);
  return {
    token,
    email,
    name,
    identity: buildSessionIdentity(token, email),
  };
}

// Explicit whitelist for sessionStorage display restoration: excludes phone number,
// DOB, gender, address, PAN, bank details, passwords, OTPs, and raw auth tokens.
export function sanitizeDisplayCacheData(data, normalizedEmail) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return null;
  const email = typeof data.email === 'string' && data.email.trim()
    ? data.email.trim().toLowerCase()
    : normalizedEmail;
  if (!email || email !== normalizedEmail) return null;

  const membershipId = typeof data.membership_id === 'string' ? data.membership_id.trim() : '';
  const membershipStatus = typeof data.membership_status === 'string' ? data.membership_status.trim() : '';
  const membershipType = typeof data.membership_type === 'string' ? data.membership_type.trim() : '';
  const fullName = typeof data.full_name === 'string' ? data.full_name.trim() : '';

  if (!membershipId && !membershipStatus && !fullName) return null;

  return {
    membership_id: membershipId,
    membership_status: membershipStatus,
    membership_type: membershipType,
    full_name: fullName,
    email,
  };
}

export function clearSessionDisplayCache(storage) {
  if (!storage || typeof storage.removeItem !== 'function') return;
  try {
    storage.removeItem(PROFILE_DISPLAY_CACHE_KEY);
  } catch {
    /* Ignore storage access errors. */
  }
}

export function writeSessionDisplayCache(storage, token, email, data, now = Date.now) {
  if (!storage || typeof storage.setItem !== 'function') return;
  const normalizedEmail = String(email || '').trim().toLowerCase();
  if (!token || !normalizedEmail) return;

  const sanitized = sanitizeDisplayCacheData(data, normalizedEmail);
  if (!sanitized) return;

  const savedAt = now();
  const payload = {
    version: PROFILE_CACHE_VERSION,
    email: normalizedEmail,
    sessionTag: buildSessionTag(token, normalizedEmail),
    savedAt,
    expiresAt: savedAt + PROFILE_SESSION_CACHE_TTL_MS,
    data: sanitized,
  };

  try {
    storage.setItem(PROFILE_DISPLAY_CACHE_KEY, JSON.stringify(payload));
  } catch {
    /* Ignore storage quota or restricted-mode errors. */
  }
}

export function readSessionDisplayCache(storage, token, email, now = Date.now) {
  if (!storage || typeof storage.getItem !== 'function') return undefined;
  const normalizedEmail = String(email || '').trim().toLowerCase();
  if (!token || !normalizedEmail) return undefined;

  let raw;
  try {
    raw = storage.getItem(PROFILE_DISPLAY_CACHE_KEY);
  } catch {
    return undefined;
  }
  if (!raw) return undefined;

  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    clearSessionDisplayCache(storage);
    return undefined;
  }

  const currentTime = now();
  const expectedTag = buildSessionTag(token, normalizedEmail);
  const validEnvelope = Boolean(
    parsed
    && typeof parsed === 'object'
    && parsed.version === PROFILE_CACHE_VERSION
    && typeof parsed.email === 'string'
    && parsed.email.trim().toLowerCase() === normalizedEmail
    && parsed.sessionTag === expectedTag
    && Number.isFinite(parsed.savedAt)
    && Number.isFinite(parsed.expiresAt)
    && parsed.savedAt <= currentTime
    && parsed.expiresAt > currentTime
    && currentTime - parsed.savedAt <= PROFILE_SESSION_CACHE_TTL_MS,
  );

  if (!validEnvelope) {
    clearSessionDisplayCache(storage);
    return undefined;
  }

  const sanitized = sanitizeDisplayCacheData(parsed.data, normalizedEmail);
  if (!sanitized) {
    clearSessionDisplayCache(storage);
    return undefined;
  }

  return sanitized;
}

export function isCompleteProfileData(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return false;
  const hasEmail = typeof data.email === 'string' && data.email.trim().length > 0;
  const hasMembershipId = typeof data.membership_id === 'string'
    ? data.membership_id.trim().length > 0
    : Boolean(data.membership_id);
  const hasPhone = typeof data.mobile_number === 'string'
    ? data.mobile_number.trim().length > 0
    : Boolean(data.mobile_number);
  return hasEmail && hasMembershipId && hasPhone;
}

const PRESERVE_IF_EMPTY_INCOMING = new Set([
  'membership_id',
  'membership_status',
  'membership_type',
  'mobile_number',
  'email',
  'mobile_verified',
  'email_verified',
]);

export function mergeProfileData(base, incoming, { source = 'client' } = {}) {
  const result = { ...(base && typeof base === 'object' ? base : {}) };
  if (!incoming || typeof incoming !== 'object') return result;

  for (const [key, value] of Object.entries(incoming)) {
    if (value === undefined) continue;
    if (
      source !== 'server'
      && PRESERVE_IF_EMPTY_INCOMING.has(key)
      && (value == null || value === '')
      && result[key] != null
      && result[key] !== ''
    ) {
      continue;
    }
    result[key] = value;
  }
  return result;
}

function isCanceledOrStale(error) {
  return Boolean(
    error?.isStale
    || error?.code === 'SESSION_STALE'
    || error?.code === 'ERR_CANCELED'
    || error?.name === 'CanceledError'
    || error?.name === 'AbortError',
  );
}

export function isAuthInvalidError(error) {
  const status = error?.response?.status;
  return status === 401 || /does not match/i.test(error?.message || '');
}

export function createAccountSessionStore({
  apiGet = (endpoint, config) => API.get(endpoint, config),
  getStorage = () => getDefaultAuthStorage(),
  now = Date.now,
} = {}) {
  const resources = createAccountResources(
    (endpoint, requestConfig) =>
      apiGet(endpoint, {
        ...(requestConfig || {}),
        timeout: requestConfig?.timeout ?? (endpoint === ADDRESS_ENDPOINT ? ADDRESS_TIMEOUT_MS : PROFILE_TIMEOUT_MS),
      }),
    now,
  );
  let sessionEpoch = 0;
  let activeIdentity = '';
  const listeners = new Set();
  const profileErrors = new Map();

  function notify() {
    for (const listener of listeners) {
      try {
        listener();
      } catch {
        /* Isolate subscriber errors. */
      }
    }
  }

  function ensureIdentity(identity) {
    if (activeIdentity && identity !== activeIdentity) {
      sessionEpoch += 1;
      resources.clear();
      profileErrors.clear();
    }
    activeIdentity = identity;
  }

  function syncSessionUserName(data, identity) {
    const storage = getStorage();
    const fullName = typeof data?.full_name === 'string' ? data.full_name.trim() : '';
    if (!storage || !fullName) return;
    const current = readAuthSession(storage);
    if (current.identity === identity) {
      setStoredAuthUserName(fullName, storage);
    }
  }

  function resolveCredentials(options = {}) {
    const fallback = readAuthSession(getStorage());
    const token = options.token ?? fallback.token;
    const email = options.email ?? fallback.email;
    const identity = buildSessionIdentity(token, email);
    return { token, email, identity };
  }

  async function loadProfile({ token, email, force = false, requestConfig } = {}) {
    const creds = resolveCredentials({ token, email });
    if (!creds.token || !creds.email?.trim()) {
      return null;
    }

    ensureIdentity(creds.identity);
    const epochAtStart = sessionEpoch;

    if (!force) {
      const meta = resources.getMeta(creds.identity, PROFILE_ENDPOINT);
      const cached = resources.peek(creds.identity, PROFILE_ENDPOINT);
      if (cached !== undefined && (meta?.fromServer || isCompleteProfileData(cached))) {
        return cached;
      }
    }

    profileErrors.delete(creds.identity);
    try {
      const data = await resources.load(creds.identity, PROFILE_ENDPOINT, creds.email, {
        force,
        validateCompleteness: isCompleteProfileData,
        merge: mergeProfileData,
        requestConfig,
        authoritative: requestConfig?._authValidation === true,
      });
      if (epochAtStart !== sessionEpoch || activeIdentity !== creds.identity) {
        return null;
      }
      profileErrors.delete(creds.identity);
      const displayData = resources.peek(creds.identity, PROFILE_ENDPOINT) || data;
      writeSessionDisplayCache(getStorage(), creds.token, creds.email, displayData, now);
      syncSessionUserName(displayData, creds.identity);
      notify();
      return data;
    } catch (error) {
      if (isCanceledOrStale(error) || epochAtStart !== sessionEpoch || activeIdentity !== creds.identity) {
        if (requestConfig?._authValidation === true) throw error;
        return null;
      }
      if (isAuthInvalidError(error)) {
        sessionEpoch += 1;
        resources.clear();
        clearSessionDisplayCache(getStorage());
      }
      profileErrors.set(creds.identity, error);
      notify();
      throw error;
    }
  }

  async function loadAddress({ token, email, force = false } = {}) {
    const creds = resolveCredentials({ token, email });
    if (!creds.token || !creds.email?.trim()) {
      return null;
    }

    ensureIdentity(creds.identity);
    const epochAtStart = sessionEpoch;
    try {
      const data = await resources.load(creds.identity, ADDRESS_ENDPOINT, creds.email, { force });
      if (epochAtStart !== sessionEpoch || activeIdentity !== creds.identity) {
        return null;
      }
      notify();
      return data;
    } catch (error) {
      if (isCanceledOrStale(error) || epochAtStart !== sessionEpoch || activeIdentity !== creds.identity) {
        if (requestConfig?._authValidation === true) throw error;
        return null;
      }
      if (isAuthInvalidError(error)) {
        sessionEpoch += 1;
        resources.clear();
        clearSessionDisplayCache(getStorage());
        notify();
      }
      throw error;
    }
  }

  function prefetch({ token, email, includeAddress = false } = {}) {
    const creds = resolveCredentials({ token, email });
    if (!creds.token || !creds.email?.trim()) {
      return { profilePromise: null, addressPromise: null };
    }

    const profilePromise = loadProfile({ token: creds.token, email: creds.email }).catch(() => null);
    const addressPromise = includeAddress
      ? loadAddress({ token: creds.token, email: creds.email }).catch(() => null)
      : null;

    return { profilePromise, addressPromise };
  }

  function peekProfile({ token, email } = {}) {
    const creds = resolveCredentials({ token, email });
    if (!creds.token || !creds.email?.trim()) return undefined;
    return resources.peek(creds.identity, PROFILE_ENDPOINT);
  }

  function peekDisplayProfile({ token, email } = {}) {
    const creds = resolveCredentials({ token, email });
    if (!creds.token || !creds.email?.trim()) return null;

    const memory = resources.peek(creds.identity, PROFILE_ENDPOINT);
    if (memory !== undefined) {
      const meta = resources.getMeta(creds.identity, PROFILE_ENDPOINT);
      const authoritative = Boolean(meta?.fromServer || isCompleteProfileData(memory));
      return { data: memory, source: 'memory', needsRevalidation: !authoritative };
    }

    const sessionCached = readSessionDisplayCache(getStorage(), creds.token, creds.email, now);
    if (sessionCached !== undefined) {
      return { data: sessionCached, source: 'session_cache', needsRevalidation: true };
    }

    return null;
  }

  function isProfilePending({ token, email } = {}) {
    const creds = resolveCredentials({ token, email });
    if (!creds.token || !creds.email?.trim()) return false;
    ensureIdentity(creds.identity);
    return Boolean(resources.getMeta(creds.identity, PROFILE_ENDPOINT)?.inFlight);
  }

  function isAddressPending({ token, email } = {}) {
    const creds = resolveCredentials({ token, email });
    if (!creds.token || !creds.email?.trim()) return false;
    ensureIdentity(creds.identity);
    return Boolean(resources.getMeta(creds.identity, ADDRESS_ENDPOINT)?.inFlight);
  }

  function peekAddress({ token, email } = {}) {
    const creds = resolveCredentials({ token, email });
    if (!creds.token || !creds.email?.trim()) return undefined;
    return resources.peek(creds.identity, ADDRESS_ENDPOINT);
  }

  function getProfileError({ token, email } = {}) {
    const creds = resolveCredentials({ token, email });
    return profileErrors.get(creds.identity) || null;
  }

  function updateProfileCache({ token, email } = {}, data) {
    const creds = resolveCredentials({ token, email });
    if (!creds.token || !creds.email?.trim()) return;
    ensureIdentity(creds.identity);
    profileErrors.delete(creds.identity);
    resources.update(creds.identity, PROFILE_ENDPOINT, data, {
      complete: isCompleteProfileData(data),
      merge: mergeProfileData,
    });
    const merged = resources.peek(creds.identity, PROFILE_ENDPOINT) || data;
    writeSessionDisplayCache(getStorage(), creds.token, creds.email, merged, now);
    syncSessionUserName(merged, creds.identity);
    notify();
  }

  function updateAddressCache({ token, email } = {}, data) {
    const creds = resolveCredentials({ token, email });
    if (!creds.token || !creds.email?.trim()) return;
    ensureIdentity(creds.identity);
    resources.update(creds.identity, ADDRESS_ENDPOINT, data);
    notify();
  }

  function clearSessionState() {
    sessionEpoch += 1;
    activeIdentity = '';
    resources.clear();
    profileErrors.clear();
    clearSessionDisplayCache(getStorage());
    notify();
  }

  function subscribe(listener) {
    if (typeof listener !== 'function') return () => {};
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }

  return {
    resources: {
      peek: (key, endpoint) => resources.peek(key, endpoint),
      load: (key, endpoint, email, options) => resources.load(key, endpoint, email, options),
      update: (key, endpoint, data, options) => resources.update(key, endpoint, data, options),
    },
    loadProfile,
    loadAddress,
    prefetch,
    peekProfile,
    peekDisplayProfile,
    peekAddress,
    getProfileError,
    isProfilePending,
    isAddressPending,
    updateProfileCache,
    updateAddressCache,
    clearSessionState,
    subscribe,
  };
}

export const accountSessionStore = createAccountSessionStore();

export function prefetchAccountSession(options) {
  return accountSessionStore.prefetch(options);
}

export function clearAccountSessionState() {
  accountSessionStore.clearSessionState();
}
