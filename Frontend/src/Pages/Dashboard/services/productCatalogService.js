import { scoreProductMatch } from './productSearchService.js';
import productAPI, { PRODUCT_API_ORIGIN } from '../../../Services/productAPI.js';
import { buildDemoDestinationUrl } from './demoAffiliateLinkProvider.js';
import { isCatalogProductEligible, isActiveFlashDeal, isActiveTopDeal, normalizeSearchText } from './productEligibility.js';
export { isCatalogProductEligible, isActiveFlashDeal, isActiveTopDeal, normalizeSearchText } from './productEligibility.js';

export const PRODUCT_MEDIA_ORIGIN = PRODUCT_API_ORIGIN;
export const CATALOG_FRESHNESS_MS = Number(import.meta.env?.VITE_CATALOG_FRESHNESS_MS) > 0
  ? Number(import.meta.env.VITE_CATALOG_FRESHNESS_MS) : 60_000;
const CATEGORY_TINTS = { women: '#f5eef3', men: '#ecf1f6', kids: '#eef5ea', fashion: '#f3efe8' };
const text = value => typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : '';
const numeric = value => value !== null && value !== undefined && value !== '' && Number.isFinite(Number(value)) ? Number(value) : null;
const textId = value => (typeof value === 'string' || typeof value === 'number') ? String(value).trim() : '';

export function pickCategoryDisplayLabel(current, candidate) {
  const cleanCandidate = text(candidate);
  if (!current) return cleanCandidate;
  if (!cleanCandidate) return current;
  const currentHasUpper = /[A-Z]/.test(current);
  const candidateHasUpper = /[A-Z]/.test(cleanCandidate);
  if (!currentHasUpper && candidateHasUpper) return cleanCandidate;
  return current;
}

function parseTaxonomyField(rawValue, explicitId = null) {
  if (rawValue && typeof rawValue === 'object' && !Array.isArray(rawValue)) {
    return {
      name: text(rawValue.name ?? rawValue.title ?? rawValue.label ?? ''),
      id: textId(explicitId ?? rawValue.id ?? rawValue.slug ?? ''),
    };
  }
  return {
    name: text(rawValue),
    id: textId(explicitId),
  };
}

function getEnvValue(key) { return import.meta.env?.[key] || (typeof process !== 'undefined' ? process.env[key] : '') || ''; }
function commissionConfig(raw) {
  const type = text(raw.commission_type || raw.commissionType).toLowerCase();
  const value = numeric(raw.commission_value ?? raw.commissionValue ?? raw.commission_rate);
  const backendEarnings = numeric(raw.potential_earnings ?? raw.estimated_earnings ?? raw.affiliate_earnings ?? raw.earnings);
  return { commissionType: ['fixed', 'percentage', 'percent'].includes(type) ? (type === 'percent' ? 'percentage' : type) : (raw.commission_rate != null ? 'percentage' : null), commissionValue: value, backendEarnings };
}

export function extractProductList(data) {
  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.results)) return data.results;
  if (Array.isArray(data?.products)) return data.products;
  throw new Error('The product API returned an unsupported response.');
}

const ADMIN_OR_AUTH_PATH_PATTERN = /(?:^|\/)(?:admin|wp-admin|django-admin|login|signin|signup|dashboard)(?:\/|$)/i;
const NON_IMAGE_EXTENSION_PATTERN = /\.(?:html?|php|aspx?|jsp)$/i;
const LOCALHOST_PATTERN = /^(localhost|127(?:\.\d+){3}|0\.0\.0\.0|\[::1\])$/i;

