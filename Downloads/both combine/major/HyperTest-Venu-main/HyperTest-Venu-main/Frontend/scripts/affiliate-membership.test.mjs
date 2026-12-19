import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadAffiliateMembership, MY_ACCOUNT_ENDPOINT } from '../src/Pages/Dashboard/services/affiliateMembership.js';
import { createAffiliateLinkService } from '../src/Pages/Dashboard/services/affiliateLinkService.js';
import { createDemoAffiliateLinkProvider, createLocalStorageLinkStorage, resolvePublicProductDestination, buildDemoDestinationUrl, STORAGE_NAMESPACE } from '../src/Pages/Dashboard/services/demoAffiliateLinkProvider.js';
import { createDjangoAffiliateLinkProvider, validateAffiliateResponseUrl } from '../src/Pages/Dashboard/services/djangoAffiliateLinkProvider.js';
import { buildWhatsAppShareUrl } from '../src/Pages/Dashboard/affiliate-links/whatsappSharing.js';

const A = 'ZP-MEM-000002';
const B = 'ZP-MEM-000003';
const ORIGIN = 'http://localhost:5173';
const product = { id: 'ZYL100001', name: 'Everyday canvas tote' };
function fixture() {
  const map = new Map();
  const area = {getItem:key=>map.get(key)??null,setItem:(key,value)=>map.set(key,value)};
  const storage = createLocalStorageLinkStorage(area);
  const service = createAffiliateLinkService({
    demoProvider:createDemoAffiliateLinkProvider({storage}),
    membershipResolver: async user => user === 'a@example.test' ? A : B,
  });
  service.setAuthContext({userId:'a@example.test',isAuthenticated:true,demoMode:true});
  return {area,storage,service};
}

test('Membership ID comes from the authenticated My Account endpoint and rejects mismatched or missing profiles', async () => {
  const calls=[];
  const client={get:async (...args)=>{calls.push(args);return {data:{membership_id:A,email:'A@EXAMPLE.TEST'}};}};
  assert.equal(await loadAffiliateMembership('a@example.test',client),A);
  assert.deepEqual(calls,[[MY_ACCOUNT_ENDPOINT]]);
  await assert.rejects(loadAffiliateMembership('other@example.test',client),/does not match/);
  for(const membership_id of ['',null,'../../other','ZP-MEM-1/other']) {
    await assert.rejects(loadAffiliateMembership('a@example.test',{get:async()=>({data:{membership_id}})}),e => ['membership_missing', 'membership_invalid'].includes(e.code));
  }
});

test('new referral URL, canonical product, secure ID, membership/product uniqueness and refresh persistence', async () => {
  const {service,area}=fixture();
  const first=await service.getOrCreateLink('tote',{origin:ORIGIN});
  assert.equal(first.status,'ready');
  assert.match(first.uniqueId,/^[A-Za-z0-9]{12}$/);
  assert.equal(first.url,`${ORIGIN}/r/${A}/${first.uniqueId}?product=ZYL100001&demo=1`);
  assert.equal((await service.getOrCreateLink(product.id,{origin:ORIGIN})).uniqueId,first.uniqueId);
  const second=await service.getOrCreateLink('ZYL100002',{origin:ORIGIN});
  assert.notEqual(second.uniqueId,first.uniqueId);
  const refreshed=createAffiliateLinkService({demoProvider:createDemoAffiliateLinkProvider({storage:createLocalStorageLinkStorage(area)}),membershipResolver:async()=>A});
  // The membership, rather than a changed email address, owns the mapping.
  refreshed.setAuthContext({userId:'changed-email@example.test',isAuthenticated:true,demoMode:true});
  assert.equal((await refreshed.getOrCreateLink(product.id,{origin:ORIGIN})).uniqueId,first.uniqueId);
  service.setAuthContext({userId:'b@example.test',isAuthenticated:true,demoMode:true});
  const other=await service.getOrCreateLink(product.id,{origin:ORIGIN});
  assert.notEqual(other.uniqueId,first.uniqueId);
  assert.ok(other.url.includes(`/r/${B}/`));
  const records=Object.values(JSON.parse(area.getItem(STORAGE_NAMESPACE)).records);
  assert.equal(records.length,3);
  assert.equal(records.filter(r=>r.membershipId===A).length,2);
});

test('generation cannot switch session identity or accept a caller-supplied Membership ID', async () => {
  const {service,area}=fixture();
  const foreign=await service.getOrCreateLink(product.id,{userId:'b@example.test',isAuthenticated:true,origin:ORIGIN,membershipId:B});
  assert.equal(foreign.status,'unauthenticated');
  assert.equal(area.getItem(STORAGE_NAMESPACE),null);
  const own=await service.getOrCreateLink(product.id,{origin:ORIGIN,membershipId:B});
  assert.ok(own.url.includes(`/r/${A}/`));
  assert.ok(!own.url.includes(`/r/${B}/`));
  service.clearActiveUserState();
  assert.equal((await service.getOrCreateLink(product.id,{userId:'a@example.test',isAuthenticated:true,origin:ORIGIN})).status,'unauthenticated');
});

