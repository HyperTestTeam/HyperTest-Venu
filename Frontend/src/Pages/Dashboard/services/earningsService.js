import { apiClient, createInFlightRequest } from '../DashboardCompat';

const inFlightRequest = createInFlightRequest();

export function getCouponCoins() {
  return inFlightRequest('coupon-coins', () => apiClient.get('registrations/coupon-coins/'));
}
