import { introductionUserId, onboardingPreferenceKey, welcomePeriod } from '../utils/onboarding.js';

const INACTIVE_MEMBERSHIP_STATUSES = new Set([
  'EXPIRED',
  'INACTIVE',
  'PENDING',
  'UNPAID',
  'CANCELLED',
  'CANCELED',
  'SUSPENDED',
  'BLOCKED',
]);

export function isActiveWelcomeMember(profile) {
  if (!profile || typeof profile !== 'object') return false;
  const status = String(profile.membership_status || '').trim().toUpperCase();
  if (INACTIVE_MEMBERSHIP_STATUSES.has(status)) return false;
  const membershipId = typeof profile.membership_id === 'string' ? profile.membership_id.trim() : '';
  return status === 'ACTIVE' || Boolean(membershipId);
}

export const onboardingStatusKey = dailyKey => `${dailyKey}:onboarding`;
export function needsFirstIntroduction(storage, dailyKey) {
  try { return storage.getItem(onboardingStatusKey(dailyKey)) === 'eligible'; } catch { return false; }
}
// Only call after verified payment AND an authenticated ACTIVE profile, never
// merely because a browser has no previous onboarding record.
export async function markMembershipActivated(profile, email, storage) {
  if (!isActiveWelcomeMember(profile)) return;
  const id = introductionUserId(profile, email);
  if (!id) return;
  const key = onboardingStatusKey(await onboardingPreferenceKey(id));
  try { if (!storage.getItem(key)) storage.setItem(key, 'eligible'); } catch { /* Optional preference. */ }
}
export function markFirstIntroductionShown(storage, dailyKey) {
  try { storage.setItem(onboardingStatusKey(dailyKey), 'shown'); } catch { /* Optional preference. */ }
}

// The daily claim is checked separately. Obsolete permanent/global dismissals
// must not suppress a new day's verified login under the current policy.
export function automaticWelcomeKind(storage, key, now = new Date()) {
  try {
    return storage.getItem(onboardingStatusKey(key)) === 'eligible' ? 'registration' : welcomePeriod(now);
  } catch { return null; }
}

export function isVerifiedWelcomeProfile(profile, email) {
  return isActiveWelcomeMember(profile) && profile.email_verified === true
    && Boolean(String(profile.mobile_number || '').trim()) && Boolean(introductionUserId(profile, email));
}
