import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const { chromium } = await import('file:///C:/Users/DELL/.agents/skills/gstack/node_modules/playwright/index.mjs');
const baseUrl = process.env.DASHBOARD_QA_URL || 'http://127.0.0.1:5175/dashboard-preview';
const output = new URL('../design/dashboard-mobile-qa/', import.meta.url);
const outputPath = fileURLToPath(output);
await mkdir(output, { recursive: true });

const browser = await chromium.launch({ channel: 'chrome', headless: true });
const page = await browser.newPage({ viewport: { width: 320, height: 464 } });
const pageErrors = [];
page.on('pageerror', error => pageErrors.push(error.message));
await page.goto(baseUrl, { waitUntil: 'domcontentloaded' });
await page.locator('.af-promotion-viewport').waitFor();
await page.evaluate(() => document.fonts.ready);
await page.locator('.af-promotion-carousel').focus();

const widths = [320, 360, 375, 390, 414, 430, 480, 768, 1024, 1280, 1440];
const results = [];
for (const width of widths) {
  await page.setViewportSize({ width, height: width === 320 ? 464 : 900 });
  await page.locator('.af-promotion-carousel').focus();
  await page.waitForFunction(() => {
    const viewport = document.querySelector('.af-promotion-viewport');
    const card = document.querySelector('.af-campaign[aria-hidden="false"]');
    if (!viewport || !card) return false;
    return Math.abs(card.getBoundingClientRect().width - viewport.getBoundingClientRect().width) < 1 || innerWidth > 480;
  });
  await page.waitForTimeout(150);
  const result = await page.evaluate(() => {
    const viewport = document.querySelector('.af-promotion-viewport');
    const track = document.querySelector('.af-promotion-track');
    const card = document.querySelector('.af-campaign:not([aria-hidden="true"])') || document.querySelector('.af-campaign');
    const image = card?.querySelector('img');
    const bottom = document.querySelector('.af-bottom');
    const main = document.querySelector('.af-main');
    const calendar = document.querySelector('.zp-sale-calendar');
    const tableWrap = calendar?.querySelector('.zp-cal-table-wrap');
    const row = calendar?.querySelector('.zp-cal-row');
    const campaignCell = calendar?.querySelector('.zp-cal-campaign-cell');
    const campaignText = calendar?.querySelector('.zp-cal-text');
    const periodCell = calendar?.querySelector('.zp-cal-period-cell');
    const viewportBox = viewport?.getBoundingClientRect();
    const cardBox = card?.getBoundingClientRect();
    const imageBox = image?.getBoundingClientRect();
    const bottomBox = bottom?.getBoundingClientRect();
    const mainBox = main?.getBoundingClientRect();
    const calendarBox = calendar?.getBoundingClientRect();
    const tableBox = tableWrap?.getBoundingClientRect();
    const rowBox = row?.getBoundingClientRect();
    const campaignCellBox = campaignCell?.getBoundingClientRect();
    const campaignTextBox = campaignText?.getBoundingClientRect();
    const periodBox = periodCell?.getBoundingClientRect();
    const calendarOverflow = calendar && tableWrap && [...calendar.querySelectorAll('.zp-cal-campaign-cell, .zp-cal-period-cell, .zp-cal-text, .zp-cal-period-meta, .zp-cal-view-link')]
      .some(node => { const box = node.getBoundingClientRect(); return box.left < tableBox.left - 1 || box.right > tableBox.right + 1; });
    return {
      width: innerWidth,
      overflow: document.documentElement.scrollWidth > innerWidth || document.body.scrollWidth > innerWidth,
      viewport: viewportBox && { x: viewportBox.x, width: viewportBox.width, right: viewportBox.right },
      card: cardBox && { x: cardBox.x, width: cardBox.width, right: cardBox.right },
      image: imageBox && { width: imageBox.width, height: imageBox.height },
      cardStyle: card?.getAttribute('style') || '',
      computed: card && { flex: getComputedStyle(card).flex, minWidth: getComputedStyle(card).minWidth, maxWidth: getComputedStyle(card).maxWidth },
      trackTransform: track && getComputedStyle(track).transform,
      bottom: bottomBox && { top: bottomBox.top, bottom: bottomBox.bottom, height: bottomBox.height },
      mainBottom: mainBox?.bottom,
      calendar: calendarBox && {
        width: calendarBox.width,
        tableWidth: tableBox.width,
        rowWidth: rowBox.width,
        campaignCellWidth: campaignCellBox.width,
        campaignTextWidth: campaignTextBox.width,
        periodWidth: periodBox.width,
        overflow: calendarOverflow,
      },
    };
  });
  assert.equal(result.overflow, false, `horizontal overflow at ${width}px`);
  assert.ok(result.viewport && result.card, `carousel present at ${width}px`);
  if (width <= 480) assert.ok(Math.abs(result.card.width - result.viewport.width) < 1, `card fills viewport at ${width}px`);
  else assert.ok(result.card.width < result.viewport.width, `multi-card slide width fits viewport at ${width}px`);
  assert.ok(result.card.x >= result.viewport.x - 1 && result.card.right <= result.viewport.right + 1, `card stays inside viewport at ${width}px`);
  assert.ok(result.image.width > 0 && result.image.height > 0, `campaign image rendered at ${width}px`);
  assert.doesNotMatch(result.cardStyle, /(?:^|;\s*)(?:width|min-width|max-width)\s*:/, `no fixed slide width styles at ${width}px`);
  assert.equal(result.computed.minWidth, '0px');
  assert.equal(result.computed.maxWidth, 'none');
  if (result.calendar) {
    assert.equal(result.calendar.overflow, false, `sale calendar content clipped at ${width}px`);
    assert.ok(result.calendar.tableWidth <= result.calendar.width + 1, `sale calendar table fits at ${width}px`);
    assert.ok(result.calendar.rowWidth <= result.calendar.tableWidth + 1, `sale calendar row fits at ${width}px`);
    assert.ok(result.calendar.campaignTextWidth > 0, `sale calendar campaign text remains measurable at ${width}px`);
  }
  results.push(result);
  await page.screenshot({ path: `${outputPath}after-${width}.png`, fullPage: false });
}

// Navigation must continue to move the measured track without changing page width.
await page.setViewportSize({ width: 320, height: 464 });
const before = await page.locator('.af-promotion-carousel').getAttribute('data-index');
await page.getByRole('button', { name: 'Next Promotions' }).click();
await page.waitForTimeout(650);
const after = await page.locator('.af-promotion-carousel').getAttribute('data-index');
assert.notEqual(after, before, 'next control advances the carousel');
assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
assert.deepEqual(pageErrors, [], 'no browser page errors');
await browser.close();
console.log(JSON.stringify({ widths: results, pageErrors }, null, 2));
