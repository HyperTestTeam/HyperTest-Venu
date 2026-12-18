import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatEarningsAmount,
  formatInrFromPaise,
  formatLastRefreshedTime,
  getInitialEarningsSummary,
  mapEarningsApiToSummary,
} from '../src/Pages/Dashboard/services/earningsSummaryService.js';
import {
  createEarningsSessionStore,
  EARNINGS_CACHE_TTL_MS,
  EARNINGS_ENDPOINT,
} from '../src/Pages/Dashboard/services/earningsSessionStore.js';

function createMemorySessionStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem: k => map.get(k) ?? null,
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: k => map.delete(k),
    entries: () => [...map.entries()],
  };
}

test('earnings summary formatting handles confirmed zero, Indian rupee formatting, and unavailable values', () => {
  const initial = getInitialEarningsSummary();
  assert.equal(initial.status, 'unavailable');
  assert.equal(formatEarningsAmount(initial), '—');
  assert.equal(formatInrFromPaise(null), '—');
  assert.equal(formatInrFromPaise(0), '₹0.00');
  assert.equal(formatInrFromPaise(1234567), '₹12,345.67');
  const partial = mapEarningsApiToSummary({ total_earnings: '10.50' });
  assert.equal(partial.raw.available_balance, null);
  assert.equal(partial.raw.pending_withdrawal, null);
  assert.equal(partial.approvedPaise, null);
  assert.equal(partial.raw.pending_commission, null);
  assert.equal(mapEarningsApiToSummary({ total_earnings: '10.50', pending_commission: null }).raw.pending_commission, null);
  assert.equal(mapEarningsApiToSummary({ total_earnings: '10.50', pending_commission: '0.00' }).raw.pending_commission, '0.00');

  const zeroSummary = mapEarningsApiToSummary(
    { total_earnings: 0, available_balance: 0, pending_withdrawal: 0, withdrawn_balance: 0 },
    { updatedAt: 1_000_000 },
  );
  assert.equal(zeroSummary.status, 'available');
  assert.equal(formatEarningsAmount(zeroSummary), '₹0.00');
  assert.equal(formatLastRefreshedTime(1_000_000, 1_005_000), 'Just now');
  assert.equal(formatLastRefreshedTime(1_000_000, 1_125_000), '2m ago');
});

test('earnings store prefetches once, deduplicates concurrent calls, preserves values on failed refresh, and never persists financial data', async () => {
  let clock = 500_000;
  let calls = 0;
  let failNext = false;
  let releaseFirst;
  const storage = createMemorySessionStorage({
    zaylopeToken: 'tok-e1',
    zaylopeEmail: 'earn@example.test',
    zaylopeEarningsCache: '{"legacy":true}',
  });

  const store = createEarningsSessionStore({
    now: () => clock,
    getStorage: () => storage,
    apiGet: endpoint => {
      assert.equal(endpoint, EARNINGS_ENDPOINT);
      calls += 1;
      if (calls === 1) {
        return new Promise(resolve => { releaseFirst = resolve; });
      }
      if (failNext) {
        return Promise.reject(Object.assign(new Error('Service unavailable'), { response: { status: 503 } }));
      }
      return Promise.resolve({
        data: { total_earnings: 2500.5, available_balance: 1500.25, pending_withdrawal: 500.25, withdrawn_balance: 500 },
      });
    },
  });

  const p1 = store.prefetch({ token: 'tok-e1', email: 'earn@example.test' });
  const p2 = store.loadEarnings({ token: 'tok-e1', email: 'earn@example.test' });
  while (!releaseFirst) await new Promise(r => setImmediate(r));
  assert.equal(calls, 1);

  const pendingState = store.getEarningsState({ token: 'tok-e1', email: 'earn@example.test' });
  assert.equal(pendingState.loading, true);
  assert.equal(pendingState.refreshing, true);

  releaseFirst({
    data: { total_earnings: 1200, available_balance: 800, pending_withdrawal: 100, withdrawn_balance: 300 },
  });
  const [r1, r2] = await Promise.all([p1, p2]);
  assert.equal(r1.totalPaise, 120000);
  assert.equal(r2.approvedPaise, 80000);

  // Subsequent cache reads within TTL emit 0 extra requests.
  const cached = await store.loadEarnings({ token: 'tok-e1', email: 'earn@example.test' });
  assert.equal(cached.redeemedPaise, 30000);
  assert.equal(calls, 1);

  // Ensure financial figures are never written to sessionStorage.
  assert.equal(storage.entries().some(([, v]) => v.includes('1200') || v.includes('800')), false);

  // Failed background refresh preserves previously loaded valid values and surfaces concise error.
  clock += EARNINGS_CACHE_TTL_MS + 1;
  failNext = true;
  await assert.rejects(store.loadEarnings({ token: 'tok-e1', email: 'earn@example.test', force: true }));
  const afterFail = store.getEarningsState({ token: 'tok-e1', email: 'earn@example.test' });
  assert.equal(afterFail.loading, false);
  assert.equal(afterFail.hasLoaded, true);
  assert.equal(afterFail.summary.totalPaise, 120000);
  assert.ok(afterFail.error.length > 0);

  // Recovery succeeds cleanly.
  failNext = false;
  await store.loadEarnings({ token: 'tok-e1', email: 'earn@example.test', force: true });
  assert.equal(store.getEarningsState({ token: 'tok-e1', email: 'earn@example.test' }).summary.totalPaise, 250050);

  // Logout clears memory cache and legacy session key.
  store.clearSessionState();
  assert.equal(storage.getItem('zaylopeEarningsCache'), null);
  assert.equal(store.getEarningsState({ token: 'tok-e1', email: 'earn@example.test' }).hasLoaded, false);
});

test('earnings store isolates accounts and ignores stale responses after logout or account switch', async () => {
  let aborted = false;
  let releaseA;
  const storage = createMemorySessionStorage({ zaylopeToken: 'tok-a', zaylopeEmail: 'a@example.test' });
  const store = createEarningsSessionStore({
    getStorage: () => storage,
    apiGet: (_endpoint, config) => {
      if (storage.getItem('zaylopeToken') === 'tok-a') {
        config?.signal?.addEventListener('abort', () => { aborted = true; });
        return new Promise(resolve => { releaseA = resolve; });
      }
      return Promise.resolve({
        data: { total_earnings: 99, available_balance: 99, pending_withdrawal: 0, withdrawn_balance: 0 },
      });
    },
  });

  const pendingA = store.loadEarnings({ token: 'tok-a', email: 'a@example.test' });
  while (!releaseA) await new Promise(r => setImmediate(r));

  store.clearSessionState();
  assert.equal(aborted, true);
  storage.setItem('zaylopeToken', 'tok-b');
  storage.setItem('zaylopeEmail', 'b@example.test');

  releaseA({ data: { total_earnings: 5000, available_balance: 5000, pending_withdrawal: 0, withdrawn_balance: 0 } });
  const staleA = await pendingA;
  assert.equal(staleA, null);

  await store.loadEarnings({ token: 'tok-b', email: 'b@example.test' });
  const stateB = store.getEarningsState({ token: 'tok-b', email: 'b@example.test' });
  assert.equal(stateB.summary.totalPaise, 9900);
});
