import { catalogCategoryId, catalogSubcategoryId, filterCatalogProducts, isCatalogProductEligible, normalizeSearchText } from '../services/productCatalogService.js';

export const FILTER_PARAM_KEYS = [
  'category', 'subcategory', 'brand', 'availability',
  'minPrice', 'maxPrice',
  'minDiscount', 'maxDiscount',
  'minEarnings', 'maxEarnings',
  'flash', 'trending', 'top',
];

export const EMPTY_FILTER_DRAFT = Object.freeze({
  category: '',
  subcategory: '',
  brand: '',
  availability: '',
  minPrice: null,
  maxPrice: null,
  minDiscount: null,
  maxDiscount: null,
  minEarnings: null,
  maxEarnings: null,
  flash: false,
  trending: false,
  top: false,
});

export function roundPrice(value) {
  return Math.round(value * 100) / 100;
}

export function parseNullableNumber(raw, { min = 0, max = Infinity } = {}) {
  if (raw === null || raw === undefined || raw === '') return null;
  const num = Number(raw);
  if (!Number.isFinite(num) || num < min || num > max) return null;
  return roundPrice(num);
}

export function parseDraftFromParams(params) {
  const get = key => (typeof params?.get === 'function' ? params.get(key) : params?.[key]) ?? '';
  const category = get('category');
  return {
    category: category && category !== 'All' ? category : '',
    subcategory: get('subcategory') || '',
    brand: get('brand') || '',
    availability: get('availability') || '',
    minPrice: parseNullableNumber(get('minPrice')),
    maxPrice: parseNullableNumber(get('maxPrice')),
    minDiscount: parseNullableNumber(get('minDiscount'), { min: 0, max: 100 }),
    maxDiscount: parseNullableNumber(get('maxDiscount'), { min: 0, max: 100 }),
    minEarnings: parseNullableNumber(get('minEarnings')),
    maxEarnings: parseNullableNumber(get('maxEarnings')),
    flash: get('flash') === 'true',
    trending: get('trending') === 'true',
    top: get('top') === 'true',
  };
}

export function applyFilterDraft(params, draft = EMPTY_FILTER_DRAFT) {
  const next = new URLSearchParams(params);
  for (const key of ['category', 'subcategory', 'brand', 'availability']) {
    const val = String(draft[key] || '').trim();
    if (val && val !== 'All') next.set(key, val);
    else next.delete(key);
  }
  for (const key of ['minPrice', 'maxPrice', 'minDiscount', 'maxDiscount', 'minEarnings', 'maxEarnings']) {
    const val = draft[key];
    if (val !== null && val !== undefined && val !== '' && Number.isFinite(Number(val))) {
      next.set(key, String(roundPrice(Number(val))));
    } else {
      next.delete(key);
    }
  }
  for (const key of ['flash', 'trending', 'top']) {
    if (draft[key] === true || draft[key] === 'true') next.set(key, 'true');
    else next.delete(key);
  }
  next.delete('product');
  return next;
}

export function resetFilterParams(params) {
  const next = new URLSearchParams(params);
  for (const key of FILTER_PARAM_KEYS) next.delete(key);
  next.delete('product');
  return next;
}

export function selectStoreProducts(catalog = [], {
  page = 'store',
  filters = {},
  query = '',
  selectedProduct = null,
  sort = 'featured',
} = {}) {
  return filterCatalogProducts(catalog, {}, {
    page,
    ...filters,
    category: filters.category || 'All',
    query,
    selectedProduct,
    sort,
    flash: filters.flash === true || filters.flash === 'true',
    trending: filters.trending === true || filters.trending === 'true',
    top: filters.top === true || filters.top === 'true',
  });
}

export function computePriceBounds(catalog = []) {
  const eligible = catalog.filter(isCatalogProductEligible);
  const prices = eligible.map(p => p.price).filter(p => Number.isFinite(p) && p > 0);
  if (!prices.length) return { min: 0, max: 0, hasRange: false, count: 0 };
  const min = roundPrice(Math.min(...prices));
  const max = roundPrice(Math.max(...prices));
  return { min, max, hasRange: max > min, count: prices.length };
}

export function clampMinSliderValue(rawValue, draftMax, priceBounds) {
  if (!priceBounds?.hasRange) return null;
  const num = roundPrice(Number(rawValue));
  if (!Number.isFinite(num)) return null;
  const ceiling = draftMax !== null && draftMax !== undefined
    ? Math.min(Number(draftMax), priceBounds.max)
    : priceBounds.max;
  const clamped = Math.min(Math.max(num, priceBounds.min), Math.max(priceBounds.min, ceiling));
  return clamped <= priceBounds.min ? null : roundPrice(clamped);
}

