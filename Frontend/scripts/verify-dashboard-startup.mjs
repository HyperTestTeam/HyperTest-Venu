// Run after npm run build. All APIs are mocked; no real generation or network traffic.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { pathToFileURL } from 'node:url';
const { chromium } = await import(pathToFileURL(path.join(os.homedir(), '.agents/skills/gstack/node_modules/playwright/index.mjs')).href);
const root = path.resolve(import.meta.dirname, '..'), dist = path.join(root, 'dist');
const deferred = () => { let release; const promise = new Promise(done => { release = done; }); return { promise, release }; };
const profile = deferred(), layout = deferred(), pageChunk = deferred(), earningsChunk = deferred();
let layoutRequested = false, pageRequested = false, earningsRequested = false, profileReads = 0, mutations = 0;
const browser = await chromium.launch({ channel: 'chrome', headless: true });
try {
 const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
 page.setDefaultTimeout(10000);const errors = [];page.on('pageerror', error => errors.push(error.message));
 await page.addInitScript(() => {
  sessionStorage.setItem('zaylopeToken', 'controlled-startup-fixture');sessionStorage.setItem('zaylopeEmail', 'startup@example.test');
  window.startupCheck = { mounts: 0, genericOutsideShell: false };
  const seen = new WeakSet();new MutationObserver(() => {
   const loader = document.querySelector('.zp-brand-loader--viewport');
   if (loader && !seen.has(loader)) { seen.add(loader);window.startupCheck.mounts++;window.startupLoader ??= loader; }
   if ([...document.querySelectorAll('.zp-loading-feedback')].some(e => !e.closest('.af-main'))) window.startupCheck.genericOutsideShell = true;
  }).observe(document, { subtree: true, childList: true });
 });
 await page.route('**/*', async route => {
  const request = route.request(), url = new URL(request.url());
  if (url.pathname.includes('/api/v1/')) {
   if (request.method() !== 'GET') { mutations++;return route.fulfill({ status: 400, json: { success: false } }); }
   let data = {};
   if (url.pathname.includes('/auth/session/') || url.pathname.includes('/auth/refresh/')) return route.fulfill({ status: 404, json: {} });
   if (url.pathname.includes('/my-account/')) { profileReads++;await profile.promise;data = { id: 42, email: 'startup@example.test', full_name: 'Startup Fixture', email_verified: true, mobile_number: '9876543210', membership_id: 'ZP-MEM-42', membership_status: 'ACTIVE' }; }
   else if (url.pathname.includes('/earnings/')) data = { total_earnings: '174.14', available_balance: '26.16', pending_withdrawal: '0.00', withdrawn_balance: '142.04' };
   else if (url.pathname.includes('/coupon-coins/')) data = { success: true, balance: 2000, transactions: [] };
   else if (url.pathname.includes('/coupons/')) data = { success: true, coupons: [] };
   else if (url.pathname.includes('/withdrawals/')) data = { success: true, withdrawals: [] };
   else if (url.pathname.includes('/notifications')) data = { count: 0, unread_count: 0, results: [], notifications: [] };
   return route.fulfill({ json: data });
  }
  if (url.hostname !== 'startup.test') return route.abort();
  if (/\/AffiliateDashboardLayout-[^/]+\.js$/.test(url.pathname)) { layoutRequested = true;await layout.promise; }
  if (/\/AffiliateDashboardPage-[^/]+\.js$/.test(url.pathname)) { pageRequested = true;await pageChunk.promise; }
  if (/\/MyEarnings-[^/]+\.js$/.test(url.pathname)) { earningsRequested = true;await earningsChunk.promise; }
  const file = url.pathname.startsWith('/assets/') || /\.[a-z0-9]+$/i.test(url.pathname) ? path.join(dist, url.pathname) : path.join(dist, 'index.html');
  try { await route.fulfill({ body: await fs.readFile(file), contentType: { '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2' }[path.extname(file)] || 'text/html' }); }
  catch { await route.fulfill({ status: 404, body: '' }); }
 });
 await page.goto('https://startup.test/dashboard', { waitUntil: 'domcontentloaded' });await page.locator('.zp-brand-loader--viewport').waitFor();
 assert.equal(await page.locator('.af-header').count(), 0);profile.release();
 await page.waitForFunction(() => document.querySelector('.zp-brand-loader--viewport') === window.startupLoader);
 // Wait for the authenticated lazy shell request without advancing any application timer.
 await page.waitForFunction(() => performance.getEntriesByType('resource').some(e => e.name.includes('/api/v1/')));
 const waitFor = async condition => { for (let i = 0; i < 100 && !condition(); i++) await page.evaluate(() => new Promise(done => requestAnimationFrame(done)));assert.ok(condition()); };
 await waitFor(() => layoutRequested);assert.equal(await page.evaluate(() => document.querySelector('.zp-brand-loader--viewport') === window.startupLoader), true);
 layout.release();await page.locator('.af-header').waitFor();await page.locator('.zp-brand-loader--viewport').waitFor({ state: 'detached' });
 await waitFor(() => pageRequested);assert.equal(await page.locator('.af-main .zp-brand-loader--content').count(), 1);
 pageChunk.release();await page.locator('.af-main .zp-brand-loader--content').waitFor({ state: 'detached' });
 await page.evaluate(() => { window.originalHeader = document.querySelector('.af-header');window.originalSidebar = document.querySelector('.af-sidebar');history.pushState({}, '', '/dashboard/earnings');dispatchEvent(new PopStateEvent('popstate')); });
 await waitFor(() => earningsRequested);assert.equal(await page.locator('.zp-brand-loader--viewport').count(), 0);
 assert.equal(await page.evaluate(() => document.querySelector('.af-header') === window.originalHeader && document.querySelector('.af-sidebar') === window.originalSidebar), true);
 await page.locator('.af-main .zp-section-skeleton').waitFor();earningsChunk.release();await page.getByRole('heading', { name: 'Coupon Coins', exact: true }).waitFor();
 const observed = await page.evaluate(() => window.startupCheck);assert.equal(observed.mounts, 1);assert.equal(observed.genericOutsideShell, false);assert.equal(profileReads, 1);assert.equal(mutations, 0);assert.deepEqual(errors, []);
 console.log(JSON.stringify({ ...observed, profileReads, mutations, retainedNavigationShell: true, errors }));
} finally { profile.release();layout.release();pageChunk.release();earningsChunk.release();await browser.close(); }
