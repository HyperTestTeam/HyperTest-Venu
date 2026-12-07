import test from 'node:test';import assert from 'node:assert/strict';
import {defaultWelcome,selectWelcomeCampaign} from '../src/Pages/Dashboard/onboarding/welcomeCampaigns.js';
import {isActiveWelcomeMember,markMembershipActivated,needsFirstIntroduction,markFirstIntroductionShown} from '../src/Pages/Dashboard/onboarding/welcomeStorage.js';
import {onboardingPreferenceKey} from '../src/Pages/Dashboard/utils/onboarding.js';
const now=new Date('2026-12-07T12:00:00Z');
const campaign=(patch={})=>({id:'test',type:'festival',enabled:true,priority:1,title:'Festival Special Offers',description:'Discover festive favourites.',artwork:'/affiliate/onboarding/onboarding-discover.svg',startsAt:'2026-12-01T00:00:00Z',expiresAt:'2026-12-10T00:00:00Z',audience:['returning'],ctaLabel:'Explore Offers',destination:'store',...patch});
test('default fallback, enabled status, dates, audience and valid destinations',()=>{
 for(const patch of [{enabled:false},{expiresAt:now.toISOString()},{startsAt:'2027-01-01T00:00:00Z'},{audience:['new']},{destination:'invented'},{artwork:'https://unapproved.test/art.png'}])assert.equal(selectWelcomeCampaign([campaign(patch)],{now}),defaultWelcome);
 assert.equal(selectWelcomeCampaign([],{now}),defaultWelcome);
 assert.equal(selectWelcomeCampaign([campaign()],{now}).id,'test');
});
test('highest priority eligible campaign wins with deterministic ties',()=>{
 assert.equal(selectWelcomeCampaign([campaign({id:'low'}),campaign({id:'high',priority:10})],{now}).id,'high');
 assert.equal(selectWelcomeCampaign([campaign({id:'b'}),campaign({id:'a'})],{now}).id,'a');
});
test('flash and featured campaigns require products actually returned by catalog',()=>{
 const flash=campaign({type:'flash',destination:'flash-deals',productIds:['product-1']});
 assert.equal(selectWelcomeCampaign([flash],{now}),defaultWelcome);
 assert.equal(selectWelcomeCampaign([flash],{now,catalog:[{id:'product-1'}]}),flash);
 assert.equal(selectWelcomeCampaign([campaign({type:'featured',productIds:['p']})],{now,catalog:[{id:'p'}]}).type,'featured');
 assert.equal(selectWelcomeCampaign([campaign({type:'feature',destination:'learning'})],{now}).type,'feature');
});
test('only verified activation marks onboarding; missing storage is not a new-user signal',async()=>{
 const entries=new Map();const storage={getItem:k=>entries.get(k)||null,setItem:(k,v)=>entries.set(k,v)};
 const key=await onboardingPreferenceKey('42');assert.equal(needsFirstIntroduction(storage,key),false);
 await markMembershipActivated({id:42,email:'member@test',membership_status:'PENDING'},'member@test',storage);assert.equal(needsFirstIntroduction(storage,key),false);
 await markMembershipActivated({id:42,email:'member@test',membership_status:'ACTIVE'},'member@test',storage);assert.equal(needsFirstIntroduction(storage,key),true);
 markFirstIntroductionShown(storage,key);assert.equal(needsFirstIntroduction(storage,key),false);
 await markMembershipActivated({id:42,email:'member@test',membership_status:'ACTIVE'},'member@test',storage);assert.equal(needsFirstIntroduction(storage,key),false);
 assert.equal(needsFirstIntroduction(storage,await onboardingPreferenceKey('43')),false);
 const djangoKey=await onboardingPreferenceKey('44');
 await markMembershipActivated({id:44,email:'django@test',membership_id:''},'django@test',storage);assert.equal(needsFirstIntroduction(storage,djangoKey),false);
 await markMembershipActivated({id:44,email:'django@test',membership_id:'ZP-MEM-000044'},'django@test',storage);assert.equal(needsFirstIntroduction(storage,djangoKey),true);
 assert.equal(isActiveWelcomeMember({id:44,membership_id:'ZP-MEM-000044'}),true);
 assert.equal(isActiveWelcomeMember({id:44,membership_id:'ZP-MEM-000044',membership_status:'INACTIVE'}),false);
});
