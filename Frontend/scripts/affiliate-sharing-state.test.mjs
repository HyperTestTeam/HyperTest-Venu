import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createAffiliateLinkService} from '../src/Pages/Dashboard/services/affiliateLinkService.js';
import {createDemoAffiliateLinkProvider,createMemoryLinkStorage,isProductEligible} from '../src/Pages/Dashboard/services/demoAffiliateLinkProvider.js';
import {loadAffiliateMembership} from '../src/Pages/Dashboard/services/affiliateMembership.js';
const auth={userId:'member@example.test',isAuthenticated:true,authResolved:true,demoMode:true};
const product={id:'ZYL100001',name:'Tote'};

test('hydration surfaces missing membership instead of swallowing it as an absent mapping',async()=>{
 const service=createAffiliateLinkService({membershipResolver:async()=>''});service.setAuthContext(auth);
 const result=await service.getExistingLink({product});
 assert.equal(result.status,'unavailable');assert.equal(result.errorCode,'membership_missing');assert.match(result.reason,/Membership ID/);
});

test('temporary membership failure is recoverable without minting a referral on hydration',async()=>{
 let calls=0,tokens=0;
 const service=createAffiliateLinkService({membershipResolver:async()=>{if(++calls===1){const e=new Error('Offline');e.code='ERR_NETWORK';throw e;}return 'ZP-MEM-000002';},demoProvider:createDemoAffiliateLinkProvider({storage:createMemoryLinkStorage(),tokenGenerator:()=>{tokens++;return 'VPmk1tjGsvsC';}})});service.setAuthContext(auth);
 const failed=await service.getExistingLink({product});assert.equal(failed.canRetry,true);assert.equal(tokens,0);
 assert.equal(await service.getExistingLink({product}),null);assert.equal(tokens,0);
 const ready=await service.getOrCreateLink(product.id,{origin:'http://localhost:5173'});assert.equal(ready.status,'ready');assert.equal(tokens,1);
});

test('explicit ended promotions remain ineligible; category sample dates alone do not disable catalog sharing',()=>{
 assert.equal(isProductEligible({...product,promotionStatus:'Ended'}),false);
 assert.equal(isProductEligible({...product,status:'expired'}),false);
 assert.equal(isProductEligible({...product,category:'Lifestyle'}),true);
});

test('profile errors distinguish expired membership from session expiry and network failure',async()=>{
 const api=data=>({get:async()=>({data})});
 assert.equal(await loadAffiliateMembership(auth.userId,api({membership_id:'ZP-MEM-000002',email:auth.userId,membership_status:'ACTIVE'})),'ZP-MEM-000002');
 await assert.rejects(loadAffiliateMembership(auth.userId,api({membership_id:'ZP-MEM-000002',membership_status:'EXPIRED'})),e=>e.code==='membership_inactive');
 await assert.rejects(loadAffiliateMembership(auth.userId,{get:async()=>{throw {response:{status:401}};}}),e=>e.code==='membership_auth_required' && /sign in/i.test(e.message));
});

test('production link cache separates variants, deduplicates each mutation and retains action IDs', async () => {
  let calls = 0;
  const service = createAffiliateLinkService({ membershipResolver: async () => 'ZP-MEM-000002', referralOrigin: 'https://zaylope.in', productionProvider: async ({ product }) => {
    calls++;
    return { url: `https://zaylope.in/r/ZP-MEM-000002/AbCdEf123456?product=${product.id}`, uniqueId: 'AbCdEf123456', linkId: calls, created: true };
  }});
  service.setAuthContext({ ...auth, demoMode: false });
  const options = { ...auth, demoMode: false, product: { ...product, variantId: 'V1' } };
  const [first, same] = await Promise.all([service.getOrCreateLink(product.id, options), service.getOrCreateLink(product.id, options)]);
  assert.equal(calls, 1);
  assert.equal(first.linkId, 1);
  assert.equal(same.linkId, 1);
  await service.getOrCreateLink(product.id, options);
  assert.equal(calls, 1);
  const second = await service.getOrCreateLink(product.id, { ...options, variantId: 'V2' });
  assert.equal(calls, 2);
  assert.equal(second.variantId, 'V2');
  assert.equal(second.linkId, 2);
});

