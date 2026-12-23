import { before, after, test } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { createServer } from 'vite';
import { normalizeApiProduct } from '../src/Pages/Dashboard/services/productCatalogService.js';
let Guidance, ActivityActions, server, Store, Artwork, Gallery, ProductDetailsDialog, ComingSoon, SectionHeader, ProductCard, ProductPagination;
before(async () => {
  server = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', logLevel: 'error' });
  Guidance = (await server.ssrLoadModule('/src/Pages/Dashboard/activity/ActivityGuidance.jsx')).default;
  ActivityActions = (await server.ssrLoadModule('/src/Pages/Dashboard/activity/MyActivityPage.jsx')).SavedLinkActions;
  Store = (await server.ssrLoadModule('/src/Pages/Dashboard/product-catalog/ProductCatalogPage.jsx')).default;
  Artwork = (await server.ssrLoadModule('/src/Pages/Dashboard/product-catalog/components/ProductArtwork.jsx')).default;
  Gallery = (await server.ssrLoadModule('/src/Pages/Dashboard/product-catalog/components/ProductImageGallery.jsx')).default;
  ProductDetailsDialog = (await server.ssrLoadModule('/src/Pages/Dashboard/product-catalog/components/ProductDetailsDialog.jsx')).default;
  ComingSoon = (await server.ssrLoadModule('/src/Pages/Dashboard/product-catalog/components/CollectionComingSoon.jsx')).default;
  SectionHeader = (await server.ssrLoadModule('/src/Pages/Dashboard/components/AffiliateSectionHeader.jsx')).default;
  ProductCard = (await server.ssrLoadModule('/src/Pages/Dashboard/product-catalog/components/ProductCard.jsx')).default;
  ProductPagination = (await server.ssrLoadModule('/src/Pages/Dashboard/product-catalog/components/ProductPagination.jsx')).default;
});
after(async () => { await server?.close(); });
const product = (id, fields = {}) => normalizeApiProduct({ id, product_id:`TEST-${id}`, product_name:'Test product', category:'Fashion', selling_price:'25', status:true, in_stock:true, affiliate_enabled:true, ...fields });
function renderStore({catalog=[],filtered=catalog,catalogState={},query=''}={}) {
  return renderToString(React.createElement(MemoryRouter,null,React.createElement(Store,{
    page:'store',catalog,filtered,catalogState,params:new URLSearchParams(query),setSort(){},updateFilter(){},setParams(){},
    card:p=>React.createElement('article',{key:p.id,'data-product-id':p.id},p.name),
  })));
}
test('initial Store loading renders contextual products SVG with controls and no zero count or empty state', () => {
  const html=renderStore({catalogState:{loading:true}});
  assert.ok(html.includes('data-motion-asset="products-loading"'));
  assert.ok(html.includes('Loading products…'));
  assert.ok(html.includes('Search Store products'));
  assert.ok(!html.includes('0 products'));
  assert.ok(!html.includes('No matching products'));
  assert.ok(!html.includes('No eligible products available'));
});
test('successful empty, unmatched and failed Store states are exclusive and failures expose Retry', () => {
  const empty=renderStore();
  assert.ok(empty.includes('No products available'));
  assert.ok(!empty.includes('Coming Soon'));
  assert.ok(!empty.includes('No matching products'));
  const unmatched=renderStore({catalog:[product(1, { stock_quantity: 1 })],filtered:[],query:'q=unknown'});
  assert.ok(unmatched.includes('No matching products'));
  assert.ok(!unmatched.includes('Coming Soon'));
  const failed=renderStore({catalogState:{error:'Offline',retry(){}}});
  assert.ok(failed.includes('Retry'));
  assert.ok(!failed.includes('Coming Soon'));
});
test('background refresh and failed refresh retain visible cards without Refreshing text', () => {
  for(const catalogState of [{refreshing:true,hasLoaded:true},{loading:true,refreshing:true,hasLoaded:true},{error:'Offline',hasLoaded:true,retry(){}}]) {
    const html=renderStore({catalog:[product(1)],catalogState});
    assert.ok(html.includes('data-product-id="TEST-1"'));
    assert.ok(!html.includes('zp-card-skeleton'));
    assert.ok(!html.includes('Refreshing'));
    assert.ok(!html.includes('No matching products'));
  }
});
test('Store paginates at 9 items per page across collection pages and omits pagination for <= 9 items', () => {
  for (const count of [0, 1, 8, 9]) {
    const html = renderStore({ catalog: Array.from({ length: count }, (_, i) => product(i + 1)) });
    assert.ok(!html.includes('zp-pagination-nav'), `Did not expect pagination for ${count} items`);
  }

  for (const [count, expectedPages, expectedCards, rangeText] of [
    [10, 2, 1, 'Showing 10–10 of 10 products'],
    [18, 2, 9, 'Showing 10–18 of 18 products'],
    [19, 3, 1, 'Showing 19–19 of 19 products'],
    [27, 3, 9, 'Showing 19–27 of 27 products'],
  ]) {
    const items = Array.from({ length: count }, (_, i) => product(i + 1));
    const html = renderStore({ catalog: items, query: `page=${expectedPages}` });
    assert.equal((html.match(/data-product-id=/g) || []).length, expectedCards);
    assert.ok(html.includes('zp-pagination-nav'));
    assert.ok(html.includes(rangeText));
    assert.ok(html.includes(`Page ${expectedPages}, current page`));
    assert.ok(html.includes('aria-current="page"'));
  }

  // Dedicated collection pages use the same nine-item page size.
  const flashItems = Array.from({ length: 10 }, (_, i) => product(i + 1, { is_flash_deal: true }));
  const flashHtml = renderToString(React.createElement(MemoryRouter, null, React.createElement(Store, {
    page: 'flash-deals',
    catalog: flashItems,
    filtered: flashItems,
    catalogState: {},
    params: new URLSearchParams('page=2'),
    setSort() {},
    updateFilter() {},
    setParams() {},
    card: p => React.createElement('article', { key: p.id, 'data-product-id': p.id }, p.name),
  })));
  assert.equal((flashHtml.match(/data-product-id=/g) || []).length, 1);
  assert.ok(flashHtml.includes('Showing 10–10 of 10 products'));

  // A single page never exposes pagination controls.
  const singlePagination = renderToString(React.createElement(ProductPagination, {
    currentPage: 1,
    totalPages: 1,
    totalItems: 9,
    onPageChange() {},
  }));
  assert.equal(singlePagination, '');

  const firstPagePagination = renderToString(React.createElement(ProductPagination, {
    currentPage: 1,
    totalPages: 3,
    totalItems: 27,
    onPageChange() {},
  }));
  const lastPagePagination = renderToString(React.createElement(ProductPagination, {
    currentPage: 3,
    totalPages: 3,
    totalItems: 27,
    onPageChange() {},
  }));
  const navButton = (html, label) => html.match(new RegExp(`<button\\b(?=[^>]*aria-label="${label}")[^>]*>`))?.[0] || '';
  assert.match(navButton(firstPagePagination, 'Previous page'), /\sdisabled(?:="")?/);
  assert.doesNotMatch(navButton(firstPagePagination, 'Next page'), /\sdisabled(?:="")?/);
  assert.doesNotMatch(navButton(lastPagePagination, 'Previous page'), /\sdisabled(?:="")?/);
  assert.match(navButton(lastPagePagination, 'Next page'), /\sdisabled(?:="")?/);
});
test('unsupported sort metrics stay hidden and missing images retain their unavailable placeholder', () => {
  const html=renderStore({catalog:[product(1)]});
  for(const label of ['Newest arrivals','Highest potential earnings','Most shared','Best selling']) assert.ok(!html.includes(label));
  const art=renderToString(React.createElement(Artwork,{product:product(1),isDemo:false}));
  assert.ok(art.includes('Image unavailable'));
  assert.ok(!art.includes('<img'));
  const validArt=renderToString(React.createElement(Artwork,{product:product(2,{product_images:[{image:'/media/shirt.jpg'}]}),isDemo:false}));
  assert.ok(validArt.includes('<img'));
  assert.ok(validArt.includes('zp-art-skeleton'));
  const legacyOnly=renderToString(React.createElement(Artwork,{product:product(3,{product_images:[],images:'https://cdn.example.com/legacy.jpg'}),isDemo:false}));
  assert.ok(legacyOnly.includes('Image unavailable'));
  assert.ok(!legacyOnly.includes('<img'));
  const unmatched=renderToString(React.createElement(Artwork,{product:{id:'MISSING-99',name:'Deleted product'},fallbackMessage:''}));
  assert.ok(!unmatched.includes('/affiliate/products/'));
  assert.ok(!unmatched.includes('<img'));
  assert.ok(!unmatched.includes('<span></span>'));
});

