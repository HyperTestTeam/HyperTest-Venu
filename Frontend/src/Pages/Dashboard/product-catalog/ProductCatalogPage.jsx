import { useMemo, useState } from 'react';
import { Search, SlidersHorizontal, X, LayoutGrid, Shirt, Tag, Sparkles, Home, Footprints } from 'lucide-react';
import AffiliateDialog from '../components/AffiliateDialog';
import { ProductGridSkeleton } from './components/ProductCardSkeleton';
import CollectionComingSoon from './components/CollectionComingSoon';
import { productMoney } from './components/productPresentation';
import {
  extractCatalogCategories,
  supportedCatalogSorts,
  isActiveFlashDeal,
  isCatalogProductEligible,
} from '../services/productCatalogService';
import {
  EMPTY_FILTER_DRAFT,
  applyFilterDraft,
  buildCategoryHierarchy,
  buildDiscountOptions,
  clampMaxSliderValue,
  clampMinSliderValue,
  computePriceBounds,
  formatProductCountLabel,
  getSubcategoriesForSelection,
  parseDraftFromParams,
  resetFilterParams,
  roundPrice,
  selectStoreProducts,
  validateFilterDraft,
} from './storeFilterHelpers';
import './store-discovery.css';

const titles = {
  store: 'Zaylo Store',
  'flash-deals': 'Flash deals',
  'most-shared': 'Most shared deals',
  'top-deals': 'Today’s top deals',
  'smart-affiliate': 'Find your next great share',
};

