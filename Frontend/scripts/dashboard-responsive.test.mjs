import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const component = await readFile(new URL('../src/Pages/Dashboard/promotions/components/PromotionCarousel.jsx', import.meta.url), 'utf8');
const styles = await readFile(new URL('../src/Pages/Dashboard/styles/affiliate-dashboard-refinements.css', import.meta.url), 'utf8');
const calendarStyles = await readFile(new URL('../src/Pages/Dashboard/promotions/components/sale-calendar.css', import.meta.url), 'utf8');

test('campaign slides use measured responsive sizing instead of fixed inline width constraints', () => {
  assert.match(component, /--af-card-width/);
  assert.doesNotMatch(component, /style=\{\{\s*width:\s*cardWidth/);
  assert.match(styles, /\.af-promotion-track \.af-campaign\s*\{[\s\S]*flex:\s*0 0 var\(--af-card-width, 100%\)/);
  assert.match(styles, /\.af-promotion-track \.af-campaign\s*\{[\s\S]*min-width:\s*0/);
});

test('sale calendar opts out of the legacy desktop table minimum on mobile', () => {
  assert.match(calendarStyles, /\.zp-cal-table\s*\{[\s\S]*min-width:\s*0/);
  assert.match(calendarStyles, /@media \(max-width: 640px\)[\s\S]*\.zp-cal-table\s*\{[\s\S]*min-width:\s*0/);
  assert.match(styles, /scroll-padding-top:\s*calc\(var\(--af-header-height\) \+ 12px\)/);
});
