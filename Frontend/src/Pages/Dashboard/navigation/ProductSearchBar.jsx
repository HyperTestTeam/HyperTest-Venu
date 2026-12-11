import { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import {
  ArrowRight,
  ChevronRight,
  Clock,
  Search,
  ShoppingBag,
  Sparkles,
  Tag,
  X,
} from 'lucide-react';
import { affiliatePath } from '../DashboardCompat';
import {
  addRecentSearch,
  clearRecentSearches,
  defaultProductSearchService,
  getEmptySearchSuggestions,
  readRecentSearches,
  searchCatalogProducts,
} from '../services/productSearchService';
import {
  catalogFacetId,
  loadCatalog,
  peekLoadedCatalog,
  subscribeCatalog,
} from '../services/productCatalogService';

export default function ProductSearchBar({
  search,
  setSearch,
  isOpen,
  onOpen,
  onClose,
  navigate,
  go,
  searchService = defaultProductSearchService,
}) {
  const location = useLocation();
  useEffect(() => {
    if (!isOpen) setSearch(new URLSearchParams(location.search).get('q') || '');
  }, [location.search, isOpen, setSearch]);
  const inputRef = useRef(null);
  const itemRefs = useRef([]);
  const requestSeqRef = useRef(0);

  const [recentSearches, setRecentSearches] = useState(() => readRecentSearches());
  const [liveCatalog, setLiveCatalog] = useState(() => peekLoadedCatalog());
  const [activeIndex, setActiveIndex] = useState(-1);
  const [remoteState, setRemoteState] = useState({
    loading: false,
    items: [],
    totalMatches: 0,
    query: '',
  });

  const usesLiveDefaultCatalog = !searchService.isRemote && searchService === defaultProductSearchService;

  useEffect(() => {
    if (!usesLiveDefaultCatalog) return undefined;
    const unsubscribe = subscribeCatalog(setLiveCatalog);
    if (isOpen) {
      loadCatalog()
        .then(items => setLiveCatalog(items))
        .catch(() => {});
    }
    return unsubscribe;
  }, [usesLiveDefaultCatalog, isOpen]);

  const trimmedQuery = search.trim();
  const hasQuery = trimmedQuery.length > 0;

  const suggestions = useMemo(
    () => (usesLiveDefaultCatalog ? getEmptySearchSuggestions(liveCatalog) : searchService.getSuggestions()),
    [usesLiveDefaultCatalog, liveCatalog, searchService],
  );

  // Instant local search against loaded ZAYLO API catalog when no remote search API is attached.
  const localResults = useMemo(
    () => (searchService.isRemote || !hasQuery
      ? { items: [], totalMatches: 0 }
      : searchCatalogProducts(trimmedQuery, liveCatalog)),
    [searchService.isRemote, hasQuery, trimmedQuery, liveCatalog],
  );

  // Future server-side search path: debounced, AbortController-canceled, stale-protected.
  useEffect(() => {
    if (!searchService.isRemote || !hasQuery) return undefined;

    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const reqId = ++requestSeqRef.current;

    const timer = setTimeout(() => {
      setRemoteState(prev => ({ ...prev, loading: true, query: trimmedQuery }));
      searchService
        .search(trimmedQuery, { signal: controller?.signal })
        .then(result => {
          if (requestSeqRef.current !== reqId) return;
          setRemoteState({
            loading: false,
            items: result.items || [],
            totalMatches: result.totalMatches || 0,
            query: trimmedQuery,
          });
        })
        .catch(error => {
          if (error?.name === 'AbortError' || requestSeqRef.current !== reqId) return;
          setRemoteState({ loading: false, items: [], totalMatches: 0, query: trimmedQuery });
        });
    }, 180);

    return () => {
      clearTimeout(timer);
      controller?.abort();
    };
  }, [searchService, hasQuery, trimmedQuery]);

  const activeItems = searchService.isRemote ? remoteState.items : localResults.items;
  const totalMatches = searchService.isRemote ? remoteState.totalMatches : localResults.totalMatches;
  const isRemoteLoading = searchService.isRemote && hasQuery && remoteState.loading;

  const selectProduct = (item) => {
    if (hasQuery) {
      setRecentSearches(addRecentSearch(trimmedQuery));
    }
    onClose();
    navigate(`${affiliatePath('store')}?product=${encodeURIComponent(item.id)}`);
    go();
  };

  const selectCategory = (category) => {
    onClose();
    const categoryId = typeof category === 'string'
      ? catalogFacetId(category)
      : (category?.id || catalogFacetId(category?.name || ''));
    navigate(`${affiliatePath('store')}?category=${encodeURIComponent(categoryId)}`);
    go();
  };

  const viewStore = (queryText = '') => {
    const q = queryText.trim();
    if (q) {
      setRecentSearches(addRecentSearch(q));
      navigate(`${affiliatePath('store')}?q=${encodeURIComponent(q)}`);
    } else {
      navigate(affiliatePath('store'));
    }
    onClose();
    go();
  };

  const applyRecentQuery = (term) => {
    setSearch(term);
    setActiveIndex(-1);
    onOpen();
    inputRef.current?.focus();
  };

  const handleClearSearch = () => {
    setSearch('');
    setActiveIndex(-1);
    onOpen();
    inputRef.current?.focus();
  };

  const handleClearHistory = () => {
    setRecentSearches(clearRecentSearches());
    setActiveIndex(-1);
  };

  // Build flat keyboard-navigable action list aligned with rendered order.
  const keyboardActions = !isOpen
    ? []
    : !hasQuery
      ? [
          ...recentSearches.map(term => ({ id: `recent-${term}`, run: () => applyRecentQuery(term) })),
          ...suggestions.trending.map(item => ({ id: `trending-${item.id}`, run: () => selectProduct(item) })),
          ...suggestions.categories.map(cat => ({ id: `category-${cat.id || cat.name}`, run: () => selectCategory(cat) })),
          { id: 'view-all-products', run: () => viewStore('') },
        ]
      : [
          ...activeItems.map(item => ({ id: `result-${item.id}`, run: () => selectProduct(item) })),
          {
            id: activeItems.length ? 'view-all-results' : 'browse-all-empty',
            run: () => viewStore(activeItems.length ? trimmedQuery : ''),
          },
        ];

  useEffect(() => {
    if (activeIndex >= 0 && itemRefs.current[activeIndex]) {
      itemRefs.current[activeIndex].scrollIntoView?.({ block: 'nearest' });
    }
  }, [activeIndex]);

  const handleKeyDown = (event) => {
    if (event.key === 'Escape') {
      if (isOpen) {
        event.preventDefault();
        event.stopPropagation();
        setActiveIndex(-1);
        onClose();
      }
      return;
    }

    if (event.key === 'ArrowDown') {
      event.preventDefault();
      if (!isOpen) {
        onOpen();
        setActiveIndex(0);
        return;
      }
      if (!keyboardActions.length) return;
      setActiveIndex(prev => (prev + 1) % keyboardActions.length);
      return;
    }

    if (event.key === 'ArrowUp') {
      event.preventDefault();
      if (!isOpen || !keyboardActions.length) return;
      setActiveIndex(prev => (prev <= 0 ? keyboardActions.length - 1 : prev - 1));
      return;
    }

    if (event.key === 'Enter') {
      event.preventDefault();
      if (isOpen && activeIndex >= 0 && keyboardActions[activeIndex]) {
        keyboardActions[activeIndex].run();
        return;
      }
      viewStore(trimmedQuery);
    }
  };

  const actionIndex = id => keyboardActions.findIndex(action => action.id === id);

  return (
    <div className={isOpen ? 'af-search is-open' : 'af-search'}>
      <Search size={20} strokeWidth={2.25} className="af-search-icon" aria-hidden="true" />
      <input
        ref={inputRef}
        type="search"
        role="combobox"
        aria-label="Search Zaylo products"
        aria-expanded={isOpen}
        aria-controls="af-search-dropdown"
        aria-activedescendant={
          isOpen && activeIndex >= 0 && keyboardActions[activeIndex]
            ? keyboardActions[activeIndex].id
            : undefined
        }
        aria-autocomplete="list"
        placeholder="Search Zaylo products"
        value={search}
        onFocus={() => {
          setRecentSearches(readRecentSearches());
          onOpen();
        }}
        onClick={() => {
          if (!isOpen) {
            setRecentSearches(readRecentSearches());
            onOpen();
          }
        }}
        onChange={(event) => {
          setSearch(event.target.value);
          setActiveIndex(-1);
          onOpen();
        }}
        onKeyDown={handleKeyDown}
      />
      {search && (
        <button
          type="button"
          className="af-search-clear"
          aria-label="Clear search"
          onClick={handleClearSearch}
        >
          <X size={18} strokeWidth={2.25} aria-hidden="true" />
        </button>
      )}

      {isOpen && (
        <div
          id="af-search-dropdown"
          className="af-popover af-popover-search"
          role="listbox"
          aria-label="Zaylo product search"
        >
          {!hasQuery ? (
            <>
              {recentSearches.length > 0 && (
                <div className="af-search-section">
                  <div className="af-search-section-head">
                    <span>Recent Searches</span>
                    <button
                      type="button"
                      className="af-search-clear-history"
                      onClick={handleClearHistory}
                    >
                      Clear history
                    </button>
                  </div>
                  <div className="af-search-chip-row">
                    {recentSearches.map(term => {
                      const idx = actionIndex(`recent-${term}`);
                      return (
                        <button
                          key={term}
                          id={`recent-${term}`}
                          ref={el => { itemRefs.current[idx] = el; }}
                          type="button"
                          role="option"
                          aria-selected={activeIndex === idx}
                          className={activeIndex === idx ? 'af-search-chip is-active' : 'af-search-chip'}
                          onClick={() => applyRecentQuery(term)}
                        >
                          <Clock size={14} strokeWidth={2.25} aria-hidden="true" />
                          <span>{term}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="af-search-section" hidden={!suggestions.trending.length}>
                <div className="af-search-section-head">
                  <span>
                    <Sparkles size={14} strokeWidth={2.25} aria-hidden="true" />
                    Trending Zaylo Products
                  </span>
                </div>
                <div className="af-search-list">
                  {suggestions.trending.map(item => {
                    const idx = actionIndex(`trending-${item.id}`);
                    return (
                      <button
                        key={item.id}
                        id={`trending-${item.id}`}
                        ref={el => { itemRefs.current[idx] = el; }}
                        type="button"
                        role="option"
                        aria-selected={activeIndex === idx}
                        className={activeIndex === idx ? 'af-search-result-row is-active' : 'af-search-result-row'}
                        onClick={() => selectProduct(item)}
                      >
                        <span className="af-search-thumb" style={{ backgroundColor: item.color }}>
                          {item.image ? <img src={item.image} alt="" loading="lazy" /> : <ShoppingBag size={18} aria-hidden="true" />}
                        </span>
                        <span className="af-search-result-meta">
                          <strong>{item.name}</strong>
                          <small>
                            {item.category}
                            {item.subCategory ? ` · ${item.subCategory}` : ''}
                          </small>
                        </span>
                        <span className="af-search-result-pricing">
                          <strong>{item.priceText}</strong>
                          {item.earningsText && <small>{item.earningsText}</small>}
                        </span>
                        <ChevronRight size={20} strokeWidth={2.25} className="af-search-arrow" aria-hidden="true" />
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="af-search-section">
                <div className="af-search-section-head">
                  <span>
                    <Tag size={14} strokeWidth={2.25} aria-hidden="true" />
                    Popular Categories
                  </span>
                </div>
                <div className="af-search-chip-row">
                  {suggestions.categories.map(category => {
                    const idx = actionIndex(`category-${category.id || category.name}`);
                    return (
                      <button
                        key={category.id || category.name}
                        id={`category-${category.id || category.name}`}
                        ref={el => { itemRefs.current[idx] = el; }}
                        type="button"
                        role="option"
                        aria-selected={activeIndex === idx}
                        className={activeIndex === idx ? 'af-search-chip is-category is-active' : 'af-search-chip is-category'}
                        onClick={() => selectCategory(category)}
                      >
                        <span>{category.name}</span>
                        <small>{category.count}</small>
                      </button>
                    );
                  })}
                </div>
              </div>

              {(() => {
                const idx = actionIndex('view-all-products');
                return (
                  <button
                    id="view-all-products"
                    ref={el => { itemRefs.current[idx] = el; }}
                    type="button"
                    role="option"
                    aria-selected={activeIndex === idx}
                    className={activeIndex === idx ? 'af-search-footer-btn is-active' : 'af-search-footer-btn'}
                    onClick={() => viewStore('')}
                  >
                    <ShoppingBag size={20} strokeWidth={2.25} aria-hidden="true" />
                    <span>View All Products</span>
                    <ArrowRight size={18} strokeWidth={2.25} aria-hidden="true" />
                  </button>
                );
              })()}
            </>
          ) : isRemoteLoading ? (
            <p className="af-popover-empty" role="status">Searching Zaylo products…</p>
          ) : activeItems.length > 0 ? (
            <>
              <div className="af-search-section">
                <div className="af-search-section-head">
                  <span>Zaylo Products ({totalMatches})</span>
                </div>
                <div className="af-search-list">
                  {activeItems.map(item => {
                    const idx = actionIndex(`result-${item.id}`);
                    return (
                      <button
                        key={item.id}
                        id={`result-${item.id}`}
                        ref={el => { itemRefs.current[idx] = el; }}
                        type="button"
                        role="option"
                        aria-selected={activeIndex === idx}
                        className={activeIndex === idx ? 'af-search-result-row is-active' : 'af-search-result-row'}
                        onClick={() => selectProduct(item)}
                      >
                        <span className="af-search-thumb" style={{ backgroundColor: item.color }}>
                          {item.image ? <img src={item.image} alt="" loading="lazy" /> : <ShoppingBag size={18} aria-hidden="true" />}
                        </span>
                        <span className="af-search-result-meta">
                          <strong>{item.name}</strong>
                          <small>
                            {item.category}
                            {item.subCategory ? ` · ${item.subCategory}` : ''}
                          </small>
                        </span>
                        <span className="af-search-result-pricing">
                          <strong>{item.priceText}</strong>
                          {item.earningsText && <small>{item.earningsText}</small>}
                        </span>
                        <ChevronRight size={20} strokeWidth={2.25} className="af-search-arrow" aria-hidden="true" />
                      </button>
                    );
                  })}
                </div>
              </div>

              {(() => {
                const idx = actionIndex('view-all-results');
                return (
                  <button
                    id="view-all-results"
                    ref={el => { itemRefs.current[idx] = el; }}
                    type="button"
                    role="option"
                    aria-selected={activeIndex === idx}
                    className={activeIndex === idx ? 'af-search-footer-btn is-active' : 'af-search-footer-btn'}
                    onClick={() => viewStore(trimmedQuery)}
                  >
                    <Search size={18} strokeWidth={2.25} aria-hidden="true" />
                    <span>View All Results ({totalMatches})</span>
                    <ArrowRight size={18} strokeWidth={2.25} aria-hidden="true" />
                  </button>
                );
              })()}
            </>
          ) : (
            <div className="af-search-empty">
              <Search size={24} strokeWidth={2} aria-hidden="true" />
              <strong>No Zaylo products match &ldquo;{trimmedQuery}&rdquo;</strong>
              <p>Try a product name, brand, category or product ID.</p>
              {(() => {
                const idx = actionIndex('browse-all-empty');
                return (
                  <button
                    id="browse-all-empty"
                    ref={el => { itemRefs.current[idx] = el; }}
                    type="button"
                    role="option"
                    aria-selected={activeIndex === idx}
                    className={activeIndex === idx ? 'af-search-footer-btn is-active' : 'af-search-footer-btn'}
                    onClick={() => viewStore('')}
                  >
                    <ShoppingBag size={20} strokeWidth={2.25} aria-hidden="true" />
                    <span>View All Products</span>
                    <ArrowRight size={18} strokeWidth={2.25} aria-hidden="true" />
                  </button>
                );
              })()}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
