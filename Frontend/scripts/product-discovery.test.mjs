import { buildWhatsAppMessage } from '../src/Pages/Dashboard/affiliate-links/whatsappSharing.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { createCatalogResource, extractApiGallery, normalizeApiProduct, normalizeCollection, isCatalogProductEligible, extractCatalogCategories, supportedCatalogSorts, filterCatalogProducts, catalogPageProducts, deriveHomeSections, resolveProductDestinationUrl, resolveProductImage, isActiveFlashDeal, PRODUCT_MEDIA_ORIGIN } from '../src/Pages/Dashboard/services/productCatalogService.js';
import { searchCatalogProducts, getEmptySearchSuggestions } from '../src/Pages/Dashboard/services/productSearchService.js';
import { detectProductDomain, getProductSpecifications, productPresentation, productMoney } from '../src/Pages/Dashboard/product-catalog/components/productPresentation.js';
import { selectStoreProducts } from '../src/Pages/Dashboard/product-catalog/storeFilterHelpers.js';
import { paginateItems } from '../src/Pages/Dashboard/product-catalog/paginationHelpers.js';
import { getProductCollectionDestination, isStoreCollectionParam, resolveStoreCollection } from '../src/Pages/Dashboard/product-catalog/productCollectionNavigation.js';
import productAPI from '../src/Services/productAPI.js';
const now = Date.parse('2026-12-08T10:00:00Z');
const raw = (id = 'REAL-1', fields = {}) => ({ product_id: id, id: 1, product_name: 'Cotton Shirt', brand: 'Real Brand', category: ' Fashion ', subcategory: 'Shirts', selling_price: '100', mrp: '200', status: true, in_stock: true, stock_quantity: 3, affiliate_enabled: true, created_at: '2026-12-01T00:00:00Z', ...fields });
const p = (id, fields) => normalizeApiProduct(raw(id, fields), { now });
const tick = () => new Promise(resolve => setImmediate(resolve));

test('verified live snapshot: only two Fashion products qualify, malformed images and unsupported metrics are excluded', async () => {
  const live = JSON.parse(await fs.readFile(new URL('./fixtures/live-products-2026-12-08.json', import.meta.url), 'utf8'));
  const catalog = normalizeCollection(live, { now });
  assert.equal(live.length, 19);
  assert.equal(catalog.length, 2);
  assert.deepEqual(extractCatalogCategories(catalog), [{ id:'fashion', name:'Fashion', count:2 }]);
  assert.equal(catalog[0].image, '');
  assert.equal(catalog[1].price, .01);
  assert.equal(catalog[1].discountPercentage, 99.99);
  assert.equal(deriveHomeSections(catalog).flashDeals.length, 1);
  const sorts = supportedCatalogSorts(catalog).map(s => s.value);
  assert.ok(sorts.includes('newest'));
  assert.ok(!sorts.includes('earnings'));
  assert.ok(!sorts.includes('best-selling'));
  assert.ok(!sorts.includes('relevance'));
  assert.ok(supportedCatalogSorts(catalog, 'glases').some(s => s.value === 'relevance'));
});

test('all collection destinations resolve to the right listing and invalid collection URLs safely fall back to Store', () => {
  const pathFor = segment => `/dashboard/${segment}`;
  assert.equal(getProductCollectionDestination('trending', pathFor), '/dashboard/store?collection=trending');
  assert.equal(getProductCollectionDestination('new-arrivals', pathFor), '/dashboard/store?collection=new-arrivals');
  assert.equal(getProductCollectionDestination('flash-deals', pathFor), '/dashboard/flash-deals');
  assert.equal(getProductCollectionDestination('most-shared', pathFor), '/dashboard/most-shared');
  assert.equal(getProductCollectionDestination('top-deals', pathFor), '/dashboard/top-deals');
  assert.equal(getProductCollectionDestination('all', pathFor), '/dashboard/store');
  assert.equal(isStoreCollectionParam('trending'), true);
  assert.equal(isStoreCollectionParam('all'), true);
  assert.equal(isStoreCollectionParam('unknown'), false);
  assert.equal(resolveStoreCollection('trending'), 'trending');
  assert.equal(resolveStoreCollection('new-arrivals'), 'new-arrivals');
  assert.equal(resolveStoreCollection('unknown'), 'store');
  assert.equal(resolveStoreCollection('all'), 'store');
});