export function clampMaxSliderValue(rawValue, draftMin, priceBounds) {
  if (!priceBounds?.hasRange) return null;
  const num = roundPrice(Number(rawValue));
  if (!Number.isFinite(num)) return null;
  const floor = draftMin !== null && draftMin !== undefined
    ? Math.max(Number(draftMin), priceBounds.min)
    : priceBounds.min;
  const clamped = Math.max(Math.min(num, priceBounds.max), Math.min(priceBounds.max, floor));
  return clamped >= priceBounds.max ? null : roundPrice(clamped);
}

export function buildCategoryHierarchy(catalog = []) {
  const categories = new Map();
  for (const product of catalog.filter(isCatalogProductEligible)) {
    const categoryKey = catalogCategoryId(product);
    if (!categoryKey) continue;
    if (!categories.has(categoryKey)) {
      categories.set(categoryKey, {
        id: categoryKey,
        name: product.category,
        count: 0,
        subcategoriesMap: new Map(),
      });
    }
    const entry = categories.get(categoryKey);
    entry.count += 1;
    if (normalizeSearchText(product.subCategory)) {
      const subKey = catalogSubcategoryId(product);
      if (!entry.subcategoriesMap.has(subKey)) {
        entry.subcategoriesMap.set(subKey, { id: subKey, name: product.subCategory, count: 0 });
      }
      entry.subcategoriesMap.get(subKey).count += 1;
    }
  }
  return [...categories.values()].map(({ subcategoriesMap, ...rest }) => ({
    ...rest,
    subcategories: [...subcategoriesMap.values()].sort((a, b) => a.name.localeCompare(b.name)),
  }));
}

export function selectedFacets(value) {
  return String(value || '').split(',').map(normalizeSearchText).filter(Boolean);
}

export function getCategoryGroups(hierarchy, categoryIds) {
  return hierarchy.filter(category => !categoryIds.length || categoryIds.includes(category.id));
}

export function getSubcategoriesForSelection(hierarchy = [], selectedCategoryIds = []) {
  return getCategoryGroups(hierarchy, selectedCategoryIds)
    .flatMap(category => category.subcategories)
    .sort((a, b) => a.name.localeCompare(b.name));
}

export function scopeFilterDraft(draft, hierarchy) {
  const categoryIds = selectedFacets(draft.category);
  const subcategoryIds = selectedFacets(draft.subcategory);
  if (!subcategoryIds.length) return draft;

  const available = getSubcategoriesForSelection(hierarchy, categoryIds);
  return {
    ...draft,
    subcategory: available.filter(sub => subcategoryIds.includes(sub.id)
      || subcategoryIds.includes(normalizeSearchText(sub.name))).map(sub => sub.id).join(','),
  };
}

export function buildDiscountOptions(catalog = []) {
  const eligible = catalog.filter(isCatalogProductEligible);
  const discounts = eligible
    .map(p => p.discountPercentage)
    .filter(value => Number.isFinite(value) && value > 0);
  if (!discounts.length) return [];

  const maxDiscount = Math.max(...discounts);
  const candidates = [10, 20, 30, 40, 50, 60, 70, 80, 90].filter(tier => tier <= maxDiscount);
  if (!candidates.length) {
    candidates.push(Math.floor(maxDiscount) || maxDiscount);
  }

  // Group thresholds that match the exact same product subset and keep the highest threshold per bucket.
  const buckets = new Map();
  for (const tier of candidates) {
    const matchingIds = eligible
      .filter(p => Number.isFinite(p.discountPercentage) && p.discountPercentage >= tier)
      .map(p => p.id)
      .sort()
      .join('|');
    if (!matchingIds) continue;
    buckets.set(matchingIds, tier);
  }

  return [...buckets.values()]
    .sort((a, b) => a - b)
    .map(value => ({
      value,
      label: `${value}% or more`,
    }));
}

export function validateFilterDraft(draft = EMPTY_FILTER_DRAFT) {
  const ranges = [
    ['minPrice', 'maxPrice', 'price'],
    ['minDiscount', 'maxDiscount', 'discount'],
    ['minEarnings', 'maxEarnings', 'earnings'],
  ];
  for (const [minKey, maxKey, label] of ranges) {
    const minVal = draft[minKey];
    const maxVal = draft[maxKey];
    if (minVal !== null && minVal !== undefined && (!Number.isFinite(Number(minVal)) || Number(minVal) < 0)) {
      return `Minimum ${label} cannot be negative.`;
    }
    if (maxVal !== null && maxVal !== undefined && (!Number.isFinite(Number(maxVal)) || Number(maxVal) < 0)) {
      return `Maximum ${label} cannot be negative.`;
    }
    if (
      minVal !== null && minVal !== undefined
      && maxVal !== null && maxVal !== undefined
      && Number(minVal) > Number(maxVal)
    ) {
      return `Minimum ${label} cannot exceed maximum ${label}.`;
    }
  }
  return '';
}

export function formatProductCountLabel(count) {
  return `Show ${count} ${count === 1 ? 'product' : 'products'}`;
}
