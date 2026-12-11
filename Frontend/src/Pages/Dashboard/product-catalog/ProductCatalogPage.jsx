import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Footprints,
  Gem,
  Home,
  LayoutGrid,
  Search,
  Shirt,
  SlidersHorizontal,
  Sparkles,
  Tag,
  X,
} from 'lucide-react';
import AffiliateDialog from '../components/AffiliateDialog';
import { ProductGridSkeleton } from './components/ProductCardSkeleton';
import CollectionComingSoon from './components/CollectionComingSoon';
import ProductPagination from './components/ProductPagination';
import { productMoney } from './components/productPresentation';
import {
  PRODUCTS_PER_PAGE,
  buildPageParams,
  paginateItems,
} from './paginationHelpers';
import {
  catalogAvailability,
  catalogFacetId,
  catalogOfferMatches,
  catalogPageProducts,
  filterScopedCatalogProducts,
  normalizeSearchText,
  supportedCatalogSorts,
} from '../services/productCatalogService';
import {
  EMPTY_FILTER_DRAFT,
  applyFilterDraft,
  buildCategoryHierarchy,
  buildCommissionOptions,
  buildDiscountOptions,
  clampMaxSliderValue,
  clampMinSliderValue,
  computePriceBounds,
  deriveNavigationAndChipsState,
  formatProductCountLabel,
  getCategoryGroups,
  getListingPageConfig,
  matchesCategoryToken,
  matchesSubcategoryToken,
  resetFilterParams,
  roundPrice,
  scopeFilterDraft,
  selectStoreProducts,
  selectedFacets,
  validateFilterDraft,
} from './storeFilterHelpers';
import './store-discovery.css';

const LARGE_CATEGORY_THRESHOLD = 12;

const filterLabels = {
  q: 'Search',
  category: 'Category',
  brand: 'Brand',
  availability: 'Availability',
  subcategory: 'Subcategory',
  commissionType: 'Commission',
  minCommission: 'Min commission',
  maxCommission: 'Max commission',
  minPrice: 'Min price',
  maxPrice: 'Max price',
  minDiscount: 'Min discount',
  maxDiscount: 'Max discount',
  minEarnings: 'Min earnings',
  maxEarnings: 'Max earnings',
  flash: 'Flash deals',
  trending: 'Trending',
  top: 'Today’s top deals',
  product: 'Selected product',
};

const availabilityLabels = { 'in-stock': 'In stock', 'out-of-stock': 'Out of stock' };
const commissionTypeLabels = { percentage: 'Percentage (%)', fixed: 'Fixed (₹)' };
const choiceKeys = ['category', 'subcategory', 'brand', 'availability', 'commissionType'];
const offerTypes = ['flash', 'trending', 'top'];
const noOffers = { flash: false, trending: false, top: false };

function categoryIcon(name) {
  if (/jewel|accessor|watch/i.test(name)) return Gem;
  if (/fashion|clothing|apparel|women|men|kids/i.test(name)) return Shirt;
  if (/beauty|personal|cosmetic|skincare/i.test(name)) return Sparkles;
  if (/home|living|decor|kitchen/i.test(name)) return Home;
  if (/footwear|shoe|sandal/i.test(name)) return Footprints;
  return Tag;
}

function FilterSection({ title, initiallyOpen = false, children }) {
  return (
    <details className="zs-filter-section" open={initiallyOpen}>
      <summary tabIndex={0}>
        {title}
        <ChevronDown size={18} aria-hidden="true" />
      </summary>
      <div className="zs-filter-options">{children}</div>
    </details>
  );
}

function FacetRow({ name, count, checked, onChange }) {
  return (
    <label className="zs-checkbox">
      <input type="checkbox" checked={checked} onChange={onChange} />
      <span className="zs-facet-name">{name}</span>
      <span className="zs-facet-count" aria-label={`${count} products`}>{count}</span>
    </label>
  );
}

function blockNegativeKey(event) {
  if (['-', '+', 'e', 'E'].includes(event.key)) {
    event.preventDefault();
  }
}

function prefersReducedMotion() {
  return typeof window !== 'undefined' && Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches);
}

function scrollToGridTop(targetEl) {
  if (!targetEl || typeof window === 'undefined') return;
  const behavior = prefersReducedMotion() ? 'auto' : 'smooth';
  const scrollContainer = targetEl.closest('.af-dashboard-scroll');
  const containerStyle = scrollContainer ? getComputedStyle(scrollContainer) : null;
  const isContainerScrollable = containerStyle
    && ['auto', 'scroll'].includes(containerStyle.overflowY)
    && scrollContainer.scrollHeight > scrollContainer.clientHeight;

  if (isContainerScrollable) {
    const containerRect = scrollContainer.getBoundingClientRect();
    const targetRect = targetEl.getBoundingClientRect();
    const top = Math.max(0, scrollContainer.scrollTop + (targetRect.top - containerRect.top) - 12);
    scrollContainer.scrollTo({ top, behavior });
    return;
  }

  const header = document.querySelector('.af-header');
  const headerRect = header?.getBoundingClientRect();
  const headerOffset = headerRect && headerRect.bottom > 0 && headerRect.top <= 4 ? headerRect.height : 0;
  const targetRect = targetEl.getBoundingClientRect();
  const top = Math.max(0, window.scrollY + targetRect.top - headerOffset - 16);
  window.scrollTo({ top, behavior });
}