test('CollectionComingSoon renders section copy, unsupported state, and error retry cleanly', () => {
  for (const [key, title, expectAction] of [
    ['trending', 'No trending products right now', true],
    ['new-arrivals', 'No new arrivals right now', true],
    ['flash-deals', 'No flash deals right now', true],
    ['most-shared', 'No shared deals yet', true],
    ['top-deals', 'No top deals today', true],
    ['store', 'No products available', false],
  ]) {
    const html = renderToString(React.createElement(MemoryRouter, null, React.createElement(ComingSoon, { collection: key })));
    assert.ok(html.includes(title), `Missing title for ${key}`);
    assert.ok(!html.includes('Coming Soon'));
    assert.equal(html.includes('Explore store'), expectAction);
  }
  const unsupportedHtml = renderToString(React.createElement(MemoryRouter, null, React.createElement(ComingSoon, { collection: 'most-shared', variant: 'unsupported' })));
  assert.ok(unsupportedHtml.includes('Sharing rankings unavailable'));
  assert.ok(unsupportedHtml.includes('Explore store'));
  const errHtml = renderToString(React.createElement(MemoryRouter, null, React.createElement(ComingSoon, { collection: 'flash-deals', variant: 'error', onRetry() {} })));
  assert.ok(errHtml.includes('Retry'));
  assert.ok(!errHtml.includes('Coming Soon'));
});

