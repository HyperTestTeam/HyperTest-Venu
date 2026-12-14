import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_TOKEN_LENGTH,
  MIN_TOKEN_LENGTH,
  SCHEMA_VERSION,
  STORAGE_NAMESPACE,
  buildDemoDestinationUrl,
  generateDemoToken,
  hashUserIdentifier,
  isProductEligible,
  isValidDemoToken,
  isValidProductId,
  createDemoAffiliateLinkProvider,
  createLocalStorageLinkStorage,
  createMemoryLinkStorage,
  resolveApprovedStoreUrl,
  resolvePublicProductDestination,
} from '../src/Pages/Dashboard/services/demoAffiliateLinkProvider.js';
import {
  DASHBOARD_SECTION_PRODUCT_IDS,
  getProductsByIds,
  products as canonicalCatalog,
  resolveCatalogProduct,
} from '../src/Pages/Dashboard/mocks/productCatalogMockData.js';
import {
  createAffiliateLinkService as createService,
  resolveProductionAffiliateUrl,
} from '../src/Pages/Dashboard/services/affiliateLinkService.js';
import {
  AFFILIATE_LINKS_ENDPOINT,
  createDjangoAffiliateLinkProvider,
  validateAffiliateResponseUrl,
} from '../src/Pages/Dashboard/services/djangoAffiliateLinkProvider.js';
import { buildWhatsAppMessage } from '../src/Pages/Dashboard/affiliate-links/whatsappSharing.js';

const ORIGIN = 'https://zaylope.test';
const memberships = new Map();
function memberFor(user) {
  const key = user.trim().toLowerCase();
  if (!memberships.has(key)) memberships.set(key, `ZP-MEM-${String(memberships.size + 1).padStart(6, '0')}`);
  return memberships.get(key);
}
function createAffiliateLinkService(options) {
  return createService({ membershipResolver: async user => memberFor(user), ...options });
}
// Existing scenarios now establish the session explicitly, as the dashboard does.
function prepareAs(service, options) {
  service.setAuthContext(options);
  return service.prepareProductLink(options);
}

test('token generator creates unbiased Base62 tokens with upper, lower, and digits', () => {
  for (let i = 0; i < 40; i += 1) {
    const token = generateDemoToken();
    assert.equal(token.length, DEFAULT_TOKEN_LENGTH);
    assert.equal(isValidDemoToken(token, MIN_TOKEN_LENGTH), true);
    assert.match(token, /^[A-Za-z0-9]+$/);
    assert.match(token, /[A-Z]/);
    assert.match(token, /[a-z]/);
    assert.match(token, /[0-9]/);
  }
  assert.throws(() => generateDemoToken(7), /at least 8/);
});

test('validates product IDs and eligibility safely', () => {
  assert.equal(isValidProductId('tote'), true);
  assert.equal(isValidProductId('ZP1001'), true);
  assert.equal(isValidProductId(''), false);
  assert.equal(isValidProductId('  tote  '), false);
  assert.equal(isValidProductId('../bad'), false);
  assert.equal(isValidProductId('a?b=1'), false);
  assert.equal(isValidProductId(null), false);

  assert.equal(isProductEligible({ id: 'tote', name: 'Tote' }), true);
  assert.equal(isProductEligible({ id: 'tote', available: false }), false);
  assert.equal(isProductEligible({ id: 'tote', eligible: false }), false);
  assert.equal(isProductEligible({ id: 'tote', status: 'unavailable' }), false);
  assert.equal(isProductEligible({ id: '../bad' }), false);
});

