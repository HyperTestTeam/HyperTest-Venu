import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'vite';

test('main request deduplication shares work within an auth generation and isolates account switches', async () => {
  const server = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', logLevel: 'error' });
  try {
    const { createInFlightRequest } = await server.ssrLoadModule('/src/Pages/Dashboard/DashboardCompat.jsx');
    const { invalidateRequests } = await server.ssrLoadModule('/src/auth/contract.js');
    const request = createInFlightRequest();
    let resolveOld, resolveNew, calls = 0;
    const old = request('account', () => { calls++; return new Promise(resolve => { resolveOld = resolve; }); });
    assert.equal(request('account', () => { throw new Error('must deduplicate'); }), old);
    await Promise.resolve();
    invalidateRequests();
    const next = request('account', () => { calls++; return new Promise(resolve => { resolveNew = resolve; }); });
    assert.notEqual(next, old);
    assert.equal(request('account', () => { throw new Error('must deduplicate'); }), next);
    await Promise.resolve();
    assert.equal(calls, 2);
    resolveOld('old-account'); resolveNew('new-account');
    assert.equal(await old, 'old-account'); assert.equal(await next, 'new-account');
    await assert.rejects(request('account', () => { throw new Error('temporary failure'); }), /temporary failure/);
    assert.equal(await request('account', () => 'recovered'), 'recovered');
  } finally { await server.close(); }
});
