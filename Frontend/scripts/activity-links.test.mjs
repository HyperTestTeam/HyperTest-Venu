import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  ACTIVITY_PAGE_SIZES,
  ACTIVITY_PERIODS,
  ACTIVITY_SORT_OPTIONS,
  buildActivityCsv,
  buildLinksCreatedTrend,
  enrichSavedLinks,
  escapeCsvCell,
  filterLinksByDateRange,
  filterLinksByQuery,
  formatActivityDate,
  formatCompactUrlPreview,
  getLocalPeriodBounds,
  getSafeExternalUrl,
  isValidCustomDateRange,
  sortSavedLinks,
} from '../src/Pages/Dashboard/activity/activityLinksUtils.js';
import { createSavedAffiliateLinksStore } from '../src/Pages/Dashboard/services/savedAffiliateLinksStore.js';
import { paginateItems } from '../src/Pages/Dashboard/product-catalog/paginationHelpers.js';

function createMemoryStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem: k => map.get(k) ?? null,
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: k => map.delete(k),
  };
}

test('MyActivityPage defaults to saved links without sample toggles or hardcoded weekly data', async () => {
  const source = await readFile(new URL('../src/Pages/Dashboard/activity/MyActivityPage.jsx', import.meta.url), 'utf8');
  assert.doesNotMatch(source, /sampleEarningsRecords/);
  assert.doesNotMatch(source, /Sample preview/);
  assert.doesNotMatch(source, /WEEKLY_CLICKS/);
  assert.doesNotMatch(source, /affiliatePath\(['"]converter['"]\)/);
  assert.match(source, /Link Activity/);
  assert.match(source, /traffic-source reporting is currently unavailable/);
  assert.doesNotMatch(source, /loadCatalog\(/);
  assert.match(source, /My Product Links/);
});

test('savedAffiliateLinksStore enforces account isolation, deduplication, cache reuse, invalidation, and COPY tracking', async () => {
  let nowMs = 1_000_000;
  let calls = 0;
  let releaseFirst;
  const actionPosts = [];
  const storage = createMemoryStorage({ zaylopeToken: 'tok-a', zaylopeEmail: 'a@example.test' });

  const store = createSavedAffiliateLinksStore({
    now: () => nowMs,
    getStorage: () => storage,
    apiGet: async () => {
      calls += 1;
      if (calls === 1) {
        return new Promise(resolve => { releaseFirst = resolve; });
      }
      return {
        data: {
          success: true,
          links: [
            {
              id: 2,
              membership_id: 'ZP-MEM-000002',
              product_id: 'PROD-2',
              variant_id: '',
              unique_id: 'Bcd123Ef456G',
              affiliate_url: 'https://zaylope.in/r/ZP-MEM-000002/Bcd123Ef456G?product=PROD-2',
              created_at: '2026-12-18T09:00:00Z',
              updated_at: '2026-12-18T09:00:00Z',
            },
          ],
        },
      };
    },
    apiPost: async (endpoint, body) => {
      actionPosts.push({ endpoint, body });
      if (endpoint.includes('999')) throw new Error('Network error');
      return { data: { success: true } };
    },
  });

  // Deduplicate concurrent calls
  const p1 = store.loadLinks({ token: 'tok-a', email: 'a@example.test' });
  const p2 = store.loadLinks({ token: 'tok-a', email: 'a@example.test' });
  while (!releaseFirst) await new Promise(r => setImmediate(r));
  assert.equal(calls, 1);

  releaseFirst({
    data: {
      success: true,
      links: [
        {
          id: 1,
          membership_id: 'ZP-MEM-000001',
          product_id: 'PROD-1',
          variant_id: 'V1',
          unique_id: 'Abc123Def456',
          affiliate_url: 'https://zaylope.in/r/ZP-MEM-000001/Abc123Def456?product=PROD-1',
          created_at: '2026-12-17T10:00:00Z',
          updated_at: '2026-12-17T10:00:00Z',
        },
      ],
    },
  });
  const [res1, res2] = await Promise.all([p1, p2]);
  assert.equal(res1.length, 1);
  assert.equal(res2[0].id, 1);

  // Reuse cache within TTL
  await store.loadLinks({ token: 'tok-a', email: 'a@example.test' });
  assert.equal(calls, 1);

  // Sync after creation
  store.upsertSavedLink({
    id: 10,
    membership_id: 'ZP-MEM-000001',
    product_id: 'PROD-10',
    variant_id: '',
    unique_id: 'NewTok123456',
    affiliate_url: 'https://zaylope.in/r/ZP-MEM-000001/NewTok123456?product=PROD-10',
    created_at: '2026-12-18T12:00:00Z',
  });
  assert.equal(store.getState({ token: 'tok-a', email: 'a@example.test' }).links[0].id, 10);

  // Switching accounts clears old cache and fetches new account data
  storage.setItem('zaylopeToken', 'tok-b');
  storage.setItem('zaylopeEmail', 'b@example.test');
  assert.equal(store.getState({ token: 'tok-b', email: 'b@example.test' }).links.length, 0);
  await store.loadLinks({ token: 'tok-b', email: 'b@example.test' });
  assert.equal(calls, 2);
  assert.equal(store.getState({ token: 'tok-b', email: 'b@example.test' }).links[0].id, 2);

  // Action tracking never auto-retries on error and uses exact endpoint
  assert.deepEqual(await store.recordLinkAction(2, 'COPY'), { ok: true });
  assert.deepEqual(await store.recordLinkAction(999, 'COPY'), { ok: false });
  assert.equal(actionPosts.length, 2);
  assert.equal(actionPosts[0].endpoint, 'registrations/affiliate/links/2/actions/');
  assert.deepEqual(actionPosts[0].body, { actionType: 'COPY' });

  // Logout clears state
  store.clearSessionState();
  assert.equal(store.getState({ token: 'tok-b', email: 'b@example.test' }).hasLoaded, false);
});

test('date range validation, local inclusive end dates, search, sorting, and enrichment behave deterministically', () => {
  assert.equal(isValidCustomDateRange('2026-12-10', '2026-12-18'), true);
  assert.equal(isValidCustomDateRange('2026-12-19', '2026-12-18'), false);
  assert.equal(isValidCustomDateRange('2026-02-30', '2026-03-01'), false);

  const refDate = new Date(2026, 11, 18, 15, 0, 0); // Dec 18, 2026
  const endBounds = getLocalPeriodBounds('custom', { from: '2026-12-17', to: '2026-12-18' }, refDate);
  assert.equal(endBounds.invalid, false);

  const rawLinks = [
    { id: 1, product_id: 'P1', variant_id: '', unique_id: 'U1', affiliate_url: 'https://zaylope.in/r/M1/U1?product=P1', created_at: '2026-12-18T23:55:00' },
    { id: 2, product_id: 'P2', variant_id: '', unique_id: 'U2', affiliate_url: 'https://zaylope.in/r/M1/U2?product=P2', created_at: '2026-12-16T10:00:00' },
    { id: 3, product_id: 'P_MISSING', variant_id: '', unique_id: 'U3', affiliate_url: 'https://zaylope.in/r/M1/U3?product=P_MISSING', created_at: 'bad-date' },
  ];
  const catalog = [
    { id: 'P1', name: 'Zeta Lamp', category: 'Home', subCategory: 'Decor' },
    { id: 'P2', name: 'Alpha Backpack', category: 'Bags' },
  ];

  const enriched = enrichSavedLinks(rawLinks, catalog);
  assert.equal(enriched[0].productLabel, 'Zeta Lamp');
  assert.equal(enriched[0].catalogProduct, catalog[0]);
  assert.equal(enriched[2].hasCatalogMatch, false);
  assert.equal(enriched[2].productLabel, 'Product details unavailable');
  assert.equal(formatActivityDate(enriched[2].created_at), '—');

  // Entire end date (23:55:00 local) is included; invalid timestamp excluded from dated filter
  const customFiltered = filterLinksByDateRange(enriched, 'custom', { from: '2026-12-17', to: '2026-12-18' }, refDate);
  assert.deepEqual(customFiltered.map(x => x.id), [1]);

  // All time keeps invalid timestamp cleanly
  assert.equal(filterLinksByDateRange(enriched, 'all', {}, refDate).length, 3);

  // Case-insensitive search across product & URL
  assert.deepEqual(filterLinksByQuery(enriched, 'backpack').map(x => x.id), [2]);
  assert.deepEqual(filterLinksByQuery(enriched, 'P_MISSING').map(x => x.id), [3]);
  assert.deepEqual(filterLinksByQuery(enriched, 'decor').map(x => x.id), [1]);

  // Sorting without mutating original array
  const snapshotIds = enriched.map(x => x.id);
  assert.deepEqual(sortSavedLinks(enriched, 'newest').map(x => x.id), [1, 2, 3]);
  assert.deepEqual(sortSavedLinks(enriched, 'oldest').map(x => x.id), [2, 1, 3]);
  assert.deepEqual(sortSavedLinks(enriched, 'name_asc').map(x => x.id), [2, 1, 3]);
  assert.deepEqual(sortSavedLinks(enriched, 'name_desc').map(x => x.id), [1, 2, 3]);
  assert.deepEqual(enriched.map(x => x.id), snapshotIds);

  assert.equal(ACTIVITY_PERIODS[0].value, 'all');
  assert.deepEqual(ACTIVITY_PAGE_SIZES, [5, 10, 25, 50]);
  assert.equal(ACTIVITY_SORT_OPTIONS[0].value, 'newest');
});

test('links-created trend uses timestamped saved links and bounded local time buckets', () => {
  const now = new Date(2026, 11, 18, 12, 30);
  const today = [
    { created_at: '2026-12-18T08:15:00' },
    { created_at: '2026-12-18T08:45:00' },
    { created_at: 'invalid' },
  ];
  const hourly = buildLinksCreatedTrend(today, 'today', {}, now);
  assert.equal(hourly.granularity, 'hour');
  assert.equal(hourly.points.length, 13);
  assert.equal(hourly.points.find(point => point.label === '8 am')?.value, 2);
  assert.equal(hourly.totalDatedLinks, 2);
  assert.equal(hourly.invalidDateCount, 1);

  const allTime = buildLinksCreatedTrend([{ created_at: '2020-01-01T12:00:00Z' }], 'all', {}, now);
  assert.equal(allTime.granularity, 'day');
  assert.equal(allTime.points.length, 1);
  assert.equal(allTime.points[0].value, 1);
});

test('CSV export neutralizes formula injection, escapes quotes/commas/newlines, and preserves safe URLs', () => {
  assert.equal(escapeCsvCell('=SUM(A1:A2)'), "'=SUM(A1:A2)");
  assert.equal(escapeCsvCell('+1+1'), "'+1+1");
  assert.equal(escapeCsvCell('-10'), "'-10");
  assert.equal(escapeCsvCell('@cmd'), "'@cmd");
  assert.equal(escapeCsvCell('Line 1\n"Quoted", ₹100'), '"Line 1\n""Quoted"", ₹100"');

  const csv = buildActivityCsv([
    {
      created_at: '2026-12-18T10:00:00Z',
      productName: '=HYPERLINK("http://evil.example","Click")',
      product_id: 'Z1',
      productCategory: 'Home, Decor',
      affiliate_url: 'https://zaylope.in/r/ZP-MEM-1/Tok123?product=Z1',
    },
  ]);
  const lines = csv.split('\r\n');
  assert.equal(lines.length, 2);
  assert.equal(lines[0], 'Serial number,Date added,Product name,Product ID,Category,Affiliate URL');
  assert.match(lines[1], /"'=HYPERLINK\(""http:\/\/evil\.example"",""Click""\)"/);
  assert.match(lines[1], /"Home, Decor"/);
  assert.match(lines[1], /https:\/\/zaylope\.in\/r\/ZP-MEM-1\/Tok123\?product=Z1$/);

  assert.equal(getSafeExternalUrl('https://zaylope.in/r/1'), 'https://zaylope.in/r/1');
  assert.equal(getSafeExternalUrl('javascript:alert(1)'), null);
  assert.equal(formatCompactUrlPreview('https://zaylope.in/r/ZP-MEM-1/Tok?product=1'), 'zaylope.in/r/ZP-MEM-1/Tok?product=1');
});

test('pagination hides controls for <= 1 page and clamps invalid pages on refresh', () => {
  assert.equal(paginateItems([1, 2, 3], 1, 10).showPagination, false);
  const items = Array.from({ length: 14 }, (_, i) => i + 1);
  const page2 = paginateItems(items, 2, 10);
  assert.equal(page2.showPagination, true);
  assert.equal(page2.currentPage, 2);
  assert.deepEqual(page2.items, [11, 12, 13, 14]);
  assert.equal(paginateItems(items, 99, 10).currentPage, 2);
});

test('seven links paginate after filtering and sorting, preserving refresh pages and clamping shrinkage', () => {
  const links = Array.from({ length: 7 }, (_, i) => ({ id: i + 1, productLabel: `Product ${i + 1}`, created_at: `2026-12-${String(i + 1).padStart(2, '0')}T12:00:00`, affiliate_url: `https://example.test/${i}?ref=original` }));
  const sorted = sortSavedLinks(filterLinksByQuery(filterLinksByDateRange(links, 'all'), 'Product'), 'newest');
  const first = paginateItems(sorted, 1, 5);
  const last = paginateItems(sorted, 2, 5);
  assert.deepEqual(first.items.map(x => x.id), [7, 6, 5, 4, 3]);
  assert.deepEqual([first.startItem, first.endItem, first.totalItems], [1, 5, 7]);
  assert.deepEqual([last.startItem, last.endItem, last.totalItems], [6, 7, 7]);
  assert.equal(paginateItems([...sorted], last.currentPage, 5).currentPage, 2);
  assert.equal(paginateItems(sorted.slice(0, 3), 2, 5).currentPage, 1);
  for (const size of [10, 25, 50]) assert.equal(paginateItems(sorted, 1, size).showPagination, false);
  assert.deepEqual([paginateItems([], 99, 5).startItem, paginateItems([], 99, 5).endItem], [0, 0]);
  assert.equal(buildActivityCsv(sorted).split('\r\n').length, 8);
});

test('large page counts use bounded ellipses with both boundary pages', async () => {
  const { getPaginationItems } = await import('../src/Pages/Dashboard/product-catalog/paginationHelpers.js');
  assert.deepEqual(getPaginationItems(50, 100), [1, 'ellipsis-left', 49, 50, 51, 'ellipsis-right', 100]);
  assert.equal(getPaginationItems(1, 100)[0], 1);
  assert.equal(getPaginationItems(100, 100).at(-1), 100);
});

test('adaptive trend retains old timestamps and bounds multi-decade histories', () => {
  const links = [{ created_at: '1980-01-01T12:00:00' }, { created_at: '2026-12-18T12:00:00' }];
  const trend = buildLinksCreatedTrend(links, 'all');
  assert.ok(trend.points.length <= 24);
  assert.equal(trend.totalDatedLinks, 2);
  assert.equal(trend.points.reduce((sum, point) => sum + point.value, 0), 2);
  assert.match(trend.rangeLabel, /1980/);
  assert.equal(buildLinksCreatedTrend([], 'all').totalDatedLinks, 0);
});

test('shared Copy Link confirms clipboard success, deduplicates pending copies and ignores unmounted completion', async () => {
  const source = await readFile(new URL('../src/Pages/Dashboard/affiliate-links/CopyLinkButton.jsx', import.meta.url), 'utf8');
  const body = source.slice(source.indexOf('  const resolvedUrl'), source.indexOf('  let label ='));
  function harness(writeText, linkState = { status: 'ready', url: 'https://example.test/?ref=original', linkId: 7 }, prepare) {
    let state;
    const cleanups = [];
    const timers = [];
    const tracked = [];
    const feedbackCalls = [];
    const make = new Function('useState', 'useRef', 'useEffect', 'navigator', 'savedAffiliateLinksStore', 'setTimeout', 'clearTimeout', 'COPIED_RESET_MS', 'linkState', 'productId', 'productName', 'userId', 'onEnsurePrepared', 'copyTextOverride', 'onFeedbackChange', 'notifyGlobal', body + '; return handleCopy;');
    const handle = make(initial => [initial, next => { if (next?.status) state = next; }], value => ({ current: value }), effect => { const cleanup = effect(); if (cleanup) cleanups.push(cleanup); }, { clipboard: { writeText } }, { recordLinkAction: async (...args) => { tracked.push(args); } }, (fn, ms) => { timers.push({ fn, ms }); return timers.length; }, () => {}, 2000, linkState, 'P1', 'Product', 'member', prepare, null, status => feedbackCalls.push(status));
    return { handle, timers, tracked, feedbackCalls, unmount: () => cleanups.forEach(fn => fn()), state: () => state };
  }
  const success = harness(async url => assert.equal(url, 'https://example.test/?ref=original'));
  await success.handle();
  assert.equal(success.state().status, 'copied');
  assert.deepEqual(success.feedbackCalls, ['copied']);
  assert.deepEqual(success.tracked, [[7, 'COPY']]);
  assert.equal(success.timers[0].ms, 2000);
  success.timers[0].fn();
  assert.equal(success.state().status, 'idle');
  assert.deepEqual(success.feedbackCalls, ['copied', 'idle']);
  await success.handle();
  assert.equal(success.tracked.length, 2);
  const failure = harness(async () => { throw new Error('Denied'); });
  await failure.handle();
  assert.equal(failure.state().status, 'failed');
  assert.deepEqual(failure.feedbackCalls, ['failed']);
  assert.equal(failure.tracked.length, 0);
  let resolve;
  let writes = 0;
  const stale = harness(() => { writes++; return new Promise(done => { resolve = done; }); });
  const pending = stale.handle();
  await stale.handle();
  assert.equal(writes, 1);
  stale.unmount(); resolve(); await pending;
  assert.equal(stale.state(), undefined);
  assert.equal(stale.tracked.length, 0);
  let prepared = 0;
  const idle = harness(async () => {}, { status: 'idle' }, async () => { prepared++; return { status: 'ready', url: 'https://example.test/prepared', linkId: 8 }; });
  await idle.handle();
  assert.equal(prepared, 1);
  assert.equal(idle.state().status, 'copied');
  assert.deepEqual(idle.tracked, [[8, 'COPY']]);
  const prepareFailed = harness(async () => assert.fail('Must not copy without a confirmed URL'), { status: 'idle' }, async () => ({ status: 'unavailable' }));
  await prepareFailed.handle();
  assert.equal(prepareFailed.state().status, 'prepare-failed');
  assert.deepEqual(prepareFailed.feedbackCalls, ['prepare-failed']);
  assert.deepEqual(prepareFailed.tracked, []);
});

test('trend scale has evenly spaced integer ticks including five individual counts', async () => {
  const { getTrendScale } = await import('../src/Pages/Dashboard/activity/activityLinksUtils.js');
  assert.deepEqual(getTrendScale([0, 5]).ticks, [0, 1, 2, 3, 4, 5]);
  for (const maximum of [0, 1, 2, 7, 13, 97, 10000]) {
    const scale = getTrendScale([maximum]);
    assert.ok(scale.ceiling >= maximum);
    assert.ok(scale.ticks.length <= 7);
    assert.ok(scale.ticks.every(Number.isInteger));
    assert.ok(scale.ticks.slice(1).every((tick, index) => tick - scale.ticks[index] === scale.ticks[1]));
  }
});

test('confirmed saves survive older collection responses, preserve timestamps and stay account isolated', async () => {
  const storage = createMemoryStorage({ zaylopeToken: 'a', zaylopeEmail: 'a@example.test' });
  let release;
  const row = { id: 1, product_id: 'P1', affiliate_url: 'https://example.test/old', created_at: '2026-12-01T12:00:00' };
  let delayed = false;
  const store = createSavedAffiliateLinksStore({ getStorage: () => storage, apiGet: async () => delayed ? new Promise(resolve => { release = resolve; }) : { data: { links: [row] } } });
  await store.loadLinks();
  delayed = true;
  const refresh = store.loadLinks({ force: true });
  store.upsertSavedLink({ ...row, created_at: null, affiliate_url: 'https://example.test/confirmed' });
  assert.equal(store.getState().links[0].created_at, row.created_at);
  release({ data: { links: [row] } }); await refresh;
  assert.equal(store.getState().links[0].affiliate_url, 'https://example.test/confirmed');
  assert.equal(store.getState().links[0].created_at, row.created_at);
  const stale = store.loadLinks({ force: true });
  storage.setItem('zaylopeToken', 'b'); storage.setItem('zaylopeEmail', 'b@example.test');
  store.clearSessionState();
  release({ data: { links: [row] } }); await stale;
  assert.deepEqual(store.getState().links, []);
});

test('Activity terminology and details actions describe links rather than clipboard history', async () => {
  const source = await readFile(new URL('../src/Pages/Dashboard/activity/MyActivityPage.jsx', import.meta.url), 'utf8');
  assert.match(source, /label="My Product Links"/);
  assert.match(source, /Unique affiliate links/);
  assert.match(source, /Your affiliate links over time/);
  assert.match(source, /View breakdown/);
  assert.match(source, /title="Link Details"/);
  assert.match(source, /<SavedLinkActions link=\{detailLink\}/);
  assert.doesNotMatch(source, /af-activity-channels/);
  const preview = await readFile(new URL('../src/Pages/Dashboard/product-catalog/components/ProductDetailsDialog.jsx', import.meta.url), 'utf8');
  assert.match(preview, /autoPrepare: false/);
});

test('authenticated dashboard persists real links while the dedicated preview stays demo-only', async () => {
  const layout = await readFile(new URL('../src/Pages/Dashboard/layouts/AffiliateDashboardLayout.jsx', import.meta.url), 'utf8');
  const preview = await readFile(new URL('../src/Pages/Dashboard/layouts/DashboardPreviewLayout.jsx', import.meta.url), 'utf8');
  assert.doesNotMatch(layout, /demoMode: environment.demoAffiliateLinksEnabled/);
  assert.equal((layout.match(/demoMode: false/g) || []).length, 2);
  assert.match(preview, /demoMode: true/);
});
