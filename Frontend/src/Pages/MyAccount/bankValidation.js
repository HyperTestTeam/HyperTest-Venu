// Format checks only. Neither a valid IFSC shape nor matching numbers verifies
// an account. The current backend model has no bank-specific length validator.
export function validateBankDraft(draft = {}) {
  const errors = {};
  const accountHolder = String(draft.accountHolder || '');
  const accountNumber = String(draft.accountNumber || '');
  const confirmAccountNumber = String(draft.confirmAccountNumber || '');
  const ifsc = String(draft.ifsc || '');
  const bankName = String(draft.bankName || '');

  if (!accountHolder.trim()) errors.accountHolder = 'Enter the account holder name.';
  else if (accountHolder.length > 150) errors.accountHolder = 'Use 150 characters or fewer.';
  if (!accountNumber) errors.accountNumber = 'Enter the bank account number.';
  else if (!/^\d{1,255}$/.test(accountNumber)) errors.accountNumber = 'Use digits only, up to 255 characters.';
  if (!confirmAccountNumber) errors.confirmAccountNumber = 'Confirm the bank account number.';
  else if (confirmAccountNumber !== accountNumber) errors.confirmAccountNumber = 'Account numbers do not match.';
  if (!ifsc) errors.ifsc = 'Enter the IFSC code.';
  else if (!/^[A-Z]{4}0[A-Z0-9]{6}$/.test(ifsc)) errors.ifsc = 'Use 11 characters: four letters, zero, then six letters or digits.';
  if (!bankName.trim()) errors.bankName = 'Enter the bank name.';
  else if (bankName.length > 150) errors.bankName = 'Use 150 characters or fewer.';
  return errors;
}

export function maskBankAccountNumber(value) {
  const raw = String(value || '').replace(/\s+/g, '');
  if (!raw) return '';
  if (raw.length <= 4) return '•'.repeat(raw.length);
  const maskedCount = Math.min(Math.max(raw.length - 4, 4), 12);
  return `${'•'.repeat(maskedCount)} ${raw.slice(-4)}`;
}

// Maps only fields supported by a verified backend bank contract. Returns null when
// no saved bank payload is provided (e.g. when the bank endpoint is unavailable).
export function mapBankDetails(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return null;
  const source = data.bank_details && typeof data.bank_details === 'object'
    ? data.bank_details
    : data;

  const accountHolder = String(source.account_holder_name ?? source.accountHolder ?? '').trim();
  const accountNumber = String(source.masked_account_number ?? source.account_number ?? source.accountNumber ?? '').trim();
  const ifsc = String(source.ifsc_code ?? source.ifsc ?? '').trim().toUpperCase();
  const bankName = String(source.bank_name ?? source.bankName ?? '').trim();
  const verified = typeof source.bank_verified === 'boolean'
    ? source.bank_verified
    : (typeof source.is_verified === 'boolean' ? source.is_verified : null);

  if (!accountHolder && !accountNumber && !ifsc && !bankName) {
    return null;
  }

  return {
    accountHolder,
    accountNumber,
    ifsc,
    bankName,
    verified,
  };
}

export function hasSavedBankDetails(bank) {
  if (!bank || typeof bank !== 'object') return false;
  return Boolean(bank.accountHolder || bank.accountNumber || bank.ifsc || bank.bankName);
}
