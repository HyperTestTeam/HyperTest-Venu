import { resolveCatalogProduct } from '../services/productCatalogService.js';

export const ACTIVITY_PERIODS = Object.freeze([
  { value: 'all', label: 'All time' },
  { value: 'today', label: 'Today' },
  { value: '7d', label: 'Last 7 days' },
  { value: '30d', label: 'Last 30 days' },
  { value: 'month', label: 'This month' },
  { value: 'custom', label: 'Custom date range' },
]);

export const ACTIVITY_SORT_OPTIONS = Object.freeze([
  { value: 'newest', label: 'Newest first' },
  { value: 'oldest', label: 'Oldest first' },
  { value: 'name_asc', label: 'Product name A–Z' },
  { value: 'name_desc', label: 'Product name Z–A' },
]);

export const ACTIVITY_PAGE_SIZES = Object.freeze([5, 10, 25, 50]);

const DATE_ONLY_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const FORMULA_PREFIX_PATTERN = /^\s*[=+\-@\t\r]/;

export function parseLocalDateInput(value) {
  if (typeof value !== 'string') return null;
  const match = DATE_ONLY_PATTERN.exec(value.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const parsed = new Date(year, month - 1, day, 0, 0, 0, 0);
  if (
    parsed.getFullYear() !== year
    || parsed.getMonth() !== month - 1
    || parsed.getDate() !== day
  ) {
    return null;
  }
  return parsed;
}

export function isValidCustomDateRange(from, to) {
  if (from && !parseLocalDateInput(from)) return false;
  if (to && !parseLocalDateInput(to)) return false;
  if (from && to && from.trim() > to.trim()) return false;
  return true;
}

export function getLocalPeriodBounds(period, customRange = {}, nowDate = new Date()) {
  if (!period || period === 'all') {
    return { startMs: null, endExclusiveMs: null, invalid: false };
  }

  const todayStart = new Date(nowDate.getFullYear(), nowDate.getMonth(), nowDate.getDate(), 0, 0, 0, 0);
  const tomorrowStart = new Date(nowDate.getFullYear(), nowDate.getMonth(), nowDate.getDate() + 1, 0, 0, 0, 0);

  if (period === 'today') {
    return { startMs: todayStart.getTime(), endExclusiveMs: tomorrowStart.getTime(), invalid: false };
  }

  if (period === '7d') {
    const start = new Date(todayStart.getFullYear(), todayStart.getMonth(), todayStart.getDate() - 6, 0, 0, 0, 0);
    return { startMs: start.getTime(), endExclusiveMs: tomorrowStart.getTime(), invalid: false };
  }

  if (period === '30d') {
    const start = new Date(todayStart.getFullYear(), todayStart.getMonth(), todayStart.getDate() - 29, 0, 0, 0, 0);
    return { startMs: start.getTime(), endExclusiveMs: tomorrowStart.getTime(), invalid: false };
  }

  if (period === 'month') {
    const monthStart = new Date(todayStart.getFullYear(), todayStart.getMonth(), 1, 0, 0, 0, 0);
    return { startMs: monthStart.getTime(), endExclusiveMs: tomorrowStart.getTime(), invalid: false };
  }

  if (period === 'custom') {
    const { from = '', to = '' } = customRange || {};
    if (!isValidCustomDateRange(from, to)) {
      return { startMs: null, endExclusiveMs: null, invalid: true };
    }
    const start = from ? parseLocalDateInput(from) : null;
    const endStart = to ? parseLocalDateInput(to) : null;
    const endExclusive = endStart
      ? new Date(endStart.getFullYear(), endStart.getMonth(), endStart.getDate() + 1, 0, 0, 0, 0)
      : null;
    return {
      startMs: start ? start.getTime() : null,
      endExclusiveMs: endExclusive ? endExclusive.getTime() : null,
      invalid: false,
    };
  }

  return { startMs: null, endExclusiveMs: null, invalid: false };
}

export function parseLinkTimestamp(rawTimestamp) {
  if (typeof rawTimestamp !== 'string' || !rawTimestamp.trim()) return null;
  const trimmed = rawTimestamp.trim();
  const dateOnly = parseLocalDateInput(trimmed);
  if (dateOnly) return dateOnly.getTime();
  const parsed = Date.parse(trimmed);
  return Number.isFinite(parsed) ? parsed : null;
}

export function formatActivityDate(rawTimestamp) {
  const ts = parseLinkTimestamp(rawTimestamp);
  if (ts === null) return '—';
  return new Date(ts).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function formatActivityDateTime(rawTimestamp) {
  const ts = parseLinkTimestamp(rawTimestamp);
  if (ts === null) return '—';
  return new Date(ts).toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function buildCatalogLookupIndex(catalog = []) {
  const map = new Map();
  if (!Array.isArray(catalog)) return map;
  for (const product of catalog) {
    if (!product || typeof product !== 'object') continue;
    for (const candidate of [product.id, product.apiId, product.productId, product.slug]) {
      if (candidate != null && String(candidate).trim() !== '') {
        const key = String(candidate).trim();
        if (!map.has(key)) map.set(key, product);
      }
    }
  }
  return map;
}

export function enrichSavedLinks(links = [], catalog = []) {
  if (!Array.isArray(links)) return [];
  const index = buildCatalogLookupIndex(catalog);
  return links.map((link, orderIndex) => {
    const productKey = link?.product_id != null ? String(link.product_id).trim() : '';
    const product = (productKey && index.get(productKey)) || resolveCatalogProduct(productKey, catalog);
    const productName = product?.name ? String(product.name).trim() : '';
    const categoryParts = [product?.category, product?.subCategory]
      .map(value => (typeof value === 'string' ? value.trim() : ''))
      .filter(Boolean);
    const categoryLabel = categoryParts
      .filter((value, idx, list) => list.findIndex(item => item.toLowerCase() === value.toLowerCase()) === idx)
      .join(' · ');

    return {
      ...link,
      orderIndex,
      createdMs: parseLinkTimestamp(link?.created_at),
      catalogProduct: product || null,
      hasCatalogMatch: Boolean(product && productName),
      productName: productName || null,
      productCategory: categoryLabel || '',
      productLabel: productName || 'Product details unavailable',
    };
  });
}

export function filterLinksByDateRange(links = [], period = 'all', customRange = {}, nowDate = new Date()) {
  if (!Array.isArray(links)) return [];
  const bounds = getLocalPeriodBounds(period, customRange, nowDate);
  if (bounds.invalid) return [];
  if (bounds.startMs === null && bounds.endExclusiveMs === null) {
    return links;
  }

  return links.filter(link => {
    const ts = link.createdMs ?? parseLinkTimestamp(link.created_at);
    if (ts === null) return false;
    if (bounds.startMs !== null && ts < bounds.startMs) return false;
    if (bounds.endExclusiveMs !== null && ts >= bounds.endExclusiveMs) return false;
    return true;
  });
}

export function filterLinksByQuery(links = [], query = '') {
  if (!Array.isArray(links)) return [];
  const normalized = String(query || '').trim().toLowerCase();
  if (!normalized) return links;

  return links.filter(link => {
    const fields = [
      link.productName,
      link.productLabel,
      link.productCategory,
      link.product_id,
      link.variant_id,
      link.unique_id,
      link.affiliate_url,
    ];
    return fields.some(value => typeof value === 'string' && value.toLowerCase().includes(normalized));
  });
}

export function sortSavedLinks(links = [], sortBy = 'newest') {
  if (!Array.isArray(links)) return [];
  const list = [...links];

  const byNewest = (a, b) => {
    const ta = a.createdMs ?? parseLinkTimestamp(a.created_at);
    const tb = b.createdMs ?? parseLinkTimestamp(b.created_at);
    if (ta !== null && tb !== null && tb !== ta) return tb - ta;
    if (ta === null && tb !== null) return 1;
    if (ta !== null && tb === null) return -1;
    const idA = Number(a.id);
    const idB = Number(b.id);
    if (Number.isFinite(idA) && Number.isFinite(idB) && idB !== idA) return idB - idA;
    return (a.orderIndex ?? 0) - (b.orderIndex ?? 0);
  };

  if (sortBy === 'oldest') {
    return list.sort((a, b) => {
      const ta = a.createdMs ?? parseLinkTimestamp(a.created_at);
      const tb = b.createdMs ?? parseLinkTimestamp(b.created_at);
      if (ta !== null && tb !== null && ta !== tb) return ta - tb;
      if (ta === null && tb !== null) return 1;
      if (ta !== null && tb === null) return -1;
      const idA = Number(a.id);
      const idB = Number(b.id);
      if (Number.isFinite(idA) && Number.isFinite(idB) && idA !== idB) return idA - idB;
      return (a.orderIndex ?? 0) - (b.orderIndex ?? 0);
    });
  }

  if (sortBy === 'name_asc' || sortBy === 'name_desc') {
    const factor = sortBy === 'name_asc' ? 1 : -1;
    return list.sort((a, b) => {
      if (a.hasCatalogMatch !== b.hasCatalogMatch) {
        return a.hasCatalogMatch ? -1 : 1;
      }
      const nameA = (a.productName || a.productLabel || '').toLowerCase();
      const nameB = (b.productName || b.productLabel || '').toLowerCase();
      const cmp = nameA.localeCompare(nameB, 'en-IN', { sensitivity: 'base' });
      if (cmp !== 0) return cmp * factor;
      return byNewest(a, b);
    });
  }

  return list.sort(byNewest);
}

export function getSafeExternalUrl(rawUrl) {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) return null;
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    if (parsed.username || parsed.password) return null;
    return parsed.href;
  } catch {
    return null;
  }
}

export function formatCompactUrlPreview(rawUrl) {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) return '—';
  try {
    const parsed = new URL(rawUrl.trim());
    return `${parsed.host}${parsed.pathname}${parsed.search}`;
  } catch {
    return rawUrl.trim();
  }
}