const filterLabels = {
  q: 'Search',
  category: 'Category',
  brand: 'Brand',
  subcategory: 'Subcategory',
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

function categoryIcon(name) {
  if (/fashion|clothing|women|men|kids/i.test(name)) return Shirt;
  if (/beauty|personal/i.test(name)) return Sparkles;
  if (/home|living/i.test(name)) return Home;
  if (/footwear|shoe/i.test(name)) return Footprints;
  return Tag;
}

function blockNegativeKey(event) {
  if (['-', '+', 'e', 'E'].includes(event.key)) {
    event.preventDefault();
  }
}

export default function ProductCatalogPage({
  page,
  catalog = [],
  filtered = [],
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
  const [panelOpen, setPanelOpen] = useState(false);
  const [draft, setDraft] = useState(EMPTY_FILTER_DRAFT);
  const [pagination, setPagination] = useState({ key: '', limit: 24 });
  const paramsKey = params.toString();
  const limit = pagination.key === paramsKey ? pagination.limit : 24;

  const categories = useMemo(() => extractCatalogCategories(catalog), [catalog]);
  const eligibleCatalog = useMemo(() => catalog.filter(isCatalogProductEligible), [catalog]);
  const baseCatalog = useMemo(() => (
    page === 'store' ? eligibleCatalog : selectStoreProducts(eligibleCatalog, { page })
  ), [eligibleCatalog, page]);

  const priceBounds = useMemo(() => computePriceBounds(baseCatalog), [baseCatalog]);
  const hierarchy = useMemo(() => buildCategoryHierarchy(baseCatalog), [baseCatalog]);
  const selectedCategories = useMemo(
    () => String(draft.category || '').split(',').filter(Boolean),
    [draft.category],
  );
  const selectedSubcategories = useMemo(
    () => String(draft.subcategory || '').split(',').filter(Boolean),
    [draft.subcategory],
  );
  const selectedBrands = useMemo(
    () => String(draft.brand || '').split(',').filter(Boolean),
    [draft.brand],
  );
  const subcategories = useMemo(
    () => getSubcategoriesForSelection(hierarchy, selectedCategories),
    [hierarchy, selectedCategories],
  );
  const brands = useMemo(
    () => [...new Set(baseCatalog.map(p => p.brand).filter(Boolean))].sort(),
    [baseCatalog],
  );
  const discountOptions = useMemo(() => buildDiscountOptions(baseCatalog), [baseCatalog]);

  const queryText = params.get('q') || '';
  const sorts = supportedCatalogSorts(catalog, queryText);
  const selectedSort = sorts.some(o => o.value === sort) ? sort : 'featured';

  const capabilities = useMemo(() => ({
    earnings: baseCatalog.some(p => p.rate > 0),
    flash: page !== 'flash-deals' && baseCatalog.some(p => isActiveFlashDeal(p)),
    trending: baseCatalog.some(p => p.isTrending),
    top: page !== 'top-deals' && baseCatalog.some(p => p.isTodayTopDeal),
  }), [baseCatalog, page]);

  const offerKeys = useMemo(
    () => ['flash', 'trending', 'top'].filter(key => capabilities[key]),
    [capabilities],
  );

  const draftError = useMemo(() => validateFilterDraft(draft), [draft]);

  // Calculate preview count using the exact same selector used by Store results.
  const draftMatches = useMemo(() => selectStoreProducts(eligibleCatalog, {
    page,
    filters: draftError ? { ...draft, minPrice: null, maxPrice: null } : draft,
    query: queryText,
    selectedProduct: null,
    sort: selectedSort,
  }), [eligibleCatalog, page, draft, draftError, queryText, selectedSort]);

  const chips = [...params.entries()].filter(([key]) => key in filterLabels);
  const activeModalFilterCount = chips.filter(([key]) => !['q', 'product'].includes(key)).length;
  const clearAll = () => setParams({});
  const clearOne = key => updateFilter(key, '');

  const openPanel = () => {
    setDraft(parseDraftFromParams(params));
    setPanelOpen(true);
  };

  const apply = event => {
    event.preventDefault();
    if (draftError) return;
    setParams(applyFilterDraft(params, draft));
    setPanelOpen(false);
  };

  const resetFilters = () => {
    setDraft(EMPTY_FILTER_DRAFT);
    setParams(resetFilterParams(params));
    setPanelOpen(false);
  };

  const toggleFacet = (key, value) => {
    setDraft(current => {
      const active = String(current[key] || '').split(',').filter(Boolean);
      const nextValues = active.includes(value)
        ? active.filter(item => item !== value)
        : [...active, value];
      const next = { ...current, [key]: nextValues.join(',') };
      if (key === 'category') {
        const validSubs = new Set(getSubcategoriesForSelection(hierarchy, nextValues).map(sub => sub.id));
        const keptSubs = String(current.subcategory || '').split(',').filter(sub => validSubs.has(sub));
        next.subcategory = keptSubs.join(',');
      }
      return next;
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

  const facetCount = (key, value) => {
    const scopedFilters = {
      ...draft,
      ...(key === 'category' ? { subcategory: '' } : {}),
      ...(key === 'minDiscount' ? { maxDiscount: null } : {}),
      [key]: value,
    };
    return selectStoreProducts(eligibleCatalog, {
      page,
      filters: draftError ? { ...scopedFilters, minPrice: null, maxPrice: null } : scopedFilters,
      query: queryText,
      selectedProduct: null,
      sort: selectedSort,
    }).length;
  };

  const chipText = (key, value) => {
    if (key === 'category') return categories.find(c => c.id === value)?.name || value;
    if (key === 'subcategory') return value.split(',').map(id => subcategories.find(s => s.id === id)?.name || id).join(', ');
    if (key === 'minPrice' || key === 'maxPrice' || key === 'minEarnings' || key === 'maxEarnings') {
      const n = Number(value);
      return Number.isFinite(n) ? productMoney(n) : value;
    }
    if (key === 'minDiscount' || key === 'maxDiscount') return `${value}%`;
    return value === 'true' ? '' : value;
  };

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

  const hasActiveFilters = chips.length > 0;
  const collectionHasProducts = page === 'store'
    ? catalog.length > 0
    : filtered.length > 0 || hasActiveFilters;

  return (
    <section className="zs-store" aria-labelledby="zs-store-title">
      <div className="zs-heading">
        <h1 id="zs-store-title">{titles[page] || 'Zaylo Store'}</h1>
        <p>Discover products, share links and grow your earnings.</p>
      </div>

      <div className="zs-search-row">
        <label className="zs-search">
          <Search size={20} aria-hidden="true" />
          <input
            type="search"
            aria-label="Search Store products"
            placeholder="Search products, brands or product IDs"
            value={queryText}
            onChange={e => updateFilter('q', e.target.value)}
          />
          {queryText && (
            <button type="button" aria-label="Clear product search" onClick={() => clearOne('q')}>
              <X size={18} aria-hidden="true" />
            </button>
          )}
        </label>
      </div>

      <nav className="zs-categories" aria-label="Product categories">
        <button
          type="button"
          aria-pressed={!params.get('category') || params.get('category') === 'All'}
          onClick={() => clearOne('category')}
        >
          <LayoutGrid size={18} aria-hidden="true" />
          All products
        </button>
        {categories.map(category => {
          const Icon = categoryIcon(category.name);
          return (
            <button
              type="button"
              key={category.id}
              aria-pressed={params.get('category') === category.id || params.get('category') === category.name}
              onClick={() => updateFilter('category', category.id)}
            >
              <Icon size={18} aria-hidden="true" />
              {category.name}
              <span>{category.count}</span>
            </button>
          );
        })}
      </nav>

      <div className="zs-toolbar">
        <p role="status" aria-live="polite">
          {isInitialLoading
            ? 'Products'
            : error && !catalog.length
              ? 'Products unavailable'
              : `${filtered.length} ${filtered.length === 1 ? 'product' : 'products'}`}
        </p>
        <div>
          <button
            type="button"
            className="zs-filter-button"
            onClick={openPanel}
            aria-haspopup="dialog"
            aria-expanded={panelOpen}
          >
            <SlidersHorizontal size={18} aria-hidden="true" />
            Filters
            {activeModalFilterCount > 0 && <span>({activeModalFilterCount})</span>}
          </button>
          <label>
            <span className="zs-sr">Sort products</span>
            <select aria-label="Sort products" value={selectedSort} onChange={e => setSort(e.target.value)}>
              {sorts.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          </label>
        </div>
      </div>

      {chips.length > 0 && (
        <div className="zs-chips" aria-label="Applied filters">
          {chips.map(([key, value]) => (
            <button
              type="button"
              key={key}
              onClick={() => clearOne(key)}
              aria-label={`Remove ${filterLabels[key]} filter`}
            >
              {filterLabels[key]}
              {chipText(key, value) ? `: ${chipText(key, value)}` : ''}
              <X size={14} aria-hidden="true" />
            </button>
          ))}
          <button type="button" onClick={clearAll}>Clear all</button>
        </div>
      )}

      {error && catalog.length > 0 && (
        <div className="zp-catalog-status" role="alert">
          <p>{error} Your previously loaded products are still available.</p>
          <button type="button" onClick={retry}>Retry products</button>
        </div>
      )}

      {error && !catalog.length && !isInitialLoading && (
        <CollectionComingSoon collection={page === 'store' ? 'store' : page} variant="error" errorMessage={error} onRetry={retry} />
      )}

      {isInitialLoading ? (
        <div className="zs-grid-wrap"><ProductGridSkeleton /></div>
      ) : filtered.length > 0 ? (
        <div className="af-product-grid zs-grid" aria-busy={refreshing}>
          {filtered.slice(0, limit).map(p => card(p, page === 'most-shared', false))}
        </div>
      ) : null}

      {!isInitialLoading && (!error || catalog.length > 0) && filtered.length === 0 && (
        hasActiveFilters || (page === 'store' && collectionHasProducts)
          ? (
            <div className="af-empty" role="status">
              <Search size={32} aria-hidden="true" />
              <h2>No matching products</h2>
              <p>Try another search or clear your filters.</p>
              {chips.length > 0 && <button type="button" onClick={clearAll}>Clear all</button>}
            </div>
          )
          : <CollectionComingSoon collection={page === 'store' ? 'store' : page} variant="empty" />
      )}

      {!isInitialLoading && filtered.length > limit && (
        <div className="zs-pagination">
          <p>Showing {Math.min(limit, filtered.length)} of {filtered.length} products</p>
          <button
            type="button"
            className="zs-load-more"
            onClick={() => setPagination({ key: paramsKey, limit: limit + 24 })}
          >
            Load more products
          </button>
        </div>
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
                <span className="zs-sheet-handle" aria-hidden="true" />
                <h2 id={titleId}>Filter products</h2>
              </header>

              <div className="zs-filter-content">
                {hierarchy.length === 1 && subcategories.length <= 1 ? (
                  <div className="zs-filter-summary-card" aria-label="Category summary">
                    <div>
                      <span className="zs-filter-summary-kicker">Category</span>
                      <strong>
                        {hierarchy[0].name}
                        {subcategories[0] ? ` · ${subcategories[0].name}` : ''}
                      </strong>
                    </div>
                    <span className="zs-filter-summary-count">{hierarchy[0].count}</span>
                  </div>
                ) : (
                  <>
                    {hierarchy.length === 1 ? (
                      <div className="zs-filter-summary-card" aria-label="Category summary">
                        <div>
                          <span className="zs-filter-summary-kicker">Category</span>
                          <strong>{hierarchy[0].name}</strong>
                        </div>
                        <span className="zs-filter-summary-count">{hierarchy[0].count}</span>
                      </div>
                    ) : hierarchy.length > 1 && (
                      <fieldset className="zs-filter-section">
                        <legend>Categories</legend>
                        <div className="zs-facet-options">
                          {hierarchy.map(cat => (
                            <label className="zs-checkbox" key={cat.id}>
                              <input
                                type="checkbox"
                                checked={selectedCategories.includes(cat.id)}
                                onChange={() => toggleFacet('category', cat.id)}
                              />
                              <span className="zs-facet-name">{cat.name}</span>
                              <span className="zs-facet-count">{facetCount('category', cat.id)}</span>
                            </label>
                          ))}
                        </div>
                      </fieldset>
                    )}

                    {subcategories.length === 1 ? (
                      <div className="zs-filter-summary-card" aria-label="Subcategory summary">
                        <div>
                          <span className="zs-filter-summary-kicker">Subcategory</span>
                          <strong>{subcategories[0].name}</strong>
                        </div>
                        <span className="zs-filter-summary-count">{facetCount('subcategory', subcategories[0].id)}</span>
                      </div>
                    ) : subcategories.length > 1 && (
                      <fieldset className="zs-filter-section">
                        <legend>Subcategories</legend>
                        <div className="zs-facet-options">
                          {subcategories.map(sub => (
                            <label className="zs-checkbox" key={sub.id}>
                              <input
                                type="checkbox"
                                checked={selectedSubcategories.includes(sub.id)}
                                onChange={() => toggleFacet('subcategory', sub.id)}
                              />
                              <span className="zs-facet-name">{sub.name}</span>
                              <span className="zs-facet-count">{facetCount('subcategory', sub.id)}</span>
                            </label>
                          ))}
                        </div>
                      </fieldset>
                    )}
                  </>
                )}

                {brands.length === 1 ? (
                  <div className="zs-filter-summary-card" aria-label="Brand summary">
                    <div>
                      <span className="zs-filter-summary-kicker">Brand</span>
                      <strong>{brands[0]}</strong>
                    </div>
                    <span className="zs-filter-summary-count">{facetCount('brand', brands[0])}</span>
                  </div>
                ) : brands.length > 1 && (
                  <fieldset className="zs-filter-section">
                    <legend>Brands</legend>
                    <div className="zs-facet-options">
                      {brands.map(brand => (
                        <label className="zs-checkbox" key={brand}>
                          <input
                            type="checkbox"
                            checked={selectedBrands.includes(brand)}
                            onChange={() => toggleFacet('brand', brand)}
                          />
                          <span className="zs-facet-name">{brand}</span>
                          <span className="zs-facet-count">{facetCount('brand', brand)}</span>
                        </label>
                      ))}
                    </div>
                  </fieldset>
                )}

                {priceBounds.count > 0 && (
                  <fieldset className="zs-filter-section">
                    <legend>Price range (₹)</legend>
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
                    ) : (
                      <p className="zs-filter-note">
                        {priceBounds.count === 1 ? 'This eligible product is' : 'All eligible products are'} priced at {productMoney(priceBounds.min)}.
                      </p>
                    )}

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
                  </fieldset>
                )}

                {discountOptions.length > 0 && (
                  <fieldset className="zs-filter-section">
                    <legend>Minimum discount</legend>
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
                  </fieldset>
                )}

                {capabilities.earnings && (
                  <fieldset className="zs-filter-section">
                    <legend>Potential earnings (₹)</legend>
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
                  </fieldset>
                )}

                {offerKeys.length > 0 && (
                  <fieldset className="zs-filter-section">
                    <legend>Offers</legend>
                    <div className="zs-facet-options">
                      {offerKeys.map(key => (
                        <label className="zs-checkbox" key={key}>
                          <input
                            type="checkbox"
                            checked={draft[key] === true}
                            onChange={e => setDraft(current => ({ ...current, [key]: e.target.checked }))}
                          />
                          <span className="zs-facet-name">{filterLabels[key]}</span>
                          <span className="zs-facet-count">{facetCount(key, 'true')}</span>
                        </label>
                      ))}
                    </div>
                  </fieldset>
                )}

                {draftError && (
                  <p className="zs-filter-error" role="alert">{draftError}</p>
                )}
              </div>

              <footer className="zs-filter-footer">
                <button type="button" className="zs-filter-reset" onClick={resetFilters}>
                  Reset all
                </button>
                <button type="submit" className="zs-filter-apply" disabled={Boolean(draftError)}>
                  {formatProductCountLabel(draftMatches.length)}
                </button>
              </footer>
            </form>
          )}
        </AffiliateDialog>
      )}
    </section>
  );
}
