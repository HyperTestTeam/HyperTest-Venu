import { catalogCategoryId, catalogFacetId, catalogSubcategoryId, filterCatalogProducts, isCatalogProductEligible, normalizeSearchText, pickCategoryDisplayLabel } from '../services/productCatalogService.js';

export const FILTER_PARAM_KEYS = [
  'category', 'subcategory', 'brand', 'availability',
  'commissionType', 'minCommission', 'maxCommission',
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
  commissionType: '',
  minCommission: null,
  maxCommission: null,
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

export const LISTING_PAGE_CONFIGS = Object.freeze({
  store: {
    page: 'store',
    title: 'Zaylo Store',
    subtitle: 'Discover products, share links and grow your earnings.',
    allLabel: 'All products',
    breadcrumbRoot: 'Store',
    searchAriaLabel: 'Search Store products',
    searchPlaceholder: 'Search products, brands or IDs',
    showPromotionalBadge: true,
    popular: false,
    collection: 'store',
    loadingKind: 'products',
  },
  trending: {
    page: 'trending',
    title: 'Trending products',
    subtitle: 'Explore products currently highlighted as trending.',
    allLabel: 'All products',
    breadcrumbRoot: 'Trending',
    searchAriaLabel: 'Search Trending products',
    searchPlaceholder: 'Search products, brands or IDs',
    showPromotionalBadge: false,
    popular: false,
    collection: 'trending',
    loadingKind: 'products',
  },
  'new-arrivals': {
    page: 'new-arrivals',
    title: 'New arrivals',
    subtitle: 'Discover newly added products available to share.',
    allLabel: 'All new arrivals',
    breadcrumbRoot: 'New Arrivals',
    searchAriaLabel: 'Search New Arrivals',
    searchPlaceholder: 'Search products, brands or IDs',
    showPromotionalBadge: false,
    popular: false,
    collection: 'new-arrivals',
    loadingKind: 'products',
  },
  'flash-deals': {
    page: 'flash-deals',
    title: 'Flash deals',
    subtitle: 'Share limited-time flash deals with verified promotional pricing.',
    allLabel: 'All deals',
    breadcrumbRoot: 'Flash Deals',
    searchAriaLabel: 'Search Flash Deals',
    searchPlaceholder: 'Search products, brands or IDs',
    showPromotionalBadge: false,
    popular: false,
    collection: 'flash-deals',
    loadingKind: 'deals',
  },
  'most-shared': {
    page: 'most-shared',
    title: 'Most shared deals',
    subtitle: 'Explore top-performing products frequently shared across ZayloPe.',
    allLabel: 'All deals',
    breadcrumbRoot: 'Most Shared Deals',
    searchAriaLabel: 'Search Most Shared Deals',
    searchPlaceholder: 'Search products, brands or IDs',
    showPromotionalBadge: false,
    popular: true,
    collection: 'most-shared',
    loadingKind: 'deals',
  },
  'top-deals': {
    page: 'top-deals',
    title: 'Today’s top deals',
    subtitle: 'Today’s highlighted deals selected for strong affiliate sharing.',
    allLabel: 'All deals',
    breadcrumbRoot: 'Today’s Top Deals',
    searchAriaLabel: 'Search Today’s Top Deals',
    searchPlaceholder: 'Search products, brands or IDs',
    showPromotionalBadge: false,
    popular: false,
    collection: 'top-deals',
    loadingKind: 'deals',
  },
  'smart-affiliate': {
    page: 'smart-affiliate',
    title: 'Find your next great share',
    subtitle: 'Discover high-converting products, share links and grow your earnings.',
    allLabel: 'All products',
    breadcrumbRoot: 'Smart Picks',
    searchAriaLabel: 'Search smart picks',
    searchPlaceholder: 'Search products, brands or IDs',
    showPromotionalBadge: false,
    popular: false,
    collection: 'store',
    loadingKind: 'products',
  },
});

export function getListingPageConfig(page = 'store') {
  return LISTING_PAGE_CONFIGS[page] || LISTING_PAGE_CONFIGS.store;
}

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
    commissionType: get('commissionType') || '',
    minCommission: parseNullableNumber(get('minCommission'), { min: 0, max: 100 }),
    maxCommission: parseNullableNumber(get('maxCommission'), { min: 0, max: 100 }),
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
  for (const key of ['category', 'subcategory', 'brand', 'availability', 'commissionType']) {
    const val = String(draft[key] || '').trim();
    if (val && val !== 'All') next.set(key, val);
    else next.delete(key);
  }
  for (const key of ['minPrice', 'maxPrice', 'minDiscount', 'maxDiscount', 'minEarnings', 'maxEarnings', 'minCommission', 'maxCommission']) {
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
  next.delete('page');
  return next;
}

export function resetFilterParams(params) {
  const next = new URLSearchParams(params);
  for (const key of FILTER_PARAM_KEYS) next.delete(key);
  next.delete('product');
  next.delete('page');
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
    ...filters,
    page,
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
    const categoryName = String(product.category || '').trim().replace(/\s+/g, ' ');
    if (!categoryKey || !categoryName) continue;
    if (!categories.has(categoryKey)) {
      categories.set(categoryKey, {
        id: categoryKey,
        name: categoryName,
        count: 0,
        subcategoriesMap: new Map(),
      });
    }
    const entry = categories.get(categoryKey);
    entry.name = pickCategoryDisplayLabel(entry.name, categoryName);
    entry.count += 1;
    const subName = String(product.subCategory || '').trim().replace(/\s+/g, ' ');
    if (subName || product.subCategoryRawId) {
      const subKey = catalogSubcategoryId(product);
      if (!subKey) continue;
      if (!entry.subcategoriesMap.has(subKey)) {
        entry.subcategoriesMap.set(subKey, {
          id: subKey,
          name: subName || product.subCategoryRawId,
          count: 0,
        });
      }
      const subEntry = entry.subcategoriesMap.get(subKey);
      subEntry.name = pickCategoryDisplayLabel(subEntry.name, subName);
      subEntry.count += 1;
    }
  }
  return [...categories.values()].map(({ subcategoriesMap, ...rest }) => ({
    ...rest,
    subcategories: [...subcategoriesMap.values()].sort((a, b) => a.name.localeCompare(b.name)),
  }));
}

