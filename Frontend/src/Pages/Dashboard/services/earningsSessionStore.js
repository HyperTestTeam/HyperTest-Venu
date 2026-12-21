import API from '../../../Services/api.js';
import { buildSessionIdentity, readAuthSession } from '../../MyAccount/accountSessionStore.js';
import {
  getEarningsErrorMessage,
  getInitialEarningsSummary,
  mapEarningsApiToSummary,
} from './earningsSummaryService.js';

export const EARNINGS_ENDPOINT = 'registrations/earnings/';
export const EARNINGS_CACHE_TTL_MS = 60_000;
export const EARNINGS_TIMEOUT_MS = 25_000;

function isCanceledOrStale(error) {
  return Boolean(
    error?.isStale
    || error?.code === 'SESSION_STALE'
    || error?.code === 'ERR_CANCELED'
    || error?.name === 'CanceledError'
    || error?.name === 'AbortError',
  );
}

function isAuthInvalidError(error) {
  const status = error?.response?.status;
  return status === 401 || status === 403;
}

// Private in-memory earnings store keyed strictly to the active authenticated identity.
// Never persists financial balances to localStorage or sessionStorage.
export function createEarningsSessionStore({
  apiGet = (endpoint, config) => API.get(endpoint, config),
  getStorage = () => (typeof sessionStorage !== 'undefined' ? sessionStorage : null),
  now = Date.now,
} = {}) {
  let sessionEpoch = 0;
  let activeIdentity = '';
  let cachedEntry = null; // { data, savedAt, lastUpdatedAt }
  let inFlight = null; // { promise, controller, identity }
  let lastError = '';
  let revision = 0;
  const listeners = new Set();

  function notify() {
    revision += 1;
    for (const listener of listeners) {
      try {
        listener();
      } catch {
        /* Isolate subscriber errors. */
      }
    }
  }

  function abortInFlight() {
    if (inFlight?.controller && typeof inFlight.controller.abort === 'function') {
      try {
        inFlight.controller.abort();
      } catch {
        /* Ignore abort failures. */
      }
    }
    inFlight = null;
  }

  function resetAll() {
    sessionEpoch += 1;
    abortInFlight();
    cachedEntry = null;
    lastError = '';
  }

  function ensureIdentity(identity) {
    if (activeIdentity && identity !== activeIdentity) {
      resetAll();
    }
    activeIdentity = identity;
  }

  function resolveCredentials(options = {}) {
    const fallback = readAuthSession(getStorage());
    const token = options.token ?? fallback.token;
    const email = options.email ?? fallback.email;
    const identity = buildSessionIdentity(token, email);
    return { token, email, identity };
  }

  function isFresh(entry) {
    return Boolean(entry && entry.savedAt != null && now() - entry.savedAt < EARNINGS_CACHE_TTL_MS);
  }

  async function loadEarnings({ token, email, force = false } = {}) {
    const creds = resolveCredentials({ token, email });
    if (!creds.token || !creds.email?.trim()) {
      return null;
    }

    ensureIdentity(creds.identity);
    const epochAtStart = sessionEpoch;

    if (inFlight && inFlight.identity === creds.identity) {
      return inFlight.promise;
    }

    if (!force && isFresh(cachedEntry)) {
      return cachedEntry.data;
    }

    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    lastError = '';

    let rawPromise;
    try {
      rawPromise = Promise.resolve(
        apiGet(EARNINGS_ENDPOINT, {
          ...(controller ? { signal: controller.signal } : {}),
          timeout: EARNINGS_TIMEOUT_MS,
        }),
      );
    } catch (syncError) {
      rawPromise = Promise.reject(syncError);
    }

    const requestRecord = { controller, identity: creds.identity, promise: null };

    const promise = rawPromise
      .then(response => {
        if (epochAtStart !== sessionEpoch || activeIdentity !== creds.identity || inFlight !== requestRecord) {
          return null;
        }
        const raw = response?.data;
        if (raw == null || typeof raw !== 'object' || Array.isArray(raw)) {
          throw new Error('Earnings response was invalid.');
        }

        const completedAt = now();
        const summary = mapEarningsApiToSummary(raw, { updatedAt: completedAt });
        if (summary.status !== 'available') {
          throw new Error('Earnings figures were unavailable.');
        }

        cachedEntry = {
          data: summary,
          savedAt: completedAt,
          lastUpdatedAt: completedAt,
        };
        lastError = '';
        inFlight = null;
        notify();
        return summary;
      })
      .catch(error => {
        if (isCanceledOrStale(error) || epochAtStart !== sessionEpoch || activeIdentity !== creds.identity) {
          if (inFlight === requestRecord) inFlight = null;
          return null;
        }
        if (inFlight === requestRecord) {
          inFlight = null;
        }
        if (isAuthInvalidError(error)) {
          resetAll();
        }
        lastError = getEarningsErrorMessage(error);
        notify();
        throw error;
      });

    requestRecord.promise = promise;
    inFlight = requestRecord;
    notify();
    return promise;
  }

  function prefetch({ token, email } = {}) {
    const creds = resolveCredentials({ token, email });
    if (!creds.token || !creds.email?.trim()) return null;
    return loadEarnings({ token: creds.token, email: creds.email }).catch(() => null);
  }

  function updateEarningsCache({ token, email } = {}, raw) {
    const creds = resolveCredentials({ token, email });
    if (!creds.token || !creds.email?.trim()) return;
    ensureIdentity(creds.identity);
    const updatedAt = now();
    const summary = mapEarningsApiToSummary(raw, { updatedAt });
    if (summary.status !== 'available') return;
    cachedEntry = {
      data: summary,
      savedAt: updatedAt,
      lastUpdatedAt: updatedAt,
    };
    lastError = '';
    notify();
  }

  function getEarningsState({ token, email } = {}) {
    const creds = resolveCredentials({ token, email });
    if (!creds.token || !creds.email?.trim()) {
      return {
        summary: getInitialEarningsSummary(),
        loading: false,
        refreshing: false,
        error: '',
        hasLoaded: false,
        lastUpdatedAt: null,
      };
    }

    if (activeIdentity && creds.identity !== activeIdentity) {
      return {
        summary: getInitialEarningsSummary(),
        loading: false,
        refreshing: false,
        error: '',
        hasLoaded: false,
        lastUpdatedAt: null,
      };
    }

    const hasLoaded = Boolean(cachedEntry?.data);
    const pending = Boolean(inFlight && inFlight.identity === creds.identity);
    const summary = hasLoaded
      ? cachedEntry.data
      : pending
        ? { ...getInitialEarningsSummary(), status: 'loading' }
        : lastError
          ? { ...getInitialEarningsSummary(), status: 'error' }
          : getInitialEarningsSummary();

    return {
      summary,
      loading: pending && !hasLoaded,
      refreshing: pending,
      error: lastError,
      hasLoaded,
      lastUpdatedAt: cachedEntry?.lastUpdatedAt ?? null,
    };
  }

  function clearSessionState() {
    resetAll();
    activeIdentity = '';
    const storage = getStorage();
    if (storage && typeof storage.removeItem === 'function') {
      try {
        storage.removeItem('zaylopeEarningsCache');
      } catch {
        /* Ignore storage access errors. */
      }
    }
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
    loadEarnings,
    prefetch,
    updateEarningsCache,
    getEarningsState,
    clearSessionState,
    subscribe,
    getVersion: () => revision,
  };
}

export const earningsSessionStore = createEarningsSessionStore();

export function prefetchEarningsSession(options) {
  return earningsSessionStore.prefetch(options);
}

export function clearEarningsSessionState() {
  earningsSessionStore.clearSessionState();
}
