import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { revalidateAffiliateProduct } from '../services/productCatalogService.js';
import { affiliateLinkService } from '../services/affiliateLinkService';
import { isProductEligible, productSharingRestriction } from '../services/demoAffiliateLinkProvider';

const isRetryableAffiliateError = result =>
  typeof result?.errorCode === 'string' && result.errorCode.startsWith('affiliate_');

const recoverable = result =>
  result?.canRetry && !isRetryableAffiliateError(result)
    ? { ...result, status: 'idle' }
    : result;

const INITIAL_STATE = {
  status: 'idle',
  mode: 'unavailable',
  isDemo: false,
  productId: null,
  uniqueId: null,
  shortUrl: null,
  url: null,
  isNew: false,
  trackingCode: null,
  reason: null,
};

export function useAffiliateLink({
  product,
  userId = '',
  isAuthenticated = false,
  authResolved = false,
  demoMode = false,
  autoPrepare = false,
} = {}) {
  const productId = product?.id || '';
  const variantId = product?.variantId || '';
  const eligible = isProductEligible(product);
  const normalizedUser = typeof userId === 'string' ? userId.trim().toLowerCase() : '';
  const identityKey = `${normalizedUser}::${productId}::${variantId}::${Boolean(isAuthenticated)}::${Boolean(authResolved)}::${Boolean(demoMode)}::${eligible}`;

  const syncState = useMemo(() => {
    if (!authResolved) {
      return { ...INITIAL_STATE, status: 'preparing', productId: productId || null, isDemo: Boolean(demoMode) };
    }
    if (!isAuthenticated || !normalizedUser) {
      return {
        ...INITIAL_STATE,
        status: 'unauthenticated',
        productId: productId || null,
        isDemo: Boolean(demoMode),
        reason: 'Sign in to copy affiliate links.',
      };
    }
    if (!eligible) {
      return {
        ...INITIAL_STATE,
        status: 'unavailable',
        productId: productId || null,
        isDemo: Boolean(demoMode),
        reason: productSharingRestriction(product),
        errorCode: 'product_ineligible',
      };
    }
    const cached = affiliateLinkService.getCachedLink({ userId: normalizedUser, product });
    if (cached) return cached;
    return {
      ...INITIAL_STATE,
      status: autoPrepare ? 'preparing' : 'idle',
      ...(autoPrepare ? { stage: 'membership' } : {}),
      mode: demoMode ? 'demo' : 'production',
      productId: productId || null,
      isDemo: Boolean(demoMode),
    };
  }, [authResolved, isAuthenticated, normalizedUser, eligible, product, productId, demoMode, autoPrepare]);

  const [asyncResult, setAsyncResult] = useState({ key: identityKey, state: null });
  const [requestingKey, setRequestingKey] = useState('');
  const mountedRef = useRef(true);
  const identityKeyRef = useRef(identityKey);
  const inFlightPromiseRef = useRef(null);
  const inFlightKeyRef = useRef('');

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    identityKeyRef.current = identityKey;
  }, [identityKey]);

  const baseState = !authResolved || !isAuthenticated || !normalizedUser || !eligible
    ? syncState
    : asyncResult.key === identityKey && asyncResult.state ? asyncResult.state : syncState;

  const linkState = requestingKey === identityKey && baseState.status !== 'ready'
    ? { ...baseState, status: 'preparing' }
    : baseState;

  const ensurePrepared = useCallback(async () => {
    const startKey = identityKey;
    if (!authResolved || !isAuthenticated || !normalizedUser || !eligible) {
      return syncState;
    }

    if (inFlightPromiseRef.current && inFlightKeyRef.current === startKey) {
      return inFlightPromiseRef.current;
    }

    setRequestingKey(startKey);
    const task = revalidateAffiliateProduct(product).then(latest => affiliateLinkService
      .getOrCreateLink(productId, {
        product: latest,
        userId: normalizedUser,
        isAuthenticated,
        authResolved,
        demoMode,
      }))
      .then(result => {
        if (mountedRef.current && identityKeyRef.current === startKey && !result?.stale) {
          setAsyncResult({ key: startKey, state: recoverable(result) });
        }
        return result;
      })
      .catch(error => {
        const ineligible = /no longer available for affiliate sharing/i.test(error?.message || '');
        const failed = {
          ...INITIAL_STATE,
          status: 'unavailable',
          mode: 'unavailable',
          isDemo: Boolean(demoMode),
          productId: productId || null,
          canRetry: !ineligible,
          errorCode: ineligible ? 'product_ineligible' : 'affiliate_request_failed',
          reason: ineligible
            ? 'This product is no longer available for affiliate sharing.'
            : 'Unable to prepare your link. Please try again.',
        };
        if (mountedRef.current && identityKeyRef.current === startKey) {
          setAsyncResult({ key: startKey, state: failed });
        }
        return failed;
      })
      .finally(() => {
        if (inFlightKeyRef.current === startKey) {
          inFlightPromiseRef.current = null;
          inFlightKeyRef.current = '';
        }
        if (mountedRef.current) {
          setRequestingKey(current => (current === startKey ? '' : current));
        }
      });

    inFlightPromiseRef.current = task;
    inFlightKeyRef.current = startKey;
    return task;
  }, [identityKey, authResolved, isAuthenticated, normalizedUser, eligible, product, productId, demoMode, syncState]);

  useEffect(() => {
    if (!authResolved || !isAuthenticated || !normalizedUser || !eligible) {
      return undefined;
    }

    let cancelled = false;
    const unsubscribe = affiliateLinkService.subscribe({
      userId: normalizedUser,
      productId,
      variantId,
      listener: next => {
        if (!cancelled && mountedRef.current && identityKeyRef.current === identityKey) {
          setAsyncResult({ key: identityKey, state: recoverable(next) });
        }
      },
    });

    if (syncState.status === 'ready') {
      return () => {
        cancelled = true;
        unsubscribe();
      };
    }

    // Hydrate previously persisted demo links on refresh without generating new links on mount.
    affiliateLinkService
      .getExistingLink({
        userId: normalizedUser,
        product,
        isAuthenticated,
        authResolved,
        demoMode,
      })
      .then(existing => {
        if (cancelled || !mountedRef.current || identityKeyRef.current !== identityKey) return;
        if (existing && (!autoPrepare || existing.status !== 'idle')) {
          setAsyncResult({ key: identityKey, state: recoverable(existing) });
          return;
        }
        if (autoPrepare) {
          ensurePrepared();
        } else {
          setAsyncResult({ key: identityKey, state: { ...INITIAL_STATE, productId, isDemo: Boolean(demoMode), mode: demoMode ? 'demo' : 'production' } });
        }
      })
      .catch(() => {
        if (!cancelled && mountedRef.current && identityKeyRef.current === identityKey) {
          setAsyncResult({ key: identityKey, state: { ...INITIAL_STATE, productId, isDemo: Boolean(demoMode), canRetry: true, reason: 'Unable to check your existing link. Please try again.' } });
        }
      });

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [
    identityKey,
    syncState.status,
    authResolved,
    isAuthenticated,
    normalizedUser,
    eligible,
    product,
    productId,
    variantId,
    demoMode,
    autoPrepare,
    ensurePrepared,
  ]);

  return { linkState: { ...linkState, variantId }, ensurePrepared };
}
