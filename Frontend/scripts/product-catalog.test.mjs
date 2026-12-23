import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {
  catalogPageProducts,
  deriveHomeSections,
  extractApiProductImage,
  loadCatalog,
  loadDashboardCollections,
  normalizeApiProduct,
  resetCatalogCache,
  PRODUCT_MEDIA_ORIGIN,
} from '../src/Pages/Dashboard/services/productCatalogService.js';
import {
  getEmptySearchSuggestions,
  searchCatalogProducts,
} from '../src/Pages/Dashboard/services/productSearchService.js';
import { createAffiliateLinkService } from '../src/Pages/Dashboard/services/affiliateLinkService.js';
import { resolvePublicProductDestination } from '../src/Pages/Dashboard/services/demoAffiliateLinkProvider.js';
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
  getListingPageConfig,
  getSubcategoriesForSelection,
  parseDraftFromParams,
  resetFilterParams,
  scopeFilterDraft,
  selectStoreProducts,
  validateFilterDraft,
} from '../src/Pages/Dashboard/product-catalog/storeFilterHelpers.js';
import {
  PRODUCTS_PER_PAGE,
  buildPageParams,
  getPaginationItems,
  paginateItems,
  parsePageNumber,
} from '../src/Pages/Dashboard/product-catalog/paginationHelpers.js';

const sampleApiProducts = [
  {
    id: 1,
    product_id: 'ZAYLO-W001',
    product_name: 'Floral Kurti',
    slug: 'floral-kurti',
    brand: 'ZAYLO',
    category: 'Women',
    subcategory: 'Kurtis',
    mrp: '999.00',
    selling_price: '799.00',
    discount_percentage: '20.02',
    images: '',
    product_images: [],
    in_stock: true,
    affiliate_enabled: true,
    status: true,
    stock_quantity: 3,
    is_trending: false,
    is_flash_deal: false,
    flash_deal_price: null,
    share_count: 0,
    is_today_top_deal: false,
  },
  {
    id: 6,
    product_id: 'ZAYLO-M001',
    product_name: 'Casual Shirt',
    slug: 'casual-shirt',
    brand: 'ZAYLO',
    category: 'Men',
    subcategory: 'Shirts',
    mrp: '1199.00',
    selling_price: '899.00',
    discount_percentage: '25.02',
    images: '',
    product_images: [{ id: 1, image: `${PRODUCT_MEDIA_ORIGIN}/media/products/shirt.jpg` }],
    in_stock: true,
    affiliate_enabled: true,
    status: true,
    stock_quantity: 3,
    is_trending: true,
    is_flash_deal: false,
    flash_deal_price: null,
    share_count: 14,
    is_today_top_deal: true,
  },
  {
    id: 11,
    product_id: 'ZAYLO-K001',
    product_name: 'Kids T-Shirt',
    slug: 'kids-t-shirt',
    brand: 'ZAYLO',
    category: 'Kids',
    subcategory: 'T-Shirts',
    mrp: '399.00',
    selling_price: '299.00',
    discount_percentage: '25.06',
    images: '',
    product_images: [],
    in_stock: true,
    affiliate_enabled: true,
    status: true,
    stock_quantity: 3,
    is_trending: false,
    is_flash_deal: true,
    flash_deal_price: '249.00',
    sales_count: 3,
    share_count: 5,
    is_today_top_deal: false,
  },
];

test('normalizeApiProduct maps real ZAYLO API fields without mock flags', () => {
  resetCatalogCache();
  const women = normalizeApiProduct(sampleApiProducts[0]);
  assert.equal(women.id, 'ZAYLO-W001');
  assert.equal(women.name, 'Floral Kurti');
  assert.equal(women.category, 'Women');
  assert.equal(women.subCategory, 'Kurtis');
  assert.equal(women.price, 799);
  assert.equal(women.original, 999);
  assert.equal(women.image, '');
  assert.equal(women.isApiProduct, true);
  assert.equal(women.priceVerified, true);
  assert.equal(women.isDemo, false);

  const kidsFlash = normalizeApiProduct(sampleApiProducts[2]);
  assert.equal(kidsFlash.price, 249);
  assert.equal(kidsFlash.isFlashDeal, true);
  assert.equal(extractApiProductImage(sampleApiProducts[1]), `${PRODUCT_MEDIA_ORIGIN}/media/products/shirt.jpg`);
});