test('user-product uniqueness, persistence across refresh, and account isolation', async () => {
  const storage = createMemoryLinkStorage();
  const provider = createDemoAffiliateLinkProvider({ storage });
  const serviceA = createAffiliateLinkService({ demoProvider: provider });

  const product1 = { id: 'tote', name: 'Everyday canvas tote', price: 699 };
  const product2 = { id: 'headphones', name: 'Studio wireless headphones', price: 2499 };

  // 1. Same user + same product => same link
  const a1First = await prepareAs(serviceA, {
    userId: 'userA@example.com',
    product: product1,
    isAuthenticated: true,
    authResolved: true,
    demoMode: true,
    origin: ORIGIN,
  });
  const a1Second = await prepareAs(serviceA, {
    userId: 'userA@example.com',
    product: product1,
    isAuthenticated: true,
    authResolved: true,
    demoMode: true,
    origin: ORIGIN,
  });
  assert.equal(a1First.status, 'ready');
  assert.equal(a1First.isDemo, true);
  assert.equal(a1First.url, a1Second.url);
  assert.equal(a1First.trackingCode, a1Second.trackingCode);
  assert.ok(a1First.trackingCode.startsWith('tote-'));
  assert.equal(a1First.url.includes('userA'), false);

  // 2. Same user + different product => different link
  const a2 = await prepareAs(serviceA, {
    userId: 'userA@example.com',
    product: product2,
    isAuthenticated: true,
    authResolved: true,
    demoMode: true,
    origin: ORIGIN,
  });
  assert.equal(a2.status, 'ready');
  assert.notEqual(a1First.trackingToken, a2.trackingToken);
  assert.ok(a2.trackingCode.startsWith('headphones-'));

  // 4. Simulated dashboard refresh (new service instance, same persistent storage) preserves mapping
  const serviceAfterRefresh = createAffiliateLinkService({
    demoProvider: createDemoAffiliateLinkProvider({ storage }),
  });
  const a1Refreshed = await prepareAs(serviceAfterRefresh, {
    userId: 'userA@example.com',
    product: product1,
    isAuthenticated: true,
    authResolved: true,
    demoMode: true,
    origin: ORIGIN,
  });
  assert.equal(a1Refreshed.url, a1First.url);
  assert.equal(a1Refreshed.trackingCode, a1First.trackingCode);

  // 3 & 5. Logout + login as User B => different link, no cross-user leakage
  serviceAfterRefresh.clearActiveUserState();
  assert.equal(serviceAfterRefresh.getCachedLink({ userId: 'userA@example.com', product: product1 }), null);

  const b1 = await prepareAs(serviceAfterRefresh, {
    userId: 'userB@example.com',
    product: product1,
    isAuthenticated: true,
    authResolved: true,
    demoMode: true,
    origin: ORIGIN,
  });
  assert.equal(b1.status, 'ready');
  assert.notEqual(b1.url, a1First.url);
  assert.notEqual(b1.trackingToken, a1First.trackingToken);

  // Returning to User A recovers User A's existing mapping
  const a1Recovered = await prepareAs(serviceAfterRefresh, {
    userId: 'userA@example.com',
    product: product1,
    isAuthenticated: true,
    authResolved: true,
    demoMode: true,
    origin: ORIGIN,
  });
  assert.equal(a1Recovered.url, a1First.url);
});

test('concurrent generation deduplicates and creates only one mapping', async () => {
  let generateCount = 0;
  const storage = createMemoryLinkStorage();
  const provider = createDemoAffiliateLinkProvider({
    storage,
    tokenGenerator: () => {
      generateCount += 1;
      return generateDemoToken(12);
    },
  });
  const service = createAffiliateLinkService({ demoProvider: provider });
  const product = { id: 'bottle', name: 'Insulated everyday bottle', price: 899 };

  const results = await Promise.all(
    Array.from({ length: 10 }, () =>
      prepareAs(service, {
        userId: 'concurrent@example.com',
        product,
        isAuthenticated: true,
        authResolved: true,
        demoMode: true,
        origin: ORIGIN,
      }),
    ),
  );

  assert.equal(generateCount, 1);
  for (const res of results) {
    assert.equal(res.status, 'ready');
    assert.equal(res.url, results[0].url);
  }
});

test('simulated token collision triggers safe retry', async () => {
  const storage = createMemoryLinkStorage();
  const tokens = ['AbCdEf123456', 'AbCdEf123456', 'ZxYvWu987654'];
  let idx = 0;
  const provider = createDemoAffiliateLinkProvider({
    storage,
    tokenGenerator: () => tokens[idx++] || generateDemoToken(12),
  });

  const first = await provider.getOrCreateLink({
    userId: 'u1@example.com',
    membershipId: memberFor('u1@example.com'),
    product: { id: 'tote', name: 'Tote' },
    origin: ORIGIN,
  });
  assert.equal(first.trackingToken, 'AbCdEf123456');

  const second = await provider.getOrCreateLink({
    userId: 'u2@example.com',
    membershipId: memberFor('u2@example.com'),
    product: { id: 'tote', name: 'Tote' },
    origin: ORIGIN,
  });
  assert.equal(second.status, 'ready');
  assert.equal(second.collisions, 1);
  assert.equal(second.trackingToken, 'ZxYvWu987654');
});

