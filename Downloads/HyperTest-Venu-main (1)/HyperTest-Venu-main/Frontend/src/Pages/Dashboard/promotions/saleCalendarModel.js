import { campaignStatus } from '../mocks/productCatalogMockData.js';

export const SALE_CALENDAR_PAGE_SIZE = 4;
const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function getKolkataDateString(date = new Date()) {
  return date.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
}

function parseIsoDate(iso) {
  if (typeof iso !== 'string') return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  return { year, month, day, monthName: MONTH_NAMES[month - 1] };
}

export function formatCampaignDateRange(startIso, endIso) {
  const start = parseIsoDate(startIso);
  const end = parseIsoDate(endIso);
  if (!start || !end) {
    return startIso && endIso ? `${startIso} – ${endIso}` : startIso || endIso || 'Dates TBD';
  }

  if (startIso === endIso) {
    return `${start.day} ${start.monthName} ${start.year}`;
  }

  if (start.year === end.year && start.month === end.month) {
    return `${start.day}–${end.day} ${start.monthName} ${start.year}`;
  }

  if (start.year === end.year) {
    return `${start.day} ${start.monthName} – ${end.day} ${end.monthName} ${start.year}`;
  }

  return `${start.day} ${start.monthName} ${start.year} – ${end.day} ${end.monthName} ${end.year}`;
}

export function sortSaleCampaigns(campaignList = [], today = getKolkataDateString()) {
  if (!Array.isArray(campaignList) || !campaignList.length) return [];

  const withStatus = campaignList.map(campaign => ({
    ...campaign,
    status: campaignStatus(campaign, today),
  }));

  const rank = { Live: 0, Upcoming: 1, Ended: 2 };

  return withStatus.sort((a, b) => {
    const rankDiff = (rank[a.status] ?? 9) - (rank[b.status] ?? 9);
    if (rankDiff !== 0) return rankDiff;

    if (a.status === 'Live') {
      return a.end.localeCompare(b.end) || a.start.localeCompare(b.start);
    }
    if (a.status === 'Upcoming') {
      return a.start.localeCompare(b.start) || a.end.localeCompare(b.end);
    }
    // Ended: most recent end date first
    return b.end.localeCompare(a.end) || b.start.localeCompare(a.start);
  });
}

export function paginateSaleCampaigns(items = [], requestedPage = 0, pageSize = SALE_CALENDAR_PAGE_SIZE) {
  const totalItems = Array.isArray(items) ? items.length : 0;
  const safePageSize = Math.max(1, Number(pageSize) || SALE_CALENDAR_PAGE_SIZE);
  const totalPages = Math.max(1, Math.ceil(totalItems / safePageSize));
  const pageIndex = Math.max(0, Math.min(Number(requestedPage) || 0, totalPages - 1));
  const startIndex = pageIndex * safePageSize;

  return {
    items: totalItems ? items.slice(startIndex, startIndex + safePageSize) : [],
    pageIndex,
    totalPages,
    totalItems,
    hasPrev: totalItems > 0 && pageIndex > 0,
    hasNext: totalItems > 0 && pageIndex < totalPages - 1,
  };
}

export function resolveCampaignDestination(campaign, status, storeBasePath = '/dashboard/store') {
  if (!campaign) return storeBasePath;
  if (status === 'Live' && campaign.actionMode === 'category' && campaign.category) {
    return `${storeBasePath}?category=${encodeURIComponent(campaign.category)}`;
  }
  if (campaign.product) {
    return `${storeBasePath}?product=${encodeURIComponent(campaign.product)}`;
  }
  if (campaign.category) {
    return `${storeBasePath}?category=${encodeURIComponent(campaign.category)}`;
  }
  return storeBasePath;
}
