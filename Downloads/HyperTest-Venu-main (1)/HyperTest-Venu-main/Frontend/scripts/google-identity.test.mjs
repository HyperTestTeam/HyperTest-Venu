import test from 'node:test';import assert from 'node:assert/strict';
import { googleButtonWidth, initializeGoogleIdentity, registerGoogleHandler } from '../src/Components/GoogleSignIn/googleIdentity.js';
test('button uses pixel widths bounded by container and 400px',()=>{assert.equal(googleButtonWidth(289.9),289);assert.equal(googleButtonWidth(900),400);assert.equal(googleButtonWidth(160),160);});
test('initialization is singleton, callbacks stay current and unmounted credential owners are ignored',()=>{
 let calls=0, config;const api={initialize: value=>{calls++;config=value;}};
 initializeGoogleIdentity(api,'fixture-client');initializeGoogleIdentity(api,'fixture-client');assert.equal(calls,1);
 let login=0,register=0;const ref={current:{onSuccess:()=>login++}};const one=registerGoogleHandler(ref);one.click();config.callback({credential:'fixture'});assert.equal(login,1);
 ref.current={onSuccess:()=>login+=2};config.callback({credential:'fixture'});assert.equal(login,3);
 one.release();const two=registerGoogleHandler({current:{onSuccess:()=>register++}});config.callback({credential:'fixture'});assert.equal(register,0);
 two.click();config.callback({credential:'fixture'});assert.equal(register,1);two.release();
 assert.throws(()=>initializeGoogleIdentity(api,'changed-client'));assert.equal(calls,1);
});
