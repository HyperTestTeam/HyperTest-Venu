import { before, after, test } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { createServer } from 'vite';
import { normalizeApiProduct } from '../src/Pages/Dashboard/services/productCatalogService.js';
let server, Store, Artwork, ComingSoon, SectionHeader, ProductCard;
before(async () => {
  server = await createServer({ server: { middlewareMode: true }, appType: 'custom' });
  Store = (await server.ssrLoadModule('/src/Pages/Dashboard/product-catalog/ProductCatalogPage.jsx')).default;
  Artwork = (await server.ssrLoadModule('/src/Pages/Dashboard/product-catalog/components/ProductArtwork.jsx')).default;
  ComingSoon = (await server.ssrLoadModule('/src/Pages/Dashboard/product-catalog/components/CollectionComingSoon.jsx')).default;
  SectionHeader = (await server.ssrLoadModule('/src/Pages/Dashboard/components/AffiliateSectionHeader.jsx')).default;
  ProductCard = (await server.ssrLoadModule('/src/Pages/Dashboard/product-catalog/components/ProductCard.jsx')).default;
});
after(async () => { await server?.close(); });
const product = (id, fields = {}) => normalizeApiProduct({ id, product_id:`TEST-${id}`, product_name:'Test product', category:'Fashion', selling_price:'25', status:true, in_stock:true, affiliate_enabled:true, ...fields });
function renderStore({catalog=[],filtered=catalog,catalogState={},query=''}={}) {
  return renderToString(React.createElement(MemoryRouter,null,React.createElement(Store,{
    page:'store',catalog,filtered,catalogState,params:new URLSearchParams(query),setSort(){},updateFilter(){},setParams(){},
    card:p=>React.createElement('article',{key:p.id,'data-product-id':p.id},p.name),
  })));
}
test('initial Store loading renders six skeletons with controls and no zero count or empty state', () => {
  const html=renderStore({catalogState:{loading:true}});
  assert.equal((html.match(/zp-card-skeleton/g)||[]).length,6);
  assert.ok(html.includes('Search Store products'));
  assert.ok(!html.includes('0 products'));
  assert.ok(!html.includes('No matching products'));
  assert.ok(!html.includes('No eligible products available'));
});
test('successful empty, unmatched and failed Store states are exclusive and failures expose Retry', () => {
  const empty=renderStore();
  assert.ok(empty.includes('Coming Soon'));
  assert.ok(empty.includes('No products available right now.'));
  assert.ok(!empty.includes('No matching products'));
  const unmatched=renderStore({catalog:[product(1)],filtered:[],query:'q=unknown'});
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
test('Store limits the first page to 24 products and exposes Load more for the rest', () => {
  const html=renderStore({catalog:Array.from({length:30},(_,i)=>product(i))});
  assert.equal((html.match(/data-product-id=/g)||[]).length,24);
  assert.ok(html.includes('Load more products'));
  assert.ok(!renderStore({catalog:[product(1)]}).includes('Load more products'));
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
});

test('CollectionComingSoon renders section copy and error retry cleanly', () => {
  for (const [key, copy] of [
    ['trending', 'No trending products available right now.'],
    ['flash-deals', 'No qualifying flash deals available right now.'],
    ['most-shared', 'No sharing data available yet.'],
    ['top-deals', 'No top deals available today.'],
    ['store', 'No products available right now.'],
  ]) {
    const html = renderToString(React.createElement(ComingSoon, { collection: key }));
    assert.ok(html.includes('Coming Soon'));
    assert.ok(html.includes(copy));
  }
  const errHtml = renderToString(React.createElement(ComingSoon, { collection: 'flash-deals', variant: 'error', onRetry() {} }));
  assert.ok(errHtml.includes('Retry'));
  assert.ok(!errHtml.includes('Coming Soon'));
});

test('SectionHeader disables View all only when disableViewAll is true', () => {
  const disabledHtml = renderToString(React.createElement(MemoryRouter, null, React.createElement(SectionHeader, { title: 'Top-selling flash deals', to: 'flash-deals', disableViewAll: true })));
  assert.ok(disabledHtml.includes('disabled'));
  assert.ok(disabledHtml.includes('is-disabled'));
  assert.ok(!disabledHtml.includes('<a '));

  const enabledHtml = renderToString(React.createElement(MemoryRouter, null, React.createElement(SectionHeader, { title: 'Trending Zaylo products', to: 'store', disableViewAll: false })));
  assert.ok(enabledHtml.includes('<a '));
  assert.ok(!enabledHtml.includes('is-disabled'));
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
