import { Search } from 'lucide-react';

const catalogTitles = {
  store: 'The Zaylo discovery store',
  'flash-deals': 'Top-selling flash deals',
  'most-shared': 'Most shared deals',
  'top-deals': 'Today’s top deals',
  'smart-affiliate': 'Find your next great share',
};

export default function ProductCatalogPage({
  page,
  catalog,
  filtered,
  selectedProduct,
  params,
  sort,
  setSort,
  campaignFilter,
  setCampaignFilter,
  updateFilter,
  setParams,
  card,
}) {
  return (
    <>
      <div className="af-page-heading">
        <span className="af-eyebrow">DISCOVER SOMETHING WORTH SHARING</span>
        <h1>{catalogTitles[page]}</h1>
        <p>
          {page === 'smart-affiliate'
            ? 'Illustrative recommendations based on sample categories; no personal profiling is performed.'
            : 'Original demonstration products. Prices, rates and popularity are samples.'}
        </p>
      </div>
      <div className="af-filters">
        <label className="af-filter-search">
          <Search size={18} />
          <input
            aria-label="Filter products"
            placeholder="Find a product…"
            value={params.get('q') || ''}
            onChange={event => updateFilter('q', event.target.value)}
          />
        </label>
        <select
          aria-label="Product category"
          value={params.get('category') || 'All'}
          onChange={event => updateFilter('category', event.target.value)}
        >
          {['All', ...new Set(catalog.map(product => product.category))].map(category => (
            <option key={category}>{category}</option>
          ))}
        </select>
        <select aria-label="Sort products" value={sort} onChange={event => setSort(event.target.value)}>
          <option value="featured">Featured</option>
          <option value="low">Price: low to high</option>
          <option value="high">Sample commission</option>
        </select>
        {page === 'flash-deals' && (
          <select
            aria-label="Campaign status"
            value={campaignFilter}
            onChange={event => setCampaignFilter(event.target.value)}
          >
            {['All', 'Live', 'Upcoming', 'Ended'].map(status => (
              <option key={status}>{status}</option>
            ))}
          </select>
        )}
      </div>
      <p className="af-muted">
        {filtered.length} sample products{' '}
        {selectedProduct && <button onClick={() => setParams({})}>Show all</button>}
      </p>
      <div className="af-product-grid">{filtered.map(product => card(product, page === 'most-shared', false))}</div>
      {!filtered.length && (
        <div className="af-empty">
          <Search size={36} />
          <h2>No matches yet</h2>
          <p>Try another category or search.</p>
          <button onClick={() => setParams({})}>Clear filters</button>
        </div>
      )}
    </>
  );
}