test('stale async response is discarded on account switch', async () => {
  let releaseSlowCall;
  const slowProvider = {
    async getOrCreateLink({ userId, product, origin }) {
      if (userId === 'slow@example.com') {
        await new Promise(resolve => {
          releaseSlowCall = resolve;
        });
      }
      return {
        status: 'ready',
        mode: 'demo',
        isDemo: true,
        url: `${origin}/dashboard/store?product=${product.id}&ref=${product.id}-Ab12Cd34Ef56&demo=1`,
        trackingCode: `${product.id}-Ab12Cd34Ef56`,
        trackingToken: 'Ab12Cd34Ef56',
      };
    },
  };

  const service = createAffiliateLinkService({ demoProvider: slowProvider });
  const product = { id: 'lamp', name: 'Soft glow desk lamp' };

  const slowPromise = prepareAs(service, {
    userId: 'slow@example.com',
    product,
    isAuthenticated: true,
    authResolved: true,
    demoMode: true,
    origin: ORIGIN,
  });

  while (!releaseSlowCall) await new Promise(resolve => setImmediate(resolve));
  service.setAuthContext({userId:'next@example.com',isAuthenticated:true,demoMode:true});
  releaseSlowCall();
  const slowResult = await slowPromise;
  assert.equal(slowResult.stale, true);
  assert.equal(slowResult.url, null);
});

test('unauthenticated users and invalid products cannot generate links', async () => {
  const service = createAffiliateLinkService({
    demoProvider: createDemoAffiliateLinkProvider({ storage: createMemoryLinkStorage() }),
  });

  const unauth = await prepareAs(service, {
    userId: '',
    product: { id: 'tote', name: 'Tote' },
    isAuthenticated: false,
    authResolved: true,
    demoMode: true,
    origin: ORIGIN,
  });
  assert.equal(unauth.status, 'unauthenticated');
  assert.equal(unauth.url, null);

  const badProduct = await prepareAs(service, {
    userId: 'user@example.com',
    product: { id: '../bad', name: 'Bad' },
    isAuthenticated: true,
    authResolved: true,
    demoMode: true,
    origin: ORIGIN,
  });
  assert.equal(badProduct.status, 'unavailable');
  assert.equal(badProduct.url, null);
});

test('production mode fails closed and prefers backend affiliate URLs', async () => {
  const prodDisabled = createAffiliateLinkService({
    demoProvider: createDemoAffiliateLinkProvider({ storage: createMemoryLinkStorage() }),
  });

  const missingInProd = await prepareAs(prodDisabled, {
    userId: 'user@example.com',
    product: { id: 'tote', name: 'Tote' },
    isAuthenticated: true,
    authResolved: true,
    demoMode: false,
    origin: ORIGIN,
  });
  assert.equal(missingInProd.status, 'unavailable');
  assert.equal(missingInProd.url, null);

  let productionCalls = 0;
  let demoCalls = 0;
  const demoProvider = createDemoAffiliateLinkProvider({ storage: createMemoryLinkStorage() });
  const trackedDemoProvider = {
    getExistingLink: (...args) => demoProvider.getExistingLink(...args),
    getOrCreateLink: async (...args) => {
      demoCalls += 1;
      return demoProvider.getOrCreateLink(...args);
    },
  };
  const demoFirst = createAffiliateLinkService({
    demoProvider: trackedDemoProvider,
    productionProvider: async () => {
      productionCalls += 1;
      throw new Error('503 Service Unavailable');
    },
  });
  const demoResult = await prepareAs(demoFirst, {
    userId: 'user@example.com',
    product: { id: 'ZAYLO-1796814838468-668', name: 'Real Django product', affiliateEligible: true, eligible: true },
    isAuthenticated: true,
    authResolved: true,
    demoMode: true,
    origin: 'https://hyper-test-venu.vercel.app',
  });
  assert.equal(demoResult.status, 'ready');
  assert.match(demoResult.url, /^https:\/\/hyper-test-venu\.vercel\.app\/r\/ZP-MEM-\d{6}\/[A-Za-z0-9]{12}\?product=ZAYLO-1796814838468-668&demo=1$/);
  assert.equal(demoCalls, 1);
  assert.equal(productionCalls, 0);

  // Production mode still prefers a backend-generated URL.
  const backendUrl = `https://go.zaylope.com/r/${memberFor('user@example.com')}/VPmk1tjGsvsC?product=ZYL100001`;
  const withBackend = await prepareAs(prodDisabled, {
    userId: 'user@example.com',
    product: { id: 'ZYL100001', name: 'Verified Tote', uniqueId: 'VPmk1tjGsvsC', affiliateUrl: backendUrl },
    isAuthenticated: true,
    authResolved: true,
    demoMode: false,
    origin: ORIGIN,
    referralOrigin: 'https://go.zaylope.com',
  });
  assert.equal(withBackend.status, 'ready');
  assert.equal(withBackend.mode, 'production');
  assert.equal(withBackend.isDemo, false);
  assert.equal(withBackend.url, backendUrl);

  assert.equal(resolveProductionAffiliateUrl({ affiliateUrl: 'javascript:alert(1)' }), null);
  assert.equal(
    resolveProductionAffiliateUrl(
      { affiliateUrl: 'https://evil.example/VPmk1tjGsvsC' },
      'https://go.zaylope.com',
    ),
    null,
  );
});