export function escapeCsvCell(value, { neutralizeFormula = true } = {}) {
  const raw = value === null || value === undefined ? '' : String(value);
  const safe = neutralizeFormula && FORMULA_PREFIX_PATTERN.test(raw) ? `'${raw}` : raw;
  if (/[",\r\n]/.test(safe)) {
    return `"${safe.replaceAll('"', '""')}"`;
  }
  return safe;
}

export function buildActivityCsv(links = []) {
  const headers = ['Serial number', 'Date added', 'Product name', 'Product ID', 'Category', 'Affiliate URL'];
  const headerLine = headers.map(cell => escapeCsvCell(cell, { neutralizeFormula: false })).join(',');
  const lines = (Array.isArray(links) ? links : []).map((link, index) => {
    const dateValue = formatActivityDate(link.created_at);
    const productName = link.productName || 'Product details unavailable';
    const productId = link.product_id || '';
    const category = link.productCategory || '';
    const url = link.affiliate_url || '';
    return [
      escapeCsvCell(index + 1),
      escapeCsvCell(dateValue),
      escapeCsvCell(productName),
      escapeCsvCell(productId),
      escapeCsvCell(category),
      escapeCsvCell(url),
    ].join(',');
  });
  return [headerLine, ...lines].join('\r\n');
}

function localDayStart(date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function addDays(date, count) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + count);
}

