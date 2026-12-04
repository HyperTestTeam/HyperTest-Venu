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
