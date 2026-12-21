import { loadAffiliateMembership, isValidMembershipId, membershipError, describeMembershipError } from './affiliateMembership.js';
import {
  createDemoAffiliateLinkProvider,
  isProductEligible,
  productSharingRestriction,
  isValidProductId,
  normalizeOptionalVariantId,
} from './demoAffiliateLinkProvider.js';
import { resolveCanonicalProductId } from '../mocks/productCatalogMockData.js';
import {
  createDjangoAffiliateLinkProvider,
  getConfiguredReferralOrigin,
  validateAffiliateResponseUrl,
} from './djangoAffiliateLinkProvider.js';
import { savedAffiliateLinksStore } from './savedAffiliateLinksStore.js';

const BACKEND_URL_FIELDS = [
  'affiliateUrl',
  'affiliate_url',
  'trackingUrl',
  'tracking_url',
  'shareUrl',
  'share_url',
];

function extractBackendMessage(error) {
  const data = error?.response?.data;
  if (!data || typeof data !== 'object') return '';
  for (const field of ['message', 'error', 'detail']) {
    const value = data[field];
    if (typeof value === 'string' && value.trim()) return value.trim();
  }
  return '';
}

export function classifyAffiliateRequestError(error, phase = 'prepare') {
  if (error?.code === 'affiliate_session_changed') {
    return {
      stale: true,
      errorCode: 'affiliate_session_changed',
      canRetry: false,
      reason: 'Active account changed while preparing your link.',
    };
  }
  if (error?.code === 'affiliate_origin_invalid') {
    return {
      errorCode: 'affiliate_origin_invalid',
      canRetry: false,
      reason: 'Referral domain is not configured. Please try again later.',
    };
  }
  if (error?.code === 'affiliate_product_invalid') {
    return {
      errorCode: 'product_ineligible',
      canRetry: false,
      reason: 'This product is unavailable for affiliate sharing.',
    };
  }
  if (error?.code === 'affiliate_membership_invalid') {
    return {
      errorCode: 'membership_missing',
      canRetry: false,
      reason: 'Your Membership ID is unavailable. Check My Account and try again.',
    };
  }
  if (error?.code === 'affiliate_response_invalid') {
    return {
      errorCode: 'affiliate_response_invalid',
      canRetry: true,
      reason: 'Affiliate link service returned an invalid link. Please try again.',
    };
  }
  const status = error?.response?.status ?? error?.cause?.response?.status;
  const backendMessage = extractBackendMessage(error) || extractBackendMessage(error?.cause);
  if (status === 401 || error?.code === 'AUTHORIZATION_REJECTED') {
    return {
      errorCode: 'affiliate_auth_required',
      canRetry: false,
      reason: 'Your session expired. Please sign in again.',
    };
  }
  if (status === 403) {
    return {
      errorCode: 'affiliate_forbidden',
      canRetry: false,
      reason: backendMessage || 'You do not have permission to share affiliate links.',
    };
  }
  if (status === 400 || status === 422) {
    return {
      errorCode: 'affiliate_validation_failed',
      canRetry: false,
      reason: backendMessage || 'Unable to prepare a link for this product.',
    };
  }
  if (status === 404) {
    return {
      errorCode: 'affiliate_not_found',
      canRetry: true,
      reason: backendMessage || 'Affiliate link service could not be found. Please try again.',
    };
  }
  if (status === 429) {
    return {
      errorCode: 'affiliate_rate_limited',
      canRetry: true,
      reason: 'Too many requests. Please wait a moment and try again.',
    };
  }
  if (typeof status === 'number' && status >= 500) {
    return {
      errorCode: 'affiliate_server_error',
      canRetry: true,
      reason: 'Affiliate link service is temporarily unavailable. Please try again.',
    };
  }
  if (error?.code === 'ECONNABORTED' || /timeout/i.test(error?.message || '')) {
    return {
      errorCode: 'affiliate_timeout',
      canRetry: true,
      reason: 'The request timed out. Please try again.',
    };
  }
  if (error?.code === 'ERR_NETWORK' || (!error?.response && error?.isAxiosError)) {
    return {
      errorCode: 'affiliate_network_error',
      canRetry: true,
      reason: 'Unable to connect right now. Check your connection and try again.',
    };
  }
  return {
    errorCode: 'affiliate_request_failed',
    canRetry: true,
    reason: phase === 'load'
      ? 'Unable to load your product links. Please try again.'
      : 'Unable to prepare your link. Please try again.',
  };
}