test('hashes user identifier without exposing raw email and formats WhatsApp message cleanly', async () => {
  const hash1 = await hashUserIdentifier('Alice@Example.com');
  const hash2 = await hashUserIdentifier('alice@example.com');
  assert.equal(hash1, hash2);
  assert.equal(hash1.length, 64);
  assert.equal(hash1.includes('alice'), false);

  const msg = buildWhatsAppMessage(
    { id: 'tote', name: 'Everyday canvas tote', price: 699 },
    'https://zaylope.test/r/Ab12Cd34Ef56?product=tote&demo=1',
    { isDemo: true },
  );
  assert.ok(msg.includes('Everyday canvas tote'));
  assert.ok(msg.includes('/r/Ab12Cd34Ef56'));
  assert.ok(msg.includes('https://zaylope.test/r/Ab12Cd34Ef56?product=tote&demo=1'));
  assert.equal(msg.toLowerCase().includes('expired'), false);
});

function createMockLocalStorage() {
  const map = new Map();
  return {
    getItem(key) {
      return map.has(key) ? map.get(key) : null;
    },
    setItem(key, value) {
      map.set(key, String(value));
    },
    removeItem(key) {
      map.delete(key);
    },
    _dump() {
      return Object.fromEntries(map.entries());
    },
  };
}

test('namespaced localStorage persists demo records across refresh and detects collisions', async () => {
  const mockLocalStorage = createMockLocalStorage();
  const tokens = ['AbCdEf123456', 'AbCdEf123456', 'ZxYvWu987654'];
  let idx = 0;

  const storage1 = createLocalStorageLinkStorage(mockLocalStorage);
  const service1 = createAffiliateLinkService({
    demoProvider: createDemoAffiliateLinkProvider({
      storage: storage1,
      tokenGenerator: () => tokens[idx++] || generateDemoToken(12),
    }),
  });

  service1.setAuthContext({
    userId: 'alpha@example.com',
    isAuthenticated: true,
    authResolved: true,
    demoMode: true,
  });

  // On-demand check: before getOrCreateLink, getExistingLink returns null
  const before = await service1.getExistingLink({ product: { id: 'tote' } });
  assert.equal(before, null);

  const created = await service1.getOrCreateLink('ZYL100001', { origin: ORIGIN });
  assert.equal(created.status, 'ready');
  assert.equal(created.productId, 'ZYL100001');
  assert.equal(created.uniqueId, 'AbCdEf123456');
  assert.equal(created.isNew, true);
  assert.equal(created.shortUrl, `${ORIGIN}/r/${memberFor('alpha@example.com')}/AbCdEf123456?product=ZYL100001&demo=1`);
  assert.equal(created.shortUrl.includes('/dashboard'), false);
  assert.equal(created.shortUrl.includes('alpha'), false);

  // Verify namespaced localStorage contents
  const rawStore = JSON.parse(mockLocalStorage.getItem(STORAGE_NAMESPACE));
  assert.equal(rawStore.schemaVersion, 1);
  const entries = Object.values(rawStore.records);
  assert.equal(entries.length, 1);
  assert.equal(entries[0].productId, 'ZYL100001');
  assert.equal(entries[0].uniqueId, 'AbCdEf123456');
  assert.ok(entries[0].affiliateId && !entries[0].affiliateId.includes('alpha'));
  assert.ok(typeof entries[0].createdAt === 'string' && entries[0].createdAt.length > 0);

  // Repeated getOrCreateLink returns identical URL with isNew: false
  const repeated = await service1.getOrCreateLink('ZYL100001', { origin: ORIGIN });
  assert.equal(repeated.shortUrl, created.shortUrl);
  assert.equal(repeated.isNew, false);

  // Simulated refresh: new storage + service instance reads persisted record
  const storage2 = createLocalStorageLinkStorage(mockLocalStorage);
  const service2 = createAffiliateLinkService({
    demoProvider: createDemoAffiliateLinkProvider({
      storage: storage2,
      tokenGenerator: () => tokens[idx++] || generateDemoToken(12),
    }),
  });
  service2.setAuthContext({
    userId: 'alpha@example.com',
    isAuthenticated: true,
    authResolved: true,
    demoMode: true,
  });

  const hydrated = await service2.getExistingLink({ product: { id: 'ZYL100001' }, origin: ORIGIN });
  assert.equal(hydrated.shortUrl, created.shortUrl);

  // Different affiliate + same product triggers collision retry against AbCdEf123456 and issues ZxYvWu987654
  service2.setAuthContext({
    userId: 'beta@example.com',
    isAuthenticated: true,
    authResolved: true,
    demoMode: true,
  });
  const betaCreated = await service2.getOrCreateLink('ZYL100001', { origin: ORIGIN });
  assert.equal(betaCreated.status, 'ready');
  assert.equal(betaCreated.uniqueId, 'ZxYvWu987654');
  assert.equal(betaCreated.collisions, 1);
  assert.notEqual(betaCreated.shortUrl, created.shortUrl);

  // Lookup by uniqueId resolves productId without exposing affiliate info
  const byToken = await storage2.getRecordByUniqueId('AbCdEf123456');
  assert.equal(byToken.productId, 'ZYL100001');
});