test('collection predicates use normalized API fields and remain in scope through search, filters, sorting and pagination', () => {
  const trendingProducts = Array.from({ length: 15 }, (_, index) => p(`TREND-${index + 1}`, {
    product_name: `Cotton trending item ${index + 1}`,
    is_trending: true,
    selling_price: String(index + 20),
  }));
  const products = [
    ...trendingProducts,
    p('NOT-TRENDING', { product_name: 'Cotton regular shirt', selling_price: 1 }),
    p('NEW-OLD', { product_type: 'New Arrival', created_at: '2026-12-07T10:00:00Z' }),
    p('NEW-LATEST', { product_type: 'new arrivals', created_at: '2026-12-08T10:00:00Z' }),
    p('FLASH', { product_name: 'Flash cotton shirt', is_flash_deal: true, flash_deal_price: 50, sales_count: 2 }),
    p('SHARED', { share_count: 3 }),
    p('TOP', { is_today_top_deal: true }),
  ];

  assert.deepEqual(catalogPageProducts(products, 'trending').map(item => item.id), trendingProducts.map(item => item.id));
  assert.deepEqual(catalogPageProducts(products, 'new-arrivals').map(item => item.id), ['NEW-LATEST', 'NEW-OLD']);
  assert.deepEqual(catalogPageProducts(products, 'flash-deals').map(item => item.id), ['FLASH']);
  assert.deepEqual(catalogPageProducts(products, 'most-shared').map(item => item.id), ['SHARED']);
  assert.deepEqual(catalogPageProducts(products, 'top-deals').map(item => item.id), ['TOP']);
  assert.equal(catalogPageProducts(products, 'store').length, products.length);
  assert.deepEqual(deriveHomeSections(products, {}, { now }).newArrivals.map(item => item.id), ['NEW-LATEST', 'NEW-OLD']);
  assert.deepEqual(selectStoreProducts(products, { page: 'trending', query: 'cotton' }).map(item => item.id), trendingProducts.map(item => item.id));

  const combined = selectStoreProducts(products, {
    page: 'trending',
    filters: { page: '2', category: 'fashion', brand: 'Real Brand', minPrice: '20' },
    query: 'cotton',
    sort: 'high',
  });
  const sortedTrending = [...trendingProducts].reverse();
  assert.deepEqual(combined.map(item => item.id), sortedTrending.map(item => item.id));
  assert.deepEqual(paginateItems(combined, 2).items.map(item => item.id), sortedTrending.slice(9).map(item => item.id));

  const pageParamCannotReplaceCollection = selectStoreProducts(products, {
    page: 'flash-deals',
    filters: { page: '2' },
    query: 'flash',
  });
  assert.deepEqual(pageParamCannotReplaceCollection.map(item => item.id), ['FLASH']);
  assert.deepEqual(catalogPageProducts([], 'trending'), []);
});

test('one eligibility rule excludes disabled, missing, unavailable, zero-stock and invalid-priced products without excluding missing images', () => {
  assert.ok(isCatalogProductEligible(p('REAL-1', { images:'' })));
  for (const fields of [{status:false},{status:null},{in_stock:false},{stock_quantity:0},{affiliate_enabled:false},{affiliate_enabled:null},{selling_price:0},{selling_price:-1},{selling_price:'NaN'},{selling_price:null}]) {
    const product = p('REAL-1', fields);
    assert.equal(isCatalogProductEligible(product), false, JSON.stringify(fields));
    assert.equal(searchCatalogProducts('Shirt', [product]).items.length, 0);
    assert.equal(extractCatalogCategories([product]).length, 0);
    assert.equal(deriveHomeSections([product]).trending.length, 0);
  }
});