export function buildCommissionOptions(catalog = []) {
  const eligible = catalog.filter(isCatalogProductEligible);
  const percentageRates = eligible
    .filter(p => p.commissionType === 'percentage' && Number.isFinite(p.rate) && p.rate > 0)
    .map(p => p.rate);
  const hasFixed = eligible.some(p => p.commissionType === 'fixed' && Number.isFinite(p.commissionValue) && p.commissionValue > 0);
  const types = [];
  if (percentageRates.length > 0) {
    types.push({ value: 'percentage', label: 'Percentage commission (%)' });
  }
  if (hasFixed) {
    types.push({ value: 'fixed', label: 'Fixed commission (₹)' });
  }
  return {
    types,
    hasPercentage: percentageRates.length > 0,
    hasFixed,
    minRate: percentageRates.length ? roundPrice(Math.min(...percentageRates)) : null,
    maxRate: percentageRates.length ? roundPrice(Math.max(...percentageRates)) : null,
  };
}

export function matchesCategoryToken(category, token) {
  if (!category || !token) return false;
  const normalizedToken = normalizeSearchText(token);
  return category.id === normalizedToken || catalogFacetId(category.name) === normalizedToken;
}

export function matchesSubcategoryToken(subcategory, token) {
  if (!subcategory || !token) return false;
  const normalizedToken = normalizeSearchText(token);
  return subcategory.id === normalizedToken || catalogFacetId(subcategory.name) === normalizedToken;
}

