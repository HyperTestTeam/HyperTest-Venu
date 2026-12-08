import { buildWhatsAppMessage } from '../src/Pages/Dashboard/affiliate-links/whatsappSharing.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { createCatalogResource, normalizeApiProduct, normalizeCollection, isCatalogProductEligible, extractCatalogCategories, supportedCatalogSorts, filterCatalogProducts, deriveHomeSections, resolveProductImage, isActiveFlashDeal } from '../src/Pages/Dashboard/services/productCatalogService.js';
import { searchCatalogProducts, getEmptySearchSuggestions } from '../src/Pages/Dashboard/services/productSearchService.js';
import { productPresentation, productMoney } from '../src/Pages/Dashboard/product-catalog/components/productPresentation.js';
import productAPI from '../src/Services/productAPI.js';
const now = Date.parse('2026-12-08T10:00:00Z');
const raw = (id = 'REAL-1', fields = {}) => ({ product_id: id, id: 1, product_name: 'Cotton Shirt', brand: 'Real Brand', category: ' Fashion ', subcategory: 'Shirts', selling_price: '100', mrp: '200', status: true, in_stock: true, stock_quantity: 3, affiliate_enabled: true, created_at: '2026-12-01T00:00:00Z', ...fields });
const p = (id, fields) => normalizeApiProduct(raw(id, fields), { now });
const tick = () => new Promise(resolve => setImmediate(resolve));

test('verified live snapshot: only two Fashion products qualify, malformed images and unsupported metrics are excluded', async () => {
  const live = JSON.parse(await fs.readFile(new URL('../docs/home-store-optimization/live-products-2026-12-08.json', import.meta.url), 'utf8'));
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

test('images resolve against media origin, reject localhost/malformed/insecure sources and prefer valid API galleries', () => {
  assert.equal(resolveProductImage('/media/products/shirt.jpg'), 'https://ecommerce-version1-8.onrender.com/media/products/shirt.jpg');
  for (const value of ['http://localhost:5173/a','https://localhost/a','https://127.0.0.1/a','https://[::1]/a','data:image/png,x','javascript:alert(1)','https://user:pass@example.com/a','http://example.com/image.jpg']) assert.equal(resolveProductImage(value),'');
  const product = p('REAL-1', {images:'http://localhost/a,http://localhost/b',product_images:[{image:'/media/one.jpg'},{image:'/media/one.jpg'},{image:'https://cdn.example.com/two.jpg'}]});
  assert.equal(product.gallery.length,2);
  assert.equal(product.image, 'https://ecommerce-version1-8.onrender.com/media/one.jpg');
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

test('dynamic categories deduplicate case/whitespace and new categories appear without hardcoded entries', () => {
  const products = [p('1',{category:'Fashion'}),p('2',{category:' fashion '}),p('3',{category:'New   category'})];
  assert.equal(extractCatalogCategories(products).length,2);
  assert.equal(extractCatalogCategories(products)[0].count,2);
  assert.equal(extractCatalogCategories(products)[1].name,'New category');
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
  const first=pending.load().catch(e=>e.name);const second=pending.load({force:true});
  resolves[1]({data:[raw('new')]});await second;resolves[0]({data:[raw('old')]});
  assert.equal(await first,'AbortError');assert.equal(pending.snapshot().catalog[0].id,'new');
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
