import { products as searchFixture } from '../src/Pages/Dashboard/mocks/productCatalogMockData.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addRecentSearch,
  clearRecentSearches,
  createProductSearchService,
  DEFAULT_SEARCH_LIMIT,
  getEmptySearchSuggestions,
  MAX_RECENT_SEARCHES,
  readRecentSearches,
  searchCatalogProducts,
} from '../src/Pages/Dashboard/services/productSearchService.js';

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem: k => map.get(k) ?? null,
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: k => map.delete(k),
  };
}

test('search prioritizes exact matches, supports category/keyword search, limits to 6, and excludes external stores', () => {
  const exact = searchCatalogProducts('Studio wireless headphones', searchFixture);
  assert.ok(exact.items.length >= 2);
  assert.equal(exact.items[0].name, 'Studio wireless headphones');
  assert.ok(exact.items[0].priceText.includes('₹'));
  assert.ok(exact.items[0].earningsText.startsWith('Earn ₹'));

  const bySubcategory = searchCatalogProducts('audio', searchFixture);
  assert.equal(bySubcategory.items.length, 1);
  assert.equal(bySubcategory.items[0].name, 'Pocket portable speaker');

  const broad = searchCatalogProducts('zyl', searchFixture);
  assert.ok(broad.totalMatches >= 8);
  assert.equal(broad.items.length, DEFAULT_SEARCH_LIMIT);

  const external = searchCatalogProducts('Amazon', searchFixture);
  assert.equal(external.totalMatches, 0);
  assert.equal(external.items.length, 0);
});

test('empty search suggestions return Trending Zaylo Products and Popular Categories without external stores', () => {
  const { trending, categories } = getEmptySearchSuggestions(searchFixture.map(p => ({ ...p, isTrending: true })));
  assert.equal(trending.length, 4);
  assert.ok(categories.some(c => c.name === 'Lifestyle' && c.count > 0));
  assert.ok(categories.some(c => c.name === 'Electronics' && c.count > 0));
  assert.ok(categories.some(c => c.name === 'Home' && c.count > 0));
  assert.equal(
    [...trending.map(t => t.name), ...categories.map(c => c.name)].some(label =>
      /(amazon|flipkart|myntra|ajio)/i.test(label),
    ),
    false,
  );
});

test('recent searches enforce 5-item cap, deduplicate case-insensitively, exclude PII, and clear cleanly', () => {
  const storage = createMemoryStorage();
  addRecentSearch('Bottle', storage);
  addRecentSearch('Lamp', storage);
  addRecentSearch('Speaker', storage);
  addRecentSearch('Headphones', storage);
  addRecentSearch('Tote', storage);
  addRecentSearch('Planter', storage);
  addRecentSearch('bottle', storage);
  // Sensitive email and 10-digit phone strings are rejected.
  addRecentSearch('user@example.com', storage);
  addRecentSearch('9876543210', storage);

  const list = readRecentSearches(storage);
  assert.equal(list.length, MAX_RECENT_SEARCHES);
  assert.equal(list[0], 'bottle');
  assert.equal(list.includes('Lamp'), false);
  assert.equal(list.some(item => item.includes('@')), false);

  assert.deepEqual(clearRecentSearches(storage), []);
  assert.deepEqual(readRecentSearches(storage), []);
});

test('remote search service hook supports AbortSignal cancellation cleanly', async () => {
  const controller = new AbortController();
  const service = createProductSearchService({
    fetcher: async (_query, { signal }) => {
      controller.abort();
      assert.equal(signal.aborted, true);
      return [];
    },
  });
  await assert.rejects(
    service.search('bottle', { signal: controller.signal }),
    err => err.name === 'AbortError',
  );
});

test('getPopularCategories deduplicates case/whitespace and builds safe facet IDs', () => {
  const cats = getEmptySearchSuggestions([
    { id: 'A', name: 'Scarf', category: 'fashion, accessories', price: 100, isTrending: true },
    { id: 'B', name: 'Cap', category: 'Fashion,   Accessories', price: 150, isTrending: true },
  ]).categories;
  assert.equal(cats.length, 1);
  assert.equal(cats[0].count, 2);
  assert.equal(cats[0].id, 'fashion%2c accessories');
});
