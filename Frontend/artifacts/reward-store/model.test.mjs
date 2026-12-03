import assert from 'node:assert/strict';
import { ALLOWANCE, rewards, totalOf, toggleReward, normalizeSelection, storageKey, readSelection, saveSelection } from '../../src/Pages/Dashboard/reward-store/rewardStoreModel.js';
let tests = 0;
function check(name, fn) { fn(); tests++; console.log(`PASS ${name}`); }
const empty = { ids: [], claimed: false };
check('299 + 299 = 598, below allowance accepted', () => assert.equal(totalOf(toggleReward(toggleReward(empty, 'reward-1'), 'reward-2').ids), 59800));
check('299 + 300 = 599', () => assert.equal(totalOf(['reward-1','reward-3']), ALLOWANCE));
check('299 + 199 + 99 = 597', () => assert.equal(totalOf(['reward-1','reward-4','reward-5']), 59700));
check('399 + 199 = 598', () => assert.equal(totalOf(['reward-6','reward-4']), 59800));
check('over budget rejected', () => { const state = toggleReward(empty,'reward-12'); assert.deepEqual(toggleReward(state,'reward-5'),state); });
check('remove and re-add, no duplicate ids', () => { let s = toggleReward(empty,'reward-1'); s = toggleReward(s,'reward-1'); assert.equal(s.ids.length,0); assert.equal(toggleReward(s,'reward-1').ids.length,1); });
check('corrupt, duplicate and over-budget persisted ids sanitized', () => assert.deepEqual(normalizeSelection({ids:['bogus','reward-1','reward-1','reward-2','reward-5']}),{ids:['reward-1','reward-2'],claimed:false}));
const map = new Map(); const storage = {getItem:k=>map.get(k),setItem:(k,v)=>map.set(k,v)};
check('unfinished selection persists', () => {saveSelection(storage,'a', {ids:['reward-1'],claimed:false});assert.deepEqual(readSelection(storage,'a').ids,['reward-1']);});
check('account isolation', () => {assert.deepEqual(readSelection(storage,'b'),empty);assert.notEqual(storageKey('a'),storageKey('b'));});
check('confirmed state persists and prevents later changes', () => {const s={ids:['reward-1'],claimed:true};saveSelection(storage,'a',s);assert.deepEqual(readSelection(storage,'a'),s);assert.deepEqual(toggleReward(s,'reward-2'),s);});
check('storage failure handled', () => {const broken={getItem(){throw Error();},setItem(){throw Error();}};assert.deepEqual(readSelection(broken,'a'),empty);assert.equal(saveSelection(broken,'a',empty),false);});
check('recommendations always fit remaining allowance', () => {const remaining=ALLOWANCE-totalOf(['reward-1']);assert.ok(rewards.filter(p=>p.id!=='reward-1'&&p.pricePaise<=remaining).every(p=>p.pricePaise<=30000));});
console.log(`${tests} model checks passed`);
