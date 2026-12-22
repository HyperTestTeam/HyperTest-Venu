import test from 'node:test';
import assert from 'node:assert/strict';
import { getPaginationItems, paginateItems } from '../src/Pages/Dashboard/product-catalog/paginationHelpers.js';
import { mergeConfirmedCoupons } from '../src/Pages/Dashboard/services/couponHistoryCache.js';
import { COUPON_HISTORY_PAGE_SIZE, newestFirst } from '../src/Pages/MyEarnings/earningsUtils.js';

test('existing coupon contract generates once without eligibility metadata and refreshes only after confirmed success', async () => {
  const { readFile } = await import('node:fs/promises');
  const { runInNewContext } = await import('node:vm');
  const { couponGenerationAllowed } = await import('../src/Pages/MyEarnings/earningsUtils.js');
  const source = await readFile(new URL('../src/Pages/MyEarnings/MyEarnings.jsx', import.meta.url), 'utf8');
  const handlerStart = source.indexOf('  async function generateCoupon() {');
  const handler = source.slice(handlerStart, source.indexOf('  useEffect(() => {', handlerStart));
  let resolve, posts = 0, busy = false, result = null, reads = [];
  let resources = { coupons: { data: { success: true, coupons: [{ id: 1, coupon_code: 'EXISTING' }] } } };
  const noop = () => {};
  const context = {
    couponFlight: { current: false }, current: () => true,
    canGenerate: couponGenerationAllowed(resources.coupons.data.generation), navigator: { onLine: true },
    wallet: { data: { balance: 2000 } }, isCoinCount: Number.isSafeInteger,
    setCouponBusy: value => { busy = value; }, setCouponError: noop, setCouponRevealing: noop,
    window: { clearTimeout: noop, setTimeout: () => 1 }, revealTimerRef: { current: 0 },
    getCouponRequest: () => 'mock-request', email: 'fixture@example.test',
    API: { post: async (url, data, options) => {
      posts++; assert.equal(url, 'registrations/coupons/generate/');
      assert.equal(data.idempotency_key, 'mock-request'); assert.equal(options.timeout, 25000);
      return new Promise(done => { resolve = done; });
    } },
    clearCouponRequest: noop, rememberGeneratedCoupon: noop, couponRevision: { current: 0 },
    couponCelebrationSeq: { current: 0 }, postGenBalanceRef: { current: null }, setHistoryRevision: noop,
    setCouponResult: value => { result = value; }, EARNINGS_LOADING_TIMINGS: { couponRevealMs: 420 },
    setCouponDialog: noop, setResources: update => { resources = update(resources); },
    flights: { current: new Map() }, load: async (kind, force) => { assert.equal(force, true); reads.push(kind); },
    errorMessage: () => 'Mocked backend rejection',
  };
  const generate = runInNewContext(`(${handler.trim()})`, context);
  const pending = generate(); await generate();
  assert.equal(posts, 1); assert.equal(busy, true); assert.equal(result, null);
  const coupon = { id: 2, coupon_code: 'MOCK-ONLY' };
  resolve({ data: { success: true, coupon } }); await pending;
  assert.equal(busy, false); assert.equal(context.couponFlight.current, false);
  assert.equal(result.coupon, coupon); assert.equal(resources.coupons.data.coupons.length, 2);
  assert.deepEqual(reads.sort(), ['coupons', 'wallet']);

  context.canGenerate = couponGenerationAllowed({ eligible: false });
  await generate(); assert.equal(posts, 1);
  context.canGenerate = true; result = null; reads = [];
  context.API.post = async () => { posts++; throw Object.assign(new Error('Rejected'), { response: { status: 403 } }); };
  await generate();
  assert.equal(posts, 2); assert.equal(busy, false); assert.equal(result, null); assert.deepEqual(reads, []);
});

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
