import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeDropdownPlacement,
  filterSelectOptions,
  normalizeSelectOptions,
} from '../src/Components/Form/selectOptions.js';
import {
  INDIAN_STATES,
  INDIAN_STATE_OPTIONS,
  toBackendAddress,
  validateAddressDraft,
} from '../src/Pages/MyAccount/addressHelpers.js';

test('canonical Indian address dataset includes all 28 states and 8 union territories with backend parity', () => {
  assert.equal(INDIAN_STATES.length, 36);
  assert.equal(INDIAN_STATE_OPTIONS.length, 36);
  assert.equal(new Set(INDIAN_STATES).size, 36);
  assert.equal(INDIAN_STATES.includes('Dadra and Nagar Haveli and Daman and Diu'), true);
  assert.equal(INDIAN_STATES.includes('Ladakh'), true);

  for (let i = 0; i < INDIAN_STATES.length; i += 1) {
    assert.equal(INDIAN_STATE_OPTIONS[i].value, INDIAN_STATES[i]);
    assert.equal(INDIAN_STATE_OPTIONS[i].label, INDIAN_STATES[i]);
  }

  const payload = toBackendAddress({
    house: ' 42 ',
    area: ' Road 1 ',
    landmark: '',
    pinCode: '500034',
    locality: 'Banjara Hills',
    city: 'Hyderabad',
    state: 'Dadra and Nagar Haveli and Daman and Diu',
  });
  assert.equal(payload.state, 'Dadra and Nagar Haveli and Daman and Diu');
  assert.deepEqual(validateAddressDraft({ ...payload, pinCode: payload.pin_code }), {});
});

test('normalizeSelectOptions separates display labels from stored identifiers and filterSelectOptions prioritizes prefix matches', () => {
  const normalized = normalizeSelectOptions([
    'Telangana',
    { value: 'TS-01', label: 'Tamil Nadu', keywords: ['TN', 'South'] },
    { id: 'DL', name: 'Delhi', keywords: 'union territory capital' },
  ]);

  assert.deepEqual(normalized.map((o) => ({ value: o.value, label: o.label })), [
    { value: 'Telangana', label: 'Telangana' },
    { value: 'TS-01', label: 'Tamil Nadu' },
    { value: 'DL', label: 'Delhi' },
  ]);

  assert.deepEqual(filterSelectOptions(normalized, 'del').map((o) => o.value), ['DL']);
  assert.deepEqual(filterSelectOptions(normalized, 'capital').map((o) => o.value), ['DL']);
  assert.deepEqual(filterSelectOptions(normalized, '  ta ').map((o) => o.value), ['TS-01', 'DL']);
  assert.deepEqual(filterSelectOptions(normalized, 'tam').map((o) => o.value), ['TS-01']);
});

test('computeDropdownPlacement matches trigger width, clamps viewport edges, caps height at 300px, and flips upward near bottom', () => {
  const bottom = computeDropdownPlacement({
    triggerRect: { left: 200, top: 180, bottom: 228, width: 320 },
    viewportWidth: 1440,
    viewportHeight: 900,
    headerBottom: 72,
  });
  assert.equal(bottom.placement, 'bottom');
  assert.equal(bottom.width, 320);
  assert.equal(bottom.left, 200);
  assert.equal(bottom.top, 234);
  assert.equal(bottom.maxHeight, 300);

  const flipped = computeDropdownPlacement({
    triggerRect: { left: 100, top: 520, bottom: 568, width: 360 },
    viewportWidth: 1024,
    viewportHeight: 620,
    headerBottom: 72,
    bottomNavTop: 580,
  });
  assert.equal(flipped.placement, 'top');
  assert.equal(flipped.bottom, 620 - 520 + 6);
  assert.equal(flipped.width, 360);
  assert.ok(flipped.maxHeight <= 300);

  const narrowClamped = computeDropdownPlacement({
    triggerRect: { left: 30, top: 100, bottom: 148, width: 420 },
    viewportWidth: 320,
    viewportHeight: 640,
  });
  assert.equal(narrowClamped.width, 304);
  assert.equal(narrowClamped.left, 8);
});
