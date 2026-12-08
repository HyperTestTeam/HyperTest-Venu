import { useCallback, useEffect, useState } from 'react';
import { CATALOG_FRESHNESS_MS, getCatalogSnapshot, loadCatalog, subscribeCatalog } from './productCatalogService.js';

export function useProductCatalog(enabled = true) {
  const [state, setState] = useState(() => ({
    ...getCatalogSnapshot(),
    loading: enabled && !getCatalogSnapshot().hasLoaded,
    refreshing: false,
    error: '',
  }));
  const [attempt, setAttempt] = useState(0);
  const retry = useCallback(() => setAttempt(value => value + 1), []);

  useEffect(() => {
    if (!enabled) return undefined;
    const controller = new AbortController();
    let active = true;

    const unsubscribe = subscribeCatalog(() => {
      if (active) {
        setState(current => ({
          ...current,
          ...getCatalogSnapshot(),
          loading: false,
          refreshing: false,
          error: '',
        }));
      }
    });

    const refresh = (force = false) => {
      const snapshot = getCatalogSnapshot();
      if (!force && snapshot.hasLoaded && Date.now() - snapshot.updatedAt < CATALOG_FRESHNESS_MS) {
        setState(current => ({ ...current, ...snapshot, loading: false }));
        return;
      }
      setState(current => ({
        ...current,
        ...snapshot,
        loading: !snapshot.hasLoaded,
        refreshing: snapshot.hasLoaded,
        error: '',
      }));
      loadCatalog({ force, signal: controller.signal })
        .then(() => {
          if (active) setState({ ...getCatalogSnapshot(), loading: false, refreshing: false, error: '' });
        })
        .catch(error => {
          if (!active || error.name === 'AbortError' || error.code === 'ERR_CANCELED') return;
          setState(current => ({
            ...current,
            loading: false,
            refreshing: false,
            error: 'Products could not be loaded. Please try again.',
          }));
        });
    };

    refresh(attempt > 0);
    const onFocusOrVisible = () => {
      if (typeof document === 'undefined' || document.visibilityState === 'visible') {
        refresh();
      }
    };
    window.addEventListener('focus', onFocusOrVisible);
    document.addEventListener('visibilitychange', onFocusOrVisible);

    return () => {
      active = false;
      controller.abort();
      unsubscribe();
      window.removeEventListener('focus', onFocusOrVisible);
      document.removeEventListener('visibilitychange', onFocusOrVisible);
    };
  }, [enabled, attempt]);

  return { ...state, retry };
}