test('localStorage quota/access error degrades cleanly to memory storage', async () => {
  const brokenStorage = {
    getItem() {
      throw new Error('SecurityError');
    },
    setItem() {
      throw new Error('QuotaExceededError');
    },
  };
  const storage = createLocalStorageLinkStorage(brokenStorage);
  const provider = createDemoAffiliateLinkProvider({ storage });
  const res = await provider.getOrCreateLink({
    userId: 'user@example.com',
    membershipId: memberFor('user@example.com'),
    product: { id: 'lamp' },
    origin: ORIGIN,
  });
  assert.equal(res.status, 'ready');
  assert.equal(res.storageDegraded, true);
});

test('django API provider implements POST /api/v1/registrations/affiliate/links/ contract and fails closed', async () => {
  const calls = [];
  const djangoProvider = createDjangoAffiliateLinkProvider({
    apiClient: {
      async post(endpoint, body) {
        calls.push({ endpoint, body });
        return {
          data: {
            success: true,
            created: true,
            link: { id: 10, product_id: body.productId, membership_id: memberFor('affiliate@example.com'),
              variant_id: '', unique_id: body.uniqueId, affiliate_url: body.affiliateUrl },
          },
        };
      },
    },
    referralOrigin: 'https://go.zaylope.com',
  });

  const service = createAffiliateLinkService({
    demoProvider: createDemoAffiliateLinkProvider({ storage: createMemoryLinkStorage() }),
    productionProvider: djangoProvider,
    modeSelector: ({ demoMode }) => (demoMode ? 'demo' : 'production'),
    referralOrigin: 'https://go.zaylope.com',
  });

  service.setAuthContext({
    userId: 'affiliate@example.com',
    isAuthenticated: true,
    authResolved: true,
    demoMode: false,
  });

  const prodRes = await service.getOrCreateLink('ZYL100002');
  assert.equal(calls.length, 1);
  assert.equal(calls[0].endpoint, AFFILIATE_LINKS_ENDPOINT);
  assert.equal(AFFILIATE_LINKS_ENDPOINT, 'registrations/affiliate/links/');
  assert.deepEqual(Object.keys(calls[0].body).sort(), ['affiliateUrl', 'productId', 'uniqueId']);
  assert.equal(calls[0].body.productId, 'ZYL100002');
  assert.match(calls[0].body.uniqueId, /^[A-Za-z0-9]{12}$/);
  assert.equal(calls[0].body.affiliateUrl, `https://go.zaylope.com/r/${memberFor('affiliate@example.com')}/${calls[0].body.uniqueId}?product=ZYL100002`);
  assert.equal(prodRes.status, 'ready');
  assert.equal(prodRes.isDemo, false);
  assert.equal(prodRes.uniqueId, calls[0].body.uniqueId);
  assert.equal(prodRes.shortUrl, calls[0].body.affiliateUrl);
  assert.equal(prodRes.isNew, true);

  // Subsequent call uses cache with isNew: false
  const cachedRes = await service.getOrCreateLink('ZYL100002');
  assert.equal(calls.length, 1);
  assert.equal(cachedRes.isNew, false);
  assert.equal(cachedRes.shortUrl, calls[0].body.affiliateUrl);

  // Demo mode does NOT call Django provider
  service.setAuthContext({
    userId: 'affiliate@example.com',
    isAuthenticated: true,
    authResolved: true,
    demoMode: true,
  });
  const demoRes = await service.getOrCreateLink('tote', { origin: ORIGIN });
  assert.equal(calls.length, 1);
  assert.equal(demoRes.isDemo, true);
  assert.equal(demoRes.mode, 'demo');
});

