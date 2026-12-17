import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'vite';
test('read-only wallet requests share short-lived snapshots; manual refresh and account changes invalidate them', async () => {
  const server = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'error' });
  const previous = { localStorage: globalThis.localStorage, sessionStorage: globalThis.sessionStorage };
  const memory = () => { const map = new Map(); return { getItem: key => map.get(key) || null, setItem: (key, value) => map.set(key, value), removeItem: key => map.delete(key) }; };
  globalThis.localStorage = memory(); globalThis.sessionStorage = memory();
  try {
    const { saveAuthSession, clearAuthSessionStorage } = await server.ssrLoadModule('/src/Services/authSession.js');
    const { default: API } = await server.ssrLoadModule('/src/Services/api.js');
    const { getCouponCoins, getWithdrawals, clearEarningsReadCache } = await server.ssrLoadModule('/src/Pages/Dashboard/services/earningsService.js');
    saveAuthSession({ token: 'a', email: 'a@example.test' });
    let calls = 0;
    API.defaults.adapter = async config => { calls++; await Promise.resolve(); return { config, data: { balance: calls }, status: 200 }; };
    await Promise.all([getCouponCoins(), getCouponCoins()]); assert.equal(calls, 1);
    await getCouponCoins(); assert.equal(calls, 1);
    await getCouponCoins({ force: true }); assert.equal(calls, 2);
    saveAuthSession({ token: 'b', email: 'b@example.test' }); await getCouponCoins(); assert.equal(calls, 3);
    API.defaults.adapter = async config => { calls++; assert.equal(config.params?.sync, '0'); return { config, data: { withdrawals: [] }, status: 200 }; };
    await getWithdrawals({ sync: false }); await getWithdrawals({ sync: false }); assert.equal(calls, 4);
    clearAuthSessionStorage(); saveAuthSession({ token: 'c', email: 'c@example.test' });
    await getWithdrawals({ sync: false }); assert.equal(calls, 5);
    clearEarningsReadCache(); await getWithdrawals({ sync: false }); assert.equal(calls, 6);
  } finally { globalThis.localStorage = previous.localStorage; globalThis.sessionStorage = previous.sessionStorage; await server.close(); }
});
