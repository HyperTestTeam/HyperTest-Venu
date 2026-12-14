export const AUTH_EVENT = 'zaylope:auth-invalid';
export const CLEAR_EVENT = 'zaylope:auth-cleared';
let epoch = 0;
export const authEpoch = () => epoch;
export const invalidateRequests = () => { epoch += 1; };
export function invalidAuthentication(error) {
  return error?.response?.status === 401;
}
export function safeReturnPath(value) {
  return typeof value === 'string' && /^\/dashboard(?:\/|\?|#|$)/.test(value)
    && !value.includes('\\') && !Array.from(value).some(char => char.charCodeAt(0) < 32) ? value : '/dashboard';
}
export function onboardingRequired(profile) {
  // This endpoint only returns membership_id for ACTIVE membership.
  // Password-setup state is not exposed by the existing backend.
  return profile?.email_verified !== true || !String(profile?.mobile_number || '').trim()
    || !String(profile?.membership_id || '').trim();
}

// BroadcastChannel and storage events can deliver the same logout twice.
export function createLogoutReceiver(onLogout) {
  const seen = new Set();
  return message => {
    if (message?.type !== 'logout' || typeof message.id !== 'string' || !message.id || seen.has(message.id)) return;
    seen.add(message.id);
    if (seen.size > 32) seen.delete(seen.values().next().value);
    onLogout();
  };
}