test('demo destination URL uses the public referral route and store redirects require an allowlisted host', () => {
  const fallback = buildDemoDestinationUrl({
    productId: 'ZYL100001',
    uniqueId: 'Ab12Cd34Ef56',
    origin: ORIGIN,
  });
  assert.equal(fallback, `${ORIGIN}/r/Ab12Cd34Ef56?product=ZYL100001&demo=1`);

  assert.equal(
    resolveApprovedStoreUrl('https://shop.zaylo.example/catalog', 'shop.zaylo.example'),
    'https://shop.zaylo.example',
  );
  assert.equal(resolveApprovedStoreUrl('https://evil.example/products/1', 'shop.zaylo.example'), null);
  assert.equal(resolveApprovedStoreUrl('https://shop.zaylo.example/products/1', ''), null);
  assert.equal(resolveApprovedStoreUrl('https://shop.zaylo.example:8443/products/1', 'shop.zaylo.example'), null);
});

test('production referral URLs require the configured HTTPS origin and a 12-character ID', () => {
  const origin = 'https://go.zaylope.example';
  const url = 'https://go.zaylope.example/r/ZP-MEM-000001/VPmk1tjGsvsC?product=ZYL100001';
  assert.equal(validateAffiliateResponseUrl(url, origin, 'VPmk1tjGsvsC', 'ZP-MEM-000001', 'ZYL100001'), url);
  assert.equal(validateAffiliateResponseUrl(url, 'http://go.zaylope.example', 'VPmk1tjGsvsC'), null);
  assert.equal(validateAffiliateResponseUrl('https://evil.example/VPmk1tjGsvsC', origin), null);
  assert.equal(validateAffiliateResponseUrl(`${url}?product=ZYL100001&demo=1`, origin), null);
  assert.equal(validateAffiliateResponseUrl('https://go.zaylope.example/r/VPmk1tjGsvsC', origin), null);
});

test('canonical catalog separates identifiers, supports same-category and identical-name products, and resolves section IDs', async () => {
  const seenIds = new Set();
  const seenSkus = new Set();
  const seenSlugs = new Set();
  for (const item of canonicalCatalog) {
    assert.match(item.id, /^ZYL\d{6}$/);
    assert.equal(seenIds.has(item.id), false);
    assert.equal(seenSkus.has(item.sku), false);
    assert.equal(seenSlugs.has(item.slug), false);
    assert.ok(item.categoryId && item.category && item.assetId && item.image);
    assert.ok('variantId' in item);
    seenIds.add(item.id);
    seenSkus.add(item.sku);
    seenSlugs.add(item.slug);
  }

  // Verify multiple products in Headphones sub-category and identical names with distinct IDs
  const headphonesProducts = canonicalCatalog.filter(p => p.subCategory === 'Headphones');
  assert.ok(headphonesProducts.length >= 3);
  const sameNamePair = canonicalCatalog.filter(p => p.name === 'Studio wireless headphones');
  assert.equal(sameNamePair.length, 2);
  assert.notEqual(sameNamePair[0].id, sameNamePair[1].id);
  assert.notEqual(sameNamePair[0].sku, sameNamePair[1].sku);

  // Verify section resolution references canonical catalog objects without duplication
  const trending = getProductsByIds(DASHBOARD_SECTION_PRODUCT_IDS.trending, canonicalCatalog);
  const flashDeals = getProductsByIds(DASHBOARD_SECTION_PRODUCT_IDS.flashDeals, canonicalCatalog);
  assert.ok(trending.length >= 8);
  assert.ok(flashDeals.length >= 4);
  const trendingHeadphones = trending.find(p => p.id === 'ZYL100002');
  const flashHeadphones = flashDeals.find(p => p.id === 'ZYL100002');
  assert.equal(trendingHeadphones, flashHeadphones);

  // Same affiliate + different products in same category / identical name => different links
  const storage = createLocalStorageLinkStorage(createMockLocalStorage());
  const service = createAffiliateLinkService({
    demoProvider: createDemoAffiliateLinkProvider({ storage }),
  });
  service.setAuthContext({
    userId: 'creator@example.com',
    isAuthenticated: true,
    authResolved: true,
    demoMode: true,
  });

  const link1 = await service.getOrCreateLink(sameNamePair[0].id, { product: sameNamePair[0], origin: ORIGIN });
  const link2 = await service.getOrCreateLink(sameNamePair[1].id, { product: sameNamePair[1], origin: ORIGIN });
  const link3 = await service.getOrCreateLink(headphonesProducts[2].id, { product: headphonesProducts[2], origin: ORIGIN });
  assert.notEqual(link1.uniqueId, link2.uniqueId);
  assert.notEqual(link1.uniqueId, link3.uniqueId);
  assert.notEqual(link2.uniqueId, link3.uniqueId);

  // Same product across multiple dashboard sections returns the identical link
  const flashLink = await service.getOrCreateLink(flashHeadphones.id, { product: flashHeadphones, origin: ORIGIN });
  assert.equal(flashLink.shortUrl, link1.shortUrl);
  assert.equal(flashLink.isNew, false);

  // Resolve by canonical ID, slug, or legacy ID
  assert.equal(resolveCatalogProduct('ZYL100001').id, 'ZYL100001');
  assert.equal(resolveCatalogProduct('studio-wireless-headphones-mk2').id, 'ZYL100007');
  assert.equal(resolveCatalogProduct('tote').id, 'ZYL100001');
});

