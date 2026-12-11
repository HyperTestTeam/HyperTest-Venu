import { apiClient, createInFlightRequest } from '../DashboardCompat';

const inFlightRequest = createInFlightRequest();

export function getCouponCoins({ timeout = 25_000 } = {}) {
  return inFlightRequest('coupon-coins', () =>
    apiClient.get('registrations/coupon-coins/', { timeout }),
  );
}

export function getWithdrawals({ sync = true, timeout = 25_000 } = {}) {
  const key = sync ? 'withdrawals' : 'withdrawals:nosync';
  const config = sync ? { timeout } : { timeout, params: { sync: '0' } };
  return inFlightRequest(key, () =>
    apiClient.get('registrations/withdrawals/', config),
  );
}
