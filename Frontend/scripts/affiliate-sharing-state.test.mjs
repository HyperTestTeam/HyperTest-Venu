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
