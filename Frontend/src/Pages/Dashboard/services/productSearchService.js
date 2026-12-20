import { productPresentation, productMoney } from '../product-catalog/components/productPresentation.js';
import {
  catalogCategoryId,
  getPrimaryProductImage,
  pickCategoryDisplayLabel,
} from './productCatalogService.js';
import { isCatalogProductEligible, normalizeSearchText } from './productEligibility.js';
const defaultCatalog = [];

export const RECENT_SEARCHES_KEY = 'zaylope_recent_searches_v1';
export const MAX_RECENT_SEARCHES = 5;
export const DEFAULT_SEARCH_LIMIT = 6;
export const DEFAULT_TRENDING_LIMIT = 4;

const SENSITIVE_PATTERN = /(@|zaylopeToken|\b\d{10,}\b)/i;

function normalizeText(value) {
  return normalizeSearchText(value);
}

export function formatProductSearchItem(product) {
  if (!product || typeof product !== 'object') return null;
  const info = productPresentation(product);
  const image = getPrimaryProductImage(product);
  return {
    id: product.id,
    name: product.name || 'Untitled Zaylo product',
    category: product.category || 'Zaylo',
    subCategory: product.subCategory || '',
    image,
    color: product.color || '#f4f7f5',
    priceText: info.hasPrice ? productMoney(product.price) : 'Unavailable',
    earningsText: info.earnings ? `Earn ${info.earnings}` : '',
    product,
  };
}

export function scoreProductMatch(product, normalizedQuery) {
  if (!product || !normalizedQuery) return 0;
  const name = normalizeText(product.name);
  const category = normalizeText(product.category);
  const subCategory = normalizeText(product.subCategory);
  const sku = normalizeText(product.sku);
  const id = normalizeText(product.id);
  const slug = normalizeText(product.slug).replace(/-/g, ' ');
  const description = normalizeText(product.description);
  const brand = normalizeText(product.brand);
  const tokens = normalizedQuery.split(' ').filter(Boolean);
  const haystack = [name, category, subCategory, sku, id, slug, description, brand].join(' ');

  if (name === normalizedQuery || sku === normalizedQuery || id === normalizedQuery || slug === normalizedQuery) return 100;
  if (tokens.length > 1 && tokens.every(token => haystack.includes(token))) return 60;
  if (name.startsWith(normalizedQuery)) return 85;
  if (name.split(/\s+/).some(word => word.startsWith(normalizedQuery))) return 70;
  if (name.includes(normalizedQuery)) return 55;
  if (category === normalizedQuery || subCategory === normalizedQuery || brand === normalizedQuery) return 45;
  if (category.startsWith(normalizedQuery) || subCategory.startsWith(normalizedQuery)) return 35;
  if (
    brand.includes(normalizedQuery)
    || category.includes(normalizedQuery)
    || subCategory.includes(normalizedQuery)
    || slug.includes(normalizedQuery)
    || sku.includes(normalizedQuery)
    || id.includes(normalizedQuery)
    || description.includes(normalizedQuery)
  ) {
    return 20;
  }
  return 0;
}

export function searchCatalogProducts(query, catalog = defaultCatalog, { limit = DEFAULT_SEARCH_LIMIT } = {}) {
  const normalized = normalizeText(query);
  if (!normalized || !Array.isArray(catalog)) {
    return { items: [], totalMatches: 0 };
  }

  const scored = [];
  for (const product of catalog.filter(p => !p.isApiProduct || isCatalogProductEligible(p))) {
    const score = scoreProductMatch(product, normalized);
    if (score > 0) {
      scored.push({ product, score });
    }
  }

  scored.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return (b.product.shares || 0) - (a.product.shares || 0);
  });

  const sliced = Number.isFinite(limit) && limit > 0 ? scored.slice(0, limit) : scored;
  return {
    items: sliced.map(entry => formatProductSearchItem(entry.product)).filter(Boolean),
    totalMatches: scored.length,
  };
}