test('SectionHeader renders unified collection icons, subtitles, accent lines, and horizontal View all arrow without count badges', () => {
  const disabledHtml = renderToString(React.createElement(MemoryRouter, null, React.createElement(SectionHeader, { title: 'Top-selling flash deals', to: 'flash-deals', collection: 'flash-deals', disableViewAll: true })));
  assert.ok(disabledHtml.includes('disabled'));
  assert.ok(disabledHtml.includes('is-disabled'));
  assert.ok(disabledHtml.includes('Explore limited-time offers'));
  assert.ok(disabledHtml.includes('zp-section-accent-line'));
  assert.ok(disabledHtml.includes('is-accent-amber'));
  assert.ok(!disabledHtml.includes('<a '));
  assert.ok(!disabledHtml.includes('zp-section-count'));

  const enabledHtml = renderToString(React.createElement(MemoryRouter, null, React.createElement(SectionHeader, { title: 'Trending Zaylo products', to: 'store', collection: 'trending', disableViewAll: false })));
  assert.ok(enabledHtml.includes('<a '));
  assert.ok(!enabledHtml.includes('is-disabled'));
  assert.ok(enabledHtml.includes('Explore popular picks'));
  assert.ok(!enabledHtml.includes('zp-section-count'));
  assert.ok(enabledHtml.includes('lucide-chevron-right'));
  assert.ok(!enabledHtml.includes('lucide-arrow-up-right'));

  // Plain headers (such as Explore ZayloPe) omit collection chrome.
  const plainHtml = renderToString(React.createElement(MemoryRouter, null, React.createElement(SectionHeader, { title: 'Explore ZayloPe' })));
  assert.ok(!plainHtml.includes('zp-section-icon'));
  assert.ok(!plainHtml.includes('zp-section-accent-line'));
});

test('ProductCard replaces duplicate unavailable earnings lines and keeps unique product IDs', () => {
  const noRate = renderToString(React.createElement(ProductCard, {
    product: product('A', { product_name: 'glases', selling_price: '0.01' }),
    authContext: { isAuthenticated: false, authResolved: true, demoMode: false },
  }));
  assert.ok(noRate.includes('data-product-id="TEST-A"'));
  assert.ok(noRate.includes('Earnings rate not available'));
  assert.ok(!noRate.includes('Rate unavailable'));
  assert.ok(!noRate.includes('Potential earnings'));
  assert.ok(noRate.includes('0.01'));
  // Unauthenticated / missing resolver disables all sharing buttons cleanly
  assert.ok(noRate.includes('disabled'));

  const withRate = renderToString(React.createElement(ProductCard, {
    product: product('B', { product_name: 'glases', selling_price: '500', commission_rate: '12' }),
    authContext: { isAuthenticated: false, authResolved: true, demoMode: false },
  }));
  assert.ok(withRate.includes('data-product-id="TEST-B"'));
  assert.ok(withRate.includes('Earn Up to 12%'));
  assert.ok(withRate.includes('Potential earnings'));
  assert.ok(withRate.includes('60.00'));
  assert.ok(!withRate.includes('Earnings rate not available'));
});

test('ProductCard displays promotional badges only when showPromotionalBadge is true and preserves stock/availability labels', () => {
  const cases = [
    ['Flash Deal', { is_flash_deal: true }],
    ['Top Deal', { is_today_top_deal: true }],
    ['Best Seller', { is_best_seller: true }],
    ['Trending', { is_trending: true }],
    ['Most Shared', { share_count: 14 }],
  ];
  cases.forEach(([label, fields], index) => {
    const p = product(100 + index, fields);
    const storeHtml = renderToString(React.createElement(ProductCard, {
      product: p,
      popular: true,
      showPromotionalBadge: true,
      authContext: { isAuthenticated: false, authResolved: true, demoMode: false },
    }));
    assert.ok(storeHtml.includes(`>${label}<`), `Expected ${label} on Store card`);

    const collectionHtml = renderToString(React.createElement(ProductCard, {
      product: p,
      popular: true,
      showPromotionalBadge: false,
      authContext: { isAuthenticated: false, authResolved: true, demoMode: false },
    }));
    assert.ok(!collectionHtml.includes(`>${label}<`), `Did not expect ${label} when showPromotionalBadge=false`);
    assert.ok(!collectionHtml.includes('zp-card-badges'));
    assert.ok(!collectionHtml.includes('zp-popular-chip'));
  });

  // Stock/availability indicator remains visible even when promotional badges are hidden
  const outOfStockFlash = product('OOS-1', { is_flash_deal: true, in_stock: false, stock_quantity: 0 });
  const oosHtml = renderToString(React.createElement(ProductCard, {
    product: outOfStockFlash,
    showPromotionalBadge: false,
    authContext: { isAuthenticated: false, authResolved: true, demoMode: false },
  }));
  assert.ok(oosHtml.includes('UNAVAILABLE'));
  assert.ok(!oosHtml.includes('Flash Deal'));

  // Dedicated collection pages receive showPromotionalBadge=false while Store receives true
  const badgesReceived = [];
  for (const page of ['store', 'flash-deals', 'most-shared', 'top-deals', 'smart-affiliate']) {
    renderToString(React.createElement(MemoryRouter, null, React.createElement(Store, {
      page,
      catalog: [product('CHECK-1', { is_flash_deal: true })],
      filtered: [product('CHECK-1', { is_flash_deal: true })],
      catalogState: {},
      params: new URLSearchParams(),
      setSort() {},
      updateFilter() {},
      setParams() {},
      card: (_p, _popular, _compact, showPromotionalBadge) => {
        badgesReceived.push({ page, showPromotionalBadge });
        return React.createElement('article', { key: _p.id });
      },
    })));
  }
  assert.deepEqual(badgesReceived, [
    { page: 'store', showPromotionalBadge: true },
    { page: 'flash-deals', showPromotionalBadge: false },
    { page: 'most-shared', showPromotionalBadge: false },
    { page: 'top-deals', showPromotionalBadge: false },
    { page: 'smart-affiliate', showPromotionalBadge: false },
  ]);
});