test('migrates legacy localStorage records safely without duplicates and preserves existing tokens', async () => {
  const mockLocalStorage = createMockLocalStorage();
  const userKey = await hashUserIdentifier('legacy@example.com');
  const legacyTimestamp = '2026-11-20T10:15:00.000Z';

  // Seed legacy descriptive IDs plus a pre-existing canonical record for 'ZYL100002' (to test duplicate prevention)
  mockLocalStorage.setItem(
    STORAGE_NAMESPACE,
    JSON.stringify({
      schemaVersion: SCHEMA_VERSION,
      records: {
        [`${userKey}::tote`]: {
          schemaVersion: SCHEMA_VERSION,
          compositeKey: `${userKey}::tote`,
          affiliateId: userKey,
          userKey,
          productId: 'tote',
          uniqueId: 'LegTote12345',
          trackingToken: 'LegTote12345',
          trackingCode: 'tote-LegTote12345',
          createdAt: legacyTimestamp,
        },
        [`${userKey}::headphones`]: {
          schemaVersion: SCHEMA_VERSION,
          compositeKey: `${userKey}::headphones`,
          affiliateId: userKey,
          userKey,
          productId: 'headphones',
          uniqueId: 'OldHead12345',
          trackingToken: 'OldHead12345',
          trackingCode: 'headphones-OldHead12345',
          createdAt: legacyTimestamp,
        },
        [`${userKey}::ZYL100002`]: {
          schemaVersion: SCHEMA_VERSION,
          compositeKey: `${userKey}::ZYL100002`,
          affiliateId: userKey,
          userKey,
          productId: 'ZYL100002',
          uniqueId: 'CanHead99999',
          trackingToken: 'CanHead99999',
          trackingCode: 'ZYL100002-CanHead99999',
          createdAt: '2026-12-01T08:00:00.000Z',
        },
      },
    }),
  );

  const storage = createLocalStorageLinkStorage(mockLocalStorage);
  const service = createAffiliateLinkService({
    demoProvider: createDemoAffiliateLinkProvider({ storage }),
  });
  service.setAuthContext({
    userId: 'legacy@example.com',
    isAuthenticated: true,
    authResolved: true,
    demoMode: true,
  });

  // Reading migrated canonical product ID preserves the legacy token and timestamp
  const migratedTote = await service.getExistingLink({
    product: { id: 'ZYL100001' },
    origin: ORIGIN,
  });
  assert.equal(migratedTote.status, 'ready');
  assert.equal(migratedTote.uniqueId, 'LegTote12345');
  assert.equal(migratedTote.shortUrl, `${ORIGIN}/r/${memberFor('legacy@example.com')}/LegTote12345?product=ZYL100001&demo=1`);

  // Calling getOrCreateLink for ZYL100001 returns the preserved token without creating a duplicate
  const toteAgain = await service.getOrCreateLink('ZYL100001', { origin: ORIGIN });
  assert.equal(toteAgain.uniqueId, 'LegTote12345');
  assert.equal(toteAgain.isNew, false);

  // Verify persisted localStorage has zero legacy keys left and zero duplicates
  const persisted = JSON.parse(mockLocalStorage.getItem(STORAGE_NAMESPACE));
  const keys = Object.keys(persisted.records);
  const memberKey = await hashUserIdentifier(memberFor('legacy@example.com'));
  assert.deepEqual(keys.sort(), [`${memberKey}::ZYL100001`, `${userKey}::ZYL100002`].sort());
  assert.equal(persisted.records[`${memberKey}::ZYL100001`].createdAt, legacyTimestamp);
  assert.equal(persisted.records[`${memberKey}::ZYL100001`].legacyProductId, 'tote');
  // Canonical ZYL100002 was preserved without overwrite by duplicate legacy entry
  assert.equal(persisted.records[`${userKey}::ZYL100002`].uniqueId, 'CanHead99999');

  const duplicateLegacyLink = await resolvePublicProductDestination({
    uniqueId: 'OldHead12345', queryProductId: 'headphones', storageArea: mockLocalStorage,
  });
  assert.equal(duplicateLegacyLink.status, 'resolved');
  assert.equal(duplicateLegacyLink.canonicalProductId, 'ZYL100002');

  // Legacy demo URL (?product=tote) still resolves via migrated token mapping
  const legacyUrlResolution = await resolvePublicProductDestination({
    uniqueId: 'LegTote12345',
    queryProductId: 'tote',
    catalog: canonicalCatalog,
    storageArea: mockLocalStorage,
  });
  assert.equal(legacyUrlResolution.status, 'resolved');
  assert.equal(legacyUrlResolution.canonicalProductId, 'ZYL100001');
  assert.equal(legacyUrlResolution.source, 'token_mapping');

  const oldPathResolution = await resolvePublicProductDestination({
    uniqueId: 'LegTote12345',
    queryProductId: 'ZYL100001',
    catalog: canonicalCatalog,
    storageArea: mockLocalStorage,
  });
  assert.equal(oldPathResolution.status, 'resolved');
  assert.equal(oldPathResolution.canonicalProductId, 'ZYL100001');
});