test('loadDashboardCollections fetches ZAYLO endpoints and deriveHomeSections preserves core sections', async () => {
  resetCatalogCache();
  const collections = await loadDashboardCollections({
    fetcher: async endpoint => {
      if (endpoint === 'products/') return { data: sampleApiProducts };
      if (endpoint === 'products/flash-deals/') return { data: [sampleApiProducts[2]] };
      if (endpoint === 'products/most-shared/') return { data: [] };
      if (endpoint === 'products/today-top-deals/') return { data: [] };
      return { data: [] };
    },
  });

  assert.equal(collections.catalog.length, 3);
  assert.deepEqual(
    [...new Set(collections.catalog.map(p => p.category))],
    ['Women', 'Men', 'Kids'],
  );

  const sections = deriveHomeSections(collections.catalog, collections);
  assert.equal(sections.trending[0].id, 'ZAYLO-M001');
  assert.equal(sections.flashDeals[0].id, 'ZAYLO-K001');
  assert.equal(sections.mostShared[0].id, 'ZAYLO-M001');
  assert.equal(sections.topDeals[0].id, 'ZAYLO-M001');

  const search = searchCatalogProducts('Kurti', collections.catalog);
  assert.equal(search.totalMatches, 1);
  assert.equal(search.items[0].id, 'ZAYLO-W001');

  const suggestions = getEmptySearchSuggestions(collections.catalog);
  assert.ok(suggestions.categories.some(c => c.name === 'Women'));
  assert.ok(suggestions.categories.some(c => c.name === 'Men'));
  assert.ok(suggestions.categories.some(c => c.name === 'Kids'));
});

test('loadCatalog fails loudly instead of returning mock data when API errors', async () => {
  resetCatalogCache();
  await assert.rejects(
    loadCatalog({
      fetcher: async () => {
        throw new Error('Network unavailable');
      },
    }),
    /Network unavailable/,
  );
});

test('DashboardHomePage source excludes removed discovery, best seller, and picked sections', async () => {
  const homePath = path.resolve(import.meta.dirname, '..', 'src', 'Pages', 'Dashboard', 'dashboard-home', 'DashboardHomePage.jsx');
  const source = await fs.readFile(homePath, 'utf8');
  assert.equal(/Picked for your next share/i.test(source), false);
  assert.equal(/Sample best sellers/i.test(source), false);
  assert.equal(/discoveries/i.test(source), false);
  assert.equal(source.includes('Trending Zaylo products'), true);
  assert.equal(source.includes('Flash deals'), true);
  assert.equal(source.includes('Most shared deals'), true);
  assert.equal(source.includes('Today’s top deals'), true);
});

test('deriveHomeSections respects optional top deal windows and verified sales ranking', () => {
  const now = Date.parse('2026-12-08T12:00:00Z');
  const firstFlash = normalizeApiProduct({
    ...sampleApiProducts[2],
    sales_count: 5,
  }, { now });
  const topFlash = normalizeApiProduct({
    ...sampleApiProducts[2],
    id: 12,
    product_id: 'ZAYLO-K002',
    product_name: 'Kids Hoodie',
    sales_count: 25,
  }, { now });
  const expiredTop = normalizeApiProduct({
    ...sampleApiProducts[1],
    id: 13,
    product_id: 'ZAYLO-M002',
    top_deal_start: '2026-12-01T00:00:00Z',
    top_deal_end: '2026-12-07T00:00:00Z',
  }, { now });

  const sections = deriveHomeSections([firstFlash, topFlash, expiredTop], {}, { now });
  assert.equal(sections.flashDeals[0].id, 'ZAYLO-K002');
  assert.equal(sections.flashDeals[1].id, 'ZAYLO-K001');
  assert.equal(sections.topDeals.length, 0);
});

test('affiliate link service leaves eligible products ready to initiate production sharing and resolves duplicate names by product ID', async () => {
  const prodDisabled = createAffiliateLinkService({
    membershipResolver: async () => 'ZP-MEM-000001',
    referralOrigin: '',
  });
  prodDisabled.setAuthContext({ userId: 'u@test.com', isAuthenticated: true, authResolved: true, demoMode: false });
  const existing = await prodDisabled.getExistingLink({ product: normalizeApiProduct(sampleApiProducts[0]) });
  assert.equal(existing.status, 'idle');
  assert.equal(existing.url, null);

  const g1 = normalizeApiProduct({ ...sampleApiProducts[0], id: 17, product_id: 'ZAYLO-17', product_name: 'glases' });
  const g2 = normalizeApiProduct({ ...sampleApiProducts[0], id: 19, product_id: 'ZAYLO-19', product_name: 'glases' });
  const resolved = await resolvePublicProductDestination({ queryProductId: 'ZAYLO-19', catalog: [g1, g2] });
  assert.equal(resolved.status, 'resolved');
  assert.equal(resolved.product.id, 'ZAYLO-19');
});

