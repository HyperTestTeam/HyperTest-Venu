export const INTRO_LOGIN_PENDING = 'zaylope:introduction:login-pending:v1';
export const INTRO_TIMEZONE = 'Asia/Kolkata';

export function introductionDate(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: INTRO_TIMEZONE, year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(now);
  const value = type => parts.find(part => part.type === type).value;
  return `${value('year')}-${value('month')}-${value('day')}`;
}

export function welcomePeriod(now = new Date()) {
  const hour = Number(new Intl.DateTimeFormat('en-GB', {
    timeZone: INTRO_TIMEZONE, hour: '2-digit', hourCycle: 'h23',
  }).format(now));
  if (hour >= 5 && hour < 12) return 'morning';
  if (hour >= 12 && hour < 17) return 'afternoon';
  if (hour >= 17 && hour < 21) return 'evening';
  return 'night';
}

// Hash the verified public affiliate identifier. No email, name or token is stored.
export async function onboardingPreferenceKey(affiliateId) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(affiliateId));
  const identifier = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
  return `zaylope-affiliate-intro-daily-v1:${identifier}`;
}

export function markIntroductionLogin(storage) {
  try { storage.setItem(INTRO_LOGIN_PENDING, '1'); } catch { /* Optional preference: fail closed. */ }
}

// Reserve within this login only. The durable date is written after showModal.
export function claimIntroductionDisplay({ key, persistent, session, now = new Date() }) {
  try {
    if (!key || session.getItem(INTRO_LOGIN_PENDING) !== '1') return false;
    if (persistent.getItem(key) === introductionDate(now)) {
      session.removeItem(INTRO_LOGIN_PENDING);
      return false;
    }
    session.setItem(INTRO_LOGIN_PENDING, 'opening:' + key);
    return true;
  } catch { return false; }
}

export function recordIntroductionOpened({ key, persistent, session, now = new Date() }) {
  try {
    if (session.getItem(INTRO_LOGIN_PENDING) !== 'opening:' + key) return;
    persistent.setItem(key, introductionDate(now));
  } catch { /* Nonessential preference may be blocked. */ }
  finally {
    try { session.removeItem(INTRO_LOGIN_PENDING); } catch { /* Optional storage. */ }
  }
}

export function introductionUserId(profile, email) {
  if (profile?.email?.trim().toLowerCase() !== email?.trim().toLowerCase()) return null;
  // Prefer the authenticated backend user ID; membership ID is the existing
  // verified public affiliate identity for responses without a user ID.
  const id = profile.user_id ?? profile.id ?? profile.membership_id;
  if (typeof id === 'number') return Number.isSafeInteger(id) && id > 0 ? String(id) : null;
  return typeof id === 'string' && id.trim() ? id.trim() : null;
}
