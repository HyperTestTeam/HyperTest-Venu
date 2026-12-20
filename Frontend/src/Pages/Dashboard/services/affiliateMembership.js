import API from '../../../Services/api.js';
import { accountSessionStore, readAuthSession } from '../../MyAccount/accountSessionStore.js';

export const MY_ACCOUNT_ENDPOINT = 'applicants/my-account/';
export function isValidMembershipId(value) {
  return typeof value === 'string' && /^ZP-MEM-[A-Za-z0-9]{1,32}$/.test(value);
}

export function membershipError(code, message, canRetry = false) {
  return Object.assign(new Error(message), { code, canRetry });
}

export function describeMembershipError(error) {
  if (typeof error?.code === 'string' && error.code.startsWith('membership_')) return error;
  const status = error?.response?.status;
  if (status === 401) return membershipError('membership_auth_required', 'Your session has expired or is unavailable. Please sign in again.');
  if (status === 403) return membershipError('membership_forbidden', 'Membership access was denied. Check My Account or contact support.');
  if (status >= 400 && status < 500) return membershipError('membership_profile_unavailable', 'Your membership profile could not be loaded. Check My Account.');
  return membershipError('membership_request_failed', 'Unable to check your Membership ID right now. Please try again.', true);
}

// Same authenticated endpoint and field as My Account; no caller-supplied member identity.
export async function loadAffiliateMembership(userId, apiClient = API) {
  let data;
  try {
    if (apiClient === API) {
      const session = readAuthSession();
      const targetEmail = session.email || userId || '';
      if (session.token && targetEmail.trim()) {
        data = await accountSessionStore.loadProfile({ token: session.token, email: targetEmail });
      } else {
        ({ data } = await apiClient.get(MY_ACCOUNT_ENDPOINT));
      }
    } else {
      ({ data } = await apiClient.get(MY_ACCOUNT_ENDPOINT));
    }
  }
  catch (error) { throw describeMembershipError(error); }
  if (typeof data?.email === 'string' && data.email.trim().toLowerCase() !== userId.trim().toLowerCase()) {
    throw membershipError('membership_identity_mismatch', 'Account profile does not match the signed-in member. Please sign in again.');
  }
  const membershipId = data?.membership_id;
  if (membershipId == null || membershipId === '') {
    throw membershipError('membership_missing', 'Your Membership ID is unavailable. Check My Account and try again.');
  }
  if (!isValidMembershipId(membershipId)) {
    throw membershipError('membership_invalid', 'The Membership ID returned by My Account is invalid. Please contact support.');
  }
  const membershipStatus = String(data?.membership_status || '').trim().toUpperCase();
  if (['EXPIRED', 'INACTIVE', 'PENDING', 'UNPAID', 'CANCELLED', 'CANCELED', 'SUSPENDED', 'BLOCKED'].includes(membershipStatus)) {
    throw membershipError('membership_inactive', 'Your membership is not active. Check My Account before sharing.');
  }
  return membershipId;
}
