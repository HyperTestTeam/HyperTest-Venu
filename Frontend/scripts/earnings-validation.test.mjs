import test from 'node:test';
import assert from 'node:assert/strict';
import { couponGenerationAllowed, filterTransactions, formatMoney, maskUpi, validateAmount, validateUpi, statusTone, walletIntegrityState } from '../src/Pages/MyEarnings/earningsUtils.js';
import { mergeConfirmedCoupons } from '../src/Pages/Dashboard/services/couponHistoryCache.js';
test('withdrawals reject invalid precision, notation, negatives and unavailable balance', () => {
  for (const value of ['', '0', '-1', 'NaN', '1e2', '1.001', '.1', 'Infinity']) assert.ok(validateAmount(value, '100'));
  assert.ok(validateAmount('100.01', '100.00'));
  assert.ok(validateAmount('1', null));
  assert.equal(validateAmount('100.00', '100.00'), '');
  assert.equal(validateAmount('0.01', '100.00'), '');
  assert.equal(validateAmount('9999999999.01', '9999999999.01'), '');
  assert.ok(validateAmount('9999999999.02', '9999999999.01'));
});
test('UPI validation follows API contract and review masks destination', () => {
  assert.ok(validateUpi('invalid'));
  assert.ok(validateUpi('with space@bank'));
  assert.ok(validateUpi('x'.repeat(101) + '@bank'));
  assert.equal(validateUpi('person@bank'), '');
  assert.equal(maskUpi('person@bank'), 'p••••@bank');
});
test('unknown values are not formatted as zero and statuses retain semantics', () => {
  assert.equal(formatMoney(null), '—');
  assert.equal(formatMoney(undefined), '—');
  assert.match(formatMoney('0.00'), /0\.00/);
  assert.match(formatMoney('1234567.89'), /12,34,567\.89/);
  assert.equal(formatMoney('90071992547409.91'), '₹9,00,71,99,25,47,409.91');
  assert.equal(statusTone('PROCESSING'), 'pending');
  assert.equal(statusTone('FAILED'), 'failed');
  assert.equal(statusTone('new-server-status'), 'neutral');
});

test('coupon POST is allowed unless GET eligibility explicitly denies it', () => {
  assert.equal(couponGenerationAllowed({ eligible: true }), true);
  assert.equal(couponGenerationAllowed({ eligible: true, coin_cost: 0 }), true);
  assert.equal(couponGenerationAllowed({ eligible: true, supports_idempotency: true }), true);
  assert.equal(couponGenerationAllowed({ eligible: false }), false);
  assert.equal(couponGenerationAllowed({}), true);
  assert.equal(couponGenerationAllowed(null), true);
  assert.equal(couponGenerationAllowed({ eligible: 'false' }), true);
});

test('wallet review state follows the authoritative API integrity field', () => {
  assert.equal(walletIntegrityState({ balance_integrity: 'reconciled', balance: 1000, transactions: [{ balance_after: 0 }] }), 'reconciled');
  assert.equal(walletIntegrityState({ balance_integrity: 'review_required', balance: 1000, transactions: [] }), 'review_required');
  assert.equal(walletIntegrityState({ balance: 1000, transactions: [{
    id: 1, type: 'CREDIT', amount: 1000, balance_after: 1000, created_at: '2026-12-01T00:00:00Z',
  }] }), 'reconciled');
  assert.equal(walletIntegrityState({
    balance: 1000,
    transactions: [{
      id: 10, type: 'CREDIT', amount: 2000, balance_after: 2000, created_at: '2026-12-04T06:24:17.143574Z',
    }],
  }), 'review_required');
  assert.equal(walletIntegrityState({ balance: 1000, transactions: [] }), 'review_required');
  assert.equal(walletIntegrityState({ balance: 1000, transactions: [{ type: 'CREDIT' }] }), 'unknown');
  assert.equal(walletIntegrityState(null), 'unknown');
});

test('confirmed coupon history retains POST results across stale reads without duplicates', () => {
  const generated = { id: 12, coupon_code: 'ZP-NEWCOUPON', created_at: '2026-12-18T12:00:00Z' };
  const existing = { id: 11, coupon_code: 'ZP-OLDCOUPON', created_at: '2026-12-17T12:00:00Z' };
  const staleHistory = [existing];

  assert.deepEqual(mergeConfirmedCoupons(staleHistory, [generated]), [generated, existing]);
  assert.deepEqual(mergeConfirmedCoupons([generated, existing], [generated]), [generated, existing]);
  assert.deepEqual(staleHistory, [existing]);
});

test('history filters use local dates and the correct transaction type per tab', () => {
  const records = [
    { id: 1, created_at: '2026-12-17T23:59:59', type: 'CREDIT', payment_method: 'UPI', status: 'SUCCESS' },
    { id: 2, created_at: '2026-12-18T23:59:59.999', type: 'DEBIT', payment_method: 'BANK', status: 'PENDING' },
    { id: 3, created_at: '2026-12-19T00:00:00', type: 'CREDIT', payment_method: 'UPI', status: 'PENDING' },
    { id: 4, created_at: null, type: 'DEBIT', payment_method: 'BANK', status: 'PENDING' },
  ];
  const range = { from: '2026-12-18', to: '2026-12-18' };
  assert.deepEqual(filterTransactions(records, { ...range, type: 'DEBIT' }, 'coins').map(row => row.id), [2]);
  assert.deepEqual(filterTransactions(records, { ...range, type: 'BANK', status: 'PENDING' }, 'withdrawals').map(row => row.id), [2]);
  assert.deepEqual(filterTransactions(records, { type: 'UPI', status: 'PENDING' }, 'withdrawals').map(row => row.id), [3]);
  assert.deepEqual(filterTransactions(records, {}, 'coins'), records);
});