test('missing Membership ID fails closed and does not persist a referral', async () => {
  const {area,storage}=fixture();
  const service=createAffiliateLinkService({demoProvider:createDemoAffiliateLinkProvider({storage}),membershipResolver:async()=>''});
  service.setAuthContext({userId:'a@example.test',isAuthenticated:true,demoMode:true});
  const result=await service.getOrCreateLink(product.id,{origin:ORIGIN});
  assert.equal(result.status,'unavailable');
  assert.match(result.reason,/Membership ID/);
  assert.equal(area.getItem(STORAGE_NAMESPACE),null);
});

test('account switch during profile loading discards response before allocation', async () => {
  let release;
  const {storage,area}=fixture();
  const service=createAffiliateLinkService({demoProvider:createDemoAffiliateLinkProvider({storage}),membershipResolver:()=>new Promise(resolve=>{release=resolve;})});
  service.setAuthContext({userId:'a@example.test',isAuthenticated:true,demoMode:true});
  const pending=service.getOrCreateLink(product.id,{origin:ORIGIN});
  while(!release) await new Promise(resolve=>setImmediate(resolve));
  service.setAuthContext({userId:'b@example.test',isAuthenticated:true,demoMode:true});
  release(A);
  const result=await pending;
  assert.equal(result.stale,true);
  assert.equal(result.url,null);
  assert.equal(area.getItem(STORAGE_NAMESPACE),null);
});

test('public membership referral checks stored member, token and canonical product; legacy links remain readable', async () => {
  const {service,area}=fixture();
  const link=await service.getOrCreateLink(product.id,{origin:ORIGIN});
  const input={uniqueId:link.uniqueId,membershipId:A,queryProductId:product.id,storageArea:area};
  assert.equal((await resolvePublicProductDestination(input)).status,'resolved');
  assert.equal((await resolvePublicProductDestination({...input,membershipId:B})).status,'membership_mismatch');
  assert.equal((await resolvePublicProductDestination({...input,queryProductId:'ZYL100002'})).status,'product_mismatch');
  assert.equal((await resolvePublicProductDestination({...input,membershipId:'bad/member'})).status,'invalid_membership');
  assert.equal((await resolvePublicProductDestination({...input,uniqueId:'Invalid!'})).status,'invalid_membership');
  assert.equal((await resolvePublicProductDestination({...input,uniqueId:'AbCdEf123456'})).status,'not_found');
  assert.equal((await resolvePublicProductDestination({...input,queryProductId:''})).status,'invalid_product');
  assert.equal((await resolvePublicProductDestination({...input,queryProductId:'tote'})).status,'invalid_product');
  assert.equal((await resolvePublicProductDestination({...input,membershipId:undefined})).status,'resolved');
});

test('Django adapter validates the current backend contract without sending client identity in POST', async () => {
  const origin='https://go.zaylope.test';
  const calls=[];
  let returnedMember=A;
  const provider=createDjangoAffiliateLinkProvider({referralOrigin:origin,apiClient:{post:async(...args)=>{
    calls.push(args);
    const body=args[1];
    return {data:{success:true,created:true,link:{id:1,product_id:body.productId,membership_id:returnedMember,
      variant_id:body.variantId || '',unique_id:body.uniqueId,affiliate_url:body.affiliateUrl}}};
  }}});
  const result=await provider({product,membershipId:A});
  const body=calls[0][1];
  const shortUrl=`${origin}/r/${A}/${body.uniqueId}?product=${product.id}`;
  assert.equal(result.url,shortUrl);
  assert.equal(calls[0][0],'registrations/affiliate/links/');
  assert.deepEqual(Object.keys(body).sort(),['affiliateUrl','productId','uniqueId']);
  assert.equal(body.productId,product.id);
  assert.match(body.uniqueId,/^[A-Za-z0-9]{12}$/);
  returnedMember=B;
  await assert.rejects(provider({product,membershipId:A}),/membership mismatch/);
  assert.equal(validateAffiliateResponseUrl(shortUrl,origin,body.uniqueId,B,product.id),null);
  assert.equal(validateAffiliateResponseUrl(shortUrl,origin,body.uniqueId,A,'ZYL100002'),null);
  assert.equal(validateAffiliateResponseUrl(shortUrl+'&product=ZYL100002',origin,body.uniqueId,A,product.id),null);
  assert.equal(validateAffiliateResponseUrl(shortUrl.replace(origin,'https://evil.test'),origin,body.uniqueId,A,product.id),null);
});

test('sharing retains the full membership referral and new URL builder rejects malformed IDs', () => {
  const url=buildDemoDestinationUrl({productId:product.id,membershipId:A,uniqueId:'VPmk1tjGsvsC',origin:ORIGIN,basePath:'/p',storeUrl:'https://shop.example'});
  assert.equal(url,`${ORIGIN}/r/${A}/VPmk1tjGsvsC?product=ZYL100001&demo=1`);
  assert.ok(new URL(buildWhatsAppShareUrl(product,url,{isDemo:true})).searchParams.get('text').includes(url));
  assert.equal(buildDemoDestinationUrl({productId:product.id,membershipId:B,uniqueId:'short',origin:ORIGIN}),null);
});