test('public product destination rejects invalid tokens and mismatched product parameters', async () => {
  const mockLocalStorage = createMockLocalStorage();
  const storage = createLocalStorageLinkStorage(mockLocalStorage);
  const service = createAffiliateLinkService({
    demoProvider: createDemoAffiliateLinkProvider({ storage }),
  });
  service.setAuthContext({
    userId: 'verifier@example.com',
    isAuthenticated: true,
    authResolved: true,
    demoMode: true,
  });

  const created = await service.getOrCreateLink('ZYL100001', { origin: ORIGIN });

  // Valid token without query parameter resolves from storage mapping
  const byTokenOnly = await resolvePublicProductDestination({
    uniqueId: created.uniqueId,
    catalog: canonicalCatalog,
    storageArea: mockLocalStorage,
  });
  assert.equal(byTokenOnly.status, 'resolved');
  assert.equal(byTokenOnly.product.id, 'ZYL100001');
  assert.equal(byTokenOnly.source, 'token_mapping');

  // Mismatched product parameter is rejected when token mapping is available
  const mismatched = await resolvePublicProductDestination({
    uniqueId: created.uniqueId,
    queryProductId: 'ZYL100002',
    catalog: canonicalCatalog,
    storageArea: mockLocalStorage,
  });
  assert.equal(mismatched.status, 'product_mismatch');
  assert.equal(mismatched.product, null);

  // Invalid token is rejected
  const invalidToken = await resolvePublicProductDestination({
    uniqueId: 'bad!token',
    queryProductId: 'ZYL100001',
    catalog: canonicalCatalog,
    storageArea: mockLocalStorage,
  });
  assert.equal(invalidToken.status, 'invalid_token');
  assert.equal(invalidToken.product, null);

  // Invalid product param is rejected
  const invalidProduct = await resolvePublicProductDestination({
    uniqueId: created.uniqueId,
    queryProductId: '../bad',
    catalog: canonicalCatalog,
    storageArea: mockLocalStorage,
  });
  assert.equal(invalidProduct.status, 'invalid_product');
  assert.equal(invalidProduct.product, null);

  const unknownToken = await resolvePublicProductDestination({
    uniqueId: 'UnknwnTok123',
    queryProductId: 'ZYL100001',
    catalog: canonicalCatalog,
    storageArea: mockLocalStorage,
  });
  assert.equal(unknownToken.status, 'not_found');
  assert.equal(unknownToken.product, null);

  const unknownQueryRef = await resolvePublicProductDestination({
    queryRef: 'UnknwnTok123',
    queryProductId: 'ZYL100001',
    catalog: canonicalCatalog,
    storageArea: mockLocalStorage,
  });
  assert.equal(unknownQueryRef.status, 'not_found');
  assert.equal(unknownQueryRef.product, null);

  const directDemoProduct = await resolvePublicProductDestination({
    queryProductId: 'ZYL100001',
    catalog: canonicalCatalog,
    storageArea: mockLocalStorage,
  });
  assert.equal(directDemoProduct.status, 'resolved');
  assert.equal(directDemoProduct.source, 'query_fallback');
});