test('images resolve strictly from product_images[].image against media origin and reject localhost/malformed/insecure/admin sources', () => {
  assert.equal(PRODUCT_MEDIA_ORIGIN, 'https://ecommerce-final-1-lemn.onrender.com');
  assert.equal(resolveProductImage('/media/products/shirt.jpg'), `${PRODUCT_MEDIA_ORIGIN}/media/products/shirt.jpg`);
  for (const value of [
    'http://localhost:5173/a',
    'https://localhost/a',
    'https://127.0.0.1/a',
    'https://[::1]/a',
    'data:image/png,x',
    'javascript:alert(1)',
    'https://user:pass@example.com/a',
    'http://example.com/image.jpg',
    'https://ecommerce-version1.vercel.app/admin',
    'https://example.com/admin/products',
    '/admin',
    '/login',
    '//cdn.example.com/a.jpg',
    'https://a.com/1.jpghttps://b.com/2.jpg',
  ]) {
    assert.equal(resolveProductImage(value), '', `Expected rejection for ${value}`);
    assert.equal(resolveProductDestinationUrl(value), '', `Expected destination rejection for ${value}`);
  }
  assert.equal(resolveProductImage('https://example.com/index.html'), '');
  const product = p('REAL-1', {
    images: 'https://cdn.example.com/fallback.jpg,http://localhost/a',
    product_images: [
      { image: '/media/one.jpg' },
      { image: '/media/one.jpg' },
      { image: 'https://cdn.example.com/two.jpg' },
      { image_url: 'https://cdn.example.com/wrong-key.jpg' },
    ],
  });
  assert.deepEqual(product.gallery, [
    `${PRODUCT_MEDIA_ORIGIN}/media/one.jpg`,
    'https://cdn.example.com/two.jpg',
  ]);
  assert.equal(product.image, `${PRODUCT_MEDIA_ORIGIN}/media/one.jpg`);
  // Legacy images and alternate keys are never used when product_images[].image has no usable URLs.
  assert.deepEqual(
    extractApiGallery({
      product_images: [{ image: 'http://localhost:5173/admin' }, { image_url: 'https://cdn.example.com/wrong.jpg' }],
      images: 'http://localhost:5173/admin,https://cdn.example.com/fallback.jpg',
      image_url: 'https://cdn.example.com/legacy.jpg',
      thumbnail: 'https://cdn.example.com/thumb.jpg',
    }),
    [],
  );
  // API baseURL stays aligned with PRODUCT_MEDIA_ORIGIN.
  assert.equal(productAPI.defaults.baseURL, `${PRODUCT_MEDIA_ORIGIN}/api/`);
});

test('live API product 30 (jewellery) and product 29 (disabled + expired flash + invalid images) normalize accurately', () => {
  const raw30 = {
    id: 30,
    product_images: [
      { id: 8, image: `${PRODUCT_MEDIA_ORIGIN}/media/products/jhumka1.jpg` },
      { id: 9, image: `${PRODUCT_MEDIA_ORIGIN}/media/products/jhumka1_MUtb1OJ.jpg` },
      { id: 10, image: `${PRODUCT_MEDIA_ORIGIN}/media/products/jhumka1_zuIyPEX.jpg` },
    ],
    product_id: 'ZAYLO-1796876214205-257',
    product_type: 'New Arrival',
    product_name: 'Gold Plated Traditional Jhumka Earrings with Bangles Combo Set for Women',
    slug: 'gold-plated-traditional-jhumka-earrings-with-bangles-combo-set-for-women',
    brand: '',
    category: 'Fashion',
    subcategory: 'Women',
    description: 'These beautifully crafted earrings feature a stunning dual peacock design.',
    quality_fabric_type: 'Gold Plated',
    sizes: '',
    mrp: '899.00',
    selling_price: '649.00',
    images: '',
    stock_quantity: 20,
    in_stock: true,
    affiliate_enabled: true,
    product_url: 'https://ecommerce-version1.vercel.app/admin',
    commission_type: 'Percentage',
    commission_value: '8.00',
    status: true,
  };
  const p30 = normalizeApiProduct(raw30, { now });
  assert.equal(p30.gallery.length, 3);
  assert.equal(p30.image, `${PRODUCT_MEDIA_ORIGIN}/media/products/jhumka1.jpg`);
  assert.equal(p30.productUrl, '');
  assert.equal(p30.rate, 8);
  assert.equal(p30.earningsAmount, 51.92);
  assert.equal(p30.eligible, true);
  assert.equal(detectProductDomain(p30), 'jewellery');
  const specs30 = getProductSpecifications(p30);
  assert.ok(specs30.some(s => s.label === 'Material / Finish' && s.value === 'Gold Plated'));
  assert.equal(specs30.some(s => s.label === 'Fabric' || s.label === 'Size' || s.label === 'Available sizes'), false);

  const raw29 = {
    id: 29,
    product_images: [],
    product_id: 'ZAYLO-1796842502755-967',
    product_type: 'Flash Deal',
    product_name: 'shirts',
    category: 'Fashion',
    subcategory: 'Men',
    description: 'kjjknjbbui',
    quality_fabric_type: '',
    sizes: '',
    mrp: '1100.00',
    selling_price: '999.81',
    images: 'http://localhost:5173/admin,http://localhost:5173/admin,http://localhost:5173/adminhttp://localhost:5173/admin',
    stock_quantity: 10,
    in_stock: true,
    affiliate_enabled: false,
    product_url: '',
    commission_type: 'Percentage',
    commission_value: '0.00',
    status: true,
    is_flash_deal: true,
    flash_deal_price: '100.00',
    flash_deal_start: '2026-12-10T00:24:00+05:30',
    flash_deal_end: '2026-12-10T00:26:00+05:30',
  };
  const after29End = Date.parse('2026-12-10T12:30:00+05:30');
  const p29 = normalizeApiProduct(raw29, { now: after29End });
  assert.deepEqual(p29.gallery, []);
  assert.equal(p29.image, '');
  assert.equal(p29.eligible, false);
  assert.equal(isActiveFlashDeal(p29, after29End), false);
  assert.equal(p29.price, 999.81);
  assert.equal(p29.original, 1100);
  assert.equal(p29.earningsAmount, null);
  const specs29 = getProductSpecifications(p29);
  assert.equal(specs29.some(s => /fabric|material|size/i.test(s.label)), false);
});

