import { apiClient, createInFlightRequest } from '../DashboardCompat';

const inFlightRequest = createInFlightRequest();

export function getAccount() {
  return inFlightRequest('account', () => apiClient.get('applicants/my-account/'));
}

export function getAddress() {
  return inFlightRequest('address', () => apiClient.get('applicants/address/'));
}

export function getNotifications() {
  return inFlightRequest('notifications', () => apiClient.get('applicants/notifications/'));
}

export function updateAccount(payload) {
  return apiClient.patch('applicants/my-account/', payload);
}

export function updateAddress(payload) {
  return apiClient.put('applicants/address/', payload);
}

export function changePassword(payload) {
  return apiClient.post('applicants/change-password/', payload);
}

export function updateNotifications(payload) {
  return apiClient.patch('applicants/notifications/', payload);
}
