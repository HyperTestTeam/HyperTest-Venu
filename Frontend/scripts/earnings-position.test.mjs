import test from 'node:test';
import assert from 'node:assert/strict';
import { earningsPlacement } from '../src/Pages/Dashboard/navigation/useEarningsPosition.js';

test('bottom-center placement preserves the trigger center when there is room', () => {
  for (const popupWidth of [280, 350, 600]) {
    const result = earningsPlacement({ triggerLeft: 600, triggerWidth: 220, popupWidth, viewportWidth: 1440 });
    assert.equal(result.left + popupWidth / 2, 710);
    assert.equal(result.collision, false);
  }
});

test('collision shifts only enough to preserve viewport margins', () => {
  assert.deepEqual(earningsPlacement({ triggerLeft: 266, triggerWidth: 44, popupWidth: 288, viewportWidth: 320 }), { left: 16, collision: true });
  assert.deepEqual(earningsPlacement({ triggerLeft: 10, triggerWidth: 44, popupWidth: 280, viewportWidth: 768 }), { left: 16, collision: true });
  assert.deepEqual(earningsPlacement({ triggerLeft: 900, triggerWidth: 44, popupWidth: 300, viewportWidth: 960 }), { left: 644, collision: true });
});

test('offset visual viewports and safe-area/zoom margins are respected', () => {
  const result = earningsPlacement({ triggerLeft: 650, triggerWidth: 88, popupWidth: 500, viewportLeft: 200, viewportWidth: 700, marginLeft: 40, marginRight: 48 });
  assert.deepEqual(result, { left: 352, collision: true });
});
