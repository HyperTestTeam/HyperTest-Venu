import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  ALLOWANCE,
  addRewards,
  confirmClaim,
  readSelection,
  rewards,
  saveSelection,
  toggleReward,
  totalOf,
} from '../src/Pages/Dashboard/reward-store/rewardStoreModel.js';

function createMockStorage() {
  const map = new Map();
  return {
    getItem: key => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => map.set(key, String(value)),
  };
}

test('reward selection, removal, exact balance usage, and allowance cap', () => {
  assert.equal(ALLOWANCE, 59900);
  assert.equal(rewards.length, 6);

  // Prices: [299, 299, 300, 199, 99, 399]
  let state = { ids: [], claimedIds: [], claims: [] };

  // Add first item (₹299)
  state = toggleReward(state, 'reward-1');
  assert.deepEqual(state.ids, ['reward-1']);
  assert.equal(totalOf(state.ids), 29900);
  assert.equal(ALLOWANCE - totalOf(state.ids), 30000);

  // Exact balance usage: add ₹300 item -> ₹599 total, ₹0 remaining
  state = toggleReward(state, 'reward-3');
  assert.deepEqual(state.ids, ['reward-1', 'reward-3']);
  assert.equal(totalOf(state.ids), 59900);
  assert.equal(ALLOWANCE - totalOf(state.ids), 0);

  // Insufficient balance: adding ₹99 item when ₹0 remains is blocked
  const blocked = toggleReward(state, 'reward-5');
  assert.equal(blocked, state);
  assert.deepEqual(blocked.ids, ['reward-1', 'reward-3']);

  // Remove ₹300 item -> ₹300 available again
  state = toggleReward(state, 'reward-3');
  assert.deepEqual(state.ids, ['reward-1']);
  assert.equal(ALLOWANCE - totalOf(state.ids), 30000);

  // Exceeds remaining ₹300: adding ₹399 item is blocked
  const exceeds = toggleReward(state, 'reward-6');
  assert.equal(exceeds, state);
});

test('Fits Balance filter logic and partial/full claim persistence', () => {
  const storage = createMockStorage();
  let state = readSelection(storage, 'member@example.com');
  assert.deepEqual(state, { ids: [], claimedIds: [], claims: [] });

  // Add ₹399 item -> ₹200 remaining
  state = toggleReward(state, 'reward-6');
  const remaining = ALLOWANCE - totalOf(state.ids) - totalOf(state.claimedIds);
  assert.equal(remaining, 20000);

  // Fits Balance keeps already-selected items + items <= ₹200 (₹199 and ₹99)
  const fitsBalance = rewards.filter(
    item => state.ids.includes(item.id) || item.pricePaise <= remaining,
  );
  assert.deepEqual(
    fitsBalance.map(item => item.id),
    ['reward-4', 'reward-5', 'reward-6'],
  );

  // Add combo up to ₹599 (₹399 + ₹199 = ₹598)
  state = addRewards(state, ['reward-4']);
  assert.equal(totalOf(state.ids), 59800);

  assert.equal(saveSelection(storage, 'member@example.com', state), true);
  const reloaded = readSelection(storage, 'member@example.com');
  assert.deepEqual(reloaded.ids, ['reward-6', 'reward-4']);

  // Confirm claim moves selected to claimedIds and preserves remaining ₹1
  const claimed = confirmClaim(reloaded);
  assert.deepEqual(claimed.ids, []);
  assert.deepEqual(claimed.claimedIds, ['reward-6', 'reward-4']);
  assert.equal(ALLOWANCE - totalOf(claimed.claimedIds), 100);
});
