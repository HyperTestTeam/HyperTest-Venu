import { test } from 'node:test';
import assert from 'node:assert/strict';
import { campaigns, getProductById } from '../src/Pages/Dashboard/mocks/productCatalogMockData.js';
import {
  SALE_CALENDAR_PAGE_SIZE,
  formatCampaignDateRange,
  paginateSaleCampaigns,
  resolveCampaignDestination,
  sortSaleCampaigns,
} from '../src/Pages/Dashboard/promotions/saleCalendarModel.js';

test('ZAYLO campaign dataset uses canonical product IDs and excludes third-party stores', () => {
  assert.ok(campaigns.length >= 7);
  const banned = /amazon|flipkart|myntra|ajio|boat|extrape/i;
  for (const campaign of campaigns) {
    assert.equal(banned.test(campaign.name), false);
    assert.match(campaign.product, /^ZYL\d{6}$/);
    assert.ok(getProductById(campaign.product), `Missing canonical product ${campaign.product}`);
  }
});

test('formats readable IST campaign date ranges cleanly', () => {
  assert.equal(formatCampaignDateRange('2026-12-01', '2026-12-15'), '1–15 Dec 2026');
  assert.equal(formatCampaignDateRange('2026-12-12', '2026-12-12'), '12 Dec 2026');
  assert.equal(formatCampaignDateRange('2026-12-28', '2027-01-02'), '28 Dec 2026 – 2 Jan 2027');
  assert.equal(formatCampaignDateRange('2026-11-28', '2026-12-03'), '28 Nov – 3 Dec 2026');
});

test('sorts campaigns by Live first, nearest Upcoming second, and most recent Ended last', () => {
  const sorted = sortSaleCampaigns(campaigns, '2026-12-04');
  assert.equal(sorted[0].id, 'zaylo-electronics-mega');
  assert.equal(sorted[0].status, 'Live');

  // Upcoming sorted by nearest start date: Dec 5, Dec 12, Dec 20, Dec 28
  assert.deepEqual(
    sorted.slice(1, 5).map(item => [item.id, item.status]),
    [
      ['zaylo-weekend-deals', 'Upcoming'],
      ['zaylo-1212-mega', 'Upcoming'],
      ['zaylo-christmas-specials', 'Upcoming'],
      ['zaylo-new-year', 'Upcoming'],
    ],
  );

  // Ended sorted by most recent end date: Nov 30 before Oct 31
  assert.deepEqual(
    sorted.slice(5).map(item => [item.id, item.status]),
    [
      ['zaylo-lifestyle-specials', 'Ended'],
      ['zaylo-home-essentials', 'Ended'],
    ],
  );
});

test('paginates 4 campaigns per page, handles incomplete final page and empty list', () => {
  const sorted = sortSaleCampaigns(campaigns, '2026-12-04');
  const page1 = paginateSaleCampaigns(sorted, 0, SALE_CALENDAR_PAGE_SIZE);
  assert.equal(page1.items.length, 4);
  assert.equal(page1.pageIndex, 0);
  assert.equal(page1.totalPages, 2);
  assert.equal(page1.hasPrev, false);
  assert.equal(page1.hasNext, true);

  const page2 = paginateSaleCampaigns(sorted, 1, SALE_CALENDAR_PAGE_SIZE);
  assert.equal(page2.items.length, 3);
  assert.equal(page2.pageIndex, 1);
  assert.equal(page2.hasPrev, true);
  assert.equal(page2.hasNext, false);

  // Out-of-bounds clamping
  const clamped = paginateSaleCampaigns(sorted, 99, SALE_CALENDAR_PAGE_SIZE);
  assert.equal(clamped.pageIndex, 1);
  assert.equal(clamped.items.length, 3);

  // Empty campaign list
  const empty = paginateSaleCampaigns([], 0, SALE_CALENDAR_PAGE_SIZE);
  assert.equal(empty.items.length, 0);
  assert.equal(empty.totalPages, 1);
  assert.equal(empty.hasPrev, false);
  assert.equal(empty.hasNext, false);
});

test('resolves campaign destinations safely for Live, Upcoming, and Ended campaigns', () => {
  const sorted = sortSaleCampaigns(campaigns, '2026-12-04');
  const live = sorted.find(c => c.status === 'Live');
  const upcoming = sorted.find(c => c.status === 'Upcoming');
  const ended = sorted.find(c => c.status === 'Ended');

  assert.equal(
    resolveCampaignDestination(live, live.status, '/dashboard/store'),
    '/dashboard/store?category=Electronics',
  );
  assert.equal(
    resolveCampaignDestination(upcoming, upcoming.status, '/dashboard/store'),
    `/dashboard/store?product=${upcoming.product}`,
  );
  assert.equal(
    resolveCampaignDestination(ended, ended.status, '/dashboard/store'),
    `/dashboard/store?product=${ended.product}`,
  );
});
