import { useMemo, useState } from 'react';
import { Search, SlidersHorizontal, X, LayoutGrid, Shirt, Tag, Sparkles, Home, Footprints, ChevronDown } from 'lucide-react';
import AffiliateDialog from '../components/AffiliateDialog';
import { ProductGridSkeleton } from './components/ProductCardSkeleton';
import CollectionComingSoon from './components/CollectionComingSoon';
import { productMoney } from './components/productPresentation';
import {
  catalogAvailability,
  catalogOfferMatches,
  catalogPageProducts,
  filterScopedCatalogProducts,
  catalogFacetId,
  supportedCatalogSorts,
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
  getCategoryGroups,
  scopeFilterDraft,
  selectedFacets,
  parseDraftFromParams,
  resetFilterParams,
  roundPrice,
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
  availability: 'Availability',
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

const availabilityLabels = { 'in-stock': 'In stock', 'out-of-stock': 'Out of stock' };
const choiceKeys = ['category', 'subcategory', 'brand', 'availability'];
const offerTypes = ['flash', 'trending', 'top'];
const noOffers = { flash: false, trending: false, top: false };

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

  const baseCatalog = useMemo(() => catalogPageProducts(catalog, page), [catalog, page]);
  const queryText = params.get('q') || '';
  const hierarchy = useMemo(() => buildCategoryHierarchy(baseCatalog), [baseCatalog]);
  const applied = useMemo(() => parseDraftFromParams(params), [params]);
  const selectedCategories = selectedFacets(draft.category);
  const categoryGroups = getCategoryGroups(hierarchy, selectedCategories);
  const priceBounds = useMemo(() => computePriceBounds(baseCatalog), [baseCatalog]);
  const brands = useMemo(() => [...new Map(baseCatalog.filter(p => p.brand)
    .map(p => [catalogFacetId(p.brand), p.brand]))].sort((a, b) => a[1].localeCompare(b[1])), [baseCatalog]);
  const discountOptions = useMemo(() => buildDiscountOptions(baseCatalog), [baseCatalog]);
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

  const draftMatchCount = draftError ? 0 : countMatches(draft);
  const chips = [...params.entries()].filter(([key]) => key in filterLabels)
    .flatMap(([key, value]) => choiceKeys.includes(key)
      ? selectedFacets(key === 'category' && value === 'All' ? '' : value).map(id => [key, id])
      : [[key, value]]);
  const activeModalFilterCount = chips.filter(([key]) => !['q', 'product'].includes(key)).length;

  const commit = next => setParams(applyFilterDraft(params, next));
  const clearAll = () => {
    const next = resetFilterParams(params);
    next.delete('q');
    setParams(next);
  };
  const clearOne = (key, value) => {
    if (!choiceKeys.includes(key)) {
      updateFilter(key, '');
      return;
    }
    const remaining = value ? selectedFacets(applied[key]).filter(id => id !== value) : [];
    commit(scopeFilterDraft({ ...applied, [key]: remaining.join(',') }, hierarchy));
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
      return scopeFilterDraft({ ...current, [key]: nextValues.join(',') }, hierarchy);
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

  const chipText = (key, value) => {
    if (key === 'category') return hierarchy.find(c => c.id === value)?.name || value;
    if (key === 'subcategory') {
      const parent = hierarchy.find(c => c.subcategories.some(sub => sub.id === value));
      const name = parent?.subcategories.find(sub => sub.id === value)?.name;
      return name ? `${parent.name} / ${name}` : value;
    }
    if (key === 'brand') return brands.find(([id]) => id === value)?.[1] || value;
    if (key === 'availability') return availabilityLabels[value] || value;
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
          aria-pressed={!applied.category}
          onClick={() => clearOne('category')}
        >
          <LayoutGrid size={18} aria-hidden="true" />
          All products
        </button>
        {hierarchy.map(category => {
          const Icon = categoryIcon(category.name);
          return (
            <button
              type="button"
              key={category.id}
              aria-pressed={selectedFacets(applied.category).includes(category.id)}
              onClick={() => commit(scopeFilterDraft({ ...applied, category: category.id }, hierarchy))}
            >
              <Icon size={18} aria-hidden="true" />
              {category.name}
              <span>{countMatches({ ...applied, category: category.id, subcategory: '' })}</span>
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
              key={`${key}:${value}`}
              onClick={() => clearOne(key, value)}
              aria-label={`Remove ${filterLabels[key]} filter${chipText(key, value) ? `: ${chipText(key, value)}` : ''}`}
            >
              {filterLabels[key]}
              {chipText(key, value) ? `: ${chipText(key, value)}` : ''}
              <X size={14} aria-hidden="true" />
            </button>
          ))}
          <button type="button" onClick={clearAll}>Clear All</button>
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
          {filtered.slice(0, limit).map(p => card(p, page === 'most-shared', false, page === 'store'))}
        </div>
      ) : null}

      {!isInitialLoading && (!error || catalog.length > 0) && filtered.length === 0 && (
        hasActiveFilters || (page === 'store' && collectionHasProducts)
          ? (
            <div className="af-empty" role="status">
              <Search size={32} aria-hidden="true" />
              <h2>No matching products</h2>
              <p>Try another search or clear your filters.</p>
              {chips.length > 0 && <button type="button" onClick={clearAll}>Clear All</button>}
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
                <h2 id={titleId}>Filter products</h2>
              </header>

              <div className="zs-filter-content">
                <FilterSection title="Categories" initiallyOpen>
                  {hierarchy.length ? hierarchy.map(category => renderFacet('category', category.id, category.name))
                    : <p className="zs-filter-note">No categories available.</p>}
                </FilterSection>

                {categoryGroups.some(category => category.subcategories.length > 0) && (
                  <FilterSection title="Subcategories">
                    {categoryGroups.filter(category => category.subcategories.length > 0).map(category => (
                      <fieldset className="zs-subcategory-group" key={category.id}>
                        <legend>{category.name}</legend>
                        {category.subcategories.map(sub => renderFacet('subcategory', sub.id, sub.name))}
                      </fieldset>
                    ))}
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
