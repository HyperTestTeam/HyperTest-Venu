import API from '../../../Services/api.js';
import { subscribeAuthSession } from '../../../Services/authSession.js';
import { buildSessionIdentity, readAuthSession } from '../../MyAccount/accountSessionStore.js';

export const AFFILIATE_LINKS_ENDPOINT = 'registrations/affiliate/links/';

export const SAVED_LINKS_CACHE_TTL_MS = 60_000;
export const SAVED_LINKS_TIMEOUT_MS = 25_000;
const ALLOWED_ACTIONS = new Set(['COPY', 'WHATSAPP', 'SHARE']);

function isCanceledOrStale(error) {
  return Boolean(
    error?.isStale
    || error?.code === 'SESSION_STALE'
    || error?.code === 'ERR_CANCELED'
    || error?.name === 'CanceledError'
    || error?.name === 'AbortError',
  );
}

export function getSavedLinksErrorMessage(error) {
  const status = error?.response?.status;
  const backendMsg = error?.response?.data?.message || error?.response?.data?.error || error?.response?.data?.detail;
  if (status === 401 || status === 403) {
    return 'Your session has expired. Please sign in again.';
  }
  if (status === 404 && typeof backendMsg === 'string' && backendMsg.trim()) {
    return backendMsg.trim();
  }
  if (error?.code === 'ECONNABORTED' || /timeout/i.test(error?.message || '')) {
    return 'Affiliate links took too long to load. Please retry.';
  }
  if (!error?.response) {
    return 'Unable to connect right now. Check your connection and retry.';
  }
  if (typeof backendMsg === 'string' && backendMsg.trim()) {
    return backendMsg.trim();
  }
  return 'Unable to load affiliate links. Please try again.';
}

function normalizeSavedLink(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const id = raw.id != null ? raw.id : null;
  const url = typeof raw.affiliate_url === 'string' ? raw.affiliate_url.trim() : '';
  const productId = raw.product_id != null ? String(raw.product_id).trim() : '';
  if (id === null || !url || !productId) return null;

  return {
    id,
    membership_id: typeof raw.membership_id === 'string' ? raw.membership_id.trim() : '',
    product_id: productId,
    variant_id: typeof raw.variant_id === 'string' ? raw.variant_id.trim() : '',
    unique_id: typeof raw.unique_id === 'string' ? raw.unique_id.trim() : '',
    affiliate_url: url,
    click_count: Number.isFinite(Number(raw.click_count)) && Number(raw.click_count) >= 0 ? Math.trunc(Number(raw.click_count)) : 0,
    order_count: Number.isFinite(Number(raw.order_count)) && Number(raw.order_count) >= 0 ? Math.trunc(Number(raw.order_count)) : 0,
    commission_earned: Number.isFinite(Number(raw.commission_earned)) && Number(raw.commission_earned) >= 0 ? Number(raw.commission_earned) : 0,
    created_at: typeof raw.created_at === 'string' && raw.created_at.trim() ? raw.created_at.trim() : null,
    updated_at: typeof raw.updated_at === 'string' && raw.updated_at.trim() ? raw.updated_at.trim() : null,
  };
}

