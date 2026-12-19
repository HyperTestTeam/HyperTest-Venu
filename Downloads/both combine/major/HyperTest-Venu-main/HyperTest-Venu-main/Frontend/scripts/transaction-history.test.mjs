import test from 'node:test';
import assert from 'node:assert/strict';
import { transactionDateRange, transactionFilterError, transactionFilterCount, filterTransactions } from '../src/Pages/MyEarnings/earningsUtils.js';
import { paginateItems, getPaginationItems } from '../src/Pages/Dashboard/product-catalog/paginationHelpers.js';

test('local date presets cross month/year boundaries inclusively', () => {
  const now = new Date(2026, 0, 3, 14);
  assert.deepEqual(transactionDateRange('all', now), { from: '', to: '' });
  assert.deepEqual(transactionDateRange('7', now), { from: '2025-12-28', to: '2026-01-03' });
  assert.deepEqual(transactionDateRange('30', now), { from: '2025-12-05', to: '2026-01-03' });
  assert.deepEqual(transactionDateRange('month', now), { from: '2026-01-01', to: '2026-01-03' });
});

test('date validation rejects impossible, future, and reversed dates; counts ranges once', () => {
  for (const filters of [{ from: '2026-02-30' }, { to: 'invalid' }, { from: '2026-12-19' }, { from: '2026-12-18', to: '2026-12-17' }]) {
    assert.ok(transactionFilterError(filters, '2026-12-18'));
  }
  assert.equal(transactionFilterError({ from: '2026-12-18', to: '2026-12-18' }, '2026-12-18'), '');
  assert.equal(transactionFilterCount({ from: '2026-12-18', to: '2026-12-18', type: 'CREDIT', status: '' }), 2);
  assert.equal(transactionFilterCount({ preset: 'all', from: '', to: '', type: '', status: '' }), 0);
});

test('complete collections are filtered before pagination with inclusive end dates', () => {
  const records = Array.from({ length: 48 }, (_, id) => ({ id, created_at: '2026-12-18T23:59:59.999', type: id % 2 ? 'DEBIT' : 'CREDIT' }));
  const filtered = filterTransactions(records, { from: '2026-12-18', to: '2026-12-18', type: 'CREDIT' }, 'coins');
  assert.equal(filtered.length, 24);
  assert.equal(paginateItems(filtered, 3, 10).items.length, 4);
  for (const count of [0, 1, 10, 11, 48, 101]) {
    const result = paginateItems(Array.from({ length: count }, (_, id) => ({ id })), 999, 10);
    assert.equal(result.currentPage, Math.max(1, Math.ceil(count / 10)));
  }
  assert.ok(getPaginationItems(5, 20).includes('ellipsis-left'));
});
