const ALLOWED_GENDERS = new Set(['', 'Male', 'Female']);

export function getTodayIsoDate(now = new Date()) {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function normalizeIndianOrInternationalPhone(value) {
  const raw = String(value || '').trim();
  if (!raw) return '';
  const digits = raw.replace(/\D/g, '');
  if (/^[6-9]\d{9}$/.test(digits) && !raw.startsWith('+')) {
    return digits;
  }
  if (/^91[6-9]\d{9}$/.test(digits)) {
    return raw.startsWith('+') ? `+${digits}` : digits;
  }
  return raw;
}

export function isValidPhoneInput(value) {
  const raw = String(value || '').trim();
  if (!raw) return false;
  const digits = raw.replace(/\D/g, '');
  if (/^[6-9]\d{9}$/.test(digits) && !raw.startsWith('+')) return true;
  if (/^91[6-9]\d{9}$/.test(digits)) return true;
  if (/^\+[1-9]\d{7,14}$/.test(raw.replace(/[\s()-]/g, ''))) return true;
  return false;
}

export function validateProfileDraft(draft = {}, savedProfile = {}, { today = getTodayIsoDate() } = {}) {
  const errors = {};
  const trimmedName = String(draft.name || '').trim();

  if (!trimmedName) {
    errors.name = 'Full name is required.';
  } else if (trimmedName.length > 150) {
    errors.name = 'Full name must be 150 characters or fewer.';
  }

  const dob = String(draft.dob || '').trim();
  if (dob) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dob)) {
      errors.dob = 'Enter a valid date of birth.';
    } else {
      const [y, m, d] = dob.split('-').map(Number);
      const parsed = new Date(Date.UTC(y, m - 1, d));
      const validCalendar = parsed.getUTCFullYear() === y && parsed.getUTCMonth() === m - 1 && parsed.getUTCDate() === d;
      if (!validCalendar || y < 1900) {
        errors.dob = 'Enter a valid date of birth.';
      } else if (dob > today) {
        errors.dob = 'Date of birth cannot be in the future.';
      }
    }
  }

  const gender = String(draft.gender || '').trim();
  if (!ALLOWED_GENDERS.has(gender)) {
    errors.gender = 'Please choose a valid gender option.';
  }

  if (savedProfile?.mobileVerified === false) {
    const phone = String(draft.phone || '').trim();
    if (phone && !isValidPhoneInput(phone)) {
      errors.phone = 'Enter a valid 10-digit Indian mobile number or international number with country code.';
    }
  }

  return errors;
}

// Builds a PATCH payload containing only permitted fields whose values changed.
// Explicitly excludes registered email, verification flags, and membership metadata.
export function buildProfilePatchPayload(draft = {}, savedProfile = {}) {
  const payload = {};

  const nextName = String(draft.name || '').trim();
  const prevName = String(savedProfile.name || '').trim();
  if (nextName !== prevName) {
    payload.full_name = nextName;
  }

  const nextDob = String(draft.dob || '').trim() || null;
  const prevDob = String(savedProfile.dob || '').trim() || null;
  if (nextDob !== prevDob) {
    payload.date_of_birth = nextDob;
  }

  const nextGender = String(draft.gender || '').trim();
  const prevGender = String(savedProfile.gender || '').trim();
  if (nextGender !== prevGender) {
    payload.gender = nextGender;
  }

  if (savedProfile?.mobileVerified === false) {
    const nextPhone = normalizeIndianOrInternationalPhone(draft.phone);
    const prevPhone = normalizeIndianOrInternationalPhone(savedProfile.phone);
    if (nextPhone !== prevPhone) {
      payload.mobile_number = nextPhone;
    }
  }

  return {
    payload,
    hasChanges: Object.keys(payload).length > 0,
  };
}