test('flash deals require flag, positive price and a valid active window; expired/upcoming deals use the selling price', () => {
  const fields = {is_flash_deal:true, flash_deal_price:'80', flash_deal_start:'2026-12-08T09:00:00Z', flash_deal_end:'2026-12-08T11:00:00Z'};
  const active = p('REAL-1', fields);
  assert.ok(isActiveFlashDeal(active, now));
  assert.equal(active.price,80);
  assert.equal(deriveHomeSections([active],{}, { now }).flashDeals.length,1);
  const ranked = p('REAL-1', {...fields, sales_count: 1});
  assert.equal(deriveHomeSections([ranked],{}, { now }).flashDeals.length,1);
  for(const changes of [{flash_deal_end:'2026-12-08T10:00:00Z'},{flash_deal_start:'2026-12-09T00:00:00Z'},{flash_deal_start:'bad-date'},{is_flash_deal:false}]) {
    const product = p('REAL-1', {...fields,...changes});
    assert.equal(isActiveFlashDeal(product,now),false);
    assert.equal(product.price,100);
    assert.equal(deriveHomeSections([product],{}, {now}).flashDeals.length,0);
  }
  const incomplete = p('REAL-1', {...fields, flash_deal_price:null, flash_deal_start:null, flash_deal_end:null});
  assert.ok(isActiveFlashDeal(incomplete, now));
  assert.equal(deriveHomeSections([incomplete],{}, {now}).flashDeals.length, 1);
});

test('dynamic categories support category IDs/objects, whitespace, missing fields, and future additions', () => {
  const products = [
    p('1', { category: 'Fashion' }),
    p('2', { category: ' fashion ' }),
    p('3', { category: 'New   category' }),
    p('4', { category: { id: 12, name: 'Beauty & Glow' }, subcategory: { id: 41, name: 'Skincare' } }),
    p('5', { category: null, subcategory: null }),
  ];
  const cats = extractCatalogCategories(products);
  assert.equal(cats.length, 3);
  assert.equal(cats[0].count, 2);
  assert.equal(cats[1].name, 'New category');
  assert.deepEqual(cats[2], { id: '12', name: 'Beauty & Glow', count: 1 });
  assert.equal(filterCatalogProducts(products, {}, { category: '12' }).length, 1);
  assert.equal(filterCatalogProducts(products, {}, { category: 'Beauty & Glow' }).length, 1);
});

test('search supports whitespace, brand, IDs and combined filters; numeric sort never compares strings', () => {
  const catalog = [p('P-100',{selling_price:'100'}),p('P-20',{selling_price:'20',brand:'Other',category:'Home'})];
  assert.equal(searchCatalogProducts(' real   BRAND ',catalog).items[0].id,'P-100');
  assert.equal(filterCatalogProducts(catalog,{}, {query:' cotton   shirt ',category:'fashion',brand:'Real Brand',minPrice:'50',maxPrice:'150',minDiscount:'40'})[0].id,'P-100');
  assert.equal(filterCatalogProducts(catalog,{}, {sort:'low'})[0].price,20);
  assert.equal(filterCatalogProducts(catalog,{}, {sort:'high'})[0].price,100);
  assert.equal(filterCatalogProducts(catalog,{}, {sort:'best-selling'})[0].id,'P-100');
  assert.equal(filterCatalogProducts(catalog,{}, {minEarnings:1}).length,0);
  assert.equal(getEmptySearchSuggestions().trending.length,0);
  assert.equal(searchCatalogProducts('headphones').items.length,0);
});

