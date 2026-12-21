import { createElement, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  ChevronRight,
  Clock,
  Footprints,
  Gem,
  Home,
  Search,
  Shirt,
  ShoppingBag,
  Smartphone,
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
import ProductArtwork from '../product-catalog/components/ProductArtwork';
import {
  catalogFacetId,
  getCatalogSnapshot,
  loadCatalog,
  peekLoadedCatalog,
  subscribeCatalog,
} from '../services/productCatalogService';

function searchCategoryIcon(name) {
  if (/jewel|accessor|watch/i.test(name)) return Gem;
  if (/fashion|clothing|apparel|women|men|kids/i.test(name)) return Shirt;
  if (/electro|mobile|phone|tech|gadget|audio|wearable/i.test(name)) return Smartphone;
  if (/beauty|personal|cosmetic|skincare/i.test(name)) return Sparkles;
  if (/home|living|decor|kitchen/i.test(name)) return Home;
  if (/footwear|shoe|sandal/i.test(name)) return Footprints;
  return Tag;
}

function SearchCategoryIcon({ name }) {
  const Icon = searchCategoryIcon(name);
  return createElement(Icon, { size: 15, strokeWidth: 2.1, 'aria-hidden': true });
}

function SearchProductThumb({ item }) {
  const thumbProduct = item.product || (item.id ? { id: item.id, name: item.name, image: item.image } : null);
  return (
    <ProductArtwork
      product={thumbProduct}
      className="af-search-thumb"
      alt=""
      fallbackMessage=""
      fallbackIcon={ShoppingBag}
      fallbackIconSize={20}
    />
  );
}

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

  const rootRef = useRef(null);
  const inputRef = useRef(null);
  const itemRefs = useRef([]);
  const requestSeqRef = useRef(0);

  const [recentSearches, setRecentSearches] = useState(() => readRecentSearches());
  const [liveCatalog, setLiveCatalog] = useState(() => peekLoadedCatalog());
  const [catalogStatus, setCatalogStatus] = useState(() => (getCatalogSnapshot().hasLoaded ? 'ready' : 'idle'));
  const [catalogError, setCatalogError] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState(() => search.trim());
  const [activeIndex, setActiveIndex] = useState(-1);
  const [remoteState, setRemoteState] = useState({
    loading: false,
    error: '',
    items: [],
    totalMatches: 0,
    query: '',
  });

  const usesLiveDefaultCatalog = !searchService.isRemote && searchService === defaultProductSearchService;

  const fetchLiveCatalog = useCallback((force = false) => {
    if (!usesLiveDefaultCatalog) return;
    const snap = getCatalogSnapshot();
    if (!force && snap.hasLoaded) {
      setLiveCatalog(snap.catalog);
      setCatalogStatus('ready');
      setCatalogError('');
    } else {
      setCatalogStatus('loading');
      setCatalogError('');
    }
    loadCatalog({ force })
      .then(items => {
        setLiveCatalog(items);
        setCatalogStatus('ready');
        setCatalogError('');
      })
      .catch(error => {
        if (error?.name === 'AbortError') return;
        const current = getCatalogSnapshot();
        if (current.hasLoaded) {
          setLiveCatalog(current.catalog);
          setCatalogStatus('ready');
        } else {
          setCatalogStatus('error');
          setCatalogError(error?.message || 'Unable to load products right now.');
        }
      });
  }, [usesLiveDefaultCatalog]);

  useEffect(() => {
    if (!usesLiveDefaultCatalog) return undefined;
    const unsubscribe = subscribeCatalog(items => {
      setLiveCatalog(items);
      setCatalogStatus('ready');
      setCatalogError('');
    });
    if (isOpen) {
      fetchLiveCatalog(false);
    }
    return unsubscribe;
  }, [usesLiveDefaultCatalog, isOpen, fetchLiveCatalog]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const handlePointerDown = event => {
      if (!rootRef.current?.contains(event.target)) {
        setActiveIndex(-1);
        onClose();
      }
    };
    document.addEventListener('pointerdown', handlePointerDown);
    return () => document.removeEventListener('pointerdown', handlePointerDown);
  }, [isOpen, onClose]);

  const trimmedQuery = search.trim();
  const hasQuery = trimmedQuery.length > 0;

  // Debounce local search query; clear immediately when input becomes empty.
  useEffect(() => {
    if (searchService.isRemote) return undefined;
    if (!trimmedQuery) {
      setDebouncedQuery('');
      return undefined;
    }
    const timer = setTimeout(() => {
      setDebouncedQuery(trimmedQuery);
    }, 150);
    return () => clearTimeout(timer);
  }, [searchService.isRemote, trimmedQuery]);

  const suggestions = useMemo(
    () => (usesLiveDefaultCatalog ? getEmptySearchSuggestions(liveCatalog) : searchService.getSuggestions()),
    [usesLiveDefaultCatalog, liveCatalog, searchService],
  );

  // Instant debounced local search against loaded ZAYLO API catalog.
  const effectiveLocalQuery = debouncedQuery || trimmedQuery;
  const localResults = useMemo(
    () => (searchService.isRemote || !hasQuery
      ? { items: [], totalMatches: 0 }
      : searchCatalogProducts(effectiveLocalQuery, liveCatalog)),
    [searchService.isRemote, hasQuery, effectiveLocalQuery, liveCatalog],
  );

  const runRemoteSearch = useCallback((queryText) => {
    if (!searchService.isRemote || !queryText) return undefined;
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const reqId = ++requestSeqRef.current;

    const timer = setTimeout(() => {
      setRemoteState(prev => ({ ...prev, loading: true, error: '', query: queryText }));
      searchService
        .search(queryText, { signal: controller?.signal })
        .then(result => {
          if (requestSeqRef.current !== reqId) return;
          setRemoteState({
            loading: false,
            error: '',
            items: result.items || [],
            totalMatches: result.totalMatches || 0,
            query: queryText,
          });
        })
        .catch(error => {
          if (error?.name === 'AbortError' || requestSeqRef.current !== reqId) return;
          setRemoteState({
            loading: false,
            error: error?.message || 'Unable to search products right now.',
            items: [],
            totalMatches: 0,
            query: queryText,
          });
        });
    }, 180);

    return () => {
      clearTimeout(timer);
      controller?.abort();
    };
  }, [searchService]);

  useEffect(() => {
    if (!searchService.isRemote) return undefined;
    if (!hasQuery) {
      requestSeqRef.current += 1;
      setRemoteState({ loading: false, error: '', items: [], totalMatches: 0, query: '' });
      return undefined;
    }
    return runRemoteSearch(trimmedQuery);
  }, [searchService.isRemote, hasQuery, trimmedQuery, runRemoteSearch]);

  const activeItems = searchService.isRemote ? remoteState.items : localResults.items;
  const totalMatches = searchService.isRemote ? remoteState.totalMatches : localResults.totalMatches;
  const isRemoteLoading = searchService.isRemote && hasQuery && remoteState.loading;
  const isLocalLoading = usesLiveDefaultCatalog && catalogStatus === 'loading' && !liveCatalog.length;
  const isLocalError = usesLiveDefaultCatalog && catalogStatus === 'error' && !liveCatalog.length;
  const activeError = searchService.isRemote ? remoteState.error : (isLocalError ? catalogError : '');

  const selectProduct = (item) => {
    if (hasQuery) {
      setRecentSearches(addRecentSearch(trimmedQuery));
    }
    setActiveIndex(-1);
    onClose();
    navigate(`${affiliatePath('store')}?product=${encodeURIComponent(item.id)}`);
    go();
  };

  const selectCategory = (category) => {
    setActiveIndex(-1);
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
    setActiveIndex(-1);
    onClose();
    go();
  };

  const applyRecentQuery = (term) => {
    setSearch(term);
    setDebouncedQuery(term.trim());
    setActiveIndex(-1);
    onOpen();
    inputRef.current?.focus();
  };

  const handleClearSearch = () => {
    setSearch('');
    setDebouncedQuery('');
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
      event.stopPropagation();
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
      event.stopPropagation();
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

  const footerAction = !hasQuery
    ? {
        id: 'view-all-products',
        label: 'View All Products',
        icon: ShoppingBag,
        query: '',
      }
    : activeItems.length > 0
      ? {
          id: 'view-all-results',
          label: `View All Results (${totalMatches})`,
          icon: Search,
          query: trimmedQuery,
        }
      : {
          id: 'browse-all-empty',
          label: 'View All Products',
          icon: ShoppingBag,
          query: '',
        };

  const FooterIcon = footerAction.icon;
  const footerIdx = actionIndex(footerAction.id);

  return (
    <div
      ref={rootRef}
      className={isOpen ? 'af-search is-open' : 'af-search'}
      onBlur={event => {
        if (isOpen && event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) {
          setActiveIndex(-1);
          onClose();
        }
      }}
    >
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
          <div className="af-search-scroll-body">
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

                {isLocalLoading ? (
                  <p className="af-popover-empty" role="status">Loading Zaylo products…</p>
                ) : isLocalError ? (
                  <div className="af-search-error" role="alert">
                    <AlertCircle size={20} strokeWidth={2} aria-hidden="true" />
                    <p>{activeError}</p>
                    <button type="button" className="af-search-retry-btn" onClick={() => fetchLiveCatalog(true)}>
                      Retry
                    </button>
                  </div>
                ) : (
                  <>
                    {suggestions.trending.length > 0 && (
                      <div className="af-search-section">
                        <div className="af-search-section-head">
                          <span>
                            <Sparkles size={14} strokeWidth={2.25} aria-hidden="true" />
                            Trending Products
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
                                <SearchProductThumb item={item} />
                                <span className="af-search-result-meta">
                                  <strong title={item.name}>{item.name}</strong>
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
                    )}

                    {suggestions.categories.length > 0 && (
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
                                title={category.name}
                                aria-selected={activeIndex === idx}
                                className={activeIndex === idx ? 'af-search-chip is-category is-active' : 'af-search-chip is-category'}
                                onClick={() => selectCategory(category)}
                              >
                                <SearchCategoryIcon name={category.name} />
                                <span>{category.name}</span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </>
                )}
              </>
            ) : (isRemoteLoading || isLocalLoading) ? (
              <LoadingFeedback scope="section" kind="search" label="Searching Zaylo products…" />
            ) : activeError ? (
              <div className="af-search-error" role="alert">
                <AlertCircle size={20} strokeWidth={2} aria-hidden="true" />
                <p>{activeError}</p>
                <button
                  type="button"
                  className="af-search-retry-btn"
                  onClick={() => (searchService.isRemote ? runRemoteSearch(trimmedQuery) : fetchLiveCatalog(true))}
                >
                  Retry
                </button>
              </div>
            ) : activeItems.length > 0 ? (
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
                        <SearchProductThumb item={item} />
                        <span className="af-search-result-meta">
                          <strong title={item.name}>{item.name}</strong>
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
            ) : (
              <div className="af-search-empty">
                <Search size={24} strokeWidth={2} aria-hidden="true" />
                <strong>No Zaylo products match &ldquo;{trimmedQuery}&rdquo;</strong>
                <p>Try a product name, brand, category or product ID.</p>
              </div>
            )}
          </div>

          <div className="af-search-footer">
            <button
              id={footerAction.id}
              ref={el => { itemRefs.current[footerIdx] = el; }}
              type="button"
              role="option"
              aria-selected={activeIndex === footerIdx}
              className={activeIndex === footerIdx ? 'af-search-footer-btn is-active' : 'af-search-footer-btn'}
              onClick={() => viewStore(footerAction.query)}
            >
              <FooterIcon size={18} strokeWidth={2.25} aria-hidden="true" />
              <span>{footerAction.label}</span>
              <ArrowRight size={18} strokeWidth={2.25} aria-hidden="true" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
import { LoadingFeedback } from '../../../Components/Loading/LoadingFeedback';
