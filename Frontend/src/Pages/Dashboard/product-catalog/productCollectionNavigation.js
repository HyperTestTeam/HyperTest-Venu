const STORE_COLLECTIONS = new Set([
  'flash-deals',
  'most-shared',
  'new-arrivals',
  'top-deals',
  'trending',
]);

export function isStoreCollectionParam(value) {
  return value === 'all' || STORE_COLLECTIONS.has(value);
}

export function resolveStoreCollection(value) {
  if (!value || value === 'all' || !STORE_COLLECTIONS.has(value)) return 'store';
  return value;
}

export function getProductCollectionDestination(collection, pathFor = segment => segment) {
  if (collection === 'trending' || collection === 'new-arrivals') {
    return `${pathFor('store')}?collection=${collection}`;
  }
  if (collection === 'flash-deals' || collection === 'most-shared' || collection === 'top-deals') {
    return pathFor(collection);
  }
  return pathFor('store');
}
