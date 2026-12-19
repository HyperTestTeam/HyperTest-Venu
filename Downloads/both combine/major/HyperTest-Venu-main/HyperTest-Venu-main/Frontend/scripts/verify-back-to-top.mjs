import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const { chromium } = await import('file:///C:/Users/DELL/.agents/skills/gstack/node_modules/playwright/index.mjs');
const output = new URL('../design/back-to-top-qa/', import.meta.url);
const outputPath = fileURLToPath(output);
await mkdir(output, { recursive: true });
const widths = [320, 360, 375, 390, 414, 430, 768, 1024, 1280, 1440, 1920];
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const page = await browser.newPage({ viewport: { width: 320, height: 464 } });
const consoleErrors = [];
const pageErrors = [];
page.on('console', message => { if (message.type() === 'error') consoleErrors.push(message.text()); });
page.on('pageerror', error => pageErrors.push(error.message));
await page.route('**/api/products/**', route => route.fulfill({ json: [] }));

for (const width of widths) {
  await page.setViewportSize({ width, height: width === 320 ? 464 : 900 });
  await page.goto('http://127.0.0.1:5175/dashboard-preview', { waitUntil: 'domcontentloaded' });
  await page.locator('.back-to-top').waitFor({ state: 'attached' });
  const owner = width <= 600 ? '.af-dashboard-scroll' : 'window';
  assert.equal(await page.locator('.back-to-top').getAttribute('data-visible'), 'false', `button starts hidden at ${width}px`);
  await page.evaluate(ownerSelector => {
    const ownerNode = ownerSelector === 'window' ? window : document.querySelector(ownerSelector);
    ownerNode.scrollTo({ top: 600, behavior: 'instant' });
    ownerNode.dispatchEvent(new Event('scroll'));
  }, owner);
  await page.locator('.back-to-top[data-visible="true"]').waitFor();
  const geometry = await page.locator('.back-to-top').evaluate(node => {
    const box = node.getBoundingClientRect();
    const legal = document.querySelector('.footer-bottom')?.getBoundingClientRect();
    return {
      width: box.width,
      height: box.height,
      left: box.left,
      top: box.top,
      rightEdge: box.right,
      bottomEdge: box.bottom,
      right: innerWidth - box.right,
      bottom: innerHeight - box.bottom,
      legal: legal && { left: legal.left, top: legal.top, right: legal.right, bottom: legal.bottom },
      label: node.getAttribute('aria-label'),
      title: node.getAttribute('title'),
    };
  });
  assert.equal(geometry.width, 48, `button width at ${width}px`);
  assert.equal(geometry.height, 48, `button height at ${width}px`);
  assert.equal(geometry.label, 'Back to top');
  assert.equal(geometry.title, 'Back to top');
  assert.ok(geometry.right >= (width <= 600 ? 15 : 23), `right inset at ${width}px`);
  if (geometry.legal) {
    const intersects = geometry.left < geometry.legal.right && geometry.rightEdge > geometry.legal.left && geometry.top < geometry.legal.bottom && geometry.bottomEdge > geometry.legal.top;
    assert.equal(intersects, false, `button does not overlap footer legal content at ${width}px`);
  }
  await page.locator('.back-to-top').click();
  await page.waitForFunction(ownerSelector => {
    const ownerNode = ownerSelector === 'window' ? window : document.querySelector(ownerSelector);
    return (ownerNode === window ? window.scrollY : ownerNode.scrollTop) <= 1;
  }, owner);
  await page.screenshot({ path: `${outputPath}after-${width}.png`, fullPage: false });
}

// Keyboard activation must use the same owner and not require pointer input.
await page.setViewportSize({ width: 320, height: 464 });
await page.goto('http://127.0.0.1:5175/dashboard-preview', { waitUntil: 'domcontentloaded' });
await page.locator('.back-to-top').waitFor({ state: 'attached' });
await page.locator('.af-dashboard-scroll').evaluate(node => { node.scrollTop = 600; node.dispatchEvent(new Event('scroll')); });
await page.locator('.back-to-top[data-visible="true"]').focus();
await page.keyboard.press('Enter');
await page.waitForFunction(() => document.querySelector('.af-dashboard-scroll').scrollTop <= 1);
assert.ok(await page.locator('.af-dashboard-scroll').evaluate(node => node.scrollTop <= 1), 'keyboard activation reaches the mobile scroll origin');

const reducedContext = await browser.newContext({ viewport: { width: 320, height: 464 }, reducedMotion: 'reduce' });
const reducedPage = await reducedContext.newPage();
await reducedPage.route('**/api/products/**', route => route.fulfill({ json: [] }));
await reducedPage.goto('http://127.0.0.1:5175/dashboard-preview', { waitUntil: 'domcontentloaded' });
await reducedPage.locator('.back-to-top').waitFor({ state: 'attached' });
await reducedPage.locator('.af-dashboard-scroll').evaluate(node => { node.scrollTop = 600; node.dispatchEvent(new Event('scroll')); });
await reducedPage.locator('.back-to-top[data-visible="true"]').click();
assert.ok(await reducedPage.locator('.af-dashboard-scroll').evaluate(node => node.scrollTop <= 1), 'reduced motion uses an immediate scroll');
await reducedContext.close();
assert.deepEqual(pageErrors, [], 'no browser page errors');
assert.deepEqual(consoleErrors, [], 'no browser console errors');
await browser.close();
console.log(JSON.stringify({ widths, pageErrors, consoleErrors }, null, 2));
