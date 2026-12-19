import test from 'node:test';
import assert from 'node:assert/strict';
import {
  EMPTY_ADDRESS,
  hasAddressChanged,
  INDIAN_STATES,
  validateAddressDraft,
} from '../src/Pages/MyAccount/addressHelpers.js';
import {
  evaluatePasswordRules,
  evaluatePasswordStrength,
  PASSWORD_MIN_LENGTH,
  validatePasswordDraft,
} from '../src/Pages/MyAccount/passwordHelpers.js';

test('address validation enforces required backend fields and 6-digit PIN while keeping landmark optional', () => {
  const missing = validateAddressDraft(EMPTY_ADDRESS);
  assert.deepEqual(Object.keys(missing).sort(), ['area', 'city', 'house', 'locality', 'pinCode', 'state']);

  const badPin = validateAddressDraft({
    house: '12B Green View',
    area: 'Road 4',
    landmark: '',
    pinCode: '5000',
    locality: 'Banjara Hills',
    city: 'Hyderabad',
    state: 'Telangana',
  });
  assert.deepEqual(Object.keys(badPin), ['pinCode']);

  const valid = validateAddressDraft({
    house: '12B Green View',
    area: 'Road 4',
    landmark: '',
    pinCode: '500034',
    locality: 'Banjara Hills',
    city: 'Hyderabad',
    state: 'Telangana',
  });
  assert.deepEqual(valid, {});
  assert.equal(INDIAN_STATES.includes('Telangana'), true);
});

test('hasAddressChanged ignores whitespace padding and detects meaningful edits', () => {
  const saved = {
    house: '12B',
    area: 'MG Road',
    landmark: '',
    pinCode: '500001',
    locality: 'Abids',
    city: 'Hyderabad',
    state: 'Telangana',
  };
  assert.equal(hasAddressChanged({ ...saved, house: ' 12B ' }, saved), false);
  assert.equal(hasAddressChanged({ ...saved, city: 'Secunderabad' }, saved), true);
});

test('password rules evaluate real-time length and confirmation match using backend 8-char requirement', () => {
  assert.equal(PASSWORD_MIN_LENGTH, 8);
  assert.deepEqual(evaluatePasswordRules({ newPassword: 'short', confirmPassword: 'short' }), {
    minLengthMet: false,
    matchesConfirm: true,
  });
  assert.deepEqual(evaluatePasswordRules({ newPassword: 'validpass1', confirmPassword: 'validpass1' }), {
    minLengthMet: true,
    matchesConfirm: true,
  });
});

test('password draft validation keeps current password optional for OTP/Google users unless explicitly required', () => {
  assert.deepEqual(
    validatePasswordDraft({ currentPassword: '', newPassword: 'newpassword1', confirmPassword: 'newpassword1' }),
    {},
  );
  assert.deepEqual(
    Object.keys(validatePasswordDraft(
      { currentPassword: '', newPassword: 'newpassword1', confirmPassword: 'newpassword1' },
      { requireCurrent: true },
    )),
    ['currentPassword'],
  );
  const mismatch = validatePasswordDraft({
    currentPassword: 'old',
    newPassword: 'short',
    confirmPassword: 'different',
  });
  assert.deepEqual(Object.keys(mismatch).sort(), ['confirmPassword', 'newPassword']);
});

test('password strength indicator evaluates weak/fair/good/strong without restricting valid 8-char passwords', () => {
  assert.equal(evaluatePasswordStrength('').level, 0);
  assert.equal(evaluatePasswordStrength('abc123').tone, 'weak');
  assert.equal(evaluatePasswordStrength('abcdefgh').tone, 'fair');
  assert.equal(evaluatePasswordStrength('Abcd1234').tone, 'good');
  assert.equal(evaluatePasswordStrength('StrongPass!123').tone, 'strong');
});