export function resolveProductionAffiliateUrl(product, referralOrigin = getConfiguredReferralOrigin(), membershipId) {
  if (!product || typeof product !== 'object') return null;

  for (const field of BACKEND_URL_FIELDS) {
    const candidate = product[field];
    if (typeof candidate !== 'string' || !candidate.trim()) continue;
    // Catalog URLs must still bind to the validated member and product.
    if (!isValidMembershipId(membershipId)) continue;
    try {
      const uniqueId = product.uniqueId || product.unique_id || new URL(candidate).pathname.split('/').at(-1);
      const validated = validateAffiliateResponseUrl(candidate, referralOrigin, uniqueId, membershipId, product.id);
      if (validated) return validated;
    } catch { /* Try the next candidate; malformed URLs never grant sharing. */ }
  }

  return null;
}

function defaultOrigin() {
  return getConfiguredReferralOrigin();
}

function defaultBasePath() {
  return '/r';
}

export function createAffiliateLinkService({
  demoProvider = createDemoAffiliateLinkProvider(),
  productionProvider = null,
  savedLinksResolver = null,
  modeSelector = null,
  membershipResolver = loadAffiliateMembership,
  referralOrigin = getConfiguredReferralOrigin(),
} = {}) {
  let activeUser = '';
  let activeIsAuthenticated = false;
  let activeAuthResolved = true;
  let activeDemoMode = false;
  let sessionEpoch = 0;
  let membershipPromise = null;
  const resolvedCache = new Map();
  const inFlight = new Map();
  const listeners = new Map();

  function normalizeUser(userId) {
    return typeof userId === 'string' ? userId.trim().toLowerCase() : '';
  }

  function cacheKey(user, productId, variantId = '') {
    return `${user}::${productId}::${normalizeOptionalVariantId(variantId) || ''}`;
  }

  function emit(key, value) {
    const subs = listeners.get(key);
    if (!subs) return;
    for (const listener of subs) {
      try {
        listener(value);
      } catch {
        /* Isolate listener failures. */
      }
    }
  }

  function clearActiveUserState() {
    sessionEpoch += 1;
    membershipPromise = null;
    activeUser = '';
    activeIsAuthenticated = false;
    resolvedCache.clear();
    inFlight.clear();
  }

  function syncActiveUser(userId) {
    const normalized = normalizeUser(userId);
    if (!normalized) {
      if (activeUser !== '') clearActiveUserState();
      activeIsAuthenticated = false;
      return '';
    }
    if (activeUser !== normalized) {
      sessionEpoch += 1;
      membershipPromise = null;
      activeUser = normalized;
      resolvedCache.clear();
      inFlight.clear();
    }
    activeIsAuthenticated = true;
    return normalized;
  }

  function setAuthContext({
    userId = '',
    isAuthenticated = false,
    authResolved = true,
    demoMode = false,
  } = {}) {
    if (activeDemoMode !== Boolean(demoMode)) {
      sessionEpoch += 1;
      membershipPromise = null;
      resolvedCache.clear();
      inFlight.clear();
    }
    activeAuthResolved = Boolean(authResolved);
    activeDemoMode = Boolean(demoMode);
    if (!isAuthenticated) {
      syncActiveUser('');
      return;
    }
    syncActiveUser(userId);
    activeIsAuthenticated = Boolean(isAuthenticated && activeUser);
  }

  async function membershipFor(user) {
    if (!activeIsAuthenticated || !activeAuthResolved || user !== activeUser) throw new Error('Sign in to copy affiliate links.');
    const epoch = sessionEpoch;
    if (!membershipPromise) {
      membershipPromise = Promise.resolve().then(() => membershipResolver(user)).then(id => {
        if (!isValidMembershipId(id)) throw membershipError('membership_missing', 'Your Membership ID is unavailable. Check My Account and try again.');
        return id;
      });
      membershipPromise.catch(() => { if (epoch === sessionEpoch) membershipPromise = null; });
    }
    const membershipId = await membershipPromise;
    if (epoch !== sessionEpoch || user !== activeUser) throw new Error('Active account changed while loading Membership ID.');
    return membershipId;
  }

  function membershipFailure(error, product, demoMode) {
    const detail = describeMembershipError(error);
    return { status: 'unavailable', mode: 'unavailable', isDemo: Boolean(demoMode), productId: product?.id || null, url: null, shortUrl: null, uniqueId: null, reason: detail.message, errorCode: detail.code, canRetry: Boolean(detail.canRetry) };
  }

  function getCachedLink({ userId, product }) {
    const normalized = normalizeUser(userId);
    if (!activeIsAuthenticated || !activeAuthResolved || !normalized || normalized !== activeUser || !isProductEligible(product)) {
      return null;
    }
    const cached = resolvedCache.get(cacheKey(normalized, product.id, product.variantId));
    return cached ? { ...cached, isNew: false, created: false } : null;
  }

  function subscribe({ userId, productId, variantId, listener }) {
    const normalized = normalizeUser(userId);
    if (!normalized || !productId || typeof listener !== 'function') {
      return () => {};
    }
    const key = cacheKey(normalized, productId, variantId);
    let set = listeners.get(key);
    if (!set) {
      set = new Set();
      listeners.set(key, set);
    }
    set.add(listener);
    return () => {
      const current = listeners.get(key);
      if (!current) return;
      current.delete(listener);
      if (current.size === 0) listeners.delete(key);
    };
  }

  function shouldUseProduction(demoMode) {
    if (typeof modeSelector === 'function') {
      return modeSelector({ demoMode }) === 'production';
    }
    return Boolean(productionProvider);
  }

  async function getExistingLink({
    userId = activeUser,
    product,
    isAuthenticated = activeIsAuthenticated,
    authResolved = activeAuthResolved,
    demoMode = activeDemoMode,
    origin = defaultOrigin(),
    basePath = defaultBasePath(),
    referralOrigin: callReferralOrigin = referralOrigin,
  } = {}) {
    if (!authResolved || !isAuthenticated || !isProductEligible(product)) {
      return null;
    }
    const normalizedUser = normalizeUser(userId);
    if (!normalizedUser || normalizedUser !== activeUser) {
      return null;
    }

    const epoch = sessionEpoch;
    let membershipId;
    try { membershipId = await membershipFor(normalizedUser); }
    catch (error) {
      if (epoch !== sessionEpoch || activeUser !== normalizedUser) return null;
      return membershipFailure(error, product, demoMode);
    }
    const key = cacheKey(normalizedUser, product.id, product.variantId);
    const cached = resolvedCache.get(key);
    if (cached) {
      return { ...cached, isNew: false, created: false };
    }

      const directProductionUrl = resolveProductionAffiliateUrl(product, callReferralOrigin, membershipId);
      if (directProductionUrl) {
        const uniqueId = new URL(directProductionUrl).pathname.split('/').at(-1);
        const ready = {
          status: 'ready',
          mode: 'production',
          isDemo: false,
          url: directProductionUrl,
          shortUrl: directProductionUrl,
          uniqueId,
          isNew: false,
          created: false,
          trackingCode: uniqueId,
          trackingToken: uniqueId,
          productId: product.id,
          reason: null,
        };
        resolvedCache.set(key, ready);
        return ready;
      }

      if (!demoMode) {
        if (!shouldUseProduction(demoMode) || typeof productionProvider !== 'function' || !callReferralOrigin) {
          // No stored link is not an unavailable product. Leave the card idle so
          // the user can initiate the existing production request on demand.
          // prepareProductLink still fails closed if the provider/origin is not
          // configured and exposes a retryable error when appropriate.
          return {
            status: 'idle',
            mode: 'production',
            isDemo: false,
            url: null,
            shortUrl: null,
            uniqueId: null,
            isNew: false,
            trackingCode: null,
            productId: product.id,
            reason: null,
          };
        }
        return null;
      }

      if (shouldUseProduction(demoMode) || typeof demoProvider?.getExistingLink !== 'function') {
        return null;
      }

    const existing = await demoProvider.getExistingLink({
      userId: normalizedUser,
      membershipId,
      product,
      origin,
      basePath,
    });
    if (epoch !== sessionEpoch || activeUser !== normalizedUser) return null;
    if (existing && existing.status === 'ready') {
      const normalized = { ...existing, isNew: false, created: false };
      if (activeUser === normalizedUser) {
        resolvedCache.set(key, normalized);
      }
      return normalized;
    }
    return null;
  }

  async function prepareProductLink({
    userId,
    product,
    isAuthenticated = false,
    authResolved = true,
    demoMode = false,
    origin = defaultOrigin(),
    basePath = defaultBasePath(),
    referralOrigin: callReferralOrigin = referralOrigin,
  } = {}) {
    if (!authResolved) {
      return {
        status: 'preparing',
        mode: demoMode ? 'demo' : 'production',
        isDemo: Boolean(demoMode),
        productId: product?.id || null,
        uniqueId: null,
        shortUrl: null,
        url: null,
        isNew: false,
        trackingCode: null,
        reason: null,
      };
    }

    const normalizedUser = normalizeUser(userId);
    if (!isAuthenticated || !activeIsAuthenticated || !activeAuthResolved || !normalizedUser || normalizedUser !== activeUser) {
      return {
        status: 'unauthenticated',
        mode: 'unavailable',
        isDemo: Boolean(demoMode),
        productId: product?.id || null,
        uniqueId: null,
        shortUrl: null,
        url: null,
        isNew: false,
        trackingCode: null,
        reason: 'Sign in to copy affiliate links.',
      };
    }

    if (!isProductEligible(product)) {
      return {
        status: 'unavailable',
        mode: 'unavailable',
        isDemo: Boolean(demoMode),
        productId: product?.id || null,
        uniqueId: null,
        shortUrl: null,
        url: null,
        isNew: false,
        trackingCode: null,
        reason: productSharingRestriction(product),
        errorCode: 'product_ineligible',
      };
    }

    const key = cacheKey(normalizedUser, product.id, product.variantId);
    const cached = resolvedCache.get(key);
    if (cached) {
      return { ...cached, isNew: false, created: false };
    }

    const existingPromise = inFlight.get(key);
    if (existingPromise) {
      return existingPromise;
    }

    const useProduction = shouldUseProduction(demoMode);
    const epochAtStart = sessionEpoch;
    const task = (async () => {
      let membershipId;
      try { membershipId = await membershipFor(normalizedUser); }
      catch (error) {
        return membershipFailure(error, product, demoMode);
      }

      // Explicit demo mode is an intentional provider choice. Resolve the
      // persistent demo mapping immediately after the shared membership and
      // eligibility checks so the production endpoint is never contacted.
      if (demoMode) {
        return demoProvider.getOrCreateLink({
          userId: normalizedUser,
          membershipId,
          product,
          origin,
          basePath,
        });
      }

      // 1. Always prefer existing backend-generated affiliate URL when available.
    const directProductionUrl = resolveProductionAffiliateUrl(product, callReferralOrigin, membershipId);
      if (directProductionUrl) {
      const uniqueId = new URL(directProductionUrl).pathname.split('/').at(-1);
        return {
          status: 'ready',
          mode: 'production',
          isDemo: false,
          url: directProductionUrl,
          shortUrl: directProductionUrl,
          uniqueId,
          isNew: false,
          created: false,
          trackingCode: uniqueId,
          trackingToken: uniqueId,
          productId: product.id,
          reason: null,
        };
      }

      // Reuse authoritative account records after refresh before considering a mutation.
      if (typeof savedLinksResolver === 'function') {
        try {
          const records = await savedLinksResolver();
          if (epochAtStart !== sessionEpoch || activeUser !== normalizedUser) return { status: 'unauthenticated', stale: true };
          const existing = records?.find(link => link.membership_id === membershipId && String(link.product_id) === String(product.id)
            && (normalizeOptionalVariantId(link.variant_id) || '') === (normalizeOptionalVariantId(product.variantId) || ''));
          const url = existing && validateAffiliateResponseUrl(existing.affiliate_url, callReferralOrigin, existing.unique_id, membershipId, product.id);
          if (url) return { status: 'ready', mode: 'production', isDemo: false, productId: product.id, url, shortUrl: url,
            uniqueId: existing.unique_id, linkId: existing.id, isNew: false, created: false, reason: null };
        } catch (error) {
          const failure = classifyAffiliateRequestError(error, 'load');
          if (failure.stale) return { status: 'unauthenticated', stale: true };
          return {
            status: failure.errorCode === 'affiliate_auth_required' ? 'unauthenticated' : 'unavailable',
            mode: 'unavailable',
            isDemo: false,
            url: null,
            shortUrl: null,
            uniqueId: null,
            isNew: false,
            trackingCode: null,
            productId: product.id,
            canRetry: failure.canRetry,
            errorCode: failure.errorCode,
            reason: failure.reason,
          };
        }
      }

      // 2. If production mode / production provider is active, call it and never silently fall back to demo mode.
      if (useProduction) {
        if (typeof productionProvider !== 'function') {
          return {
            status: 'unavailable',
            mode: 'unavailable',
            isDemo: false,
            url: null,
            shortUrl: null,
            uniqueId: null,
            isNew: false,
            trackingCode: null,
            productId: product.id,
            reason: 'Affiliate link unavailable until backend tracking is connected.',
          };
        }
        try {
          const prodResult = await productionProvider({ userId: normalizedUser, membershipId, product });
          const resolvedUrl = prodResult?.shortUrl || prodResult?.url;
          if (prodResult && typeof resolvedUrl === 'string' && resolvedUrl.trim()) {
            const uniqueId = prodResult.uniqueId || prodResult.trackingCode || null;
            const cleanUrl = validateAffiliateResponseUrl(resolvedUrl, callReferralOrigin, uniqueId, membershipId, product.id);
            if (!cleanUrl) {
              return {
                status: 'unavailable',
                mode: 'unavailable',
                isDemo: false,
                url: null,
                shortUrl: null,
                uniqueId: null,
                isNew: false,
                trackingCode: null,
                productId: product.id,
                reason: 'Affiliate link service returned an unapproved referral URL.',
              };
            }
            const isNew = Boolean(prodResult.isNew ?? prodResult.created);
            return {
              status: 'ready',
              mode: 'production',
              isDemo: false,
              url: cleanUrl,
              shortUrl: cleanUrl,
              uniqueId,
              isNew,
              created: isNew,
              trackingCode: prodResult.trackingCode || uniqueId,
              trackingToken: prodResult.trackingToken || uniqueId,
              linkId: prodResult.linkId || prodResult.link?.id || null,
              productId: product.id,
              reason: null,
            };
          }
          return {
            status: 'unavailable',
            mode: 'unavailable',
            isDemo: false,
            url: null,
            shortUrl: null,
            uniqueId: null,
            isNew: false,
            trackingCode: null,
            productId: product.id,
            reason: 'Affiliate link is currently unavailable for this product.',
          };
        } catch (error) {
          const failure = classifyAffiliateRequestError(error, 'prepare');
          if (failure.stale) return { status: 'unauthenticated', stale: true };
          return {
            status: failure.errorCode === 'affiliate_auth_required' ? 'unauthenticated' : 'unavailable',
            mode: 'unavailable',
            isDemo: false,
            url: null,
            shortUrl: null,
            uniqueId: null,
            isNew: false,
            trackingCode: null,
            productId: product.id,
            reason: failure.reason,
            canRetry: failure.canRetry,
            errorCode: failure.errorCode,
          };
        }
      }

      // 3. In production mode without an API or backend affiliate URL, fail closed.
      if (!demoMode) {
        return {
          status: 'unavailable',
          mode: 'unavailable',
          isDemo: false,
          url: null,
          shortUrl: null,
          uniqueId: null,
          isNew: false,
          trackingCode: null,
          productId: product.id,
          reason: 'Sharing is temporarily unavailable.',
        };
      }

      // Demo mode returns above, before any production provider branch.
      return null;
    })();

    inFlight.set(key, task);

    try {
      const result = { ...await task, variantId: normalizeOptionalVariantId(product.variantId) };
      if (epochAtStart !== sessionEpoch || activeUser !== normalizedUser) {
        return {
          status: 'unauthenticated',
          mode: 'unavailable',
          isDemo: Boolean(demoMode),
          productId: product.id,
          uniqueId: null,
          shortUrl: null,
          url: null,
          isNew: false,
          trackingCode: null,
          stale: true,
          reason: 'Active account changed while preparing link.',
        };
      }
      if (result.status === 'ready') {
        resolvedCache.set(key, { ...result, isNew: false, created: false });
      }
      emit(key, result);
      return result;
    } finally {
      if (inFlight.get(key) === task) {
        inFlight.delete(key);
      }
    }
  }

  async function getOrCreateLink(productId, options = {}) {
    const rawId = typeof productId === 'string'
      ? productId
      : typeof productId?.id === 'string'
        ? productId.id
        : typeof productId?.productId === 'string'
          ? productId.productId
          : '';
    const resolvedId = resolveCanonicalProductId(rawId) || '';

    const baseProduct = options.product || (isValidProductId(resolvedId) ? { id: resolvedId } : null);
    const product = baseProduct && resolvedId && baseProduct.id !== resolvedId
      ? { ...baseProduct, id: resolvedId }
      : baseProduct;
    const optionalVariantId = normalizeOptionalVariantId(options.variantId ?? product?.variantId);

    const result = await prepareProductLink({
      userId: options.userId ?? activeUser,
      product: product ? { ...product, variantId: optionalVariantId } : product,
      isAuthenticated: options.isAuthenticated ?? activeIsAuthenticated,
      authResolved: options.authResolved ?? activeAuthResolved,
      demoMode: options.demoMode ?? activeDemoMode,
      origin: options.origin ?? defaultOrigin(),
      basePath: options.basePath ?? defaultBasePath(),
      referralOrigin: options.referralOrigin ?? referralOrigin,
    });

    return {
      ...result,
      productId: result.productId ?? (resolvedId || null),
      variantId: optionalVariantId,
      uniqueId: result.uniqueId ?? result.trackingToken ?? null,
      shortUrl: result.shortUrl ?? result.url ?? null,
      isNew: Boolean(result.isNew ?? result.created),
    };
  }

  async function prepareVisibleProductLinks({
    userId,
    products = [],
    isAuthenticated = false,
    authResolved = true,
    demoMode = false,
    origin = defaultOrigin(),
    basePath = defaultBasePath(),
    referralOrigin: callReferralOrigin = referralOrigin,
  } = {}) {
    if (!authResolved || !isAuthenticated || !normalizeUser(userId)) {
      return [];
    }
    const eligible = Array.isArray(products) ? products.filter(isProductEligible) : [];
    return Promise.all(
      eligible.map(product =>
        prepareProductLink({
          userId,
          product,
          isAuthenticated,
          authResolved,
          demoMode,
          origin,
          basePath,
          referralOrigin: callReferralOrigin,
        }),
      ),
    );
  }

  return {
    getOrCreateLink,
    getExistingLink,
    prepareProductLink,
    prepareVisibleProductLinks,
    getCachedLink,
    setAuthContext,
    clearActiveUserState,
    subscribe,
  };
}

export const affiliateLinkService = createAffiliateLinkService({
  demoProvider: createDemoAffiliateLinkProvider(),
  productionProvider: createDjangoAffiliateLinkProvider(),
  savedLinksResolver: () => savedAffiliateLinksStore.loadLinks(),
  modeSelector: ({ demoMode }) => (demoMode ? 'demo' : 'production'),
});

export function clearAffiliateLinkSessionState() {
  affiliateLinkService.clearActiveUserState();
  savedAffiliateLinksStore.clearSessionState();
}