test('authoritative saved links survive service refresh and avoid duplicate persistence', async () => {
  let posts = 0, reads = 0;
  const records = [];
  const options = { membershipResolver: async () => 'ZP-MEM-000002', referralOrigin: 'https://zaylope.in', savedLinksResolver: async () => { reads++; return records; }, productionProvider: async ({ product }) => {
    posts++;
    const link = { id: 21, membership_id: 'ZP-MEM-000002', product_id: product.id, variant_id: '', unique_id: 'AbCdEf123456', affiliate_url: `https://zaylope.in/r/ZP-MEM-000002/AbCdEf123456?product=${product.id}` };
    records.push(link);
    return { url: link.affiliate_url, uniqueId: link.unique_id, linkId: link.id, created: true };
  }};
  const credentials = { ...auth, demoMode: false };
  let service = createAffiliateLinkService(options); service.setAuthContext(credentials);
  const first = await service.getOrCreateLink(product.id, { ...credentials, product });
  assert.equal(first.isDemo, false); assert.equal(first.linkId, 21); assert.equal(posts, 1);
  await service.getOrCreateLink(product.id, { ...credentials, product });
  assert.equal(posts, 1); assert.equal(reads, 1);
  service = createAffiliateLinkService(options); service.setAuthContext(credentials);
  const reused = await service.getOrCreateLink(product.id, { ...credentials, product });
  assert.equal(reused.url, first.url); assert.equal(reused.linkId, 21); assert.equal(reused.isNew, false); assert.equal(posts, 1);
});

test('failed authoritative reads do not create records or fall back to demo', async () => {
  let posts = 0;
  const service = createAffiliateLinkService({ membershipResolver: async () => 'ZP-MEM-000002', referralOrigin: 'https://zaylope.in', savedLinksResolver: async () => { throw Error('offline'); }, productionProvider: async () => { posts++; } });
  const credentials = { ...auth, demoMode: false }; service.setAuthContext(credentials);
  const failed = await service.getOrCreateLink(product.id, { ...credentials, product });
  assert.equal(failed.status, 'unavailable'); assert.equal(failed.canRetry, true); assert.equal(posts, 0); assert.equal(failed.isDemo, false);
});

test('default referral origin matches backend contract while explicit empty origin still fails closed', async () => {
  const { DEFAULT_REFERRAL_ORIGIN, getConfiguredReferralOrigin, createDjangoAffiliateLinkProvider } = await import('../src/Pages/Dashboard/services/djangoAffiliateLinkProvider.js');
  assert.equal(DEFAULT_REFERRAL_ORIGIN, 'https://zaylope.in');
  assert.equal(getConfiguredReferralOrigin(), 'https://zaylope.in');
  const failClosed = createDjangoAffiliateLinkProvider({ referralOrigin: '', apiClient: { post: async () => { throw new Error('Should not POST'); } } });
  await assert.rejects(failClosed({ product, membershipId: 'ZP-MEM-000002' }), err => err.code === 'affiliate_origin_invalid');
});

test('affiliate request errors distinguish auth, permission, validation, rate-limit, server, timeout, network and config failures', async () => {
  const { classifyAffiliateRequestError } = await import('../src/Pages/Dashboard/services/affiliateLinkService.js');
  assert.deepEqual(classifyAffiliateRequestError({ code: 'affiliate_origin_invalid' }), {
    errorCode: 'affiliate_origin_invalid', canRetry: false, reason: 'Referral domain is not configured. Please try again later.',
  });
  assert.equal(classifyAffiliateRequestError({ code: 'affiliate_response_invalid' }).errorCode, 'affiliate_response_invalid');
  assert.equal(classifyAffiliateRequestError({ response: { status: 401 } }).errorCode, 'affiliate_auth_required');
  assert.equal(classifyAffiliateRequestError({ response: { status: 403, data: { detail: 'Account suspended.' } } }).reason, 'Account suspended.');
  assert.equal(classifyAffiliateRequestError({ response: { status: 400, data: { message: 'Invalid product.' } } }).errorCode, 'affiliate_validation_failed');
  assert.equal(classifyAffiliateRequestError({ response: { status: 404, data: { message: 'Membership missing.' } } }).reason, 'Membership missing.');
  assert.equal(classifyAffiliateRequestError({ response: { status: 429 } }).errorCode, 'affiliate_rate_limited');
  assert.equal(classifyAffiliateRequestError({ response: { status: 503 } }).errorCode, 'affiliate_server_error');
  assert.equal(classifyAffiliateRequestError({ code: 'ECONNABORTED', message: 'timeout of 25000ms exceeded' }).errorCode, 'affiliate_timeout');
  assert.equal(classifyAffiliateRequestError({ code: 'ERR_NETWORK', isAxiosError: true }).errorCode, 'affiliate_network_error');
  assert.equal(classifyAffiliateRequestError(new Error('unknown'), 'load').reason, 'Unable to load your product links. Please try again.');
  assert.equal(classifyAffiliateRequestError(new Error('unknown'), 'prepare').reason, 'Unable to prepare your link. Please try again.');
});
