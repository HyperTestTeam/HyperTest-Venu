import test from 'node:test';
import assert from 'node:assert/strict';
import {
  hasSavedBankDetails,
  mapBankDetails,
  maskBankAccountNumber,
  validateBankDraft,
} from '../src/Pages/MyAccount/bankValidation.js';
const valid={accountHolder:'Test Holder',accountNumber:'000123456789',confirmAccountNumber:'000123456789',ifsc:'ABCD0123456',bankName:'Test Bank'};
test('requires the supported bank fields and confirmation',()=>assert.deepEqual(Object.keys(validateBankDraft({accountHolder:' ',accountNumber:'',confirmAccountNumber:'',ifsc:'',bankName:''})),['accountHolder','accountNumber','confirmAccountNumber','ifsc','bankName']));
test('preserves leading zeros and accepts matching digit strings',()=>assert.deepEqual(validateBankDraft(valid),{}));
test('rejects account-number mismatch without exposing values in errors',()=>{
 const errors=validateBankDraft({...valid,confirmAccountNumber:'111111111111'});assert.ok(errors.confirmAccountNumber);assert.ok(!JSON.stringify(errors).includes(valid.accountNumber));
});
test('rejects nondigits and enforces the model field maximum, without invented bank-specific lengths',()=>{
 assert.ok(validateBankDraft({...valid,accountNumber:'123abc'}).accountNumber);
 assert.ok(validateBankDraft({...valid,accountNumber:'1'.repeat(256)}).accountNumber);
 assert.equal(validateBankDraft({...valid,accountNumber:'1',confirmAccountNumber:'1'}).accountNumber,undefined);
});
test('IFSC requires four letters, zero and six alphanumeric characters',()=>{
 for(const ifsc of ['ABCD1123456','12340123456','ABCD012345','abcd0123456','ABCD0!!!???'])assert.ok(validateBankDraft({...valid,ifsc}).ifsc);
 assert.equal(validateBankDraft({...valid,ifsc:'ABCD0ABC123'}).ifsc,undefined);
});
test('name lengths match the existing model',()=>{
 assert.ok(validateBankDraft({...valid,accountHolder:'a'.repeat(151)}).accountHolder);
 assert.ok(validateBankDraft({...valid,bankName:'a'.repeat(151)}).bankName);
});
test('masks saved bank account numbers and preserves only backend-confirmed verification status',()=>{
 assert.equal(maskBankAccountNumber(''), '');
 assert.equal(maskBankAccountNumber('1234'), '••••');
 assert.equal(maskBankAccountNumber('000123456789'), '•••••••• 6789');
 assert.equal(mapBankDetails(null), null);
 assert.equal(mapBankDetails({}), null);
 const mapped = mapBankDetails({
  account_holder_name: 'Sai Sudheer',
  account_number: '000123456789',
  ifsc_code: 'hdfc0001234',
  bank_name: 'HDFC Bank',
 });
 assert.deepEqual(mapped, {
  accountHolder: 'Sai Sudheer',
  accountNumber: '000123456789',
  ifsc: 'HDFC0001234',
  bankName: 'HDFC Bank',
  verified: null,
 });
 assert.equal(hasSavedBankDetails(mapped), true);
 const verifiedBank = mapBankDetails({ account_number: '9876543210', bank_verified: true });
 assert.equal(verifiedBank.verified, true);
});
