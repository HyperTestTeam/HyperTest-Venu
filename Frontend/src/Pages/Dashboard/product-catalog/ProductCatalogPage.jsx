import { createElement, useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  Armchair,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronUp,
  ChevronRight,
  Footprints,
  Gem,
  Home,
  LayoutGrid,
  Package,
  Search,
  Smartphone,
  Shirt,
  SlidersHorizontal,
  Sparkles,
  Tag,
  Watch,
  X,
} from 'lucide-react';
import AffiliateDialog from '../components/AffiliateDialog';
import ProductSortMenu from './components/ProductSortMenu';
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

const storeCategoryIcons = [
  [/\b(fashion|clothing|apparel|women|men|kids)\b/i, Shirt],
  [/electronic|smartphone|phone|mobile|computer|laptop|tablet/i, Smartphone],
  [/accessor|jewel|watch/i, Watch],
  [/footwear|shoe|sandal/i, Footprints],
  [/home|living|decor|kitchen|furniture/i, Armchair],
];

function categoryIcon(name, storeIcons = false) {
  if (storeIcons) return storeCategoryIcons.find(([pattern]) => pattern.test(name))?.[1] || Package;
  if (/jewel|accessor|watch/i.test(name)) return Gem;
  if (/fashion|clothing|apparel|women|men|kids/i.test(name)) return Shirt;
  if (/beauty|personal|cosmetic|skincare/i.test(name)) return Sparkles;
  if (/home|living|decor|kitchen/i.test(name)) return Home;
  if (/footwear|shoe|sandal/i.test(name)) return Footprints;
  return Tag;
}

function CategoryIcon({ name, size = 18, storeIcons = false }) {
  const Icon = categoryIcon(name, storeIcons);
  return createElement(Icon, { size, strokeWidth: 2, 'aria-hidden': true });
}

function CatalogCategoryRow({ label, icon, selected, onSelect, store = false, nested = false, count, expanded = false, submenuId, onToggle }) {
  const expandable = Boolean(onToggle);
  const selectionProps = store ? { 'aria-pressed': selected } : { role: 'option', 'aria-selected': selected };
  const content = (
    <>
      {icon}
      <span className="zs-category-label" title={store ? undefined : label}>{label}</span>
      {!store && <span className="zs-menu-count">{count}</span>}
      {!store && !expandable && (
        <span className="zs-category-indicator" aria-hidden="true">
          {selected && <Check size={16} strokeWidth={2} />}
        </span>
      )}
    </>
  );
  const selectionButton = (
    <button
      type="button"
      className={`${expandable ? 'zs-category-option-main' : 'zs-category-option'}${nested ? ' zs-category-suboption' : ''}${selected ? ' is-selected' : ''}`}
      {...selectionProps}
      onClick={onSelect}
    >
      {content}
    </button>
  );
  if (!expandable) return selectionButton;
  return (
    <div className={`zs-category-menu-row${selected ? ' is-selected' : ''}`}>
      {selectionButton}
      <button
        type="button"
        className="zs-category-expand"
        aria-label={`${expanded ? 'Collapse' : 'Expand'} ${label} subcategories`}
        aria-expanded={expanded}
        aria-controls={submenuId}
        onClick={onToggle}
      >
        {store && !expanded
          ? <ChevronRight key="collapsed" size={18} strokeWidth={2} aria-hidden="true" />
          : <ChevronDown key="expanded" size={store ? 18 : 16} strokeWidth={2} aria-hidden="true" />}
      </button>
    </div>
  );
}

