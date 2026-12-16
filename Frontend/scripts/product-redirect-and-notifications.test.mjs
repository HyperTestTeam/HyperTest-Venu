import test from 'node:test';
import assert from 'node:assert/strict';

import productAPI, { ECOMMERCE_API_ORIGIN } from '../src/Services/productAPI.js';
import {
  PRODUCT_MEDIA_ORIGIN,
  validateStoreUrl,
} from '../src/Pages/Dashboard/services/productCatalogService.js';
import {
  buildDemoDestinationUrl,
  resolveApprovedStoreUrl,
  resolvePublicProductDestination,
} from '../src/Pages/Dashboard/services/demoAffiliateLinkProvider.js';
import { normalizeBackendNotification } from '../src/Pages/Dashboard/notifications/notificationNormalizer.js';

test('productAPI and media origin target ecommerce-final-main backend', () => {
  assert.equal(ECOMMERCE_API_ORIGIN, 'https://ecommerce-final-1-lemn.onrender.com');
  assert.equal(productAPI.defaults.baseURL, 'https://ecommerce-final-1-lemn.onrender.com/api/');
  assert.equal(PRODUCT_MEDIA_ORIGIN, 'https://ecommerce-final-1-lemn.onrender.com');
});

test('validateStoreUrl and resolveApprovedStoreUrl support ecommerce-final /product/:id routes', () => {
  assert.equal(
    resolveApprovedStoreUrl('https://ecommerce-finall.vercel.app', 'ecommerce-finall.vercel.app'),
    'https://ecommerce-finall.vercel.app',
  );
  assert.equal(
    validateStoreUrl('https://ecommerce-finall.vercel.app/product/ZAYLO-101'),
    'https://ecommerce-finall.vercel.app/product/ZAYLO-101',
  );
  assert.equal(
    validateStoreUrl('https://ecommerce-finall.vercel.app/products/ZAYLO-101'),
    'https://ecommerce-finall.vercel.app/products/ZAYLO-101',
  );
  assert.equal(
    buildDemoDestinationUrl({
      productId: 'ZAYLO-101',
      membershipId: 'ZP-MEM-000001',
      uniqueId: 'Ab12Cd34Ef56',
      origin: 'https://hyper-test-venu.vercel.app',
    }),
    'https://hyper-test-venu.vercel.app/r/ZP-MEM-000001/Ab12Cd34Ef56?product=ZAYLO-101&demo=1',
  );
});

test('resolvePublicProductDestination resolves cross-device demo links from live catalog', async () => {
  const catalog = [
    {
      id: 'ZAYLO-999',
      name: 'Silk Saree',
      price: 1299,
      isApiProduct: true,
      available: true,
      eligible: true,
    },
  ];
  const resolved = await resolvePublicProductDestination({
    membershipId: 'ZP-MEM-000001',
    uniqueId: 'Ab12Cd34Ef56',
    queryProductId: 'ZAYLO-999',
    demo: true,
    catalog,
  });
  assert.equal(resolved.status, 'resolved');
  assert.equal(resolved.product.id, 'ZAYLO-999');
  assert.equal(resolved.trackingRef, 'Ab12Cd34Ef56');
});

test('normalizeBackendNotification maps HyperTest-Venu notification payload cleanly', () => {
  const item = normalizeBackendNotification({
    id: 42,
    title: 'New Deal Alert',
    message: 'Check out the latest flash deals.',
    category: 'Product',
    action_label: 'View Flash Deals',
    action_route: 'flash-deals',
    is_read: false,
    sender: 'ZayloPe Admin',
    created_at: '2026-12-16T10:00:00Z',
  });
  assert.equal(item.id, 'api-42');
  assert.equal(item.apiId, 42);
  assert.equal(item.title, 'New Deal Alert');
  assert.equal(item.text, 'Check out the latest flash deals.');
  assert.equal(item.category, 'Product');
  assert.equal(item.actionLabel, 'View Flash Deals');
  assert.equal(item.actionRoute, 'flash-deals');
  assert.equal(item.sender, 'ZayloPe Admin');
  assert.equal(item.read, false);
  assert.equal(item.source, 'backend');
});