function HorizontalNavScroller({
  shellClassName = '',
  navClassName = '',
  ariaLabel,
  selectedKey = '',
  prevLabel,
  nextLabel,
  children,
  trailingSlot = null,
}) {
  const trackRef = useRef(null);
  const [scrollState, setScrollState] = useState({
    hasOverflow: false,
    canScrollLeft: false,
    canScrollRight: false,
  });

  const syncScrollState = useCallback(() => {
    const el = trackRef.current;
    if (!el) return;
    const hasOverflow = el.scrollWidth > el.clientWidth + 4;
    const canScrollLeft = el.scrollLeft > 4;
    const canScrollRight = el.scrollLeft + el.clientWidth < el.scrollWidth - 4;
    setScrollState(prev => (
      prev.hasOverflow === hasOverflow
      && prev.canScrollLeft === canScrollLeft
      && prev.canScrollRight === canScrollRight
        ? prev
        : { hasOverflow, canScrollLeft, canScrollRight }
    ));
  }, []);

  useEffect(() => {
    const el = trackRef.current;
    if (!el) return undefined;
    syncScrollState();
    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(syncScrollState) : null;
    observer?.observe(el);
    el.addEventListener('scroll', syncScrollState, { passive: true });
    return () => {
      observer?.disconnect();
      el.removeEventListener('scroll', syncScrollState);
    };
  }, [syncScrollState, children]);

  useEffect(() => {
    const el = trackRef.current;
    if (!el) return;
    const activeEl = el.querySelector('[aria-pressed="true"], [aria-current="true"]');
    activeEl?.scrollIntoView?.({
      behavior: prefersReducedMotion() ? 'auto' : 'smooth',
      inline: 'nearest',
      block: 'nearest',
    });
  }, [selectedKey]);

  const nudge = direction => {
    const el = trackRef.current;
    if (!el) return;
    const step = Math.max(160, Math.round(el.clientWidth * 0.65));
    el.scrollBy({
      left: direction * step,
      behavior: prefersReducedMotion() ? 'auto' : 'smooth',
    });
  };

  return (
    <div className={`zs-nav-shell ${shellClassName}`.trim()}>
      {scrollState.hasOverflow && (
        <button
          type="button"
          className="zs-nav-arrow zs-nav-arrow-prev"
          aria-label={prevLabel}
          disabled={!scrollState.canScrollLeft}
          onClick={() => nudge(-1)}
        >
          <ChevronLeft size={18} aria-hidden="true" />
        </button>
      )}
      <nav ref={trackRef} className={navClassName} aria-label={ariaLabel}>
        {children}
      </nav>
      {scrollState.hasOverflow && (
        <button
          type="button"
          className="zs-nav-arrow zs-nav-arrow-next"
          aria-label={nextLabel}
          disabled={!scrollState.canScrollRight}
          onClick={() => nudge(1)}
        >
          <ChevronRight size={18} aria-hidden="true" />
        </button>
      )}
      {trailingSlot}
    </div>
  );
}

