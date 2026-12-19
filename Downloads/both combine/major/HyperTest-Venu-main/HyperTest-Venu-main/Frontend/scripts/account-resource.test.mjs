import test from 'node:test';
import assert from 'node:assert/strict';
import {createAccountResources} from '../src/Pages/MyAccount/accountResource.js';
import {
 ADDRESS_ENDPOINT,
 PROFILE_CACHE_VERSION,
 PROFILE_DISPLAY_CACHE_KEY,
 PROFILE_ENDPOINT,
 PROFILE_SESSION_CACHE_TTL_MS,
 createAccountSessionStore,
 isCompleteProfileData,
} from '../src/Pages/MyAccount/accountSessionStore.js';
import {buildProfilePatchPayload,validateProfileDraft} from '../src/Pages/MyAccount/profileEditHelpers.js';
import {formatProfilePhone} from '../src/Pages/MyAccount/profileDisplay.js';
import {EMPTY_ADDRESS,getAccountErrorMessage,hasSavedAddress,mapAddress,toBackendAddress} from '../src/Pages/MyAccount/addressHelpers.js';
const endpoint='applicants/my-account/';
test('Strict Mode and concurrent consumers share one in-flight profile request',async()=>{
 let calls=0,resolve;const store=createAccountResources(()=>{calls++;return new Promise(r=>{resolve=r})});
 const first=store.load('session-a',endpoint,'a@example.test');
 const second=store.load('session-a',endpoint,'a@example.test');
 assert.equal(first,second);assert.equal(calls,1);
 resolve({data:{email:'a@example.test',membership_id:'server-id'}});
 assert.equal((await first).membership_id,'server-id');
});
test('another account cannot read cache or be replaced by an old response',async()=>{
 let resolve;const store=createAccountResources(()=>new Promise(r=>{resolve=r}));
 const old=store.load('old',endpoint,'old@example.test');
 assert.equal(store.peek('new',endpoint),undefined);
 resolve({data:{email:'old@example.test',membership_id:'old-id'}});await old;
 assert.equal(store.peek('new',endpoint),undefined);
 assert.equal(store.peek('old',endpoint),undefined);
});
test('identity mismatch is rejected and failed requests can retry',async()=>{
 let calls=0;const store=createAccountResources(async()=>({data:{email:++calls===1?'wrong@example.test':'right@example.test'}}));
 await assert.rejects(store.load('session',endpoint,'right@example.test'),/does not match/);
 assert.equal((await store.load('session',endpoint,'right@example.test')).email,'right@example.test');
});
test('cache expires and profile mutation replaces cached fields',()=>{
 let time=0;const store=createAccountResources(()=>{},()=>time);
 store.update('session',endpoint,{membership_id:'confirmed-id'});
 assert.equal(store.peek('session',endpoint).membership_id,'confirmed-id');
 time=60001;assert.equal(store.peek('session',endpoint),undefined);
});
test('a slow independent address request does not block the profile',async()=>{
 const store=createAccountResources(url=>url===endpoint?Promise.resolve({data:{membership_id:'returned-by-api'}}):new Promise(()=>{}));
 void store.load('session','applicants/address/');
 assert.equal((await store.load('session',endpoint)).membership_id,'returned-by-api');
});
test('address helpers handle existing, nested, empty, and null API responses cleanly',()=>{
 assert.deepEqual(mapAddress(null),EMPTY_ADDRESS);
 assert.deepEqual(mapAddress(undefined),EMPTY_ADDRESS);
 assert.deepEqual(mapAddress({}),EMPTY_ADDRESS);
 assert.equal(hasSavedAddress(mapAddress(null)),false);
 assert.equal(hasSavedAddress(mapAddress({house:' ',pin_code:''})),false);
 const mapped=mapAddress({address:{house:'12 Green St',area:'MG Road',landmark:'',pin_code:'500001',locality:'Central',city:'Hyderabad',state:'Telangana'}});
 assert.equal(hasSavedAddress(mapped),true);
 assert.deepEqual(toBackendAddress(mapped),{house:'12 Green St',area:'MG Road',landmark:'',pin_code:'500001',locality:'Central',city:'Hyderabad',state:'Telangana'});
});
test('address resource reuses fresh cache, supports force retry, and resets after failure',async()=>{
 let calls=0;
 let shouldFail=true;
 const addressEndpoint='applicants/address/';
 const store=createAccountResources(async()=>{
  calls++;
  if(shouldFail) throw Object.assign(new Error('timeout of 15000ms exceeded'),{code:'ECONNABORTED'});
  return {data:{house:'Plot 42',area:'Banjara Hills',pin_code:'500034',locality:'Road 12',city:'Hyderabad',state:'Telangana'}};
 });
 await assert.rejects(store.load('session-a',addressEndpoint),err=>getAccountErrorMessage(err,'address').includes('timed out'));
 shouldFail=false;
 const loaded=await store.load('session-a',addressEndpoint);
 assert.equal(loaded.house,'Plot 42');
 assert.equal(calls,2);
 const reused=await store.load('session-a',addressEndpoint);
 assert.equal(reused.house,'Plot 42');
 assert.equal(calls,2);
 await store.load('session-a',addressEndpoint,'',{force:true});
 assert.equal(calls,3);
 assert.equal(getAccountErrorMessage({response:{status:401}},'address'),'Your session has expired. Please log in again.');
 assert.match(getAccountErrorMessage(new Error('Network Error'),'address'),/Unable to connect/);
});
function createMemorySessionStorage(initial={}){
 const map=new Map(Object.entries(initial));
 return {getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,String(v)),removeItem:k=>map.delete(k)};
}
test('first-login prefetch starts profile immediately under 100ms without eager address fetch, shares cache, and updates full name',async()=>{
 const calls=[];
 let releaseProfile;
 const storage=createMemorySessionStorage({zaylopeToken:'tok-1',zaylopeEmail:'sai@example.test',zaylopeUserName:'Sai'});
 const store=createAccountSessionStore({
  getStorage:()=>storage,
  apiGet:endpoint=>{
   calls.push({endpoint,startedAt:performance.now()});
   if(endpoint===PROFILE_ENDPOINT){
    return new Promise(resolve=>{releaseProfile=resolve;});
   }
   return Promise.resolve({data:{house:'12 Green St',city:'Hyderabad'}});
  },
 });
 const t0=performance.now();
 const {profilePromise,addressPromise}=store.prefetch({token:'tok-1',email:'sai@example.test'});
 const initiationElapsedMs=performance.now()-t0;
 assert.ok(initiationElapsedMs<100);
 assert.equal(addressPromise,null);
 assert.deepEqual(calls.map(c=>c.endpoint),[PROFILE_ENDPOINT]);
 let notifications=0;
 const unsubscribe=store.subscribe(()=>{notifications++;});
 // Opening My Account immediately (even with force=true while in-flight) reuses the pending profile request.
 const myAccountProfilePromise=store.loadProfile({token:'tok-1',email:'sai@example.test'});
 const forcedConcurrentPromise=store.loadProfile({token:'tok-1',email:'sai@example.test',force:true});
 assert.equal(calls.filter(c=>c.endpoint===PROFILE_ENDPOINT).length,1);
 releaseProfile({data:{email:'sai@example.test',membership_id:'ZP-MEM-000002',full_name:'Sai Sudheer K',mobile_number:'9876543210'}});
 const [prefetched,fromMyAccount,fromForced]=await Promise.all([profilePromise,myAccountProfilePromise,forcedConcurrentPromise]);
 assert.equal(prefetched.membership_id,'ZP-MEM-000002');
 assert.equal(fromMyAccount.full_name,'Sai Sudheer K');
 assert.equal(fromForced.full_name,'Sai Sudheer K');
 assert.equal(storage.getItem('zaylopeUserName'),'Sai Sudheer K');
 assert.ok(notifications>=1);
 // Navigating away and returning reuses loaded data with zero extra requests.
 const revisited=await store.loadProfile({token:'tok-1',email:'sai@example.test'});
 assert.equal(revisited.membership_id,'ZP-MEM-000002');
 assert.equal(calls.filter(c=>c.endpoint===PROFILE_ENDPOINT).length,1);
 // Opening Address tab fetches address on demand and caches it.
 const addr=await store.loadAddress({token:'tok-1',email:'sai@example.test'});
 assert.equal(addr.house,'12 Green St');
 assert.equal(calls.filter(c=>c.endpoint===ADDRESS_ENDPOINT).length,1);
 assert.equal(store.peekAddress({token:'tok-1',email:'sai@example.test'}).house,'12 Green St');
 unsubscribe();
});
test('incomplete cache handling, absent optional fields without refetch loop, and mutation priority over older GET',async()=>{
 const storage=createMemorySessionStorage({zaylopeToken:'tok-inc',zaylopeEmail:'inc@example.test',zaylopeUserName:'Inc'});
 let calls=0;
 let mode='null';
 let releaseSlowGet;
 const store=createAccountSessionStore({
  getStorage:()=>storage,
  apiGet:endpoint=>{
   calls++;
   if(endpoint!==PROFILE_ENDPOINT) return Promise.resolve({data:{}});
   if(mode==='null') return Promise.resolve({data:null});
   if(mode==='absent-optional') return Promise.resolve({data:{email:'inc@example.test',full_name:'Valid Member',membership_id:null,mobile_number:null,date_of_birth:null}});
   return new Promise(resolve=>{releaseSlowGet=resolve;});
  },
 });
 // Null/invalid response is rejected and not cached as complete.
 await assert.rejects(store.loadProfile({token:'tok-inc',email:'inc@example.test'}),/empty or invalid/);
 assert.equal(store.peekProfile({token:'tok-inc',email:'inc@example.test'}),undefined);
 // Partial client update without server GET preserves fields yet still triggers GET once.
 store.updateProfileCache({token:'tok-inc',email:'inc@example.test'},{email:'inc@example.test',full_name:'Edited Name'});
 mode='absent-optional';
 const fetched=await store.loadProfile({token:'tok-inc',email:'inc@example.test'});
 assert.equal(fetched.full_name,'Valid Member');
 assert.equal(calls,2);
 // Legitimately absent optional fields returned by server GET do NOT trigger repeated refetches within TTL.
 await store.loadProfile({token:'tok-inc',email:'inc@example.test'});
 assert.equal(calls,2);
 // Older GET started before a profile save cannot overwrite newer edited fields, while preserving missing membership_id.
 mode='slow';
 const pendingGet=store.loadProfile({token:'tok-inc',email:'inc@example.test',force:true});
 while(!releaseSlowGet) await new Promise(r=>setImmediate(r));
 store.updateProfileCache({token:'tok-inc',email:'inc@example.test'},{email:'inc@example.test',full_name:'Newer Saved Name',gender:'Female'});
 releaseSlowGet({data:{email:'inc@example.test',membership_id:'ZP-MEM-777777',full_name:'Stale Server Name',mobile_number:'9999999999',gender:'Male'}});
 const merged=await pendingGet;
 assert.equal(merged.full_name,'Newer Saved Name');
 assert.equal(merged.gender,'Female');
 assert.equal(merged.membership_id,'ZP-MEM-777777');
 assert.equal(merged.mobile_number,'9999999999');
});
test('session store aborts and isolates outstanding requests during logout and account switching',async()=>{
 const storage=createMemorySessionStorage({zaylopeToken:'tok-a',zaylopeEmail:'a@example.test',zaylopeUserName:'User A'});
 let failFirst=true;
 let releaseSlowA;
 let abortedA=false;
 const store=createAccountSessionStore({
  getStorage:()=>storage,
  apiGet:(endpoint,config)=>{
   if(endpoint===PROFILE_ENDPOINT&&storage.getItem('zaylopeToken')==='tok-a'){
    if(failFirst) return Promise.reject(Object.assign(new Error('timeout'),{code:'ECONNABORTED'}));
    config?.signal?.addEventListener('abort',()=>{abortedA=true;});
    return new Promise(resolve=>{releaseSlowA=resolve;});
   }
   if(endpoint===PROFILE_ENDPOINT&&storage.getItem('zaylopeToken')==='tok-b'){
    return Promise.resolve({data:{email:'b@example.test',membership_id:'ZP-MEM-000009',full_name:'Account B Full'}});
   }
   return Promise.resolve({data:{}});
  },
 });
 await assert.rejects(store.loadProfile({token:'tok-a',email:'a@example.test'}),err=>err.code==='ECONNABORTED');
 assert.ok(store.getProfileError({token:'tok-a',email:'a@example.test'}));
 failFirst=false;
 const pendingA=store.loadProfile({token:'tok-a',email:'a@example.test',force:true});
 while(!releaseSlowA) await new Promise(r=>setImmediate(r));
 // Logout and switch to account B while A's request is still pending.
 store.clearSessionState();
 assert.equal(abortedA,true);
 storage.setItem('zaylopeToken','tok-b');
 storage.setItem('zaylopeEmail','b@example.test');
 storage.setItem('zaylopeUserName','B');
 releaseSlowA({data:{email:'a@example.test',membership_id:'ZP-MEM-000001',full_name:'Account A Full'}});
 const staleResult=await pendingA;
 assert.equal(staleResult,null);
 assert.equal(store.peekProfile({token:'tok-a',email:'a@example.test'}),undefined);
 assert.equal(store.getProfileError({token:'tok-a',email:'a@example.test'}),null);
 assert.equal(storage.getItem('zaylopeUserName'),'B');
 await store.loadProfile({token:'tok-b',email:'b@example.test'});
 assert.equal(storage.getItem('zaylopeUserName'),'Account B Full');
 assert.equal(store.peekProfile({token:'tok-b',email:'b@example.test'}).membership_id,'ZP-MEM-000009');
});
test('session-scoped SWR cache restores approved fields across refresh without persisting PII/secrets, and validates identity/expiry/401',async()=>{
 let clock=1000000;
 const storage=createMemorySessionStorage({zaylopeToken:'tok-swr',zaylopeEmail:'swr@example.test',zaylopeUserName:'SWR'});
 const initialStore=createAccountSessionStore({
  now:()=>clock,
  getStorage:()=>storage,
  apiGet:async()=>({
   data:{
    email:'swr@example.test',
    membership_id:'ZP-MEM-123456',
    membership_status:'ACTIVE',
    membership_type:'Lifetime',
    full_name:'SWR Member',
    mobile_number:'9876543210',
    date_of_birth:'1995-01-02',
    gender:'Male',
    pan_number:'ABCDE1234F',
    account_number:'1234567890',
   },
  }),
 });
 await initialStore.loadProfile({token:'tok-swr',email:'swr@example.test'});
 const rawCache=storage.getItem(PROFILE_DISPLAY_CACHE_KEY);
 assert.ok(rawCache);
 assert.equal(rawCache.includes('tok-swr'),false);
 assert.equal(rawCache.includes('9876543210'),false);
 assert.equal(rawCache.includes('1995-01-02'),false);
 assert.equal(rawCache.includes('ABCDE1234F'),false);
 assert.equal(rawCache.includes('1234567890'),false);
 const envelope=JSON.parse(rawCache);
 assert.equal(envelope.version,PROFILE_CACHE_VERSION);
 assert.deepEqual(Object.keys(envelope.data).sort(),['email','full_name','membership_id','membership_status','membership_type']);

 // Simulate full browser refresh: brand-new store with empty memory cache, same sessionStorage.
 let releaseRevalidate;
 const refreshedStore=createAccountSessionStore({
  now:()=>clock,
  getStorage:()=>storage,
  apiGet:()=>new Promise(resolve=>{releaseRevalidate=resolve;}),
 });
 const display=refreshedStore.peekDisplayProfile({token:'tok-swr',email:'swr@example.test'});
 assert.equal(display.source,'session_cache');
 assert.equal(display.needsRevalidation,true);
 assert.equal(display.data.membership_id,'ZP-MEM-123456');
 assert.equal(display.data.full_name,'SWR Member');
 assert.equal(display.data.mobile_number,undefined);
 // Authoritative in-memory cache remains undefined until backend responds.
 assert.equal(refreshedStore.peekProfile({token:'tok-swr',email:'swr@example.test'}),undefined);

 // Wrong token or wrong account rejects and clears cache.
 assert.equal(refreshedStore.peekDisplayProfile({token:'tok-other',email:'swr@example.test'}),null);
 assert.equal(storage.getItem(PROFILE_DISPLAY_CACHE_KEY),null);

 // Restore valid cache, then expire it past TTL.
 await initialStore.loadProfile({token:'tok-swr',email:'swr@example.test',force:true});
 clock+=PROFILE_SESSION_CACHE_TTL_MS+1;
 assert.equal(refreshedStore.peekDisplayProfile({token:'tok-swr',email:'swr@example.test'}),null);
 assert.equal(storage.getItem(PROFILE_DISPLAY_CACHE_KEY),null);

 // Temporary 503 failure during background revalidation preserves valid restored display cache.
 clock=2000000;
 await initialStore.loadProfile({token:'tok-swr',email:'swr@example.test',force:true});
 const flakyStore=createAccountSessionStore({
  now:()=>clock,
  getStorage:()=>storage,
  apiGet:async()=>{throw Object.assign(new Error('Service unavailable'),{response:{status:503}});},
 });
 await assert.rejects(flakyStore.loadProfile({token:'tok-swr',email:'swr@example.test'}),err=>err.response?.status===503);
 assert.equal(flakyStore.peekDisplayProfile({token:'tok-swr',email:'swr@example.test'}).data.membership_id,'ZP-MEM-123456');

 // Invalid auth (401) during background revalidation clears session_cache immediately.
 const expiredAuthStore=createAccountSessionStore({
  now:()=>clock,
  getStorage:()=>storage,
  apiGet:async()=>{throw Object.assign(new Error('Unauthorized'),{response:{status:401}});},
 });
 await assert.rejects(expiredAuthStore.loadProfile({token:'tok-swr',email:'swr@example.test'}),err=>err.response?.status===401);
 assert.equal(expiredAuthStore.peekDisplayProfile({token:'tok-swr',email:'swr@example.test'}),null);
 assert.equal(storage.getItem(PROFILE_DISPLAY_CACHE_KEY),null);

 // Logout clears sessionStorage display cache immediately.
 await initialStore.loadProfile({token:'tok-swr',email:'swr@example.test',force:true});
 assert.ok(storage.getItem(PROFILE_DISPLAY_CACHE_KEY));
 initialStore.clearSessionState();
 assert.equal(storage.getItem(PROFILE_DISPLAY_CACHE_KEY),null);
 assert.equal(releaseRevalidate,undefined);
});
test('personal information validation, diff payload protection, and Indian phone formatting',()=>{
 const base={name:'Sai Sudheer',email:'sai@example.test',phone:'9876543210',dob:'1998-05-10',gender:'Male',mobileVerified:true,emailVerified:true};
 // No changes -> hasChanges is false, payload empty.
 assert.deepEqual(buildProfilePatchPayload({...base},base),{payload:{},hasChanges:false});
 // Changing only full_name and dob emits only those two keys; email/phone/verification never included.
 const changed=buildProfilePatchPayload({...base,name:'Sai Sudheer K',email:'hack@evil.test',phone:'9999999999',dob:'1998-05-11'},base);
 assert.equal(changed.hasChanges,true);
 assert.deepEqual(changed.payload,{full_name:'Sai Sudheer K',date_of_birth:'1998-05-11'});
 assert.equal('email' in changed.payload,false);
 assert.equal('mobile_number' in changed.payload,false);
 assert.equal('email_verified' in changed.payload,false);
 assert.equal('mobile_verified' in changed.payload,false);
 // Unverified phone number can be edited and validated.
 const unverified={...base,mobileVerified:false};
 const phoneErr=validateProfileDraft({...unverified,phone:'12345'},unverified,{today:'2026-12-04'});
 assert.ok(phoneErr.phone);
 const phonePatch=buildProfilePatchPayload({...unverified,phone:'9123456789'},unverified);
 assert.deepEqual(phonePatch.payload,{mobile_number:'9123456789'});
 // Rejects future dates of birth and blank full name.
 const errs=validateProfileDraft({...base,name:'   ',dob:'2099-01-01'},base,{today:'2026-12-04'});
 assert.ok(errs.name);
 assert.ok(errs.dob);
 assert.equal(formatProfilePhone('9876543210'),'+91 98765 43210');
});
test('partial profile missing mobile_number triggers revalidation, updates phone immediately, and preserves valid phone on background refresh',async()=>{
 assert.equal(isCompleteProfileData({email:'user@example.test',membership_id:'ZP-MEM-000010'}),false);
 assert.equal(isCompleteProfileData({email:'user@example.test',membership_id:'ZP-MEM-000010',mobile_number:'9059960172'}),true);

 const storage=createMemorySessionStorage({zaylopeToken:'tok-phone',zaylopeEmail:'phone@example.test',zaylopeUserName:'Phone User'});
 let calls=0;
 let releaseSlow;
 let serverPayload={email:'phone@example.test',membership_id:'ZP-MEM-000010',full_name:'Phone User',mobile_number:'9059960172'};
 const store=createAccountSessionStore({
  getStorage:()=>storage,
  apiGet:()=>{
   calls++;
   if(calls===1){
    return new Promise(resolve=>{releaseSlow=resolve;});
   }
   return Promise.resolve({data:serverPayload});
  },
 });

 // Partial non-server cache (membership_id without mobile_number) must still trigger API fetch.
 store.updateProfileCache({token:'tok-phone',email:'phone@example.test'},{email:'phone@example.test',membership_id:'ZP-MEM-000010',full_name:'Phone User'});
 const partialDisplay=store.peekDisplayProfile({token:'tok-phone',email:'phone@example.test'});
 assert.equal(partialDisplay.source,'memory');
 assert.equal(partialDisplay.needsRevalidation,true);

 const pending=store.loadProfile({token:'tok-phone',email:'phone@example.test'});
 while(!releaseSlow) await new Promise(r=>setImmediate(r));
 assert.equal(store.isProfilePending({token:'tok-phone',email:'phone@example.test'}),true);

 releaseSlow({data:serverPayload});
 const resolved=await pending;
 assert.equal(resolved.mobile_number,'9059960172');
 assert.equal(store.isProfilePending({token:'tok-phone',email:'phone@example.test'}),false);
 assert.equal(calls,1);

 // Forced background refresh omitting mobile_number preserves valid phone loaded in this session.
 serverPayload={email:'phone@example.test',membership_id:'ZP-MEM-000010',full_name:'Phone User'};
 const refreshed=await store.loadProfile({token:'tok-phone',email:'phone@example.test',force:true});
 assert.equal(refreshed.mobile_number,'9059960172');
 assert.equal(calls,2);

 // Authoritative server response explicitly clearing mobile_number (null) clears cached phone.
 serverPayload={email:'phone@example.test',membership_id:'ZP-MEM-000010',full_name:'Phone User',mobile_number:null};
 const cleared=await store.loadProfile({token:'tok-phone',email:'phone@example.test',force:true});
 assert.equal(cleared.mobile_number,null);
 assert.equal(calls,3);
});
test('address pending state tracks in-flight request and 401 clears session display cache',async()=>{
 const storage=createMemorySessionStorage({zaylopeToken:'tok-addr',zaylopeEmail:'addr@example.test',zaylopeUserName:'Addr User'});
 let mode='address';
 let releaseAddress;
 const store=createAccountSessionStore({
  getStorage:()=>storage,
  apiGet:endpoint=>{
   if(endpoint===PROFILE_ENDPOINT){
    return Promise.resolve({data:{email:'addr@example.test',membership_id:'ZP-MEM-000022',full_name:'Addr User',mobile_number:'9876543210'}});
   }
   if(mode==='unauthorized'){
    return Promise.reject(Object.assign(new Error('Unauthorized'),{response:{status:401}}));
   }
   return new Promise(resolve=>{releaseAddress=resolve;});
  },
 });
 await store.loadProfile({token:'tok-addr',email:'addr@example.test'});
 assert.ok(store.peekDisplayProfile({token:'tok-addr',email:'addr@example.test'}));

 const addrPromise=store.loadAddress({token:'tok-addr',email:'addr@example.test'});
 while(!releaseAddress) await new Promise(r=>setImmediate(r));
 assert.equal(store.isAddressPending({token:'tok-addr',email:'addr@example.test'}),true);

 releaseAddress({data:{house:'10 Green Park',city:'Hyderabad'}});
 const addrData=await addrPromise;
 assert.equal(addrData.house,'10 Green Park');
 assert.equal(store.isAddressPending({token:'tok-addr',email:'addr@example.test'}),false);

 mode='unauthorized';
 await assert.rejects(store.loadAddress({token:'tok-addr',email:'addr@example.test',force:true}),err=>err.response?.status===401);
 assert.equal(store.isAddressPending({token:'tok-addr',email:'addr@example.test'}),false);
 assert.equal(store.peekDisplayProfile({token:'tok-addr',email:'addr@example.test'}),null);
});