export function createSavedAffiliateLinksStore({
  apiGet = (endpoint, config) => API.get(endpoint, config),
  apiPost = (endpoint, data, config) => API.post(endpoint, data, config),
  getStorage = () => (typeof sessionStorage !== 'undefined' ? sessionStorage : null),
  now = Date.now,
} = {}) {
  let sessionEpoch = 0;
  let activeIdentity = '';
  let cachedEntry = null; // { links, savedAt }
  let inFlight = null; // { controller, identity, promise }
  let lastError = '';
  const listeners = new Set();

  function notify() {
    for (const listener of listeners) {
      try {
        listener();
      } catch {
        /* Isolate subscriber failures. */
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
    return Boolean(entry && entry.savedAt != null && now() - entry.savedAt < SAVED_LINKS_CACHE_TTL_MS);
  }

  async function loadLinks({ token, email, force = false } = {}) {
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
      return cachedEntry.links;
    }

    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    lastError = '';

    let rawPromise;
    try {
      rawPromise = Promise.resolve(
        apiGet(AFFILIATE_LINKS_ENDPOINT, {
          ...(controller ? { signal: controller.signal } : {}),
          timeout: SAVED_LINKS_TIMEOUT_MS,
        }),
      );
    } catch (syncError) {
      rawPromise = Promise.reject(syncError);
    }

    const requestRecord = { controller, identity: creds.identity, promise: null, upserts: [] };

    const promise = rawPromise
      .then(response => {
        if (epochAtStart !== sessionEpoch || activeIdentity !== creds.identity || inFlight !== requestRecord) {
          return null;
        }

        const data = response?.data;
        if (!data || typeof data !== 'object' || data.success === false || !Array.isArray(data.links)) {
          throw new Error('Malformed saved affiliate links response.');
        }

        let normalized = data.links.map(normalizeSavedLink).filter(Boolean);
        for (const update of requestRecord.upserts) {
          const previous = normalized.find(item => String(item.id) === String(update.id));
          const merged = { ...previous, ...update, created_at: update.created_at || previous?.created_at || null };
          normalized = [merged, ...normalized.filter(item => String(item.id) !== String(update.id))];
        }
        const completedAt = now();
        const rawSummary = data.summary && typeof data.summary === 'object' ? data.summary : null;
        cachedEntry = {
          links: normalized,
          summary: rawSummary
            ? {
                total_clicks: Math.max(0, Math.trunc(Number(rawSummary.total_clicks) || 0)),
                total_orders: Math.max(0, Math.trunc(Number(rawSummary.total_orders) || 0)),
                total_commission: Math.max(0, Number(rawSummary.total_commission) || 0),
              }
            : null,
          savedAt: completedAt,
        };
        lastError = '';
        inFlight = null;
        notify();
        return normalized;
      })
      .catch(error => {
        if (isCanceledOrStale(error) || epochAtStart !== sessionEpoch || activeIdentity !== creds.identity) {
          if (inFlight === requestRecord) inFlight = null;
          return null;
        }
        if (inFlight === requestRecord) {
          inFlight = null;
        }
        const status = error?.response?.status;
        if (status === 401 || status === 403) {
          resetAll();
        }
        lastError = getSavedLinksErrorMessage(error);
        notify();
        throw error;
      });

    requestRecord.promise = promise;
    inFlight = requestRecord;
    notify();
    return promise;
  }

  function invalidateCache() {
    if (cachedEntry) {
      cachedEntry = null;
      notify();
    }
  }

  function upsertSavedLink(savedLink) {
    const normalized = normalizeSavedLink(savedLink);
    if (!normalized) {
      invalidateCache();
      return;
    }
    if (inFlight) inFlight.upserts.push(normalized);
    if (!cachedEntry) {
      // Cache was cold; let the next view fetch the full authoritative collection.
      return;
    }
    const previous = cachedEntry.links.find(item => String(item.id) === String(normalized.id));
    normalized.created_at ||= previous?.created_at || null;
    if (previous) {
      if (!normalized.click_count && previous.click_count) normalized.click_count = previous.click_count;
      if (!normalized.order_count && previous.order_count) normalized.order_count = previous.order_count;
      if (!normalized.commission_earned && previous.commission_earned) normalized.commission_earned = previous.commission_earned;
    }
    const existing = cachedEntry.links.filter(item => String(item.id) !== String(normalized.id));
    cachedEntry = {
      ...cachedEntry,
      links: [normalized, ...existing],
      savedAt: cachedEntry.savedAt,
    };
    notify();
  }

  async function recordLinkAction(linkId, actionType = 'COPY') {
    const numericId = Number(linkId);
    const normalizedType = String(actionType || '').trim().toUpperCase();
    if (!Number.isSafeInteger(numericId) || numericId <= 0 || !ALLOWED_ACTIONS.has(normalizedType)) {
      return { ok: false };
    }
    try {
      await apiPost(
        `${AFFILIATE_LINKS_ENDPOINT}${numericId}/actions/`,
        { actionType: normalizedType },
        { timeout: 10_000 },
      );
      return { ok: true };
    } catch {
      return { ok: false };
    }
  }

  function getState({ token, email } = {}) {
    const creds = resolveCredentials({ token, email });
    if (!creds.token || !creds.email?.trim() || (activeIdentity && creds.identity !== activeIdentity)) {
      return {
        links: [],
        summary: null,
        loading: false,
        refreshing: false,
        error: '',
        hasLoaded: false,
        lastUpdatedAt: null,
      };
    }

    const hasLoaded = Boolean(cachedEntry);
    const pending = Boolean(inFlight && inFlight.identity === creds.identity);

    return {
      links: hasLoaded ? cachedEntry.links : [],
      summary: hasLoaded ? cachedEntry.summary ?? null : null,
      loading: pending && !hasLoaded,
      refreshing: pending,
      error: lastError,
      hasLoaded,
      lastUpdatedAt: cachedEntry?.savedAt ?? null,
    };
  }

  function clearSessionState() {
    resetAll();
    activeIdentity = '';
    notify();
  }

  return {
    loadLinks,
    getState,
    invalidateCache,
    upsertSavedLink,
    recordLinkAction,
    clearSessionState,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

export const savedAffiliateLinksStore = createSavedAffiliateLinksStore();

subscribeAuthSession(event => {
  if (event !== 'refresh') {
    savedAffiliateLinksStore.clearSessionState();
  }
});
