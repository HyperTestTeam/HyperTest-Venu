import test from 'node:test';
import assert from 'node:assert/strict';
import { getPaginationItems, paginateItems } from '../src/Pages/Dashboard/product-catalog/paginationHelpers.js';
import { mergeConfirmedCoupons } from '../src/Pages/Dashboard/services/couponHistoryCache.js';
import { COUPON_HISTORY_PAGE_SIZE, newestFirst } from '../src/Pages/MyEarnings/earningsUtils.js';

function coupons(count) {
  return Array.from({ length: count }, (_, index) => ({
    id: count - index,
    coupon_code: `ZP-QA${String(count - index).padStart(6, '0')}`,
    created_at: new Date(Date.UTC(2026, 11, 18, 12, 0) - index * 60_000).toISOString(),
  }));
}

test('coupon history uses five frontend rows and preserves exact ranges for requested counts', () => {
  assert.equal(COUPON_HISTORY_PAGE_SIZE, 5);

  for (const count of [0, 1, 4, 5, 6, 9, 10, 11, 50, 1_001]) {
    const records = coupons(count);
    const first = paginateItems(records, 1, COUPON_HISTORY_PAGE_SIZE);
    const totalPages = Math.ceil(count / COUPON_HISTORY_PAGE_SIZE);
    assert.equal(first.totalItems, count);
    assert.equal(first.totalPages, totalPages);
    assert.equal(first.items.length, Math.min(count, COUPON_HISTORY_PAGE_SIZE));
    assert.equal(first.startItem, count ? 1 : 0);
    assert.equal(first.endItem, Math.min(count, COUPON_HISTORY_PAGE_SIZE));
    assert.equal(first.showPagination, count > COUPON_HISTORY_PAGE_SIZE);

    const paged = [];
    for (let page = 1; page <= Math.max(totalPages, 1); page += 1) {
      const result = paginateItems(records, page, COUPON_HISTORY_PAGE_SIZE);
      paged.push(...result.items.map(coupon => coupon.id));
      if (result.items.length) {
        assert.equal(result.startItem, (page - 1) * COUPON_HISTORY_PAGE_SIZE + 1);
        assert.equal(result.endItem, Math.min(page * COUPON_HISTORY_PAGE_SIZE, count));
      }
    }
    assert.deepEqual(paged, records.map(coupon => coupon.id), `${count} records appear once, in order`);
  }
});

test('coupon history clamps requested pages and gives compact ellipses for large collections', () => {
  const records = coupons(50);
  const last = paginateItems(records, 999, COUPON_HISTORY_PAGE_SIZE);
  assert.equal(last.currentPage, 10);
  assert.equal(last.startItem, 46);
  assert.equal(last.endItem, 50);
  assert.equal(paginateItems(records, 0, COUPON_HISTORY_PAGE_SIZE).currentPage, 1);
  assert.deepEqual(getPaginationItems(1, 1), []);
  assert.deepEqual(getPaginationItems(1, 10), [1, 2, 3, 'ellipsis-right', 10]);
  assert.deepEqual(getPaginationItems(10, 10), [1, 'ellipsis-left', 8, 9, 10]);
});

test('coupon history marks the timestamp/id newest record and does not mutate API ordering', () => {
  const responseCoupons = [
    { id: 7, coupon_code: 'ZP-EQUAL-7', created_at: '2026-12-18T12:00:00Z' },
    { id: 9, coupon_code: 'ZP-NEWEST', created_at: '2026-12-18T13:00:00Z' },
    { id: 8, coupon_code: 'ZP-EQUAL-8', created_at: '2026-12-18T12:00:00Z' },
  ];
  const originalOrder = [...responseCoupons];
  const ordered = newestFirst(responseCoupons);
  assert.deepEqual(ordered.map(coupon => coupon.id), [9, 8, 7]);
  assert.equal(ordered[0].coupon_code, 'ZP-NEWEST');
  assert.deepEqual(responseCoupons, originalOrder);
});

test('confirmed generated coupons survive stale complete-history snapshots without duplicates', () => {
  const newest = { id: 13, coupon_code: 'ZP-NEWEST', created_at: '2026-12-18T13:00:00Z' };
  const older = { id: 12, coupon_code: 'ZP-OLDER', created_at: '2026-12-18T12:00:00Z' };
  const stale = [older];
  assert.deepEqual(mergeConfirmedCoupons(stale, [newest]), [newest, older]);
  assert.deepEqual(mergeConfirmedCoupons([newest, older], [newest]), [newest, older]);
  assert.deepEqual(mergeConfirmedCoupons(stale, []), stale);
});
