import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'vite';

test('centralized scroll restoration resolves POP, PUSH, REPLACE, and hash actions accurately', async () => {
  const server = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', logLevel: 'error' });
  try {
    const { resolveScrollAction, readSavedScrollMap, writeSavedScrollMap } = await server.ssrLoadModule('/src/Components/ScrollToTop.jsx');

    // POP restores saved position for history key.
    assert.deepEqual(
      resolveScrollAction({
        navigationType: 'POP',
        outgoing: { pathname: '/dashboard/store', hash: '' },
        location: { pathname: '/dashboard', hash: '', key: 'home-1' },
        savedPosition: { x: 0, y: 1420 },
      }),
      { type: 'restore', target: { x: 0, y: 1420 } },
    );

    // PUSH to new pathname scrolls to top.
    assert.deepEqual(
      resolveScrollAction({
        navigationType: 'PUSH',
        outgoing: { pathname: '/dashboard', hash: '' },
        location: { pathname: '/dashboard/store', hash: '', key: 'store-1' },
        savedPosition: null,
      }),
      { type: 'top', target: { x: 0, y: 0 } },
    );

    // REPLACE on same pathname (filters/tabs/query) does not reset scroll.
    assert.deepEqual(
      resolveScrollAction({
        navigationType: 'REPLACE',
        outgoing: { pathname: '/dashboard/store', hash: '' },
        location: { pathname: '/dashboard/store', hash: '', key: 'store-2' },
        savedPosition: null,
      }),
      { type: 'none' },
    );

    // Hash link scrolls to anchor.
    assert.deepEqual(
      resolveScrollAction({
        navigationType: 'PUSH',
        outgoing: { pathname: '/dashboard', hash: '' },
        location: { pathname: '/about', hash: '#mission', key: 'about-1' },
        savedPosition: null,
      }),
      { type: 'hash' },
    );

    // Session storage round-trip caps entries and ignores corrupt values.
    const backing = new Map();
    const storage = {
      getItem: (k) => (backing.has(k) ? backing.get(k) : null),
      setItem: (k, v) => { backing.set(k, String(v)); },
    };
    const big = new Map();
    for (let i = 0; i < 75; i += 1) big.set(`k-${i}`, { x: 0, y: i * 10 });
    writeSavedScrollMap(storage, big);
    const restored = readSavedScrollMap(storage);
    assert.equal(restored.size, 60);
    assert.equal(restored.has('k-0'), false);
    assert.deepEqual(restored.get('k-74'), { x: 0, y: 740 });

    backing.set('zaylope:scroll_positions:v1', '{invalid-json');
    assert.equal(readSavedScrollMap(storage).size, 0);
  } finally {
    await server.close();
  }
});