test('ProductImageGallery hides navigation for fewer than 2 images and renders full controls for multi-image products', () => {
  const emptyHtml = renderToString(React.createElement(Gallery, {
    product: product('EMPTY', { product_images: [] }),
  }));
  assert.ok(emptyHtml.includes('Image unavailable'));
  assert.ok(!emptyHtml.includes('Previous product image'));
  assert.ok(!emptyHtml.includes('zp-gallery-counter'));
  assert.ok(!emptyHtml.includes('zp-product-thumbnails'));
  assert.ok(!emptyHtml.includes('zp-gallery-toolbar'));

  const singleHtml = renderToString(React.createElement(Gallery, {
    product: product('ONE', { product_images: [{ image: '/media/one.jpg' }] }),
  }));
  assert.ok(singleHtml.includes('loading="eager"'));
  assert.ok(!singleHtml.includes('Previous product image'));
  assert.ok(!singleHtml.includes('zp-gallery-counter'));
  assert.ok(!singleHtml.includes('zp-product-thumbnails'));
  assert.ok(!singleHtml.includes('zp-gallery-toolbar'));
  assert.ok(singleHtml.includes('zp-gallery-zoom'));

  for (const imageCount of [2, 3, 4, 6, 10, 20]) {
    const imagePaths = Array.from({ length: imageCount }, (_, index) => `/media/${imageCount}-${index}.jpg`);
    const multiHtml = renderToString(React.createElement(Gallery, {
      product: product(`MULTI-${imageCount}`, {
        product_name: 'Jhumka Combo',
        product_images: imagePaths.map(image => ({ image })),
      }),
    }));

    assert.ok(multiHtml.includes('Previous product image'));
    assert.ok(multiHtml.includes('Next product image'));
    assert.ok(multiHtml.includes(`1 / ${imageCount}`));
    assert.ok(multiHtml.includes('zp-product-thumbnails'));
    assert.ok(multiHtml.includes('zp-gallery-toolbar has-multiple'));
    assert.equal((multiHtml.match(/class="zp-gallery-counter"/g) || []).length, 1);
    assert.equal((multiHtml.match(/class="zp-thumb-btn/g) || []).length, imageCount);
    assert.equal((multiHtml.match(/loading="lazy"/g) || []).length, imageCount);
    assert.ok(multiHtml.includes('aria-pressed="true"'));
    const imagePositions = imagePaths.map(image => multiHtml.indexOf(image));
    assert.deepEqual(imagePositions, [...imagePositions].sort((a, b) => a - b));
  }
});

test('ProductDetailsDialog uses descriptions when present and places specifications full-width when absent', () => {
  for (const description of [undefined, null, '', '   ', 'A short description.', 'A meaningful product description with enough detail to balance the two existing columns.']) {
    const item = product(90, { product_name: 'Watch', category: 'Accessories', material: 'Leather', description });
    const html = renderToString(React.createElement(ProductDetailsDialog, {
      product: item, authContext: { authResolved: true, demoMode: true }, onClose() {}, onShare() {},
    }));
    const hasDescription = Boolean(description?.trim());
    assert.equal((html.match(/class="zp-specs-section"/g) || []).length, 1);
    assert.equal(html.includes('zp-description-section'), hasDescription);
    assert.equal(html.includes('Description</h4>'), hasDescription);
    assert.equal(html.includes('About this product</h4>'), false);
    assert.equal(html.includes('zp-details-wide-specifications'), !hasDescription);
  }
});

test('ProductDetailsDialog omits empty specifications and renders one grid for one through eight supplied fields', () => {
  const emptyHtml = renderToString(React.createElement(ProductDetailsDialog, {
    product: product(91, { category: '', brand: 'ZAYLO', description: '' }),
    authContext: { authResolved: true, demoMode: true },
    onClose() {},
    onShare() {},
  }));
  assert.ok(!emptyHtml.includes('class="zp-specs-section"'));

  for (let count = 1; count <= 8; count += 1) {
    const attributes = Object.fromEntries(
      Array.from({ length: count }, (_, index) => [`Specification ${index + 1}`, `Value ${index + 1}`]),
    );
    const html = renderToString(React.createElement(ProductDetailsDialog, {
      product: product(`specs-${count}`, {
        category: '',
        brand: 'ZAYLO',
        product_type: 'Regular Product',
        description: 'A supplied product description.',
        attributes,
      }),
      authContext: { authResolved: true, demoMode: true },
      onClose() {},
      onShare() {},
    }));
    assert.ok(html.includes(`data-count="${count}"`), `Expected ${count} specification fields`);
    assert.equal((html.match(/class="zp-product-spec/g) || []).length, count);
    assert.equal((html.match(/class="zp-specs-section"/g) || []).length, 1);
  }
});

test('ProductDetailsDialog renders independent product and sharing columns, description below pricing, responsive specs, and Product ID bar', () => {
  const prod30 = product(30, {
    product_id: 'ZAYLO-1796876214205-257',
    product_name: 'Gold Plated Traditional Jhumka Earrings with Bangles Combo Set for Women',
    product_type: 'New Arrival',
    category: 'Fashion',
    subcategory: 'Women',
    description: 'These beautifully crafted earrings feature a stunning dual peacock design.',
    quality_fabric_type: 'Gold Plated',
    sizes: '',
    mrp: '899.00',
    selling_price: '649.00',
    commission_type: 'Percentage',
    commission_value: '8.00',
    stock_quantity: 20,
    product_images: [
      { image: '/media/j1.jpg' },
      { image: '/media/j2.jpg' },
      { image: '/media/j3.jpg' },
    ],
  });
  const html30 = renderToString(React.createElement(ProductDetailsDialog, {
    product: prod30,
    authContext: { userId: 'u@test.com', isAuthenticated: true, authResolved: true, demoMode: true },
    onClose() {},
    onShare() {},
  }));
  assert.ok(html30.includes('Gold Plated Traditional Jhumka Earrings'));
  assert.ok(html30.includes('Customer saves'));
  assert.ok(html30.includes('Your potential earnings'));
  assert.ok(html30.includes('Per eligible sale'));
  assert.ok(html30.includes('Commission rate'));
  assert.ok(html30.includes('8%'));
  assert.ok(html30.includes('51.92'));
  assert.ok(html30.includes('Share &amp; Earn'));
  assert.ok(html30.includes('Recommend products and earn commission.'));
  assert.ok(!html30.includes('Share this product'));
  assert.ok(html30.includes('Description</h4>'));
  assert.ok(html30.includes('Specifications'));
  assert.ok(html30.includes('Material / Finish'));
  assert.ok(html30.includes('Gold Plated'));
  assert.ok(html30.includes('Collection'));
  assert.ok(html30.includes('New Arrival'));
  assert.ok(!html30.includes('>Fabric<'));
  assert.ok(!html30.includes('>Size<'));
  assert.ok(!html30.includes('>Availability<'));
  assert.ok(html30.includes('zp-product-id-bar'));
  assert.ok(html30.includes('ZAYLO-1796876214205-257'));
  assert.ok(html30.includes('Copy product ID ZAYLO-1796876214205-257'));
  assert.ok(html30.includes('Earn commission on eligible purchases.'));
  assert.ok(html30.includes('>Copy link</span>'));
  assert.ok(html30.includes('>Copy Link</span>'));
  assert.ok(!html30.includes('Copy your product link and share it with others.'));
  assert.ok(html30.includes('Preview links do not track purchases or generate actual commissions.'));
  assert.ok(!html30.includes('Preparing your personalized affiliate link'));
  // Single set of sharing buttons on desktop (no duplicate footer)
  assert.ok(!html30.includes('zp-details-mobile-footer'));
  assert.equal((html30.match(/zp-modal-wa-btn/g) || []).length, 1);
  assert.equal((html30.match(/zp-modal-share-btn/g) || []).length, 1);
  assert.equal((html30.match(/zp-modal-copy-wrap/g) || []).length, 1);
  assert.equal((html30.match(/Preview links do not track purchases or generate actual commissions\./g) || []).length, 1);

  // Description stays with product information; compact specs follow the sharing workflow.
  const sections = ['zp-details-primary-grid', 'zp-details-left-col', 'zp-details-summary', 'zp-description-section', 'zp-details-right-col', 'zp-earnings-card', 'zp-details-share-controls', 'zp-how-card', 'zp-specs-section', 'zp-product-id-bar'];
  const positions = sections.map(section => html30.indexOf(section));
  assert.ok(positions.every(position => position >= 0));
  assert.deepEqual(positions, [...positions].sort((a, b) => a - b));
  assert.ok(!html30.includes('zp-details-wide-specifications'));

  const html30Guest = renderToString(React.createElement(ProductDetailsDialog, {
    product: prod30,
    authContext: { userId: '', isAuthenticated: false, authResolved: true, demoMode: true },
    onClose() {},
    onShare() {},
  }));
  assert.ok(html30Guest.includes('>WhatsApp<'));
  assert.ok(html30Guest.includes('Sign in to share'));
  assert.ok(html30Guest.includes('Sign in to copy affiliate links.'));

  const fixedLongProd = product(25, {
    product_id: 'ZAYLO-FIXED-25',
    product_name: 'Cotton Casual Shirt',
    category: 'Home & Living',
    subcategory: 'Living Room',
    description: 'Long description '.repeat(25).trim(),
    quality_fabric_type: 'Cotton',
    sizes: 'L',
    commission_type: 'Fixed',
    commission_value: '100.00',
    selling_price: '499.00',
    specifications: { Warranty: '1 Year', Capacity: 0 },
  });
  const htmlFixed = renderToString(React.createElement(ProductDetailsDialog, {
    product: fixedLongProd,
    authContext: { userId: 'u@test.com', isAuthenticated: true, authResolved: true, demoMode: false },
    onClose() {},
    onShare() {},
  }));
  assert.match(htmlFixed, /class="zp-earnings-rate">₹100<\/strong><span class="zp-earnings-sub">Fixed commission<\/span>/);
  assert.ok(htmlFixed.includes('100.00'));
  assert.ok(htmlFixed.includes('Read more'));
  assert.match(htmlFixed, /zp-details-description is-clamped/);
  assert.ok(htmlFixed.includes('>Fabric<'));
  assert.ok(htmlFixed.includes('Available sizes'));
  assert.match(htmlFixed, /class="zp-product-size-tag">L<\/li>/);
  assert.ok(htmlFixed.includes('Warranty'));
  assert.ok(htmlFixed.includes('>0<'));

  const prod29 = normalizeApiProduct({
    id: 29,
    product_id: 'ZAYLO-1796842502755-967',
    product_name: 'shirts',
    category: 'Fashion',
    subcategory: 'Men',
    mrp: '1100.00',
    selling_price: '999.81',
    images: 'http://localhost:5173/admin,http://localhost:5173/admin',
    product_images: [],
    stock_quantity: 10,
    in_stock: true,
    affiliate_enabled: false,
    status: true,
    commission_type: 'Percentage',
    commission_value: '0.00',
    is_flash_deal: true,
    flash_deal_price: '100.00',
    flash_deal_start: '2026-12-10T00:24:00+05:30',
    flash_deal_end: '2026-12-10T00:26:00+05:30',
  }, { now: Date.parse('2026-12-10T12:30:00+05:30') });
  const html29 = renderToString(React.createElement(ProductDetailsDialog, {
    product: prod29,
    authContext: { userId: 'u@test.com', isAuthenticated: true, authResolved: true, demoMode: true },
    onClose() {},
    onShare() {},
  }));
  assert.ok(html29.includes('Image unavailable'));
  assert.ok(html29.includes('999.81'));
  assert.ok(!html29.includes('Flash Deal'));
  assert.ok(html29.includes('Affiliate disabled'));
  assert.ok(html29.includes('This product is not eligible for affiliate sharing.'));
  assert.ok(html29.includes('Only eligible products can earn commission.'));
  assert.match(html29, /class="zp-share-btn zp-modal-share-btn" disabled/);
  assert.ok(!html29.includes('zp-product-thumbnails'));
});

test('unavailable commission is shown once and does not determine affiliate eligibility', () => {
  for (const [commission_type, commission_value] of [
    ['Percentage', '0.00'],
    ['Fixed', null],
    ['Fixed', '-1.00'],
  ]) {
    const html = renderToString(React.createElement(ProductDetailsDialog, {
      product: product('missing-commission', { commission_type, commission_value, stock_quantity: 2 }),
      authContext: { userId: 'u@test.com', isAuthenticated: true, authResolved: true, demoMode: true },
      onClose() {},
      onShare() {},
    }));
    assert.equal((html.match(/Commission unavailable/g) ?? []).length, 1);
    assert.ok(html.includes('Earnings information is currently unavailable for this product.'));
    assert.ok(!html.includes('zp-earnings-amount'));
    assert.ok(!html.includes('Rate unavailable'));
    assert.ok(!html.includes('Affiliate disabled'));
    assert.ok(html.includes('Preview links do not track purchases or generate actual commissions.'));
  }
});

test('ProductCatalogPage renders subcategories below selected parent, chevron breadcrumbs without joined text, non-duplicate chips, and page-specific All labels', () => {
  const catalog = [
    product(30, {
      product_id: 'ZAYLO-30',
      product_name: 'Gold Plated Traditional Jhumka Earrings',
      category: 'Fashion',
      subcategory: 'Women',
      selling_price: '649.00',
      stock_quantity: 20,
    }),
    product(28, {
      product_id: 'ZAYLO-28',
      product_name: 'Casual Men Shirt',
      category: 'Fashion',
      subcategory: 'Men',
      selling_price: '355.00',
      stock_quantity: 11,
      is_flash_deal: true,
    }),
    product(24, {
      product_id: 'ZAYLO-24',
      product_name: 'Men Sandals',
      category: 'Footwear',
      subcategory: 'Men',
      selling_price: '499.00',
      stock_quantity: 10,
    }),
  ];

  // Store root uses All products and hides subcategories until parent selected
  const storeHtml = renderStore({ catalog });
  assert.ok(storeHtml.includes('All products'));
  assert.ok(!storeHtml.includes('zs-subcategories'));
  assert.ok(!storeHtml.includes('zs-breadcrumbs'));

  // Selecting Fashion renders contextual subcategory strip + clean breadcrumb + zero duplicate chips
  const fashionHtml = renderStore({
    catalog,
    filtered: catalog.slice(0, 2),
    query: 'category=fashion',
  });
  assert.ok(fashionHtml.includes('zs-subcategories'));
  assert.ok(fashionHtml.includes('All Fashion'));
  assert.ok(fashionHtml.includes('Women'));
  assert.ok(fashionHtml.includes('Men'));
  assert.ok(fashionHtml.includes('aria-label="Breadcrumb"'));
  assert.ok(!fashionHtml.includes('StoreFashion'));
  assert.ok(!fashionHtml.includes('zs-chips'));

  // Selecting Women under Fashion isolates Jhumka without duplicating Category/Subcategory chips
  const womenHtml = renderStore({
    catalog,
    filtered: [catalog[0]],
    query: 'category=fashion&subcategory=fashion::women',
  });
  assert.ok(womenHtml.includes('Gold Plated Traditional Jhumka Earrings'));
  assert.ok(!womenHtml.includes('zs-chips'));
  assert.ok(womenHtml.includes('aria-label="Category: Fashion / Women"'));
  assert.ok(!womenHtml.includes('zs-category-option-main is-selected'));
  assert.ok(womenHtml.includes('zs-category-option zs-category-suboption is-selected'));
  assert.ok(!womenHtml.includes('lucide-check'));
  assert.ok(!womenHtml.includes('zs-category-indicator'));

  // Additional price filter adds Price chip & Clear All without repeating Category chip
  const pricedHtml = renderStore({
    catalog,
    filtered: [catalog[0]],
    query: 'category=fashion&minPrice=500',
  });
  assert.ok(pricedHtml.includes('zs-chips'));
  assert.ok(pricedHtml.includes('Min price'));
  const priceChips = pricedHtml.match(/<div class="zs-chips"[^>]*>(.*?)<\/div>/s)?.[1] || '';
  assert.ok(!priceChips.includes('Category: Fashion'));
  assert.ok(pricedHtml.includes('Clear All'));

  // Flash Deals uses All deals and scoped categories (excludes Footwear which isn't a flash deal)
  const flashHtml = renderToString(React.createElement(MemoryRouter, null, React.createElement(Store, {
    page: 'flash-deals',
    catalog,
    filtered: [catalog[1]],
    catalogState: {},
    params: new URLSearchParams(),
    setSort() {},
    updateFilter() {},
    setParams() {},
    card: p => React.createElement('article', { key: p.id, 'data-product-id': p.id }, p.name),
  })));
  assert.ok(flashHtml.includes('All deals'));
  assert.ok(flashHtml.includes('Fashion'));
  assert.ok(!flashHtml.includes('Footwear'));

  // Large 15-category fixture renders View all button; small catalog omits it
  assert.ok(!storeHtml.includes('zs-view-all-cats-btn'));
  const manyCatsCatalog = Array.from({ length: 15 }, (_, i) => product(50 + i, {
    category: `Category ${i + 1}`,
    stock_quantity: 5,
  }));
  const largeHtml = renderStore({ catalog: manyCatsCatalog });
  assert.ok(largeHtml.includes('View all (15)'));
});


test('related catalog pages share product counts and compact check-free category navigation', () => {
  const catalog = [product(901, {
    category: 'Electronics', subcategory: 'Phones', stock_quantity: 10,
    is_trending: true, product_type: 'New Arrival', is_flash_deal: true,
    is_today_top_deal: true, share_count: 12,
  })];
  for (const page of ['store', 'trending', 'new-arrivals', 'flash-deals', 'most-shared', 'top-deals', 'smart-affiliate']) {
    for (const query of ['', 'category=electronics&subcategory=electronics::phones']) {
      const html = renderToString(React.createElement(MemoryRouter, null, React.createElement(Store, {
        page, catalog, filtered:catalog, catalogState:{hasLoaded:true}, params:new URLSearchParams(query),
        setSort(){}, updateFilter(){}, setParams(){}, card:p=>React.createElement('article',{key:p.id},p.name),
      })));
      assert.ok(html.includes('zs-catalog--compact-categories'), page);
      assert.ok(html.includes('zs-heading-count'), page);
      assert.ok(html.includes('1 product'), page);
      assert.ok(!html.includes('zs-menu-count'), page);
      assert.ok(!html.includes('zs-sub-count'), page);
      assert.ok(!html.includes('zs-category-indicator'), page);
      assert.ok(!html.includes('lucide-check'), page);
      assert.ok(html.includes('lucide-smartphone'), page);
      if (query) {
        assert.ok(html.includes('Category: Electronics / Phones'), page);
        assert.ok(html.includes('zs-category-option zs-category-suboption is-selected'), page);
        assert.ok(!html.includes('zs-category-option-main is-selected'), page);
      } else {
        assert.ok(html.includes(['store', 'trending', 'smart-affiliate'].includes(page) ? 'All products' : page === 'new-arrivals' ? 'All new arrivals' : 'All deals'), page);
      }
    }
  }
});

test('product previews remain idle until an explicit sharing action and retain Copy Link', () => {
  const html = renderToString(React.createElement(ProductDetailsDialog, {
    product: product(47), authContext: { userId: 'member@example.test', isAuthenticated: true, authResolved: true, demoMode: true }, onClose() {}, onShare() {},
  }));
  assert.ok(html.includes('Copy Link'));
  assert.ok(html.includes('data-copy-state="idle"'));
  assert.ok(!html.includes('data-copy-state="preparing"'));
});

test('table and Link Details share validated complete URL actions with stable labels', () => {
  const link = { id: 9, product_id: 'P1', productLabel: 'Complete product name', affiliate_url: 'https://example.test/r/original?product=P1&ref=unaltered' };
  const html = renderToString(React.createElement(ActivityActions, { link, userId: 'member@example.test' }));
  assert.ok(html.includes('Copy Link'));
  assert.ok(html.includes('Open Link'));
  assert.ok(html.includes('ref=unaltered'));
  assert.ok(html.includes('rel="noopener noreferrer"'));
  const unsafe = renderToString(React.createElement(ActivityActions, { link: { ...link, affiliate_url: 'javascript:alert(1)' }, userId: 'member@example.test' }));
  assert.ok(!unsafe.includes('href="javascript:'));
  assert.ok(unsafe.includes('aria-disabled="true"'));
});

test('beginner guidance has three eligible-purchase steps and stays compact for returning users', () => {
  const first = renderToString(React.createElement(Guidance, { firstTime: true }));
  const returning = renderToString(React.createElement(Guidance));
  assert.ok(first.includes('open=""'));
  assert.ok(!returning.includes('open=""'));
  assert.equal((first.match(/<li>/g) || []).length, 3);
  assert.ok(first.includes('How it works'));
  assert.ok(first.includes('eligible purchases'));
});

test('ProductCard displays the official Zaylo logo without generic Z badge or duplicate lettering', () => {
  const defaultBrand = renderToString(React.createElement(ProductCard, {
    product: product('Z1', { brand: '' }),
    authContext: { isAuthenticated: false, authResolved: true, demoMode: false },
  }));
  assert.ok(defaultBrand.includes('zp-brand-logo-frame'));
  assert.ok(defaultBrand.includes('alt="ZAYLO"'));
  assert.ok(!defaultBrand.includes('zp-brand-z'));
  assert.ok(!defaultBrand.includes('<span>ZAYLO</span>'));

  const explicitZaylo = renderToString(React.createElement(ProductCard, {
    product: product('Z2', { brand: 'ZAYLO' }),
    authContext: { isAuthenticated: false, authResolved: true, demoMode: false },
  }));
  assert.ok(explicitZaylo.includes('zp-brand-logo-frame'));
  assert.ok(!explicitZaylo.includes('<span>ZAYLO</span>'));
  assert.ok(!explicitZaylo.includes('zp-brand-z'));

  const thirdParty = renderToString(React.createElement(ProductCard, {
    product: product('Z3', { brand: 'Acme Goods' }),
    authContext: { isAuthenticated: false, authResolved: true, demoMode: false },
  }));
  assert.ok(thirdParty.includes('Acme Goods'));
  assert.ok(!thirdParty.includes('zp-brand-logo-frame'));
  assert.ok(!thirdParty.includes('zp-brand-z'));
});

test('ProductDetailsDialog renders three-step How it works process with subtitles and non-interactive steps', () => {
  const html = renderToString(React.createElement(ProductDetailsDialog, {
    product: product(48, { commission_rate: '10', selling_price: '100' }),
    authContext: { userId: 'member@example.test', isAuthenticated: true, authResolved: true, demoMode: true },
    onClose() {},
    onShare() {},
  }));
  assert.ok(html.includes('zp-how-heading">How it works</h4>'));
  assert.ok(html.includes('>Copy link</span>'));
  assert.ok(html.includes('>Get your link</span>'));
  assert.ok(html.includes('>Share</span>'));
  assert.ok(html.includes('>Share your link</span>'));
  assert.ok(html.includes('>Earn</span>'));
  assert.ok(html.includes('>Get commission</span>'));
  assert.ok(html.includes('Earn commission on eligible purchases.'));
  assert.equal((html.match(/zp-how-icon-wrap/g) || []).length, 3);
  assert.equal((html.match(/zp-how-connector/g) || []).length, 2);
  assert.ok(!html.match(/<li class="zp-how-step"[^>]*><button/));
});
