import { formatInrFromPaise, rupeesToPaise } from '../Dashboard/services/earningsSummaryService.js';

export function formatMoney(value) {
  return formatInrFromPaise(rupeesToPaise(value));
}
export const COUPON_HISTORY_PAGE_SIZE = 5;

export function validateAmount(value, available) {
  if (!/^\d+(?:\.\d{1,2})?$/.test(value)) return 'Enter an amount greater than zero with up to two decimal places.';
  const amountPaise = rupeesToPaise(value);
  if (amountPaise === null) return 'This amount is too large.';
  if (amountPaise === 0) return 'Enter an amount greater than zero with up to two decimal places.';
  const availablePaise = rupeesToPaise(available);
  if (availablePaise === null || amountPaise > availablePaise) return 'The amount exceeds your available balance.';
  return '';
}

export function newestFirst(records) {
  return [...records].sort((a, b) => {
    const time = record => Date.parse(record.created_at) || 0;
    return time(b) - time(a) || Number(b.id ?? 0) - Number(a.id ?? 0);
  });
}

function ledgerIntegrityState(wallet) {
  const balance = wallet?.balance;
  const transactions = wallet?.transactions;
  if (!Number.isSafeInteger(balance) || balance < 0 || !Array.isArray(transactions)) return 'unknown';
  if (transactions.length === 0) return balance === 0 ? 'reconciled' : 'review_required';

  // The wallet endpoint returns the complete ledger, ordered newest first.
  // Require the fields needed to reproduce the backend reconciliation before
  // deriving a status from an older API response that omits balance_integrity.
  const complete = transactions.every(transaction =>
    Number.isSafeInteger(transaction?.id) &&
    typeof transaction?.created_at === 'string' && Number.isFinite(Date.parse(transaction.created_at)) &&
    Number.isSafeInteger(transaction?.amount) && transaction.amount >= 0 &&
    Number.isSafeInteger(transaction?.balance_after) && transaction.balance_after >= 0 &&
    typeof transaction?.type === 'string'
  );
  if (!complete) return 'unknown';

  const ordered = newestFirst(transactions);
  const latest = ordered[0];
  const opening = ordered.at(-1);
  let mismatched = latest.balance_after !== balance ||
    opening.type !== 'CREDIT' || opening.balance_after !== opening.amount;

  for (let index = 0; index < ordered.length - 1; index += 1) {
    const newer = ordered[index];
    const older = ordered[index + 1];
    if (newer.type !== 'CREDIT' && newer.type !== 'DEBIT') {
      mismatched = true;
      continue;
    }
    const delta = newer.type === 'CREDIT' ? newer.amount : -newer.amount;
    if (older.balance_after + delta !== newer.balance_after) mismatched = true;
  }

  return mismatched ? 'review_required' : 'reconciled';
}

export function walletIntegrityState(wallet) {
  if (wallet?.balance_integrity === 'reconciled') return 'reconciled';
  if (wallet?.balance_integrity === 'review_required') return 'review_required';
  return ledgerIntegrityState(wallet);
}
export function couponGenerationAllowed(generation) {
  // Generation POST validates authenticated applicants directly. A GET
  // eligibility flag is optional metadata; only an explicit server denial
  // should block the action before the POST.
  return generation?.eligible !== false;
}
export function validateUpi(value) {
  return value.includes('@') && value.length <= 100 && !/\s/.test(value) ? '' : 'Enter a valid UPI ID without spaces (maximum 100 characters).';
}
export function maskUpi(value) {
  const at = value.lastIndexOf('@');
  return `${value.slice(0, 1)}••••${value.slice(Math.max(1, at))}`;
}
export function formatDate(value) {
  if (!value || !Number.isFinite(new Date(value).getTime())) return '—';
  return new Date(value).toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}
export function statusTone(status) {
  if (status === 'SUCCESS') return 'success';
  if (['FAILED', 'REJECTED'].includes(status)) return 'failed';
  if (['PENDING', 'APPROVED', 'PROCESSING'].includes(status)) return 'pending';
  return 'neutral';
}

export function filterTransactions(items, { from, to, type, status }, tab) {
  const start = from ? new Date(from + 'T00:00:00') : null;
  const end = to ? new Date(to + 'T00:00:00') : null;
  end?.setDate(end.getDate() + 1);

  return items.filter(item => {
    const eventType = tab === 'coins' ? item.type : item.payment_method;
    const date = new Date(item.created_at);
    if ((start || end) && (!item.created_at || Number.isNaN(date.getTime()))) return false;
    return (!start || date >= start) && (!end || date < end) &&
      (!type || type === eventType) && (!status || status === item.status);
  });
}

export const TRANSACTION_DATE_PRESETS = [
  ['all', 'All time'], ['7', 'Last 7 days'], ['30', 'Last 30 days'],
  ['month', 'This month'], ['custom', 'Custom range'],
];

export function localDateValue(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

export function transactionDateRange(preset, now = new Date()) {
  if (preset === 'all' || preset === 'custom') return { from: '', to: '' };
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (preset === 'month') start.setDate(1);
  else start.setDate(start.getDate() - (preset === '7' ? 6 : 29));
  return { from: localDateValue(start), to: localDateValue(now) };
}

export function transactionFilterError({ from, to }, today = localDateValue()) {
  for (const value of [from, to]) {
    if (!value) continue;
    const date = new Date(`${value}T12:00:00`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || !Number.isFinite(date.getTime()) || localDateValue(date) !== value) return 'Enter a valid calendar date.';
    if (value > today) return 'Dates cannot be in the future.';
  }
  return from && to && from > to ? 'To Date must be on or after From Date.' : '';
}

export function transactionFilterCount(filters) {
  return Number(Boolean(filters.from || filters.to)) + Number(Boolean(filters.type)) + Number(Boolean(filters.status));
}
