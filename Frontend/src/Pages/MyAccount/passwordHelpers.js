export const PASSWORD_MIN_LENGTH = 8;

export function evaluatePasswordRules(draft = {}) {
  const newPassword = String(draft.newPassword || '');
  const confirmPassword = String(draft.confirmPassword || '');
  return {
    minLengthMet: newPassword.length >= PASSWORD_MIN_LENGTH,
    matchesConfirm: Boolean(newPassword) && newPassword === confirmPassword,
  };
}

// Informational strength meter only; does not add extra blocking rules beyond backend policy.
export function evaluatePasswordStrength(password = '') {
  const value = String(password || '');
  if (!value) {
    return { level: 0, label: '', tone: 'none' };
  }
  if (value.length < PASSWORD_MIN_LENGTH) {
    return { level: 1, label: 'Too short', tone: 'weak' };
  }

  let variety = 0;
  if (/[a-z]/.test(value) && /[A-Z]/.test(value)) variety += 1;
  else if (/[a-zA-Z]/.test(value)) variety += 0.5;
  if (/\d/.test(value)) variety += 1;
  if (/[^a-zA-Z0-9]/.test(value)) variety += 1;
  if (value.length >= 12) variety += 1;

  if (variety >= 3) {
    return { level: 4, label: 'Strong', tone: 'strong' };
  }
  if (variety >= 2) {
    return { level: 3, label: 'Good', tone: 'good' };
  }
  return { level: 2, label: 'Fair', tone: 'fair' };
}

// Validates using the existing backend password contract (`new_password` >= 8 chars
// and confirmation match; `current_password` optional for OTP/Google accounts unless required).
export function validatePasswordDraft(draft = {}, { requireCurrent = false } = {}) {
  const errors = {};
  const currentPassword = String(draft.currentPassword || '');
  const newPassword = String(draft.newPassword || '');
  const confirmPassword = String(draft.confirmPassword || '');

  if (requireCurrent && !currentPassword) {
    errors.currentPassword = 'Enter your current password.';
  }

  if (!newPassword) {
    errors.newPassword = 'Enter a new password.';
  } else if (newPassword.length < PASSWORD_MIN_LENGTH) {
    errors.newPassword = `Password must contain at least ${PASSWORD_MIN_LENGTH} characters.`;
  }

  if (!confirmPassword) {
    errors.confirmPassword = 'Confirm your new password.';
  } else if (confirmPassword !== newPassword) {
    errors.confirmPassword = 'New Password and Confirm New Password do not match.';
  }

  return errors;
}
