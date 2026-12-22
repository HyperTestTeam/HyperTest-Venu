import test from 'node:test';
import assert from 'node:assert/strict';
import { formatInrFromPaise, mapEarningsApiToSummary } from '../src/Pages/Dashboard/services/earningsSummaryService.js';
import { createEarningsSessionStore } from '../src/Pages/Dashboard/services/earningsSessionStore.js';

test('navbar loading uses shared ellipsis, settles to real amounts, and retains cached earnings on refresh failure', async () => {
  const React = (await import('react')).default;
  const { renderToStaticMarkup } = await import('react-dom/server');
  const { createServer } = await import('vite');
  const previousOnline = Object.getOwnPropertyDescriptor(navigator, 'onLine');
  Object.defineProperty(navigator, 'onLine', { configurable: true, value: true });
  const server = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', logLevel: 'error' });
  try {
    const { default: Header } = await server.ssrLoadModule('/src/Pages/Dashboard/navigation/AffiliateHeader.jsx');
    const { MemoryRouter } = await import('react-router-dom');
    const render = earningsState => renderToStaticMarkup(React.createElement(MemoryRouter, null, React.createElement(Header, { search: '', earningsState })));
    const pending = render({ loading: true, hasLoaded: false });
    assert.match(pending, /Total earnings: Loading\.\.\./);
    assert.match(pending, /af-earnings-loading/);
    assert.match(pending, /zp-app-loading-ellipsis/);
    assert.doesNotMatch(pending, /af-earnings-skeleton--trigger|₹0\.00/);
    const summary = mapEarningsApiToSummary({ total_earnings: '174.14' });
    for (const state of [{}, { refreshing: true }, { refreshing: false, error: 'Controlled refresh failure' }]) {
      const confirmed = render({ summary, hasLoaded: true, ...state });
      assert.match(confirmed, /Total earnings: ₹174\.14/);
      assert.doesNotMatch(confirmed, /af-earnings-loading/);
    }
    const failed = render({ loading: false, hasLoaded: false, error: 'Controlled failure' });
    assert.match(failed, /Total earnings: Unavailable/);
    assert.doesNotMatch(failed, /af-earnings-loading|₹0\.00/);
  } finally {
    await server.close();
    if (previousOnline) Object.defineProperty(navigator, 'onLine', previousOnline);
    else delete navigator.onLine;
  }
});

test('external-store revision snapshots catch prefetch loading and ignore unsubscribed listeners', async () => {
  let resolve;
  const store = createEarningsSessionStore({ getStorage: () => null, apiGet: () => new Promise(done => { resolve = done; }) });
  const initial = store.getVersion();
  const pending = store.loadEarnings({ token: 'fixture', email: 'fixture@example.test' });
  assert.ok(store.getVersion() > initial);
  assert.equal(store.getEarningsState({ token: 'fixture', email: 'fixture@example.test' }).loading, true);
  let notifications = 0;
  const unsubscribe = store.subscribe(() => { notifications++; });
  const loading = store.getVersion();
  resolve({ data: { total_earnings: '1.00' } });
  await pending;
  assert.ok(store.getVersion() > loading);
  assert.equal(notifications, 1);
  unsubscribe();
  store.clearSessionState();
  assert.equal(notifications, 1);
});

test('header amounts retain distinct authoritative meanings, including pending commission', () => {
  const summary = mapEarningsApiToSummary({
    total_earnings: '174.14', withdrawn_balance: '142.04', available_balance: '26.16',
    pending_commission: '5.94', pending_withdrawal: '12.34',
  });
  assert.equal(formatInrFromPaise(summary.totalPaise), '₹174.14');
  assert.equal(formatInrFromPaise(summary.redeemedPaise), '₹142.04');
  assert.equal(formatInrFromPaise(summary.approvedPaise), '₹26.16');
  assert.equal(formatInrFromPaise(summary.pendingCommissionPaise), '₹5.94');
  assert.equal(summary.pendingPaise, 1234);
  assert.equal(summary.raw.pending_withdrawal, '12.34');
});

test('only confirmed pending commission zero is formatted as zero', () => {
  for (const pending_commission of [0, '0', '0.00']) {
    const summary = mapEarningsApiToSummary({ pending_commission });
    assert.equal(formatInrFromPaise(summary.pendingCommissionPaise), '₹0.00');
  }
  for (const pending_commission of [null, undefined, '', false, -1, NaN, Infinity, 'invalid', '0.001']) {
    const summary = mapEarningsApiToSummary({ total_earnings: '100.00', pending_commission });
    assert.equal(summary.pendingCommissionPaise, null);
    assert.equal(formatInrFromPaise(summary.pendingCommissionPaise), '—');
  }
  assert.equal(mapEarningsApiToSummary({ pending_withdrawal: '0.00' }).pendingCommissionPaise, null);
});

test('large financial amounts retain Indian grouping and every paise', () => {
  const summary = mapEarningsApiToSummary({ total_earnings: '90071992547409.91', pending_commission: '100000.00' });
  assert.equal(formatInrFromPaise(summary.totalPaise), '₹9,00,71,99,25,47,409.91');
  assert.equal(formatInrFromPaise(summary.pendingCommissionPaise), '₹1,00,000.00');
});