export function deriveNavigationAndChipsState({
  params,
  hierarchy = [],
  brands = [],
  availabilityLabels = {},
  commissionTypeLabels = {},
  filterLabels = {},
  formatMoney = value => `₹${value}`,
} = {}) {
  const applied = parseDraftFromParams(params);
  const categoryTokens = selectedFacets(applied.category);
  const subcategoryTokens = selectedFacets(applied.subcategory);

  const matchedCategories = categoryTokens
    .map(token => hierarchy.find(cat => matchesCategoryToken(cat, token)))
    .filter(Boolean);
  const activeCategory = categoryTokens.length === 1 && matchedCategories.length === 1
    ? matchedCategories[0]
    : null;

  const matchedSubcategories = activeCategory
    ? subcategoryTokens
        .map(token => activeCategory.subcategories.find(sub => matchesSubcategoryToken(sub, token)))
        .filter(Boolean)
    : [];
  const activeSubcategory = activeCategory && subcategoryTokens.length === 1 && matchedSubcategories.length === 1
    ? matchedSubcategories[0]
    : null;

  const extraFilterKeys = [
    'brand', 'availability', 'commissionType',
    'minPrice', 'maxPrice', 'minEarnings', 'maxEarnings',
    'minCommission', 'maxCommission', 'minDiscount', 'maxDiscount',
    'flash', 'trending', 'top',
  ];
  const choiceListKeys = new Set(['brand', 'availability', 'commissionType']);
  const chips = [];

  if (categoryTokens.length > 1 || (categoryTokens.length === 1 && !activeCategory)) {
    for (const token of categoryTokens) {
      const cat = hierarchy.find(item => matchesCategoryToken(item, token));
      chips.push({
        key: 'category',
        value: token,
        label: filterLabels.category || 'Category',
        displayValue: cat?.name || token,
      });
    }
  }

  if (subcategoryTokens.length > 1 || (subcategoryTokens.length === 1 && !activeSubcategory)) {
    for (const token of subcategoryTokens) {
      const parent = hierarchy.find(item => item.subcategories.some(sub => matchesSubcategoryToken(sub, token)));
      const sub = parent?.subcategories.find(item => matchesSubcategoryToken(item, token));
      chips.push({
        key: 'subcategory',
        value: token,
        label: filterLabels.subcategory || 'Subcategory',
        displayValue: sub ? `${parent.name} › ${sub.name}` : token,
      });
    }
  }

  for (const key of extraFilterKeys) {
    const rawVal = typeof params?.get === 'function' ? params.get(key) : params?.[key];
    if (!rawVal) continue;
    const entries = choiceListKeys.has(key) ? selectedFacets(rawVal) : [rawVal];
    for (const value of entries) {
      let displayValue = value;
      if (key === 'brand') displayValue = brands.find(([id]) => id === value)?.[1] || value;
      else if (key === 'availability') displayValue = availabilityLabels[value] || value;
      else if (key === 'commissionType') displayValue = commissionTypeLabels[value] || value;
      else if (['minPrice', 'maxPrice', 'minEarnings', 'maxEarnings'].includes(key)) {
        const num = Number(value);
        displayValue = Number.isFinite(num) ? formatMoney(num) : value;
      } else if (['minDiscount', 'maxDiscount', 'minCommission', 'maxCommission'].includes(key)) {
        displayValue = `${value}%`;
      } else if (value === 'true') {
        displayValue = '';
      }
      chips.push({
        key,
        value,
        label: filterLabels[key] || key,
        displayValue,
      });
    }
  }

  return {
    applied,
    activeCategory,
    activeSubcategory,
    chips,
    activeAdvancedFilterCount: chips.length,
    hasResettableFilters: chips.length > 0 || categoryTokens.length > 0 || subcategoryTokens.length > 0,
  };
}

export function selectedFacets(value) {
  return String(value || '').split(',').map(normalizeSearchText).filter(Boolean);
}

export function getCategoryGroups(hierarchy, categoryIds) {
  return hierarchy.filter(category => !categoryIds.length || categoryIds.some(token => matchesCategoryToken(category, token)));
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
    subcategory: available.filter(sub => subcategoryIds.some(token => matchesSubcategoryToken(sub, token)
      || token === normalizeSearchText(sub.name))).map(sub => sub.id).join(','),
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
    ['minPrice', 'maxPrice', 'price', Infinity],
    ['minDiscount', 'maxDiscount', 'discount', 100],
    ['minEarnings', 'maxEarnings', 'earnings', Infinity],
    ['minCommission', 'maxCommission', 'commission rate', 100],
  ];
  for (const [minKey, maxKey, label, maxCap] of ranges) {
    const minVal = draft[minKey];
    const maxVal = draft[maxKey];
    if (minVal !== null && minVal !== undefined && (!Number.isFinite(Number(minVal)) || Number(minVal) < 0 || Number(minVal) > maxCap)) {
      return `Invalid minimum ${label}.`;
    }
    if (maxVal !== null && maxVal !== undefined && (!Number.isFinite(Number(maxVal)) || Number(maxVal) < 0 || Number(maxVal) > maxCap)) {
      return `Invalid maximum ${label}.`;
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