function startOfMonth(date) {
  return new Date(date.getFullYear(), date.getMonth(), 1);
}

function startOfWeek(date) {
  const day = localDayStart(date);
  return addDays(day, -((day.getDay() + 6) % 7));
}

function formatTrendLabel(date, granularity) {
  if (granularity === 'hour') return date.toLocaleTimeString('en-IN', { hour: 'numeric' });
  if (granularity === 'year') return String(date.getFullYear());
  if (granularity === 'month') return date.toLocaleDateString('en-IN', { month: 'short', year: '2-digit' });
  return date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

export function buildLinksCreatedTrend(links = [], period = 'all', customRange = {}, nowDate = new Date()) {
  const dated = (Array.isArray(links) ? links : [])
    .map(link => ({ link, timestamp: link.createdMs ?? parseLinkTimestamp(link.created_at) }))
    .filter(item => item.timestamp !== null);
  const invalidDateCount = (Array.isArray(links) ? links.length : 0) - dated.length;
  const today = localDayStart(nowDate);
  let granularity = 'day';
  let start;
  let end;

  if (period === 'today') {
    granularity = 'hour';
    start = new Date(today.getFullYear(), today.getMonth(), today.getDate());
    end = nowDate;
  } else if (period === '7d') {
    start = addDays(today, -6);
    end = today;
  } else if (period === '30d') {
    start = addDays(today, -29);
    end = today;
  } else if (period === 'month') {
    start = startOfMonth(today);
    end = today;
  } else if (period === 'custom') {
    const suppliedStart = customRange.from ? parseLocalDateInput(customRange.from) : null;
    const suppliedEnd = customRange.to ? parseLocalDateInput(customRange.to) : null;
    const firstDatedTimestamp = dated.reduce((earliest, item) => Math.min(earliest, item.timestamp), Infinity);
    start = suppliedStart || (Number.isFinite(firstDatedTimestamp) ? localDayStart(new Date(firstDatedTimestamp)) : today);
    end = suppliedEnd || today;
    const days = Math.max(1, Math.floor((localDayStart(end) - localDayStart(start)) / 86_400_000) + 1);
    if (days > 183) granularity = 'month';
    else if (days > 45) granularity = 'week';
  } else {
    const timestamps = dated.map(item => item.timestamp);
    start = timestamps.length ? localDayStart(new Date(Math.min(...timestamps))) : today;
    end = timestamps.length ? localDayStart(new Date(Math.max(...timestamps))) : today;
    const days = (end - start) / 86_400_000 + 1;
    granularity = days <= 31 ? 'day' : days <= 90 ? 'week' : 'month';
  }

  // Keep all timestamps represented, including multi-decade histories.
  const monthCount = (end.getFullYear() - start.getFullYear()) * 12 + end.getMonth() - start.getMonth() + 1;
  const yearStep = Math.max(1, Math.ceil((end.getFullYear() - start.getFullYear() + 1) / 24));
  if (granularity === 'month' && monthCount > 24) granularity = 'year';
  if (granularity === 'year') {
    start = new Date(start.getFullYear(), 0, 1);
    end = new Date(end.getFullYear(), 0, 1);
  } else if (granularity === 'hour') {
    start = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  } else if (granularity === 'week') {
    start = startOfWeek(start);
    end = startOfWeek(end);
  } else if (granularity === 'month') {
    start = startOfMonth(start);
    end = startOfMonth(end);
  } else {
    start = localDayStart(start);
    end = localDayStart(end);
  }

  const buckets = [];
  for (let cursor = new Date(start); cursor <= end && buckets.length < 240;) {
    const next = granularity === 'hour'
      ? new Date(cursor.getTime() + 60 * 60 * 1000)
      : granularity === 'week'
        ? addDays(cursor, 7)
        : granularity === 'year'
          ? new Date(cursor.getFullYear() + yearStep, 0, 1)
          : granularity === 'month'
          ? new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1)
          : addDays(cursor, 1);
    buckets.push({ startMs: cursor.getTime(), endMs: next.getTime(), label: formatTrendLabel(cursor, granularity), value: 0 });
    cursor = next;
  }
  for (const item of dated) {
    const bucket = buckets.find(entry => item.timestamp >= entry.startMs && item.timestamp < entry.endMs);
    if (bucket) bucket.value += 1;
  }

  const totalDatedLinks = buckets.reduce((total, bucket) => total + bucket.value, 0);
  const formatRange = date => date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
  const rangeLabel = buckets.length ? `${formatRange(new Date(buckets[0].startMs))} – ${formatRange(new Date(buckets.at(-1).endMs - 1))}` : 'No dated links';
  return { granularity, points: buckets, totalDatedLinks, invalidDateCount, rangeLabel };
}

export function getCsvExportFilename(nowDate = new Date()) {
  const y = nowDate.getFullYear();
  const m = String(nowDate.getMonth() + 1).padStart(2, '0');
  const d = String(nowDate.getDate()).padStart(2, '0');
  return `zaylope-affiliate-links-${y}-${m}-${d}.csv`;
}

export function getTrendScale(values = []) {
  const maximum = Math.max(1, ...values.filter(Number.isFinite));
  const roughStep = maximum / 5;
  const magnitude = 10 ** Math.floor(Math.log10(roughStep));
  const step = Math.max(1, [1, 2, 5, 10].map(value => value * magnitude).find(value => value >= roughStep));
  const ceiling = Math.ceil(maximum / step) * step;
  return { ceiling, ticks: Array.from({ length: ceiling / step + 1 }, (_, index) => index * step) };
}
