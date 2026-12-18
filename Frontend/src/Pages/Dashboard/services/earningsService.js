import { apiClient, createInFlightRequest } from '../DashboardCompat';
import { authVersion, subscribeAuthSession } from '../../../Services/authSession';
import { authEpoch } from '../../../auth/contract';
import { couponKey, mergeConfirmedCoupons } from './couponHistoryCache';

const inFlightRequest = createInFlightRequest();
const snapshots = new Map();
const revisions = new Map();
const refreshing = new Map();
const confirmedCoupons = new Map();
let epoch = 0;
const scope = () => `${authEpoch()}:${authVersion()}`;

export function clearEarningsReadCache() {
  epoch++;
  snapshots.clear();
  revisions.clear();
  refreshing.clear();
}

function retainConfirmedCoupons(response, identity) {
  const confirmed = confirmedCoupons.get(identity);
  if (!confirmed?.length || !Array.isArray(response?.data?.coupons)) return response;

  const serverKeys = new Set(response.data.coupons.map(couponKey));
  const stillMissing = confirmed.filter(coupon => !serverKeys.has(couponKey(coupon)));
  if (!stillMissing.length) {
    confirmedCoupons.delete(identity);
    return response;
  }

  confirmedCoupons.set(identity, stillMissing);
  return {
    ...response,
    data: {
      ...response.data,
      coupons: mergeConfirmedCoupons(response.data.coupons, stillMissing),
    },
  };
}

export function rememberGeneratedCoupon(coupon) {
  if (!couponKey(coupon) || !coupon?.coupon_code) return;
  const identity = scope();
  const key = couponKey(coupon);
  const confirmed = confirmedCoupons.get(identity) || [];
  confirmedCoupons.set(identity, [coupon, ...confirmed.filter(item => couponKey(item) !== key)]);

  const cacheKey = `${identity}:coupons`;
  const cached = snapshots.get(cacheKey);
  if (cached?.response?.data && Array.isArray(cached.response.data.coupons)) {
    snapshots.set(cacheKey, {
      ...cached,
      response: {
        ...cached.response,
        data: {
          ...cached.response.data,
          coupons: mergeConfirmedCoupons(cached.response.data.coupons, [coupon]),
        },
      },
    });
  }
}

subscribeAuthSession(event => { if (event !== 'refresh') clearEarningsReadCache(); });

function readOnce(family, key, request, force = false) {
  const identity = scope();
  const requestEpoch = epoch;
  const cacheKey = `${identity}:${key}`;
  const pendingRefresh = refreshing.get(cacheKey);
  if (pendingRefresh) return pendingRefresh;

  const revision = (revisions.get(family) || 0) + Number(force);
  if (force) revisions.set(family, revision);

  const cached = snapshots.get(cacheKey);
  if (!force && cached?.revision === revision && cached.expires > Date.now()) {
    return Promise.resolve(cached.response);
  }

  const pending = inFlightRequest(`${requestEpoch}:${cacheKey}:${revision}`, request)
    .then(rawResponse => {
      const response = key === 'coupons' ? retainConfirmedCoupons(rawResponse, identity) : rawResponse;
      if (identity === scope() && requestEpoch === epoch && revision === (revisions.get(family) || 0)) {
        snapshots.set(cacheKey, { response, revision, expires: Date.now() + 15000 });
      }
      return response;
    })
    .finally(() => { if (refreshing.get(cacheKey) === pending) refreshing.delete(cacheKey); });

  if (force) refreshing.set(cacheKey, pending);
  return pending;
}

export function getCouponCoins({ timeout = 25_000, force = false } = {}) {
  return readOnce('wallet', 'wallet', () => apiClient.get('registrations/coupon-coins/', { timeout }), force);
}

export function getGeneratedCoupons({ timeout = 25_000, force = false } = {}) {
  return readOnce('coupons', 'coupons', () => apiClient.get('registrations/coupons/', { timeout }), force);
}

export function getWithdrawals({ sync = true, timeout = 25_000 } = {}) {
  const key = sync ? 'withdrawals' : 'withdrawals:nosync';
  const config = sync ? { timeout } : { timeout, params: { sync: '0' } };
  return readOnce('withdrawals', key, () => apiClient.get('registrations/withdrawals/', config), sync);
}