test('Store filter helpers compute decimal price bounds, preserve null unapplied bounds, sync sliders, and generate dynamic facets', () => {
  const glassA = normalizeApiProduct({ ...sampleApiProducts[0], id: 17, product_id: 'ZAYLO-17', product_name: 'glases', category: 'Fashion', subcategory: 'Men', selling_price: '0.01', mrp: '1000.00' });
  const glassB = normalizeApiProduct({ ...sampleApiProducts[0], id: 19, product_id: 'ZAYLO-19', product_name: 'glases', category: 'Fashion', subcategory: 'Men', selling_price: '100.00', mrp: '1000.00', is_flash_deal: true });
  const catalog = [glassA, glassB];

  // Unapplied bounds are null and return all eligible products without filtering out decimals
  const draft = parseDraftFromParams(new URLSearchParams());
  assert.equal(draft.minPrice, null);
  assert.equal(draft.maxPrice, null);
  assert.equal(selectStoreProducts(catalog, { page: 'store', filters: draft }).length, 2);

  // Applying untouched draft adds zero price restrictions even when API later adds higher-priced items
  const appliedEmpty = applyFilterDraft(new URLSearchParams(), draft);
  assert.equal(appliedEmpty.has('minPrice'), false);
  assert.equal(appliedEmpty.has('maxPrice'), false);
  const expandedCatalog = [
    ...catalog,
    normalizeApiProduct({ ...sampleApiProducts[0], id: 20, product_id: 'ZAYLO-20', category: 'Women', subcategory: 'Kurtis', selling_price: '499.00', mrp: '999.00' }),
  ];
  assert.equal(selectStoreProducts(expandedCatalog, { page: 'store', filters: Object.fromEntries(appliedEmpty) }).length, 3);

  // Decimal bounds & single-price slider suppression
  const bounds = computePriceBounds(catalog);
  assert.deepEqual(bounds, { min: 0.01, max: 100, hasRange: true, count: 2 });
  assert.equal(computePriceBounds([glassB]).hasRange, false);

  // Slider clamping & reset back to null at boundary
  assert.equal(clampMinSliderValue(25, null, bounds), 25);
  assert.equal(clampMinSliderValue(90, 50, bounds), 50);
  assert.equal(clampMinSliderValue(0.01, null, bounds), null);
  assert.equal(clampMaxSliderValue(60, 25, bounds), 60);
  assert.equal(clampMaxSliderValue(10, 25, bounds), 25);
  assert.equal(clampMaxSliderValue(100, null, bounds), null);

  // Invalid range / negative validation
  assert.ok(validateFilterDraft({ ...EMPTY_FILTER_DRAFT, minPrice: -5 }));
  assert.ok(validateFilterDraft({ ...EMPTY_FILTER_DRAFT, minPrice: 80, maxPrice: 50 }));
  assert.equal(validateFilterDraft({ ...EMPTY_FILTER_DRAFT, minPrice: 0.01, maxPrice: 100 }), '');

  // Reset all clears all modal filters and restores complete catalog
  const filteredParams = applyFilterDraft(new URLSearchParams('q=glases&collection=trending&page=2'), { ...EMPTY_FILTER_DRAFT, minPrice: 50, minDiscount: 90, flash: true });
  assert.equal(filteredParams.get('minPrice'), '50');
  assert.equal(filteredParams.get('collection'), 'trending');
  assert.equal(filteredParams.has('page'), false);
  const reset = resetFilterParams(filteredParams);
  assert.equal(reset.has('minPrice'), false);
  assert.equal(reset.has('minDiscount'), false);
  assert.equal(reset.has('flash'), false);
  assert.equal(reset.get('q'), 'glases');
  assert.equal(reset.get('collection'), 'trending');

  // Dynamic category hierarchy & discount chips
  const hierarchy = buildCategoryHierarchy(expandedCatalog);
  assert.equal(hierarchy.length, 2);
  assert.deepEqual(getSubcategoriesForSelection(hierarchy, ['women']).map(s => s.name), ['Kurtis']);
  assert.deepEqual(buildDiscountOptions(catalog).map(d => d.value), [90]);
  assert.deepEqual(buildDiscountOptions(expandedCatalog).map(d => d.value), [50, 90]);

  // Singular / plural button labels
  assert.equal(formatProductCountLabel(0), 'Show 0 products');
  assert.equal(formatProductCountLabel(1), 'Show 1 product');
  assert.equal(formatProductCountLabel(2), 'Show 2 products');
});


