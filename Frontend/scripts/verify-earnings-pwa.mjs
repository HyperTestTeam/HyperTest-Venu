import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { preview } from 'vite';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'file:///C:/Users/DELL/.agents/skills/gstack/node_modules/playwright/index.mjs');
const server = await preview({ preview: { host: '127.0.0.1', port: 5195 } });
const base = server.resolvedUrls.local[0];
const browser = await chromium.launch({ channel: 'chrome', headless: true });
try {
  const context = await browser.newContext();
  await context.route('**/*', route => route.request().url().startsWith(base) ? route.continue() : route.abort());
  const page = await context.newPage();
  await page.goto(base + 'login');
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await page.waitForFunction(() => navigator.serviceWorker.controller);
  const manifest = await page.evaluate(() => fetch('/site.webmanifest').then(r => r.json()));
  assert.equal(manifest.display, 'standalone');
  const cached = () => page.evaluate(async () => {
    const result = [];
    for (const key of await caches.keys()) for (const request of await (await caches.open(key)).keys()) result.push(request.url);
    return result;
  });
  await page.evaluate(() => Promise.allSettled([
    fetch('/api/v1/registrations/earnings/'),
    fetch('/api/v1/registrations/withdrawals/', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' }),
    fetch('/api/v1/registrations/coupons/generate/', { method: 'POST' }),
  ]));
  const urls = await cached();
  assert.equal(urls.length, 3);
  assert.ok(urls.every(url => /offline\.html|app-icon-(192|512)\.png/.test(url)));
  await context.setOffline(true);
  const apiOffline = await page.evaluate(async () => { try { await fetch('/api/v1/registrations/earnings/'); return false; } catch { return true; } });
  assert.equal(apiOffline, true, 'financial data is network only');
  await page.goto(base + 'dashboard/earnings');
  await page.getByRole('heading', { name: 'You’re offline' }).waitFor();
  await page.screenshot({ path: 'design/earnings/pwa-offline.png' });
  assert.equal((await page.locator('body').innerText()).includes('₹'), false);
  await context.setOffline(false);
  await page.getByRole('link', { name: 'Try connecting again' }).click();
  await page.waitForURL('**/login');
  await writeFile('design/earnings/pwa-results.json', JSON.stringify({ manifest: 'standalone', serviceWorker: 'registered and controlling', cachedPublicAssets: urls, financialOfflineFetch: 'rejected', offlineNavigation: 'public fallback', reconnect: 'login restored', installPrompt: 'not verified', installedStandalone: 'not verified' }, null, 2));
} finally { await browser.close(); await new Promise(resolve => server.httpServer.close(resolve)); }