test('money preserves positive sub-rupee prices and absent/zero earning rates never advertise zero commission', () => {
  assert.ok(productMoney(.01).includes('0.01'));
  assert.equal(productPresentation(p('1',{commission_rate:0})).earnings,null);
  assert.equal(productPresentation(p('1',{commission_rate:0})).earningRateLabel,'Rate unavailable');
  assert.ok(productPresentation(p('1',{commission_rate:10})).earnings);
});

test('catalog resource deduplicates concurrent requests, reuses fresh cache and revalidates after 60 seconds', async () => {
  let time=now,calls=0;
  const resource=createCatalogResource({now:()=>time,fetcher:async()=>{calls++;await tick();return {data:[raw()]};}});
  await Promise.all([resource.load(),resource.load(),resource.load()]);
  assert.equal(calls,1);
  await resource.load();assert.equal(calls,1);
  time+=60_001;await resource.load();assert.equal(calls,2);
});

test('paginated catalog follows validated next links, deduplicates IDs and rejects foreign origins or pagination cycles', async () => {
  const calls=[];
  const resource=createCatalogResource({fetcher:async endpoint=>{calls.push(endpoint);return {data:calls.length===1?{results:[raw('1')],next:'?page=2'}:{results:[raw('1'),raw('2')],next:null}};}});
  assert.equal((await resource.load()).length,2);
  assert.ok(calls[1].endsWith('?page=2'));
  for(const next of ['https://evil.example/api/products/','products/']) {
    const bad=createCatalogResource({fetcher:async()=>({data:{results:[],next}})});
    await assert.rejects(bad.load(),/pagination/);
  }
});

test('failed refresh retains existing products, retry recovers, and superseded requests cannot overwrite newer data', async () => {
  let mode='ok';
  const resource=createCatalogResource({fetcher:async()=>{if(mode==='fail')throw Error('Offline');return {data:[raw(mode)]};}});
  await resource.load();mode='fail';await assert.rejects(resource.load({force:true}),/Offline/);
  assert.equal(resource.snapshot().catalog[0].id,'ok');
  mode='recovered';await resource.load({force:true});assert.equal(resource.snapshot().catalog[0].id,'recovered');
  const resolves=[];
  const pending=createCatalogResource({fetcher:()=>new Promise(resolve=>resolves.push(resolve))});
  const first=pending.load().catch(e=>e.name);pending.reset();const second=pending.load({force:true});
  resolves[1]({data:[raw('new')]});await second;resolves[0]({data:[raw('old')]});
  assert.equal(await first,'AbortError');assert.equal(pending.snapshot().catalog[0].id,'new');
});

test('forced catalog refreshes share pending work without canceling other consumers', async () => {
  let resolve, calls = 0;
  let requestSignal;
  const resource = createCatalogResource({ fetcher: (_endpoint, { signal }) => {
    calls++;
    requestSignal = signal;
    return new Promise(done => { resolve = done; });
  } });
  const first = resource.load();
  const refresh = resource.load({ force: true });
  const secondRefresh = resource.load({ force: true });
  assert.equal(calls, 1);
  assert.equal(requestSignal.aborted, false);
  resolve({ data: [raw('shared')] });
  const results = await Promise.all([first, refresh, secondRefresh]);
  assert.ok(results.every(items => items[0].id === 'shared'));
  await resource.load();
  assert.equal(calls, 1);
});

test('canceling one consumer does not cancel the shared request for another consumer', async () => {
  let resolve;
  const resource=createCatalogResource({fetcher:()=>new Promise(r=>{resolve=r;})});
  const controller=new AbortController();
  const first=resource.load({signal:controller.signal}).catch(e=>e.name);const second=resource.load();
  controller.abort();resolve({data:[raw()]});
  assert.equal(await first,'AbortError');assert.equal((await second).length,1);
});

test('public catalog Axios client has timeout, no credentials and no authorization header', () => {
  assert.equal(productAPI.defaults.withCredentials,false);
  assert.equal(productAPI.defaults.timeout,15_000);
  assert.equal(productAPI.defaults.headers.common.Authorization,undefined);
});


test('WhatsApp preserves fractional real prices and the exact resolved affiliate URL', () => {
  const url = 'https://shop.example/r/verified-link';
  const message = buildWhatsAppMessage(p('REAL-1',{selling_price:'0.01'}), url, {isDemo:false});
  assert.ok(message.includes('0.01'));
  assert.ok(message.endsWith(url));
});