// Reveal an option within the menu without scrolling dashboard ancestors.
function revealCategoryMenuItem(item, menu) {
  if (!item || !menu) return;
  const scrollArea = menu.querySelector('.zs-category-menu-scroll') || menu;
  const itemBounds = item.getBoundingClientRect();
  const menuBounds = scrollArea.getBoundingClientRect();
  const inset = parseFloat(getComputedStyle(scrollArea).paddingBlockStart) || 0;
  if (itemBounds.top < menuBounds.top + inset) {
    scrollArea.scrollTop += itemBounds.top - menuBounds.top - inset;
  } else if (itemBounds.bottom > menuBounds.bottom - inset) {
    scrollArea.scrollTop += itemBounds.bottom - menuBounds.bottom + inset;
  }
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
      {count !== undefined && <span className="zs-facet-count" aria-label={`${count} products`}>{count}</span>}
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
    if (!activeEl) return;
    const trackBounds = el.getBoundingClientRect();
    const activeBounds = activeEl.getBoundingClientRect();
    const left = activeBounds.left < trackBounds.left
      ? activeBounds.left - trackBounds.left
      : activeBounds.right > trackBounds.right ? activeBounds.right - trackBounds.right : 0;
    if (left) el.scrollBy({ left, behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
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
  const compactCategoryNavigation = ['store', 'flash-deals', 'most-shared', 'top-deals', 'smart-affiliate'].includes(config.page);
  const categoryIconSize = compactCategoryNavigation ? 20 : 16;
  const categoryActionSize = compactCategoryNavigation ? 18 : 16;
  const [panelOpen, setPanelOpen] = useState(false);
  const [categoryMenuOpen, setCategoryMenuOpen] = useState(false);
  const [expandedCategoryIds, setExpandedCategoryIds] = useState(() => new Set());
  const [allCategoriesOpen, setAllCategoriesOpen] = useState(false);
  const [categoryFilterText, setCategoryFilterText] = useState('');
  const [draft, setDraft] = useState(EMPTY_FILTER_DRAFT);
  const gridRef = useRef(null);
  const categoryMenuRef = useRef(null);
  const categoryTriggerRef = useRef(null);
  const categoryMenuId = useId();

  const closeCategoryMenu = useCallback(() => {
    setCategoryMenuOpen(false);
    categoryTriggerRef.current?.focus({ preventScroll: true });
  }, []);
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

  useEffect(() => {
    if (!categoryMenuOpen) return undefined;
    const updateMenuBounds = () => {
      const picker = categoryMenuRef.current;
      const trigger = categoryTriggerRef.current;
      if (!picker || !trigger) return;
      const bounds = trigger.getBoundingClientRect();
      const header = document.querySelector('.af-header');
      const nav = document.querySelector('.af-bottom');
      const headerBottom = header?.getBoundingClientRect().bottom || 0;
      const navBounds = nav?.getBoundingClientRect();
      const navPosition = nav ? getComputedStyle(nav).position : '';
      const hasFixedBottomNav = navBounds?.height && (navPosition === 'fixed' || navPosition === 'sticky') && navBounds.top > 0;
      const viewportBottom = hasFixedBottomNav ? Math.min(window.innerHeight, navBounds.top) : window.innerHeight;
      const gap = 6;
      const edgePad = 8;
      const below = viewportBottom - bounds.bottom - gap - edgePad;
      const above = bounds.top - headerBottom - gap - edgePad;
      const openUpward = below < 180 && above > below;
      const availableHeight = Math.max(44, Math.floor(openUpward ? above : below));
      let maxHeight = Math.min(compactCategoryNavigation ? 400 : 380, Math.max(44, window.innerHeight - 140), availableHeight);
      const menu = picker.querySelector('.zs-category-menu');
      const scrollArea = menu?.querySelector('.zs-category-menu-scroll');
      if (compactCategoryNavigation && menu && scrollArea) {
        const menuBounds = menu.getBoundingClientRect();
        const menuStyle = getComputedStyle(menu);
        const bottomInset = parseFloat(menuStyle.paddingBottom) + parseFloat(menuStyle.borderBottomWidth);
        const rowEnds = [...menu.querySelectorAll('.zs-category-menu-row, .zs-category-option, .zs-view-all-cats-btn')]
          .filter(row => row.getClientRects().length > 0)
          .map(row => Math.ceil(row.getBoundingClientRect().bottom - menuBounds.top + scrollArea.scrollTop + bottomInset))
          .filter(height => height <= maxHeight);
        // Prefer a complete final visible row; tiny viewports still use all available space.
        if (rowEnds.length) maxHeight = Math.max(...rowEnds);
      }
      picker.style.setProperty('--zs-menu-max-height', `${maxHeight}px`);
      picker.style.setProperty('--zs-menu-top-position', openUpward ? 'auto' : `calc(100% + ${gap}px)`);
      picker.style.setProperty('--zs-menu-bottom-position', openUpward ? `calc(100% + ${gap}px)` : 'auto');
    };
    updateMenuBounds();
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(updateMenuBounds) : null;
    if (categoryTriggerRef.current) observer?.observe(categoryTriggerRef.current);
    if (categoryMenuRef.current) observer?.observe(categoryMenuRef.current);
    const menu = categoryMenuRef.current?.querySelector('.zs-category-menu');
    if (menu) observer?.observe(menu);
    window.addEventListener('resize', updateMenuBounds);
    window.addEventListener('scroll', updateMenuBounds, true);
    const closeOnOutsidePointer = event => {
      if (!categoryMenuRef.current?.contains(event.target)) closeCategoryMenu();
    };
    const closeOnEscape = event => {
      if (event.key === 'Escape') {
        event.preventDefault();
        closeCategoryMenu();
      }
    };
    document.addEventListener('pointerdown', closeOnOutsidePointer);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', updateMenuBounds);
      window.removeEventListener('scroll', updateMenuBounds, true);
      document.removeEventListener('pointerdown', closeOnOutsidePointer);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [categoryMenuOpen, closeCategoryMenu, compactCategoryNavigation, expandedCategoryIds, catalog]);

  const handleCategoryMenuKeyDown = event => {
    const items = [...event.currentTarget.querySelectorAll('button')]
      .filter(item => item.getClientRects().length > 0);
    if (!items.length) return;
    const current = items.indexOf(document.activeElement);
    let next = current;
    if (event.key === 'ArrowDown') next = (current + 1 + items.length) % items.length;
    if (event.key === 'ArrowUp') next = (current - 1 + items.length) % items.length;
    if (event.key === 'Home') next = 0;
    if (event.key === 'End') next = items.length - 1;
    if (next !== current) {
      event.preventDefault();
      items[next]?.focus({ preventScroll: true });
      revealCategoryMenuItem(items[next], event.currentTarget);
    }
  };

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
  const categoryTriggerLabel = compactCategoryNavigation && activeCategory && activeSubcategory
    ? `${activeCategory.name} / ${activeSubcategory.name}`
    : activeCategory?.name || config.allLabel;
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

  const prepareCategoryMenuOpen = () => {
    if (compactCategoryNavigation && !selectedCategoryTokens.length) {
      setExpandedCategoryIds(new Set());
    } else if (activeCategory?.id && activeSubcategory?.id) {
      setExpandedCategoryIds(current => compactCategoryNavigation
        ? new Set([activeCategory.id])
        : new Set([...current, activeCategory.id]));
    }
  };

  const revealSelectedCategory = () => {
    const menu = categoryMenuRef.current?.querySelector('.zs-category-menu');
    const selected = menu?.querySelector('.zs-category-suboption:is([aria-selected="true"], [aria-pressed="true"])')
      || menu?.querySelector('[aria-selected="true"], [aria-pressed="true"]');
    revealCategoryMenuItem(selected, menu);
    return selected;
  };

  const selectParentCategory = categoryId => {
    if (compactCategoryNavigation && !categoryId) setExpandedCategoryIds(new Set());
    commit({
      ...applied,
      category: categoryId || '',
      subcategory: '',
    });
  };

  const selectSubcategory = (subcategoryId, categoryId = activeCategory?.id) => {
    if (!categoryId) return;
    if (subcategoryId) {
      setExpandedCategoryIds(current => {
        if (compactCategoryNavigation) return new Set([categoryId]);
        if (current.has(categoryId)) return current;
        const next = new Set(current);
        next.add(categoryId);
        return next;
      });
    }
    commit({
      ...applied,
      category: categoryId,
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
      count={compactCategoryNavigation && ['category', 'subcategory'].includes(key) ? undefined : facetCount(key, id)}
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

  const allProductsCount = compactCategoryNavigation ? undefined : countMatches({ ...applied, category: '', subcategory: '' });
  const totalScopedCount = baseCatalog.length;
  const displayedChips = useMemo(() => (
    queryText.trim()
      ? [{ key: 'q', value: queryText, label: filterLabels.q, displayValue: queryText.trim() }, ...chips]
      : chips
  ), [queryText, chips]);
  const hasAnyResettableFilter = hasResettableFilters || Boolean(queryText.trim());
  const collectionHasProducts = page === 'store'
    ? totalScopedCount > 0
    : filtered.length > 0 || hasResettableFilters || Boolean(queryText.trim());
  const normalizedCategoryFilter = normalizeSearchText(categoryFilterText);
  const filteredModalCategories = normalizedCategoryFilter
    ? hierarchy.filter(cat =>
        normalizeSearchText(cat.name).includes(normalizedCategoryFilter)
        || cat.subcategories.some(sub => normalizeSearchText(sub.name).includes(normalizedCategoryFilter)),
      )
    : hierarchy;

  return (
    <section className={`zs-store${compactCategoryNavigation ? ' zs-catalog--compact-categories' : ''}`} aria-labelledby="zs-store-title">
      <header className="zs-heading">
        {compactCategoryNavigation ? <h1 id="zs-store-title">{config.title}</h1> : (
        <div className="zs-heading-row">
          <h1 id="zs-store-title">{config.title}</h1>
          <p className="zs-heading-count" role="status" aria-live="polite">
            {refreshing && catalog.length > 0 && <MotionArtwork kind="refresh" size={18} />}
            {isInitialLoading
              ? 'Loading products'
              : error && !catalog.length
                ? 'Products unavailable'
                : `${filtered.length} ${filtered.length === 1 ? 'product' : 'products'}${refreshing && catalog.length > 0 ? ' · Updating' : ''}`}
          </p>
        </div>
        )}
        <p>{config.subtitle}</p>
      </header>

      <div className="zs-discovery-toolbar">
        <div className="zs-category-picker" ref={categoryMenuRef} onBlur={event => {
          if (!event.currentTarget.contains(event.relatedTarget)) setCategoryMenuOpen(false);
        }}>
          <button
            type="button"
            className="zs-category-trigger"
            ref={categoryTriggerRef}
            aria-haspopup={compactCategoryNavigation ? undefined : 'listbox'}
            aria-expanded={categoryMenuOpen}
            aria-controls={categoryMenuId}
            aria-label={compactCategoryNavigation ? `Category: ${categoryTriggerLabel}` : undefined}
            title={compactCategoryNavigation ? undefined : activeCategory?.name || config.allLabel}
            onKeyDown={event => {
              if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
                event.preventDefault();
                prepareCategoryMenuOpen();
                setCategoryMenuOpen(true);
                requestAnimationFrame(() => {
                  const menuEl = categoryMenuRef.current?.querySelector('.zs-category-menu');
                  const selectedEl = revealSelectedCategory();
                  const items = [...(menuEl?.querySelectorAll('button') || [])]
                    .filter(item => item.getClientRects().length > 0);
                  if (event.key === 'ArrowUp') {
                    items[items.length - 1]?.focus({ preventScroll: true });
                    revealCategoryMenuItem(items[items.length - 1], menuEl);
                  } else {
                    (selectedEl || items[0])?.focus({ preventScroll: true });
                  }
                });
              }
            }}
            onClick={() => {
              if (!categoryMenuOpen) {
                prepareCategoryMenuOpen();
                requestAnimationFrame(revealSelectedCategory);
              }
              setCategoryMenuOpen(open => !open);
            }}
          >
            {activeCategory
              ? <CategoryIcon name={activeCategory.name} size={categoryIconSize} storeIcons={compactCategoryNavigation} />
              : <LayoutGrid size={categoryIconSize} strokeWidth={2} aria-hidden="true" />}
            <span className="zs-category-trigger-label">{categoryTriggerLabel}</span>
            {compactCategoryNavigation && categoryMenuOpen
              ? <ChevronUp size={categoryActionSize} strokeWidth={2} aria-hidden="true" />
              : <ChevronDown size={categoryActionSize} strokeWidth={2} aria-hidden="true" />}
          </button>
          <div
            id={categoryMenuId}
            className="zs-category-menu"
            role={compactCategoryNavigation ? 'group' : 'listbox'}
            aria-label="Choose a category"
            aria-hidden={!categoryMenuOpen}
            hidden={!categoryMenuOpen}
            onKeyDown={handleCategoryMenuKeyDown}
          >
            <div className="zs-category-menu-scroll">
              <CatalogCategoryRow
                label={config.allLabel}
                icon={<LayoutGrid size={categoryIconSize} strokeWidth={2} aria-hidden="true" />}
                selected={!selectedCategoryTokens.length}
                store={compactCategoryNavigation}
                count={allProductsCount}
                onSelect={() => { selectParentCategory(''); closeCategoryMenu(); }}
              />
              {hierarchy.map(category => {
                const isSelected = selectedCategoryTokens.some(token => matchesCategoryToken(category, token))
                  && (!compactCategoryNavigation || !selectedSubcategoryTokens.length);
                const isExpanded = expandedCategoryIds.has(category.id);
                const hasSubcategories = category.subcategories.length > 0;
                const submenuId = `${categoryMenuId}-sub-${encodeURIComponent(category.id)}`;
                return (
                  <div key={category.id} className="zs-category-menu-group">
                    <CatalogCategoryRow
                      label={category.name}
                      icon={<CategoryIcon name={category.name} size={categoryIconSize} storeIcons={compactCategoryNavigation} />}
                      selected={isSelected}
                      store={compactCategoryNavigation}
                      count={compactCategoryNavigation ? undefined : countMatches({ ...applied, category: category.id, subcategory: '' })}
                      expanded={isExpanded}
                      submenuId={submenuId}
                      onSelect={() => { selectParentCategory(category.id); closeCategoryMenu(); }}
                      onToggle={hasSubcategories ? () => setExpandedCategoryIds(current => {
                        if (compactCategoryNavigation) return current.has(category.id) ? new Set() : new Set([category.id]);
                        const next = new Set(current);
                        if (next.has(category.id)) next.delete(category.id); else next.add(category.id);
                        return next;
                      }) : undefined}
                    />
                    {hasSubcategories && (
                      <div id={submenuId} hidden={!isExpanded} className="zs-category-submenu" role="group" aria-label={`${category.name} subcategories`}>
                        {category.subcategories.map(sub => {
                          const isSubSelected = compactCategoryNavigation
                            ? selectedCategoryTokens.some(token => matchesCategoryToken(category, token))
                              && selectedSubcategoryTokens.some(token => matchesSubcategoryToken(sub, token))
                            : activeCategory?.id === category.id && activeSubcategory?.id === sub.id;
                          return (
                            <CatalogCategoryRow
                              key={sub.id}
                              label={sub.name}
                              icon={compactCategoryNavigation ? null : <span className="zs-subcategory-marker" aria-hidden="true" />}
                              nested
                              selected={isSubSelected}
                              store={compactCategoryNavigation}
                              count={compactCategoryNavigation ? undefined : countMatches({ ...applied, category: category.id, subcategory: sub.id })}
                              onSelect={() => { selectSubcategory(sub.id, category.id); closeCategoryMenu(); }}
                            />
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
              {hierarchy.length >= 12 && (
                <button
                  type="button"
                  role={compactCategoryNavigation ? undefined : 'option'}
                  aria-selected={compactCategoryNavigation ? undefined : false}
                  className="zs-view-all-cats-btn"
                  onClick={() => {
                    setCategoryFilterText('');
                    setAllCategoriesOpen(true);
                    closeCategoryMenu();
                  }}
                >
                  {`View all (${hierarchy.length})`}
                </button>
              )}
            </div>
          </div>
        </div>

        <label className="zs-search">
          <Search size={19} aria-hidden="true" />
          <input
            type="search"
            aria-label={config.searchAriaLabel}
            placeholder="Search products..."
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

        <button
          type="button"
          className={`zs-filter-button ${activeAdvancedFilterCount > 0 ? 'is-active' : ''}`.trim()}
          onClick={openPanel}
          aria-haspopup="dialog"
          aria-expanded={panelOpen}
          aria-label={activeAdvancedFilterCount > 0 ? `Filters (${activeAdvancedFilterCount} active)` : 'Filters'}
          title={activeAdvancedFilterCount > 0 ? `Filters (${activeAdvancedFilterCount})` : 'Filters'}
        >
          <SlidersHorizontal size={18} aria-hidden="true" />
          <span>{activeAdvancedFilterCount > 0 ? `Filters (${activeAdvancedFilterCount})` : 'Filters'}</span>
        </button>
        <ProductSortMenu options={sorts} value={selectedSort} onChange={setSort} />
      </div>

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
            {!compactCategoryNavigation && <span className="zs-sub-count">
              {countMatches({ ...applied, category: activeCategory.id, subcategory: '' })}
            </span>}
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
                {!compactCategoryNavigation && <span className="zs-sub-count">
                  {countMatches({ ...applied, category: activeCategory.id, subcategory: sub.id })}
                </span>}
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

      {displayedChips.length > 0 && (
        <div className="zs-chips" aria-label="Applied filters">
          {displayedChips.map(chip => (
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
          {hasAnyResettableFilter && (
            <button
              type="button"
              className="zs-chips-clear"
              onClick={queryText.trim() ? clearAllFiltersAndSearch : clearAppliedFilters}
            >
              Clear All
            </button>
          )}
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
        <LoadingFeedback
          scope="page"
          kind={page === 'store' ? 'products' : 'deals'}
          label={page === 'store' ? 'Loading products…' : 'Loading deals…'}
        />
      ) : pagedProducts.length > 0 ? (
        <div ref={gridRef} className="af-product-grid zs-grid" aria-busy={refreshing}>
          {pagedProducts.map(p => card(p, config.popular, false, config.showPromotionalBadge))}
        </div>
      ) : null}

      {!isInitialLoading && (!error || catalog.length > 0) && filtered.length === 0 && (
        (hasResettableFilters || Boolean(queryText.trim()) || (page === 'store' && collectionHasProducts))
          ? (
            <div className="af-empty zs-empty-state" role="status">
              <MotionArtwork kind="noResults" size={64} />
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
          : <CollectionComingSoon
              collection={config.collection}
              variant={page === 'most-shared' && catalog.length > 0 && !catalog.some(p => Number.isFinite(p.shares)) ? 'unsupported' : 'empty'}
            />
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
          className={`zs-all-categories-dialog${compactCategoryNavigation ? ' zs-catalog-categories-dialog' : ''}`}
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
                  const Icon = categoryIcon(cat.name, compactCategoryNavigation);
                  const isSelected = selectedCategoryTokens.some(token => matchesCategoryToken(cat, token))
                    && (!compactCategoryNavigation || !selectedSubcategoryTokens.length);
                  return (
                    <div key={cat.id} className="zs-all-cat-item">
                      <button
                        type="button"
                        className={`zs-all-cat-btn ${isSelected ? 'is-selected' : ''}`.trim()}
                        aria-pressed={compactCategoryNavigation ? isSelected : undefined}
                        onClick={() => {
                          selectParentCategory(cat.id);
                          setAllCategoriesOpen(false);
                        }}
                      >
                        <Icon size={compactCategoryNavigation ? 20 : 18} strokeWidth={2} aria-hidden="true" />
                        <span>{cat.name}</span>
                        {!compactCategoryNavigation && <span className="zs-cat-count">{cat.count}</span>}
                      </button>
                      {cat.subcategories.length > 0 && (
                        <div className="zs-all-cat-subs">
                          {cat.subcategories.map(sub => {
                            const isSelectedSub = compactCategoryNavigation
                              && selectedCategoryTokens.some(token => matchesCategoryToken(cat, token))
                              && selectedSubcategoryTokens.some(token => matchesSubcategoryToken(sub, token));
                            return (
                            <button
                              key={sub.id}
                              type="button"
                              className={isSelectedSub ? 'is-selected' : undefined}
                              aria-pressed={compactCategoryNavigation ? isSelectedSub : undefined}
                              onClick={() => {
                                selectSubcategory(sub.id, cat.id);
                                setAllCategoriesOpen(false);
                              }}
                            >
                              <span>{sub.name}{!compactCategoryNavigation && ` (${sub.count})`}</span>
                            </button>
                            );
                          })}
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
import { LoadingFeedback, MotionArtwork } from '../../../Components/Loading/LoadingFeedback';