function parseValidatedHttpsUrl(value, { allowRoot = false, allowNonImageExtensions = false } = {}) {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  const isRelativeMedia = !allowNonImageExtensions && /^media\//i.test(trimmed);
  if (!trimmed || (!isRelativeMedia && !/^(https?:\/\/|\/(?!\/))/i.test(trimmed))) return null;
  if (/[,\s]/.test(trimmed) || (trimmed.match(/https?:\/\//gi) || []).length > 1) return null;
  const candidate = isRelativeMedia ? `/${trimmed}` : trimmed;
  try {
    const url = new URL(candidate, `${PRODUCT_MEDIA_ORIGIN}/`);
    if (url.protocol !== 'https:' || url.username || url.password) return null;
    if (LOCALHOST_PATTERN.test(url.hostname) || url.hostname.endsWith('.localhost') || url.hostname.endsWith('.local')) return null;
    if (/[,\s]/.test(url.href) || (url.href.match(/https?:\/\//gi) || []).length > 1) return null;
    if (!allowRoot && (!url.pathname || url.pathname === '/')) return null;
    if (ADMIN_OR_AUTH_PATH_PATTERN.test(url.pathname)) return null;
    if (!allowNonImageExtensions && NON_IMAGE_EXTENSION_PATTERN.test(url.pathname)) return null;
    return url;
  } catch { return null; }
}

export function resolveProductImage(value) {
  return parseValidatedHttpsUrl(value)?.href || '';
}

export function resolveProductDestinationUrl(value) {
  const url = parseValidatedHttpsUrl(value, { allowNonImageExtensions: true });
  return url ? url.href : '';
}

export function extractApiGallery(raw) {
  const list = Array.isArray(raw?.product_images) ? raw.product_images : [];
  const seen = new Set();
  const resolved = [];
  for (const entry of list) {
    const rawUrl = entry && typeof entry === 'object' ? entry.image : '';
    const valid = resolveProductImage(rawUrl);
    if (valid && !seen.has(valid)) {
      seen.add(valid);
      resolved.push(valid);
    }
  }
  return resolved;
}

export function extractApiProductImage(raw) { return extractApiGallery(raw)[0] || ''; }

export function getProductGalleryImages(product) {
  if (!product || typeof product !== 'object') return [];
  if (product.isApiProduct) {
    if (Array.isArray(product.product_images)) {
      return extractApiGallery(product);
    }
    const seen = new Set();
    const resolved = [];
    const candidates = Array.isArray(product.gallery) && product.gallery.length
      ? product.gallery
      : product.image ? [product.image] : [];
    for (const item of candidates) {
      const valid = resolveProductImage(item);
      if (valid && !seen.has(valid)) {
        seen.add(valid);
        resolved.push(valid);
      }
    }
    return resolved;
  }
  const candidates = Array.isArray(product.gallery) && product.gallery.length
    ? product.gallery
    : product.image ? [product.image] : [];
  const seen = new Set();
  const resolved = [];
  for (const item of candidates) {
    if (typeof item === 'string' && item.trim() && !seen.has(item.trim())) {
      seen.add(item.trim());
      resolved.push(item.trim());
    }
  }
  return resolved;
}

export function getPrimaryProductImage(product) {
  return getProductGalleryImages(product)[0] || '';
}

export function normalizeApiProduct(raw, { now = Date.now() } = {}) {
  if (!raw || typeof raw !== 'object') return null;
  const id = String(raw.product_id ?? raw.id ?? '').trim();
  if (!id) return null;
  const categoryInfo = parseTaxonomyField(
    raw.category,
    raw.category_id ?? raw.categoryId ?? raw.category_slug,
  );
  const subCategoryInfo = parseTaxonomyField(
    raw.subcategory ?? raw.sub_category,
    raw.subcategory_id ?? raw.subcategoryId ?? raw.sub_category_id,
  );
  const category = categoryInfo.name;
  const sellingPrice = numeric(raw.selling_price);
  const flashDealPrice = numeric(raw.flash_deal_price);
  const deal = { isFlashDeal: raw.is_flash_deal === true, flashDealPrice,
    flashDealStart: raw.flash_deal_start || null, flashDealEnd: raw.flash_deal_end || null };
  const price = isActiveFlashDeal(deal, now) && flashDealPrice > 0 ? flashDealPrice : sellingPrice;
  const mrp = numeric(raw.mrp);
  const original = mrp > 0 && price > 0 && mrp > price ? mrp : null;
  // Derive savings from verified prices; never show 100% off a non-zero price.
  const discountPercentage = original ? Math.floor((1 - price / original) * 10_000) / 100 : 0;
  const commissionInfo = commissionConfig(raw);
  const rate = commissionInfo.commissionType === 'percentage' && commissionInfo.commissionValue > 0 && commissionInfo.commissionValue <= 100 ? commissionInfo.commissionValue : null;
  const earningsAmount = commissionInfo.backendEarnings !== null && commissionInfo.backendEarnings >= 0
    ? commissionInfo.backendEarnings
    : commissionInfo.commissionType === 'fixed' && commissionInfo.commissionValue !== null && commissionInfo.commissionValue >= 0
      ? commissionInfo.commissionValue
      : rate !== null && price > 0 ? price * rate / 100 : null;
  const shareCount = numeric(raw.share_count);
  const salesCount = numeric(raw.sales_count ?? raw.units_sold ?? raw.orders_count);
  const stockQuantity = numeric(raw.stock_quantity);
  const createdAt = text(raw.created_at);
  const gallery = extractApiGallery(raw);
  return {
    id, apiId: raw.id ?? null, productId: raw.product_id ?? null,
    category, categoryKey: normalizeSearchText(category), categoryRawId: categoryInfo.id,
    subCategory: subCategoryInfo.name, subCategoryRawId: subCategoryInfo.id,
    productType: text(raw.product_type),
    collection: parseTaxonomyField(raw.collection).name,
    name: text(raw.product_name) || 'Untitled Zaylo product', slug: text(raw.slug), sku: String(raw.product_id || id),
    brand: text(raw.brand), description: text(raw.description),
    qualityFabricType: text(raw.quality_fabric_type || raw.fabric_type || raw.fabric || raw.material),
    material: text(raw.material || raw.material_type),
    sizes: text(raw.sizes || raw.available_sizes || raw.size),
    ...(raw.specifications && typeof raw.specifications === 'object' ? { specifications: raw.specifications } : {}),
    ...(raw.attributes && typeof raw.attributes === 'object' ? { attributes: raw.attributes } : {}),
    image: gallery[0] || '', gallery, imageRevision: now, sellingPrice, price, original, discountPercentage, rate,
    commissionType: commissionInfo.commissionType, commissionValue: commissionInfo.commissionValue, backendEarnings: commissionInfo.backendEarnings, earningsAmount,
    color: CATEGORY_TINTS[normalizeSearchText(category)] || '#f4f7f5',
    shares: shareCount !== null && shareCount >= 0 ? shareCount : null,
    salesCount: salesCount !== null && salesCount >= 0 ? salesCount : null,
    stockQuantity, inStock: raw.in_stock === true,
    status: raw.status === true ? 'active' : 'unavailable', available: raw.status === true && raw.in_stock === true,
    eligible: raw.affiliate_enabled === true, affiliateEligible: raw.affiliate_enabled === true,
    isTrending: raw.is_trending === true, isBestSeller: raw.is_best_seller === true,
    ...deal,
    isTodayTopDeal: raw.is_today_top_deal === true,
    topDealStart: raw.top_deal_start || raw.deal_start || null,
    topDealEnd: raw.top_deal_end || raw.deal_end || null,
    createdAt: Number.isFinite(Date.parse(createdAt)) ? createdAt : null,
    updatedAt: text(raw.updated_at) || null, productUrl: resolveProductDestinationUrl(raw.product_url),
    priceVerified: true, isDemo: false, isApiProduct: true,
  };
}

export function normalizeCollection(data, options) {
  return [...new Map(extractProductList(data).map(raw => normalizeApiProduct(raw, options))
    .filter(isCatalogProductEligible).map(p => [p.id, p])).values()];
}

// Time-sensitive flash prices are recalculated even while catalog data is fresh.
export function currentCatalog(catalog = [], now = Date.now()) {
  return catalog.filter(isCatalogProductEligible).map(p => {
    const price = isActiveFlashDeal(p, now) && p.flashDealPrice > 0 ? p.flashDealPrice : p.sellingPrice;
    if (p.price === price) return p;
    const earningsAmount = p.backendEarnings !== null && p.backendEarnings >= 0 ? p.backendEarnings
      : p.commissionType === 'fixed' && p.commissionValue !== null ? p.commissionValue
        : p.rate !== null && price > 0 ? price * p.rate / 100 : null;
    return { ...p, price, earningsAmount, discountPercentage: p.original > price ? Math.floor((1 - price / p.original) * 10_000) / 100 : 0 };
  });
}
export function deriveHomeSections(catalog = [], _apiSections = {}, { limit = 8, now = Date.now() } = {}) {
  const items = currentCatalog(catalog, now);
  return {
    trending: items.filter(p => p.isTrending).slice(0, limit),
    newArrivals: scopeCurrentProducts(items, 'new-arrivals', now).slice(0, limit),
    flashDeals: scopeCurrentProducts(items, 'flash-deals', now).slice(0, limit),
    mostShared: scopeCurrentProducts(items, 'most-shared', now).slice(0, limit),
    topDeals: scopeCurrentProducts(items, 'top-deals', now).slice(0, limit),
  };
}
export function countHomeSections(catalog = [], { now = Date.now() } = {}) {
  const items = currentCatalog(catalog, now);
  return {
    trending: items.filter(p => p.isTrending).length,
    newArrivals: scopeCurrentProducts(items, 'new-arrivals', now).length,
    flashDeals: scopeCurrentProducts(items, 'flash-deals', now).length,
    mostShared: scopeCurrentProducts(items, 'most-shared', now).length,
    topDeals: scopeCurrentProducts(items, 'top-deals', now).length,
  };
}
export function resolveCatalogProduct(value, catalog = []) {
  if (!value) return null;
  return catalog.find(p => [p.id, p.apiId, p.productId, p.slug].some(id => id != null && String(id) === String(value))) || null;
}
// Category and brand selections are comma-separated in the URL. Escape the
// separator and the delimiter used to qualify a subcategory with its parent.
export function catalogFacetId(value) {
  return normalizeSearchText(value).replace(/[%:,]/g, char => encodeURIComponent(char).toLowerCase());
}

export function catalogCategoryId(product) {
  if (product?.categoryRawId) return catalogFacetId(product.categoryRawId);
  return catalogFacetId(product?.categoryKey || product?.category);
}

export function catalogSubcategoryId(product) {
  const child = product?.subCategoryRawId ? catalogFacetId(product.subCategoryRawId) : catalogFacetId(product?.subCategory);
  if (!child) return '';
  const parent = catalogCategoryId(product) || '_';
  return `${parent}::${child}`;
}

export function productMatchesCommissionType(product, type) {
  if (type === 'percentage') return product?.commissionType === 'percentage' && Number.isFinite(product.rate) && product.rate > 0;
  if (type === 'fixed') return product?.commissionType === 'fixed' && Number.isFinite(product.commissionValue) && product.commissionValue > 0;
  return false;
}

export function extractCatalogCategories(catalog = []) {
  const categories = new Map();
  for (const p of catalog.filter(isCatalogProductEligible)) {
    const key = catalogCategoryId(p);
    if (!key) continue;
    if (!categories.has(key)) categories.set(key, { id: key, name: text(p.category), count: 0 });
    const entry = categories.get(key);
    entry.name = pickCategoryDisplayLabel(entry.name, p.category);
    entry.count += 1;
  }
  return [...categories.values()];
}
export function supportedCatalogSorts(catalog = [], query = '') {
  const options = [{ value: 'featured', label: 'Featured' }];
  if (query.trim()) options.push({ value: 'relevance', label: 'Relevance' });
  if (catalog.some(p => p.createdAt)) options.push({ value: 'newest', label: 'Newest arrivals' });
  options.push({ value: 'low', label: 'Price: low to high' }, { value: 'high', label: 'Price: high to low' });
  if (catalog.some(p => p.discountPercentage > 0)) options.push({ value: 'discount', label: 'Highest discount' });
  if (catalog.some(p => Number.isFinite(p.earningsAmount))) options.push({ value: 'earnings', label: 'Highest potential earnings' });
  if (catalog.some(p => Number.isFinite(p.shares))) options.push({ value: 'shared', label: 'Most shared' });
  return options;
}
export function catalogOfferMatches(product, offer, now = Date.now()) {
  if (offer === 'flash') return isActiveFlashDeal(product, now);
  if (offer === 'trending') return product.isTrending === true;
  if (offer === 'top') return isActiveTopDeal(product, now);
  return false;
}

export function catalogAvailability(product) {
  return product.inStock && product.stockQuantity > 0 ? 'in-stock' : 'out-of-stock';
}

export function catalogPageProducts(catalog = [], page = 'store', now = Date.now()) {
  return scopeCurrentProducts(currentCatalog(catalog, now), page, now);
}

function scopeCurrentProducts(items, page, now) {
  if (page === 'trending') return items.filter(p => p.isTrending);
  if (page === 'new-arrivals') return items
    .filter(p => ['new arrival', 'new arrivals'].includes(normalizeSearchText(p.productType)))
    .sort((a, b) => (Date.parse(b.createdAt) || 0) - (Date.parse(a.createdAt) || 0));
  if (page === 'flash-deals') return items.filter(p => isActiveFlashDeal(p, now))
    .sort((a, b) => (b.salesCount ?? -1) - (a.salesCount ?? -1));
  if (page === 'most-shared') return items.filter(p => p.shares > 0).sort((a, b) => b.shares - a.shares);
  if (page === 'top-deals') return items.filter(p => isActiveTopDeal(p, now));
  return items;
}

export function filterCatalogProducts(catalog = [], _collections = {}, filters = {}) {
  const now = Date.now();
  return filterScopedCatalogProducts(catalogPageProducts(catalog, filters.page, now), filters, now);
}

export function filterScopedCatalogProducts(source, filters = {}, now = Date.now()) {
  const { category = 'All', query = '', selectedProduct = null, sort = 'featured',
    brand = '', subcategory = '', minPrice = '', maxPrice = '', minDiscount = '', maxDiscount = '',
    minEarnings = '', maxEarnings = '', commissionType = '', minCommission = '', maxCommission = '',
    flash = false, trending = false, top = false, availability = '' } = filters;
  const hasBound = bound => bound !== '' && bound !== null && bound !== undefined && Number.isFinite(Number(bound));
  const range = (value, min, max) => (!hasBound(min) || (value !== null && Number.isFinite(value) && value >= Number(min)))
    && (!hasBound(max) || (value !== null && Number.isFinite(value) && value <= Number(max)));
  const q = normalizeSearchText(query);
  const values = value => String(value || '').split(',').map(normalizeSearchText).filter(Boolean);
  const categoryValues = values(category === 'All' ? '' : category);
  const brandValues = values(brand);
  const subcategoryValues = values(subcategory);
  const availabilityValues = values(availability);
  const commissionTypeValues = values(commissionType);
  const hasCommissionRange = hasBound(minCommission) || hasBound(maxCommission);
  const offers = Object.entries({ flash, trending, top }).filter(([, active]) => active === true || active === 'true').map(([key]) => key);
  const matchesFacet = (selected, productValue) => !selected.length || selected.includes(normalizeSearchText(productValue));
  const items = source.filter(p => (!selectedProduct || p.id === selectedProduct.id)
    && (!categoryValues.length || categoryValues.includes(catalogCategoryId(p)) || categoryValues.includes(normalizeSearchText(p.category)))
    && (!brandValues.length || brandValues.includes(catalogFacetId(p.brand)) || matchesFacet(brandValues, p.brand))
    && (!subcategoryValues.length || subcategoryValues.includes(normalizeSearchText(p.subCategory))
      || subcategoryValues.includes(catalogSubcategoryId(p)))
    && (!q || scoreProductMatch(p, q) > 0)
    && range(p.price, minPrice, maxPrice) && range(p.discountPercentage, minDiscount, maxDiscount)
    && range(p.earningsAmount, minEarnings, maxEarnings)
    && (!commissionTypeValues.length || commissionTypeValues.some(type => productMatchesCommissionType(p, type)))
    && (!hasCommissionRange || (productMatchesCommissionType(p, 'percentage') && range(p.rate, minCommission, maxCommission)))
    && matchesFacet(availabilityValues, catalogAvailability(p))
    && (!offers.length || offers.some(offer => catalogOfferMatches(p, offer, now))));
  if (sort === null) return items;
  const allowed = supportedCatalogSorts(source, query).some(o => o.value === sort);
  const effectiveSort = allowed ? sort : 'featured';
  const comparators = {
    low: (a, b) => a.price - b.price, high: (a, b) => b.price - a.price,
    relevance: (a, b) => scoreProductMatch(b, q) - scoreProductMatch(a, q),
    newest: (a, b) => (Date.parse(b.createdAt) || 0) - (Date.parse(a.createdAt) || 0),
    discount: (a, b) => b.discountPercentage - a.discountPercentage,
    earnings: (a, b) => (b.earningsAmount ?? -1) - (a.earningsAmount ?? -1),
    shared: (a, b) => (b.shares ?? -1) - (a.shares ?? -1),
  };
  if (comparators[effectiveSort]) items.sort(comparators[effectiveSort]);
  else if (q) items.sort(comparators.relevance);
  return items;
}

const defaultFetcher = (endpoint, { signal } = {}) => productAPI.get(endpoint, { signal, timeout: 45_000 });

export function createCatalogResource({ fetcher = defaultFetcher, now = Date.now, freshnessMs = CATALOG_FRESHNESS_MS } = {}) {
  let catalog = null, updatedAt = 0, pending = null, version = 0, controller = null;
  const listeners = new Set();
  const snapshot = () => ({ catalog: catalog === null ? [] : currentCatalog(catalog, now()), hasLoaded: catalog !== null, updatedAt });
  async function fetchPages(signal) {
    let endpoint = 'products/';
    const seen = new Set(), products = [];
    while (endpoint) {
      const absolute = new URL(endpoint, `${PRODUCT_MEDIA_ORIGIN}/api/`);
      if (absolute.origin !== PRODUCT_MEDIA_ORIGIN || absolute.pathname !== '/api/products/' || seen.has(absolute.href) || seen.size >= 100) {
        throw new Error('The product API returned an invalid pagination link.');
      }
      seen.add(absolute.href);
      const response = await fetcher(endpoint, { signal });
      if (signal.aborted) throw new DOMException('Catalog request canceled', 'AbortError');
      const data = response?.data ?? response;
      products.push(...extractProductList(data));
      endpoint = !Array.isArray(data) && data?.next ? new URL(data.next, absolute).href : null;
    }
    return normalizeCollection(products, { now: now() });
  }
  function consume(promise, signal) {
    if (!signal) return promise;
    if (signal.aborted) return Promise.reject(new DOMException('Catalog request canceled', 'AbortError'));
    return new Promise((resolve, reject) => {
      const abort = () => reject(new DOMException('Catalog request canceled', 'AbortError'));
      signal.addEventListener('abort', abort, { once: true });
      promise.then(resolve, reject).finally(() => signal.removeEventListener('abort', abort));
    });
  }
  function load({ force = false, signal } = {}) {
    if (signal?.aborted) return consume(Promise.resolve([]), signal);
    if (!force && catalog !== null && now() - updatedAt < freshnessMs) return consume(Promise.resolve(snapshot().catalog), signal);
    // Force bypasses freshness, not work already shared by active consumers.
    // Explicit invalidation still cancels obsolete requests through reset().
    if (pending) return consume(pending, signal);
    const requestVersion = ++version;
    controller?.abort();
    controller = new AbortController();
    const request = fetchPages(controller.signal).then(items => {
      if (requestVersion !== version) throw new DOMException('Superseded catalog request', 'AbortError');
      catalog = items;
      updatedAt = now();
      for (const listener of listeners) { try { listener(snapshot()); } catch { /* Isolate subscribers. */ } }
      return snapshot().catalog;
    }).finally(() => { if (requestVersion === version) pending = null; });
    pending = request;
    return consume(request, signal);
  }
  return {
    load, snapshot,
    subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener); },
    reset() { version++; controller?.abort(); pending = null; catalog = null; updatedAt = 0; },
  };
}
const catalogResource = createCatalogResource();
export const getCatalogSnapshot = () => catalogResource.snapshot();
export const peekLoadedCatalog = () => getCatalogSnapshot().catalog;
export const subscribeCatalog = listener => catalogResource.subscribe(state => listener(state.catalog));
export const resetCatalogCache = () => catalogResource.reset();
export const loadCatalog = (options = {}) => options.fetcher
  ? createCatalogResource({ fetcher: options.fetcher }).load(options) : catalogResource.load(options);
export async function loadDashboardCollections(options = {}) {
  const catalog = await loadCatalog(options);
  const sections = deriveHomeSections(catalog, {}, { limit: Infinity });
  return { catalog, flashDeals: sections.flashDeals, mostShared: sections.mostShared, todayTopDeals: sections.topDeals };
}
export async function revalidateAffiliateProduct(product) {
  if (!product?.isApiProduct) return product;
  const catalog = await loadCatalog();
  const latest = catalog.find(p => p.id === product.id);
  if (!isCatalogProductEligible(latest)) throw new Error('This product is no longer available for affiliate sharing.');
  return latest;
}

export function demoLink(product, trackingCode = '') {
  return buildDemoDestinationUrl({
    productId: product?.id,
    uniqueId: trackingCode || product?.id,
    trackingCode: trackingCode || '',
    origin: typeof window !== 'undefined' ? window.location.origin : '',
    basePath: trackingCode ? '/r' : '/demo/product',
    storeUrl: getEnvValue('VITE_ZAYLO_STORE_URL'),
  }) || '';
}
export function validateStoreUrl(value, domains = getEnvValue('VITE_ZAYLO_STORE_DOMAINS')) {
  let url;
  try { url = new URL(value); } catch { throw new Error('Enter a complete HTTPS product URL.'); }
  const allowed = domains.split(',').map(host => host.trim().toLowerCase()).filter(Boolean);
  if (!allowed.length) throw new Error('Approved Zaylo store domains are not configured. Choose a product below to preview sharing.');
  if (url.protocol !== 'https:' || url.username || url.password || url.port || !allowed.includes(url.hostname.toLowerCase()) || !url.pathname.startsWith('/products/') || url.pathname === '/products/') throw new Error('Use an HTTPS /products/ URL from a configured Zaylo store domain.');
  return `${url.origin}${url.pathname}`;
}
