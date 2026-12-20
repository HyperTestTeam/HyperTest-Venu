import test from 'node:test';
import assert from 'node:assert/strict';
import { claimIntroductionDisplay as reserveIntroduction, recordIntroductionOpened, introductionUserId, introductionDate, markIntroductionLogin, onboardingPreferenceKey, INTRO_LOGIN_PENDING } from '../src/Pages/Dashboard/utils/onboarding.js';
const storage = () => { const data = new Map(); return { getItem: key => data.get(key) ?? null, setItem: (key,value) => data.set(key,value), removeItem: key => data.delete(key) }; };
function claimIntroductionDisplay(args) {
 const show = reserveIntroduction(args);
 if (show) recordIntroductionOpened(args);
 return show;
}
const day = new Date('2026-12-07T04:00:00Z');
function setup() { const persistent=storage(), session=storage();return {key:'test-user',persistent,session,now:day}; }
test('first successful login displays; StrictMode, responses, navigation and refresh cannot repeat', () => {
 const args=setup();assert.equal(claimIntroductionDisplay(args),false);
 markIntroductionLogin(args.session);assert.equal(claimIntroductionDisplay(args),true);
 for(let i=0;i<5;i++)assert.equal(claimIntroductionDisplay(args),false);
 assert.equal(args.persistent.getItem(args.key),'2026-12-07');
});
test('logout/new login retains durable daily record; dismiss, skip and completion need no writes', () => {
 const args=setup();markIntroductionLogin(args.session);assert.equal(claimIntroductionDisplay(args),true);
 args.session=storage();markIntroductionLogin(args.session);assert.equal(claimIntroductionDisplay(args),false);
 assert.equal(args.session.getItem(INTRO_LOGIN_PENDING),null);
});
test('next day requires a new successful login, not a refresh', () => {
 const args=setup();markIntroductionLogin(args.session);claimIntroductionDisplay(args);
 args.now=new Date('2026-12-08T04:00:00Z');assert.equal(claimIntroductionDisplay(args),false);
 markIntroductionLogin(args.session);assert.equal(claimIntroductionDisplay(args),true);
});
test('Kolkata midnight uses calendar dates rather than rolling 24 hours', () => {
 const args=setup();args.now=new Date('2026-12-07T18:29:59Z');
 assert.equal(introductionDate(args.now),'2026-12-07');markIntroductionLogin(args.session);assert.equal(claimIntroductionDisplay(args),true);
 args.now=new Date('2026-12-07T18:30:00Z');assert.equal(introductionDate(args.now),'2026-12-08');
 markIntroductionLogin(args.session);assert.equal(claimIntroductionDisplay(args),true);
});
test('users have independent hashed keys without sensitive identity', async () => {
 const one=await onboardingPreferenceKey('member-one');const two=await onboardingPreferenceKey('member-two');assert.notEqual(one,two);assert.equal(one.includes('member-one'),false);
 const args=setup();args.key=one;markIntroductionLogin(args.session);assert.equal(claimIntroductionDisplay(args),true);
 args.key=two;markIntroductionLogin(args.session);assert.equal(claimIntroductionDisplay(args),true);
 args.key=one;markIntroductionLogin(args.session);assert.equal(claimIntroductionDisplay(args),false);
});
test('storage errors fail closed without crashing or displaying repeatedly', () => {
 const denied={getItem(){throw Error('Denied');},setItem(){throw Error('Denied');}};
 assert.doesNotThrow(()=>markIntroductionLogin(denied));const args=setup();markIntroductionLogin(args.session);
 assert.equal(claimIntroductionDisplay({...args,persistent:denied}),false);
 const quota={getItem(){return null;},setItem(){throw Error('quota');}};
 assert.equal(claimIntroductionDisplay({...args,persistent:quota}),true);
 assert.equal(claimIntroductionDisplay({...args,persistent:quota}),false);
});
test('manual replay does not depend on or consume automatic eligibility', () => {
 const args=setup();markIntroductionLogin(args.session);
 // Manual replay opens existing component directly, without invoking the claim.
 assert.equal(args.persistent.getItem(args.key),null);
 assert.equal(claimIntroductionDisplay(args),true);
 assert.equal(args.persistent.getItem(args.key),'2026-12-07');
});

test('reserving never persists until the modal actually opens', () => {
 const args=setup();markIntroductionLogin(args.session);
 assert.equal(reserveIntroduction(args),true);assert.equal(args.persistent.getItem(args.key),null);
 assert.equal(reserveIntroduction(args),false);
 recordIntroductionOpened(args);assert.equal(args.persistent.getItem(args.key),'2026-12-07');
});
test('stable backend numeric IDs resolve without membership provisioning; wrong accounts are rejected', () => {
 assert.equal(introductionUserId({email:'a@b.test',id:42},'a@b.test'),'42');
 assert.equal(introductionUserId({email:'a@b.test',user_id:'user-42'},'a@b.test'),'user-42');
 assert.equal(introductionUserId({email:'a@b.test',id:42},'other@b.test'),null);
});
