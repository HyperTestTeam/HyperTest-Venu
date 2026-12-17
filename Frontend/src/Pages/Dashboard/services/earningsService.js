import { apiClient, createInFlightRequest } from '../DashboardCompat';
import { authVersion, subscribeAuthSession } from '../../../Services/authSession';
import { authEpoch } from '../../../auth/contract';

const inFlightRequest = createInFlightRequest();
const snapshots = new Map();
let revision = 0;
const scope = () => `${authEpoch()}:${authVersion()}`;
export function clearEarningsReadCache() { revision++; snapshots.clear(); }
subscribeAuthSession(event => { if (event !== 'refresh') clearEarningsReadCache(); });
function readOnce(key, request, force = false) {
  if (force) { revision++; snapshots.clear(); }
  const identity = scope(), currentRevision = revision;
  const cacheKey = `${identity}:${key}`;
  const cached = snapshots.get(cacheKey);
  if (!force && cached?.expires > Date.now()) return Promise.resolve(cached.response);
  return inFlightRequest(cacheKey, request).then(response => {
    if (identity === scope() && currentRevision === revision) snapshots.set(cacheKey, { response, expires: Date.now() + 15000 });
    return response;
  });
}

export function getCouponCoins({ timeout = 25_000, force = false } = {}) {
  return readOnce('coupon-coins', () =>
    apiClient.get('registrations/coupon-coins/', { timeout }),
    force,
  );
}

export function getWithdrawals({ sync = true, timeout = 25_000 } = {}) {
  const key = sync ? 'withdrawals' : 'withdrawals:nosync';
  const config = sync ? { timeout } : { timeout, params: { sync: '0' } };
  return readOnce(key, () =>
    apiClient.get('registrations/withdrawals/', config),
    sync,
  );
}
