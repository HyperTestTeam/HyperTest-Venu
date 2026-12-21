import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { createServer } from 'vite';
import { navigation, navigationGroups, readSidebarPreference, writeSidebarPreference, SIDEBAR_PREFERENCE_KEY } from '../src/Pages/Dashboard/routes/affiliateNavigation.js';
let server, Sidebar;
before(async () => {
  server = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', logLevel: 'error' });
  Sidebar = (await server.ssrLoadModule('/src/Pages/Dashboard/navigation/AffiliateSidebar.jsx')).default;
});
after(async () => { await server?.close(); });
const render = (route, props = {}) => renderToString(React.createElement(MemoryRouter, { initialEntries: [route] }, React.createElement(Sidebar, { name: 'A very long account display name', ...props })));
test('groups contain every existing destination exactly once in the requested order', () => {
  assert.deepEqual(
    navigationGroups.map(group => [group.label, group.items.map(([, label]) => label)]),
    [
      ['Workspace', ['Home', 'Zaylo Store']],
      ['Account', ['My Account']],
      ['Affiliate', ['My Earnings', 'My Activity']],
      ['Discover', ['Flash Deals', 'Most Shared Deals', 'Today’s Top Deals']],
      ['Support', ['Learning Centre', 'Contact Us']],
    ]
  );
  const paths = navigationGroups.flatMap(group => group.items.map(([path]) => path));
  assert.equal(new Set(paths).size, navigation.length);
  assert.deepEqual([...paths].sort(), navigation.map(([path]) => path).sort());
});
test('nested and query routes select one destination without activating Home', () => {
  for (const route of ['/dashboard/store', '/dashboard/store/products?sort=price', '/dashboard/earnings?period=month', '/dashboard/activity', '/dashboard/account', '/dashboard/flash-deals', '/dashboard/most-shared', '/dashboard/top-deals', '/dashboard/learning', '/dashboard/support', '/dashboard']) {
    const html = render(route);
    assert.equal((html.match(/aria-current="page"/g) || []).length, 1, route);
    if (route !== '/dashboard') assert.ok(!/aria-current="page"[^>]*href="\/dashboard"/.test(html));
  }
});
test('compact sidebar retains all accessible names and real display name without collapse toggle', () => {
  const html = render('/dashboard/activity', { compact: true });
  assert.ok(!html.includes('Collapse sidebar') && !html.includes('Expand sidebar') && !html.includes('af-sidebar-toggle'));
  assert.ok(html.includes('title="A very long account display name"'));
  assert.ok(html.includes('Welcome back'));
  assert.ok(html.includes('af-sidebar-account'));
  assert.ok(!html.includes('A world of possibilities'));
  for (const [, label] of navigation) assert.ok(html.includes(`aria-label="${label}"`));
  const drawer = render('/dashboard/activity', { isDrawer: true, titleId: 'drawer-title' });
  assert.ok(drawer.includes('id="drawer-title"'));
  assert.ok(!drawer.includes('Collapse sidebar'));
});
test('collapse preference is non-sensitive and blocked storage degrades safely', () => {
  const values = new Map();
  const storage = { getItem: key => values.get(key), setItem: (key, value) => values.set(key, value) };
  assert.equal(readSidebarPreference(storage), false);
  writeSidebarPreference(storage, true);
  assert.equal(readSidebarPreference(storage), true);
  assert.deepEqual([...values], [[SIDEBAR_PREFERENCE_KEY, 'true']]);
  writeSidebarPreference(storage, false);
  assert.equal(readSidebarPreference(storage), false);
  const blocked = { getItem() { throw Error('blocked'); }, setItem() { throw Error('blocked'); } };
  assert.equal(readSidebarPreference(blocked), false);
  assert.doesNotThrow(() => writeSidebarPreference(blocked, true));
});