export default function ProductCatalogPage({
  page = 'store',
  catalog = [],
  filtered: filteredProp,
  selectedProduct = null,
  params,
  sort = 'featured',
  setSort,
  updateFilter,
  setParams,
  card,
  catalogState = {},
}) {
  const { loading = false, error = '', refreshing = false, hasLoaded = false, retry } = catalogState;
  const isInitialLoading = loading && !hasLoaded && !catalog.length;
  const config = getListingPageConfig(page);
  const [panelOpen, setPanelOpen] = useState(false);
  const [allCategoriesOpen, setAllCategoriesOpen] = useState(false);
  const [categoryFilterText, setCategoryFilterText] = useState('');
  const [draft, setDraft] = useState(EMPTY_FILTER_DRAFT);
  const gridRef = useRef(null);
  const debounceTimerRef = useRef(null);
  const pageTrackerRef = useRef({ page, currentPage: 1, ready: false });

  const queryText = params.get('q') || '';
  const [searchDraft, setSearchDraft] = useState({ urlQuery: queryText, value: queryText });
  const displaySearch = searchDraft.urlQuery === queryText ? searchDraft.value : queryText;

  useEffect(() => () => {
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
  }, []);

  const filtered = useMemo(() => (
    Array.isArray(filteredProp)
      ? filteredProp
      : selectStoreProducts(catalog, {
          page,
          filters: Object.fromEntries(params),
          query: queryText,
          selectedProduct,
          sort,
        })
  ), [filteredProp, catalog, page, params, queryText, selectedProduct, sort]);

  const rawPageParam = params.get('page');
  const {
    items: pagedProducts,
    currentPage,
    totalPages,
    totalItems,
    showPagination,
  } = useMemo(() => paginateItems(filtered, rawPageParam, PRODUCTS_PER_PAGE), [filtered, rawPageParam]);

  useEffect(() => {
    if (isInitialLoading || (!hasLoaded && !catalog.length)) return;
    if (rawPageParam === null) return;
    const targetPage = totalPages > 1 ? currentPage : 1;
    const normalized = targetPage > 1 ? String(targetPage) : null;
    if (rawPageParam !== normalized) {
      setParams(buildPageParams(params, targetPage), { replace: true });
    }
  }, [isInitialLoading, hasLoaded, catalog.length, rawPageParam, currentPage, totalPages, params, setParams]);

  useEffect(() => {
    const isCatalogReady = !isInitialLoading && (hasLoaded || catalog.length > 0);
    if (!isCatalogReady) {
      pageTrackerRef.current = { page, currentPage, ready: false };
      return;
    }
    const prev = pageTrackerRef.current;
    if (!prev.ready || prev.page !== page) {
      pageTrackerRef.current = { page, currentPage, ready: true };
      return;
    }
    if (prev.currentPage !== currentPage) {
      pageTrackerRef.current = { page, currentPage, ready: true };
      scrollToGridTop(gridRef.current);
    }
  }, [page, currentPage, isInitialLoading, hasLoaded, catalog.length]);

  const handlePageChange = nextPage => {
    if (nextPage === currentPage || nextPage < 1 || nextPage > totalPages) return;
    setParams(buildPageParams(params, nextPage));
  };

  const baseCatalog = useMemo(() => catalogPageProducts(catalog, page), [catalog, page]);
  const hierarchy = useMemo(() => buildCategoryHierarchy(baseCatalog), [baseCatalog]);
  const priceBounds = useMemo(() => computePriceBounds(baseCatalog), [baseCatalog]);
  const brands = useMemo(() => [...new Map(baseCatalog.filter(p => p.brand)
    .map(p => [catalogFacetId(p.brand), p.brand]))].sort((a, b) => a[1].localeCompare(b[1])), [baseCatalog]);
  const discountOptions = useMemo(() => buildDiscountOptions(baseCatalog), [baseCatalog]);
  const commissionOptions = useMemo(() => buildCommissionOptions(baseCatalog), [baseCatalog]);
  const availabilityOptions = [...new Set(baseCatalog.map(catalogAvailability))];
  const offerKeys = offerTypes.filter(key => baseCatalog.some(product => catalogOfferMatches(product, key))
    && !(key === 'flash' && page === 'flash-deals') && !(key === 'top' && page === 'top-deals'));
  const hasEarnings = baseCatalog.some(p => Number.isFinite(p.earningsAmount));
  const sorts = supportedCatalogSorts(baseCatalog, queryText);
  const selectedSort = sorts.some(o => o.value === sort) ? sort : 'featured';
  const draftError = validateFilterDraft(draft);

  const countMatches = filters => filterScopedCatalogProducts(baseCatalog, {
    ...filters, query: queryText, sort: null,
  }).length;

  const {
    applied,
    activeCategory,
    activeSubcategory,
    chips,
    activeAdvancedFilterCount,
    hasResettableFilters,
  } = useMemo(() => deriveNavigationAndChipsState({
    params,
    hierarchy,
    brands,
    availabilityLabels,
    commissionTypeLabels,
    filterLabels,
    formatMoney: productMoney,
  }), [params, hierarchy, brands]);

  const selectedCategoryTokens = selectedFacets(applied.category);
  const selectedSubcategoryTokens = selectedFacets(applied.subcategory);
  const selectedDraftCategories = selectedFacets(draft.category);
  const categoryGroups = getCategoryGroups(hierarchy, selectedDraftCategories);
  const draftMatchCount = draftError ? 0 : countMatches(draft);

  const commit = next => setParams(applyFilterDraft(params, next));

  const commitSearchParam = useCallback((rawValue, { replace = false } = {}) => {
    const next = new URLSearchParams(params);
    next.delete('product');
    next.delete('page');
    const trimmed = String(rawValue || '').replace(/^\s+/, '');
    if (trimmed.trim()) {
      next.set('q', rawValue);
    } else {
      next.delete('q');
    }
    setParams(next, { replace });
  }, [params, setParams]);

  const handleSearchChange = nextVal => {
    setSearchDraft({ urlQuery: queryText, value: nextVal });
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    const hadQuery = Boolean(queryText.trim());
    debounceTimerRef.current = setTimeout(() => {
      debounceTimerRef.current = null;
      commitSearchParam(nextVal, { replace: hadQuery });
    }, 180);
  };

  const clearSearch = () => {
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    setSearchDraft({ urlQuery: '', value: '' });
    updateFilter('q', '');
  };

  const handleSearchKeyDown = event => {
    if (event.key === 'Enter') {
      event.preventDefault();
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
      }
      commitSearchParam(displaySearch, { replace: false });
    }
  };

  const clearAppliedFilters = () => {
    setParams(resetFilterParams(params));
  };

  const clearAllFiltersAndSearch = () => {
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    setSearchDraft({ urlQuery: '', value: '' });
    const next = resetFilterParams(params);
    next.delete('q');
    setParams(next);
  };

  const clearOne = (key, value) => {
    if (key === 'q') {
      clearSearch();
      return;
    }
    if (!choiceKeys.includes(key)) {
      updateFilter(key, '');
      return;
    }
    const remaining = value ? selectedFacets(applied[key]).filter(id => id !== value) : [];
    const nextDraft = {
      ...applied,
      [key]: remaining.join(','),
      ...(key === 'category' && !remaining.length ? { subcategory: '' } : {}),
    };
    commit(scopeFilterDraft(nextDraft, hierarchy));
  };

  const selectParentCategory = categoryId => {
    commit({
      ...applied,
      category: categoryId || '',
      subcategory: '',
    });
  };

  const selectSubcategory = subcategoryId => {
    if (!activeCategory) return;
    commit({
      ...applied,
      category: activeCategory.id,
      subcategory: subcategoryId || '',
    });
  };

  const openPanel = () => {
    setDraft(scopeFilterDraft(applied, hierarchy));
    setPanelOpen(true);
  };

  const apply = event => {
    event.preventDefault();
    if (draftError) return;
    commit(draft);
    setPanelOpen(false);
  };

  const toggleFacet = (key, value) => {
    setDraft(current => {
      const active = selectedFacets(current[key]);
      const nextValues = active.includes(value)
        ? active.filter(item => item !== value)
        : [...active, value];
      const nextDraft = { ...current, [key]: nextValues.join(',') };
      if (key === 'commissionType' && nextValues.length === 1 && nextValues[0] === 'fixed') {
        nextDraft.minCommission = null;
        nextDraft.maxCommission = null;
      }
      return scopeFilterDraft(nextDraft, hierarchy);
    });
  };

  const handleNumberInput = (key, rawValue, max = Infinity) => {
    if (rawValue === '') {
      setDraft(current => ({ ...current, [key]: null }));
      return;
    }
    const parsed = Number(rawValue);
    if (!Number.isFinite(parsed) || parsed < 0 || parsed > max) return;
    setDraft(current => ({ ...current, [key]: roundPrice(parsed) }));
  };

  const handleSliderChange = (bound, rawValue) => {
    setDraft(current => {
      if (bound === 'minPrice') {
        return { ...current, minPrice: clampMinSliderValue(rawValue, current.maxPrice, priceBounds) };
      }
      return { ...current, maxPrice: clampMaxSliderValue(rawValue, current.minPrice, priceBounds) };
    });
  };

  const toggleDiscountChip = threshold => {
    setDraft(current => ({
      ...current,
      minDiscount: current.minDiscount === threshold ? null : threshold,
      maxDiscount: null,
    }));
  };

  const facetCount = (key, value) => countMatches({
    ...draft,
    ...(key === 'category' ? { subcategory: '' } : {}),
    ...(key === 'minDiscount' ? { maxDiscount: null } : {}),
    ...(key === 'commissionType' ? { minCommission: null, maxCommission: null } : {}),
    ...(offerTypes.includes(key) ? noOffers : {}),
    [key]: value,
  });

  const renderFacet = (key, id, name) => (
    <FacetRow
      key={id}
      name={name}
      count={facetCount(key, id)}
      checked={selectedFacets(draft[key]).includes(id)}
      onChange={() => toggleFacet(key, id)}
    />
  );

  // Slider geometry: unapplied bounds remain null in draft, displayed at catalog edges on the track.
  const rawSliderMin = draft.minPrice !== null ? draft.minPrice : priceBounds.min;
  const rawSliderMax = draft.maxPrice !== null ? draft.maxPrice : priceBounds.max;
  const sliderMin = priceBounds.hasRange
    ? Math.min(Math.max(rawSliderMin, priceBounds.min), Math.min(Math.max(rawSliderMax, priceBounds.min), priceBounds.max))
    : priceBounds.min;
  const sliderMax = priceBounds.hasRange
    ? Math.max(Math.min(rawSliderMax, priceBounds.max), sliderMin)
    : priceBounds.max;
  const priceSpan = priceBounds.max - priceBounds.min;
  const minPct = priceSpan > 0 ? ((sliderMin - priceBounds.min) / priceSpan) * 100 : 0;
  const maxPct = priceSpan > 0 ? ((sliderMax - priceBounds.min) / priceSpan) * 100 : 100;
  const prioritizeMinThumb = priceSpan > 0 && sliderMin >= priceBounds.min + priceSpan * 0.5;

  const hasCatalogData = hasLoaded || catalog.length > 0;
  const allProductsCount = countMatches({ ...applied, category: '', subcategory: '' });
  const totalScopedCount = baseCatalog.length;
  const collectionHasProducts = page === 'store'
    ? totalScopedCount > 0
    : filtered.length > 0 || hasResettableFilters || Boolean(queryText.trim());
  const showCategoryNav = isInitialLoading || totalScopedCount > 0 || hierarchy.length > 0;
  const showAllCategoriesButton = hierarchy.length >= LARGE_CATEGORY_THRESHOLD;

  const normalizedCategoryFilter = normalizeSearchText(categoryFilterText);
  const filteredModalCategories = normalizedCategoryFilter
    ? hierarchy.filter(cat =>
        normalizeSearchText(cat.name).includes(normalizedCategoryFilter)
        || cat.subcategories.some(sub => normalizeSearchText(sub.name).includes(normalizedCategoryFilter)),
      )
    : hierarchy;

  return (
    <section className="zs-store" aria-labelledby="zs-store-title">
      <header className="zs-heading">
        <h1 id="zs-store-title">{config.title}</h1>
        <p>{config.subtitle}</p>
      </header>

      <div className="zs-search-row">
        <label className="zs-search">
          <Search size={20} aria-hidden="true" />
          <input
            type="search"
            aria-label={config.searchAriaLabel}
            placeholder={config.searchPlaceholder}
            value={displaySearch}
            onChange={e => handleSearchChange(e.target.value)}
            onKeyDown={handleSearchKeyDown}
          />
          {displaySearch && (
            <button type="button" aria-label="Clear product search" onClick={clearSearch}>
              <X size={18} aria-hidden="true" />
            </button>
          )}
        </label>
      </div>

      {showCategoryNav && (
        <HorizontalNavScroller
          shellClassName="zs-categories-shell"
          navClassName="zs-categories"
          ariaLabel="Product categories"
          selectedKey={activeCategory?.id || 'all'}
          prevLabel="Scroll categories left"
          nextLabel="Scroll categories right"
          trailingSlot={showAllCategoriesButton ? (
            <button
              type="button"
              className="zs-view-all-cats-btn"
              onClick={() => {
                setCategoryFilterText('');
                setAllCategoriesOpen(true);
              }}
            >
              {`View all (${hierarchy.length})`}
            </button>
          ) : null}
        >
          <button
            type="button"
            aria-pressed={!selectedCategoryTokens.length}
            onClick={() => selectParentCategory('')}
          >
            <LayoutGrid size={18} aria-hidden="true" />
            <span className="zs-cat-label">{config.allLabel}</span>
            {hasCatalogData && !isInitialLoading && (
              <span className="zs-cat-count">{allProductsCount}</span>
            )}
          </button>
          {hierarchy.map(category => {
            const Icon = categoryIcon(category.name);
            const isSelected = selectedCategoryTokens.some(token => matchesCategoryToken(category, token));
            return (
              <button
                type="button"
                key={category.id}
                aria-pressed={isSelected}
                onClick={() => selectParentCategory(category.id)}
              >
                <Icon size={18} aria-hidden="true" />
                <span className="zs-cat-label">{category.name}</span>
                <span className="zs-cat-count">
                  {countMatches({ ...applied, category: category.id, subcategory: '' })}
                </span>
              </button>
            );
          })}
        </HorizontalNavScroller>
      )}

      {activeCategory && activeCategory.subcategories.length > 0 && (
        <HorizontalNavScroller
          shellClassName="zs-subcategories-shell"
          navClassName="zs-subcategories"
          ariaLabel={`${activeCategory.name} subcategories`}
          selectedKey={activeSubcategory?.id || `${activeCategory.id}:all`}
          prevLabel="Scroll subcategories left"
          nextLabel="Scroll subcategories right"
        >
          <button
            type="button"
            aria-pressed={!selectedSubcategoryTokens.length}
            onClick={() => selectSubcategory('')}
          >
            <span className="zs-sub-label">{`All ${activeCategory.name}`}</span>
            <span className="zs-sub-count">
              {countMatches({ ...applied, category: activeCategory.id, subcategory: '' })}
            </span>
          </button>
          {activeCategory.subcategories.map(sub => {
            const isSubSelected = selectedSubcategoryTokens.some(token => matchesSubcategoryToken(sub, token));
            return (
              <button
                type="button"
                key={sub.id}
                aria-pressed={isSubSelected}
                onClick={() => selectSubcategory(sub.id)}
              >
                <span className="zs-sub-label">{sub.name}</span>
                <span className="zs-sub-count">
                  {countMatches({ ...applied, category: activeCategory.id, subcategory: sub.id })}
                </span>
              </button>
            );
          })}
        </HorizontalNavScroller>
      )}

      {activeCategory && (
        <nav className="zs-breadcrumbs" aria-label="Breadcrumb">
          <ol className="zs-breadcrumb-list">
            <li>
              <button
                type="button"
                className="zs-breadcrumb-link"
                onClick={() => selectParentCategory('')}
              >
                {config.breadcrumbRoot}
              </button>
            </li>
            <li className="zs-breadcrumb-sep" aria-hidden="true">
              <ChevronRight size={14} />
              <span className="zs-sr"> / </span>
            </li>
            {activeSubcategory ? (
              <>
                <li>
                  <button
                    type="button"
                    className="zs-breadcrumb-link"
                    onClick={() => selectSubcategory('')}
                  >
                    {activeCategory.name}
                  </button>
                </li>
                <li className="zs-breadcrumb-sep" aria-hidden="true">
                  <ChevronRight size={14} />
                  <span className="zs-sr"> / </span>
                </li>
                <li>
                  <span className="zs-breadcrumb-current" aria-current="page">
                    {activeSubcategory.name}
                  </span>
                </li>
              </>
            ) : (
              <li>
                <span className="zs-breadcrumb-current" aria-current="page">
                  {activeCategory.name}
                </span>
              </li>
            )}
          </ol>
        </nav>
      )}

      <div className="zs-toolbar">
        <p role="status" aria-live="polite">
          {isInitialLoading
            ? 'Products'
            : error && !catalog.length
              ? 'Products unavailable'
              : `${filtered.length} ${filtered.length === 1 ? 'product' : 'products'}`}
        </p>
        <div className="zs-toolbar-controls">
          <button
            type="button"
            className="zs-filter-button"
            onClick={openPanel}
            aria-haspopup="dialog"
            aria-expanded={panelOpen}
          >
            <SlidersHorizontal size={18} aria-hidden="true" />
            <span>{activeAdvancedFilterCount > 0 ? `Filters (${activeAdvancedFilterCount})` : 'Filters'}</span>
          </button>
          <label className="zs-sort-control">
            <span className="zs-sr">Sort products</span>
            <select aria-label="Sort products" value={selectedSort} onChange={e => setSort(e.target.value)}>
              {sorts.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          </label>
        </div>
      </div>

      {chips.length > 0 && (
        <div className="zs-chips" aria-label="Applied filters">
          {chips.map(chip => (
            <button
              type="button"
              key={`${chip.key}:${chip.value}`}
              onClick={() => clearOne(chip.key, chip.value)}
              aria-label={`Remove ${chip.label} filter${chip.displayValue ? `: ${chip.displayValue}` : ''}`}
            >
              <span>
                {chip.label}
                {chip.displayValue ? `: ${chip.displayValue}` : ''}
              </span>
              <X size={14} aria-hidden="true" />
            </button>
          ))}
          <button type="button" className="zs-chips-clear" onClick={clearAppliedFilters}>
            Clear All
          </button>
        </div>
      )}

      {error && catalog.length > 0 && (
        <div className="zp-catalog-status" role="alert">
          <p>{error} Your previously loaded products are still available.</p>
          <button type="button" onClick={retry}>Retry products</button>
        </div>
      )}

      {error && !catalog.length && !isInitialLoading && (
        <CollectionComingSoon
          collection={config.collection}
          variant="error"
          errorMessage={error}
          onRetry={retry}
        />
      )}

      {isInitialLoading ? (
        <div className="zs-grid-wrap"><ProductGridSkeleton /></div>
      ) : pagedProducts.length > 0 ? (
        <div ref={gridRef} className="af-product-grid zs-grid" aria-busy={refreshing}>
          {pagedProducts.map(p => card(p, config.popular, false, config.showPromotionalBadge))}
        </div>
      ) : null}

      {!isInitialLoading && (!error || catalog.length > 0) && filtered.length === 0 && (
        (hasResettableFilters || Boolean(queryText.trim()) || (page === 'store' && collectionHasProducts))
          ? (
            <div className="af-empty zs-empty-state" role="status">
              <Search size={32} aria-hidden="true" />
              <h2>No matching products</h2>
              <p>
                {activeCategory
                  ? `No products match your selection in ${activeSubcategory ? `${activeCategory.name} › ${activeSubcategory.name}` : activeCategory.name}.`
                  : 'Try another search term or adjust your active filters.'}
              </p>
              {(hasResettableFilters || Boolean(queryText.trim())) && (
                <div className="zs-empty-actions">
                  {hasResettableFilters && (
                    <button type="button" onClick={clearAppliedFilters}>Clear All</button>
                  )}
                  {queryText.trim() && (
                    <button type="button" onClick={clearSearch}>Clear search</button>
                  )}
                  {hasResettableFilters && queryText.trim() && (
                    <button type="button" onClick={clearAllFiltersAndSearch}>Reset all</button>
                  )}
                </div>
              )}
            </div>
          )
          : <CollectionComingSoon collection={config.collection} variant="empty" />
      )}

      {!isInitialLoading && showPagination && (
        <ProductPagination
          currentPage={currentPage}
          totalPages={totalPages}
          totalItems={totalItems}
          pageSize={PRODUCTS_PER_PAGE}
          onPageChange={handlePageChange}
        />
      )}

      {allCategoriesOpen && (
        <AffiliateDialog
          title="All categories"
          hideTitle
          className="zs-all-categories-dialog"
          onClose={() => setAllCategoriesOpen(false)}
        >
          {titleId => (
            <div className="zs-all-cats-modal">
              <header className="zs-all-cats-header">
                <h2 id={titleId}>All categories ({hierarchy.length})</h2>
              </header>
              <div className="zs-all-cats-search">
                <label className="zs-search">
                  <Search size={18} aria-hidden="true" />
                  <input
                    type="search"
                    aria-label="Filter categories"
                    placeholder="Find a category or subcategory"
                    value={categoryFilterText}
                    onChange={e => setCategoryFilterText(e.target.value)}
                  />
                </label>
              </div>
              <div className="zs-all-cats-list">
                {filteredModalCategories.length ? filteredModalCategories.map(cat => {
                  const Icon = categoryIcon(cat.name);
                  const isSelected = selectedCategoryTokens.some(token => matchesCategoryToken(cat, token));
                  return (
                    <div key={cat.id} className="zs-all-cat-item">
                      <button
                        type="button"
                        className={`zs-all-cat-btn ${isSelected ? 'is-selected' : ''}`.trim()}
                        onClick={() => {
                          selectParentCategory(cat.id);
                          setAllCategoriesOpen(false);
                        }}
                      >
                        <Icon size={18} aria-hidden="true" />
                        <span>{cat.name}</span>
                        <span className="zs-cat-count">{cat.count}</span>
                      </button>
                      {cat.subcategories.length > 0 && (
                        <div className="zs-all-cat-subs">
                          {cat.subcategories.map(sub => (
                            <button
                              key={sub.id}
                              type="button"
                              onClick={() => {
                                commit({ ...applied, category: cat.id, subcategory: sub.id });
                                setAllCategoriesOpen(false);
                              }}
                            >
                              {sub.name} ({sub.count})
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                }) : (
                  <p className="zs-filter-note">No categories match &ldquo;{categoryFilterText}&rdquo;.</p>
                )}
              </div>
            </div>
          )}
        </AffiliateDialog>
      )}

      {panelOpen && (
        <AffiliateDialog
          title="Filter products"
          hideTitle
          className="zs-filter-dialog"
          onClose={() => setPanelOpen(false)}
        >
          {titleId => (
            <form onSubmit={apply} noValidate>
              <header className="zs-filter-header">
                <h2 id={titleId}>Filter products</h2>
              </header>

              <div className="zs-filter-content">
                <FilterSection title="Categories" initiallyOpen>
                  {hierarchy.length ? hierarchy.map(category => renderFacet('category', category.id, category.name))
                    : <p className="zs-filter-note">No categories available.</p>}
                </FilterSection>

                {categoryGroups.some(category => category.subcategories.length > 0) && (
                  <FilterSection title="Subcategories" initiallyOpen={selectedDraftCategories.length > 0}>
                    {categoryGroups.filter(category => category.subcategories.length > 0).map(category => (
                      <fieldset className="zs-subcategory-group" key={category.id}>
                        <legend>{category.name}</legend>
                        {category.subcategories.map(sub => renderFacet('subcategory', sub.id, sub.name))}
                      </fieldset>
                    ))}
                  </FilterSection>
                )}

                {commissionOptions.types.length > 0 && (
                  <FilterSection title="Commission">
                    {commissionOptions.types.map(type => renderFacet('commissionType', type.value, type.label))}
                    {commissionOptions.hasPercentage && draft.commissionType !== 'fixed' && (
                      <div className="zs-commission-range">
                        <p className="zs-filter-hint">Percentage commission rate (%)</p>
                        <div className="zs-range">
                          <label>
                            Minimum (%)
                            <input
                              type="number"
                              min="0"
                              max="100"
                              step="0.01"
                              inputMode="decimal"
                              placeholder={commissionOptions.minRate !== null ? `From ${commissionOptions.minRate}%` : 'From 0%'}
                              value={draft.minCommission === null ? '' : String(draft.minCommission)}
                              onKeyDown={blockNegativeKey}
                              onChange={e => handleNumberInput('minCommission', e.target.value, 100)}
                            />
                          </label>
                          <label>
                            Maximum (%)
                            <input
                              type="number"
                              min="0"
                              max="100"
                              step="0.01"
                              inputMode="decimal"
                              placeholder={commissionOptions.maxRate !== null ? `Up to ${commissionOptions.maxRate}%` : 'Up to 100%'}
                              value={draft.maxCommission === null ? '' : String(draft.maxCommission)}
                              onKeyDown={blockNegativeKey}
                              onChange={e => handleNumberInput('maxCommission', e.target.value, 100)}
                            />
                          </label>
                        </div>
                      </div>
                    )}
                  </FilterSection>
                )}

                {hasEarnings && (
                  <FilterSection title="Potential earnings (₹)">
                    <div className="zs-range">
                      <label>
                        Minimum
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          inputMode="decimal"
                          placeholder="From ₹0"
                          value={draft.minEarnings === null ? '' : String(draft.minEarnings)}
                          onKeyDown={blockNegativeKey}
                          onChange={e => handleNumberInput('minEarnings', e.target.value)}
                        />
                      </label>
                      <label>
                        Maximum
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          inputMode="decimal"
                          placeholder="No limit"
                          value={draft.maxEarnings === null ? '' : String(draft.maxEarnings)}
                          onKeyDown={blockNegativeKey}
                          onChange={e => handleNumberInput('maxEarnings', e.target.value)}
                        />
                      </label>
                    </div>
                  </FilterSection>
                )}

                {priceBounds.count > 0 && (
                  <FilterSection title="Price range (₹)">
                    {priceBounds.hasRange ? (
                      <div className="zs-dual-slider">
                        <div className="zs-dual-slider-track" role="group" aria-label="Price range slider">
                          <span className="zs-dual-slider-rail" aria-hidden="true" />
                          <span
                            className="zs-dual-slider-fill"
                            aria-hidden="true"
                            style={{ left: `${minPct}%`, width: `${Math.max(0, maxPct - minPct)}%` }}
                          />
                          <input
                            type="range"
                            min={priceBounds.min}
                            max={priceBounds.max}
                            step="0.01"
                            aria-label="Minimum price slider"
                            aria-valuetext={productMoney(sliderMin)}
                            value={sliderMin}
                            style={{ zIndex: prioritizeMinThumb ? 3 : 2 }}
                            onChange={e => handleSliderChange('minPrice', e.target.value)}
                          />
                          <input
                            type="range"
                            min={priceBounds.min}
                            max={priceBounds.max}
                            step="0.01"
                            aria-label="Maximum price slider"
                            aria-valuetext={productMoney(sliderMax)}
                            value={sliderMax}
                            style={{ zIndex: prioritizeMinThumb ? 2 : 3 }}
                            onChange={e => handleSliderChange('maxPrice', e.target.value)}
                          />
                        </div>
                        <div className="zs-dual-slider-bounds" aria-hidden="true">
                          <span>{productMoney(priceBounds.min)}</span>
                          <span>{productMoney(priceBounds.max)}</span>
                        </div>
                      </div>
                    ) : null}

                    <div className="zs-range">
                      <label>
                        Minimum
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          inputMode="decimal"
                          placeholder={`From ${productMoney(priceBounds.min)}`}
                          value={draft.minPrice === null ? '' : String(draft.minPrice)}
                          onKeyDown={blockNegativeKey}
                          onChange={e => handleNumberInput('minPrice', e.target.value)}
                        />
                      </label>
                      <label>
                        Maximum
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          inputMode="decimal"
                          placeholder={`Up to ${productMoney(priceBounds.max)}`}
                          value={draft.maxPrice === null ? '' : String(draft.maxPrice)}
                          onKeyDown={blockNegativeKey}
                          onChange={e => handleNumberInput('maxPrice', e.target.value)}
                        />
                      </label>
                    </div>
                  </FilterSection>
                )}

                {discountOptions.length > 0 && (
                  <FilterSection title="Customer discount">
                    <div className="zs-discount-chips" role="group" aria-label="Minimum discount options">
                      {discountOptions.map(option => (
                        <button
                          key={option.value}
                          type="button"
                          className="zs-discount-chip"
                          aria-pressed={draft.minDiscount === option.value}
                          onClick={() => toggleDiscountChip(option.value)}
                        >
                          <span>{option.label}</span>
                          <span className="zs-chip-count">{facetCount('minDiscount', option.value)}</span>
                        </button>
                      ))}
                    </div>
                  </FilterSection>
                )}

                {offerKeys.length > 0 && (
                  <FilterSection title="Offers">
                    {offerKeys.map(key => (
                      <FacetRow
                        key={key}
                        name={filterLabels[key]}
                        count={facetCount(key, true)}
                        checked={draft[key]}
                        onChange={() => setDraft(current => ({ ...current, [key]: !current[key] }))}
                      />
                    ))}
                  </FilterSection>
                )}

                {availabilityOptions.length > 0 && (
                  <FilterSection title="Availability">
                    {availabilityOptions.map(id => renderFacet('availability', id, availabilityLabels[id]))}
                  </FilterSection>
                )}

                {brands.length > 1 && (
                  <FilterSection title="Brands">
                    {brands.map(([id, name]) => renderFacet('brand', id, name))}
                  </FilterSection>
                )}

                {draftError && (
                  <p className="zs-filter-error" role="alert">{draftError}</p>
                )}
              </div>

              <footer className="zs-filter-footer">
                <button type="button" className="zs-filter-reset" onClick={() => setDraft(EMPTY_FILTER_DRAFT)}>
                  Clear All
                </button>
                <button type="submit" className="zs-filter-apply" disabled={Boolean(draftError)}>
                  <span aria-live="polite">{formatProductCountLabel(draftMatchCount)}</span>
                </button>
              </footer>
            </form>
          )}
        </AffiliateDialog>
      )}
    </section>
  );
}