test('shared filters distinguish repeated subcategories and combine offer choices within the page scope', () => {
  const product = (id, category, fields) => normalizeApiProduct({
    ...sampleApiProducts[0], product_id: id, category, subcategory: 'Men', ...fields,
  });
  const fashion = product('F', 'Fashion, Clothing', {
    selling_price: 100, is_flash_deal: true, commission_type: 'fixed', commission_value: 30,
  });
  const shoes = product('S', 'Footwear', {
    selling_price: 200, is_trending: true, commission_type: 'percentage', commission_value: 20,
  });
  const home = product('H', 'Home', { selling_price: 250 });
  const hidden = product('X', 'Footwear', { in_stock: false });
  const catalog = [fashion, shoes, home, hidden];
  const hierarchy = buildCategoryHierarchy(catalog);
  const fashionGroup = hierarchy.find(group => group.name === fashion.category);
  const shoesGroup = hierarchy.find(group => group.name === shoes.category);
  const fashionSub = fashionGroup.subcategories[0].id;
  const shoesSub = shoesGroup.subcategories[0].id;
  assert.notEqual(fashionSub, shoesSub);

  const combined = {
    ...EMPTY_FILTER_DRAFT, category: [fashionGroup.id, shoesGroup.id].join(','),
    subcategory: [fashionSub, shoesSub].join(','), availability: 'in-stock', flash: true, trending: true,
  };
  const roundTrip = parseDraftFromParams(applyFilterDraft(new URLSearchParams(), combined));
  assert.deepEqual(selectStoreProducts(catalog, { filters: roundTrip, sort: 'earnings' }).map(p => p.id), ['S', 'F']);
  assert.deepEqual(selectStoreProducts(catalog, { filters: { ...roundTrip, minPrice: 150 } }).map(p => p.id), ['S']);
  assert.deepEqual(catalogPageProducts(catalog, 'flash-deals').map(p => p.id), ['F']);
  assert.equal(scopeFilterDraft({ ...roundTrip, category: fashionGroup.id }, hierarchy).subcategory, fashionSub);
  assert.deepEqual(selectStoreProducts(catalog, { filters: { ...roundTrip, subcategory: fashionSub } }).map(p => p.id), ['F']);
});

test('pagination helpers partition requested catalog sizes without gaps or duplicates and reset page on filter changes', () => {
  assert.equal(PRODUCTS_PER_PAGE, 9);
  assert.equal(parsePageNumber(null), 1);
  assert.equal(parsePageNumber('0'), 1);
  assert.equal(parsePageNumber('-5'), 1);
  assert.equal(parsePageNumber('abc'), 1);
  assert.equal(parsePageNumber('2.5'), 1);
  assert.equal(parsePageNumber('4'), 4);

  for (const count of [0, 1, 8, 9, 10, 18, 19, 27]) {
    const source = Array.from({ length: count }, (_, i) => `ID-${i + 1}`);
    const expectedPages = Math.ceil(count / PRODUCTS_PER_PAGE);
    const seen = [];
    for (let page = 1; page <= Math.max(expectedPages, 1); page += 1) {
      const res = paginateItems(source, page);
      assert.equal(res.showPagination, count > PRODUCTS_PER_PAGE);
      assert.equal(res.totalPages, expectedPages);
      assert.equal(res.currentPage, expectedPages ? page : 1);
      assert.equal(res.items.length, Math.min(PRODUCTS_PER_PAGE, count - (page - 1) * PRODUCTS_PER_PAGE));
      assert.equal(res.rangeText, count
        ? `Showing ${(page - 1) * PRODUCTS_PER_PAGE + 1}–${Math.min(page * PRODUCTS_PER_PAGE, count)} of ${count} ${count === 1 ? 'product' : 'products'}`
        : '');
      seen.push(...res.items);
    }
    assert.deepEqual(seen, source, `Expected exact non-overlapping partition for ${count} items`);

    const clamped = paginateItems(source, 999);
    assert.equal(clamped.currentPage, expectedPages || 1);
  }

  const empty = paginateItems([], 3);
  assert.equal(empty.showPagination, false);
  assert.equal(empty.totalPages, 0);
  assert.equal(empty.items.length, 0);

  assert.deepEqual(getPaginationItems(1, 13), [1, 2, 3, 'ellipsis-right', 13]);
  assert.deepEqual(getPaginationItems(7, 13), [1, 'ellipsis-left', 6, 7, 8, 'ellipsis-right', 13]);
  assert.deepEqual(getPaginationItems(13, 13), [1, 'ellipsis-left', 11, 12, 13]);

  const withPage2 = buildPageParams(new URLSearchParams('q=kurti&sort=low'), 2);
  assert.equal(withPage2.get('page'), '2');
  assert.equal(withPage2.get('q'), 'kurti');
  assert.equal(buildPageParams(withPage2, 1).has('page'), false);
  assert.equal(applyFilterDraft(withPage2, { ...EMPTY_FILTER_DRAFT, category: 'women' }).has('page'), false);
  assert.equal(resetFilterParams(withPage2).has('page'), false);
});

