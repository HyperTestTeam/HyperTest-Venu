import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeApiProduct, deriveHomeSections, filterCatalogProducts, loadDashboardCollections, resolveCatalogProduct } from '../src/Pages/Dashboard/services/productCatalogService.js';
import { getEmptySearchSuggestions } from '../src/Pages/Dashboard/services/productSearchService.js';
import { isProductEligible } from '../src/Pages/Dashboard/services/demoAffiliateLinkProvider.js';

const raw = (id, fields = {}) => ({ id, product_id: `ZAYLO-${id}`, product_name: `Shirt ${id}`, category: 'Men', selling_price: '500', in_stock: true, stock_quantity: 3, status: true, affiliate_enabled: true, ...fields });
const product = (id, fields) => normalizeApiProduct(raw(id, fields));

test('unflagged, unavailable and mock products cannot populate promotional collections', () => {
  const ordinary = product(1);
  const unavailable = product(2, { in_stock: false, is_trending: true, is_flash_deal: true, is_today_top_deal: true, share_count: 99 });
  const sections = deriveHomeSections([ordinary, unavailable, { ...product(3), isApiProduct: false }]);
  assert.deepEqual(sections, { trending: [], newArrivals: [], flashDeals: [], mostShared: [], topDeals: [] });
  assert.deepEqual(getEmptySearchSuggestions([ordinary]).trending, []);
});

test('real product identifiers, gallery, eligibility, stock and prices survive normalization', () => {
  const p = product(1, { slug: 'shirt-1', affiliate_enabled: false, product_images: [{ image: 'https://example.test/shirt.jpg' }], flash_deal_price: '100' });
  assert.equal(p.price, 500);
  assert.equal(p.image, 'https://example.test/shirt.jpg');
  assert.equal(isProductEligible(p), false);
  assert.equal(isProductEligible(product(2, { in_stock: false })), false);
  assert.equal(resolveCatalogProduct('shirt-1', [p]), p);
  assert.equal(resolveCatalogProduct('ZAYLO', [p]), null);
  assert.equal(resolveCatalogProduct('1', [p]), p);
});

test('collections rank before limiting and filters search and sort consistently', () => {
  const catalog = Array.from({ length: 10 }, (_, i) => product(i + 1, { share_count: i + 1, selling_price: String((i + 1) * 100), is_flash_deal: i === 0, flash_deal_price: i === 0 ? '90' : null }));
  assert.equal(deriveHomeSections(catalog).mostShared[0].shares, 10);
  assert.equal(filterCatalogProducts(catalog, {}, { page: 'most-shared' }).length, 10);
  assert.equal(filterCatalogProducts(catalog, {}, { page: 'flash-deals' }).length, 1);
  assert.equal(filterCatalogProducts(catalog, {}, { page: 'top-deals' }).length, 0);
  assert.equal(filterCatalogProducts(catalog, {}, { sort: 'high' })[0].price, 1000);
  assert.equal(filterCatalogProducts(catalog, {}, { sort: 'low' })[0].price, 90);
  assert.equal(filterCatalogProducts(catalog, {}, { query: 'ZAYLO-10' })[0].id, 'ZAYLO-10');
  assert.equal(filterCatalogProducts(catalog, {}, { category: 'Women' }).length, 0);
});

test('optional endpoint failures preserve base products and real flags without invented sections', async () => {
  const collections = await loadDashboardCollections({ fetcher: async endpoint => {
    if (endpoint === 'products/') return { data: [raw(1, { is_trending: true })] };
    throw new Error('Optional API unavailable');
  }});
  assert.equal(collections.catalog.length, 1);
  const sections = deriveHomeSections(collections.catalog, collections);
  assert.equal(sections.trending.length, 1);
  assert.equal(sections.flashDeals.length, 0);
  await assert.rejects(loadDashboardCollections({ fetcher: async () => { throw new Error('Offline'); } }), /Offline/);
});

test('empty API response stays empty and flash prices remain consistent in canonical catalog', async () => {
  const empty = await loadDashboardCollections({ fetcher: async () => ({ data: [] }) });
  assert.equal(empty.catalog.length, 0);
  const collections = await loadDashboardCollections({ fetcher: async endpoint => ({ data:
    endpoint === 'products/' ? [raw(1, { is_flash_deal: true, flash_deal_price: '250' })] : [],
  }) });
  assert.equal(collections.catalog[0].id, 'ZAYLO-1');
  assert.equal(collections.catalog[0].price, 250);
  assert.equal(collections.catalog[0].isFlashDeal, true);
});
