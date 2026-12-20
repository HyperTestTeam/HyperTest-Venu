import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveProductionAffiliateUrl } from '../src/Pages/Dashboard/services/affiliateLinkService.js';
import { createDjangoAffiliateLinkProvider } from '../src/Pages/Dashboard/services/djangoAffiliateLinkProvider.js';
const origin = 'https://zaylope.in', member = 'ZP-MEM-000001';
const product = { id: 'ZYL100001', uniqueId: 'AbCdEf123456', affiliateUrl: `${origin}/r/${member}/AbCdEf123456?product=ZYL100001` };
test('catalog-supplied production URL binds to the current member, product, token and origin', () => {
  assert.equal(resolveProductionAffiliateUrl(product, origin, member), product.affiliateUrl);
  assert.equal(resolveProductionAffiliateUrl({ ...product, uniqueId: undefined }, origin, member), product.affiliateUrl);
  assert.equal(resolveProductionAffiliateUrl(product, origin, 'ZP-MEM-000002'), null);
  assert.equal(resolveProductionAffiliateUrl(product, origin), null);
  assert.equal(resolveProductionAffiliateUrl({ ...product, id: 'ZYL100002' }, origin, member), null);
  assert.equal(resolveProductionAffiliateUrl({ ...product, uniqueId: 'AbCdEf654321' }, origin, member), null);
  assert.equal(resolveProductionAffiliateUrl(product, 'https://other.example', member), null);
  for (const suffix of ['&demo=1', '&product=ZYL100002', '#other']) {
    assert.equal(resolveProductionAffiliateUrl({ ...product, affiliateUrl: product.affiliateUrl + suffix }, origin, member), null);
  }
});
test('current Django response rejects malformed or mismatched mappings', async () => {
  for (const corrupt of [
    () => ({}),
    data => ({ ...data, link: { ...data.link, product_id: 'ZYL100002' } }),
    data => ({ ...data, link: { ...data.link, membership_id: 'ZP-MEM-000002' } }),
    data => ({ ...data, link: { ...data.link, unique_id: 'AbCdEf654321' } }),
    data => ({ ...data, link: { ...data.link, affiliate_url: 'https://evil.example/r/other' } }),
  ]) {
    const provider = createDjangoAffiliateLinkProvider({ referralOrigin: origin, apiClient: {
      post: async (endpoint, body) => ({ data: corrupt({ success: true, created: true, link: {
        id: 1, product_id: body.productId, membership_id: member,
        unique_id: body.uniqueId, affiliate_url: body.affiliateUrl,
      } }) }),
    } });
    await assert.rejects(provider({ product, membershipId: member }));
  }
});