test('dynamic category hierarchy handles 20+ categories, duplicate casing, missing taxonomy, and removed selections', () => {
  const catalog = [
    ...Array.from({ length: 22 }, (_, i) => normalizeApiProduct({
      ...sampleApiProducts[0],
      product_id: `CAT-${i + 1}`,
      product_name: `Item ${i + 1}`,
      category: i === 0 ? '  fashion ' : i === 1 ? 'Fashion' : `Category With A Long Descriptive Title ${i + 1}`,
      subcategory: i === 0 ? 'women' : i === 1 ? 'Women' : i < 4 ? 'Men' : '',
      selling_price: String(100 + i * 50),
      commission_type: i % 2 === 0 ? 'Fixed' : 'Percentage',
      commission_value: i % 2 === 0 ? '100.00' : '12.00',
    })),
    normalizeApiProduct({
      ...sampleApiProducts[0],
      product_id: 'NO-CAT',
      category: '',
      subcategory: '',
    }),
  ];

  const hierarchy = buildCategoryHierarchy(catalog);
  // 21 unique dynamic categories (CAT-1 & CAT-2 merged under Fashion; NO-CAT excluded from category tabs)
  assert.equal(hierarchy.length, 21);
  const fashion = hierarchy.find(c => c.id === 'fashion');
  assert.equal(fashion.name, 'Fashion');
  assert.equal(fashion.count, 2);
  assert.equal(fashion.subcategories.length, 1);
  assert.equal(fashion.subcategories[0].name, 'Women');
  assert.equal(fashion.subcategories[0].count, 2);
  // Missing category stays visible in All products without creating an 'Uncategorized' tab
  assert.equal(hierarchy.some(c => /uncategorized/i.test(c.name)), false);
  assert.equal(selectStoreProducts(catalog, { page: 'store' }).length, 23);

  // Commission filtering separates percentage rates from fixed commissions cleanly
  const commOpts = buildCommissionOptions(catalog);
  assert.equal(commOpts.hasFixed, true);
  assert.equal(commOpts.hasPercentage, true);
  assert.equal(commOpts.types.length, 2);
  assert.equal(selectStoreProducts(catalog, { filters: { commissionType: 'fixed' } }).length, 11);
  assert.equal(selectStoreProducts(catalog, { filters: { commissionType: 'percentage', minCommission: '10' } }).length, 11);

  // Non-duplicate chips rule: single nav category + subcategory does not create redundant chips
  const navOnlyState = deriveNavigationAndChipsState({
    params: new URLSearchParams('category=fashion&subcategory=fashion::women'),
    hierarchy,
  });
  assert.equal(navOnlyState.activeCategory?.id, 'fashion');
  assert.equal(navOnlyState.activeSubcategory?.id, 'fashion::women');
  assert.equal(navOnlyState.chips.length, 0);
  assert.equal(navOnlyState.activeAdvancedFilterCount, 0);

  // Multi-select categories, removed categories, and price filters remain visible & removable chips
  const extraState = deriveNavigationAndChipsState({
    params: new URLSearchParams('category=removed-cat&minPrice=200&commissionType=fixed'),
    hierarchy,
    commissionTypeLabels: { fixed: 'Fixed (₹)' },
  });
  assert.equal(extraState.activeCategory, null);
  assert.equal(extraState.chips.length, 3);
  assert.equal(extraState.activeAdvancedFilterCount, 3);

  assert.equal(getListingPageConfig('store').allLabel, 'All products');
  assert.equal(getListingPageConfig('flash-deals').allLabel, 'All deals');
  assert.equal(getListingPageConfig('most-shared').allLabel, 'All deals');
  assert.equal(getListingPageConfig('top-deals').allLabel, 'All deals');
});