export function getPopularCategories(catalog = defaultCatalog) {
  if (!Array.isArray(catalog)) return [];
  const counts = new Map();
  for (const product of catalog.filter(p => !p.isApiProduct || isCatalogProductEligible(p))) {
    const id = catalogCategoryId(product);
    if (!id) continue;
    if (!counts.has(id)) {
      counts.set(id, { id, name: '', count: 0 });
    }
    const entry = counts.get(id);
    entry.name = pickCategoryDisplayLabel(entry.name, product.category);
    entry.count += 1;
  }
  return [...counts.values()].filter(entry => Boolean(entry.name));
}

export function getEmptySearchSuggestions(catalog = defaultCatalog, { trendingLimit = DEFAULT_TRENDING_LIMIT } = {}) {
  const trendingSource = Array.isArray(catalog) ? catalog.filter(product => product.isTrending && (!product.isApiProduct || isCatalogProductEligible(product))) : [];
  return {
    trending: trendingSource.slice(0, trendingLimit).map(formatProductSearchItem).filter(Boolean),
    categories: getPopularCategories(catalog),
  };
}

export function readRecentSearches(storage = typeof localStorage !== 'undefined' ? localStorage : null) {
  if (!storage || typeof storage.getItem !== 'function') return [];
  try {
    const raw = storage.getItem(RECENT_SEARCHES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(item => typeof item === 'string' && item.trim() && !SENSITIVE_PATTERN.test(item))
      .slice(0, MAX_RECENT_SEARCHES);
  } catch {
    return [];
  }
}

export function addRecentSearch(query, storage = typeof localStorage !== 'undefined' ? localStorage : null) {
  const cleaned = String(query || '').trim().slice(0, 80);
  if (!cleaned || SENSITIVE_PATTERN.test(cleaned)) {
    return readRecentSearches(storage);
  }
  const existing = readRecentSearches(storage);
  const next = [
    cleaned,
    ...existing.filter(item => item.toLowerCase() !== cleaned.toLowerCase()),
  ].slice(0, MAX_RECENT_SEARCHES);

  if (storage && typeof storage.setItem === 'function') {
    try {
      storage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(next));
    } catch {
      /* Ignore storage quota or private-mode errors. */
    }
  }
  return next;
}

export function clearRecentSearches(storage = typeof localStorage !== 'undefined' ? localStorage : null) {
  if (storage && typeof storage.removeItem === 'function') {
    try {
      storage.removeItem(RECENT_SEARCHES_KEY);
    } catch {
      /* Ignore storage errors. */
    }
  }
  return [];
}

/**
 * Decoupled search data provider supporting synchronous ZAYLO catalog search today
 * and debounced, abortable server-side search when a verified API fetcher is connected.
 */
export function createProductSearchService({
  fetcher = null,
  catalog = defaultCatalog,
} = {}) {
  const isRemote = typeof fetcher === 'function';

  async function search(query, { signal, limit = DEFAULT_SEARCH_LIMIT } = {}) {
    const normalized = normalizeText(query);
    if (!normalized) {
      return { items: [], totalMatches: 0, query: '' };
    }
    if (!isRemote) {
      const result = searchCatalogProducts(normalized, catalog, { limit });
      return { ...result, query: normalized };
    }

    const remoteProducts = await fetcher(normalized, { signal, limit });
    if (signal?.aborted) {
      const abortError = new Error('Search canceled');
      abortError.name = 'AbortError';
      throw abortError;
    }
    const list = Array.isArray(remoteProducts) ? remoteProducts : [];
    return {
      items: list.slice(0, limit).map(formatProductSearchItem).filter(Boolean),
      totalMatches: list.length,
      query: normalized,
    };
  }

  function getSuggestions(options) {
    return getEmptySearchSuggestions(catalog, options);
  }

  return {
    isRemote,
    search,
    getSuggestions,
  };
}

export const defaultProductSearchService = createProductSearchService();
