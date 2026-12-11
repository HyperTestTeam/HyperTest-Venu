import test from 'node:test';
import assert from 'node:assert/strict';
import {formatProfilePhone} from '../src/Pages/MyAccount/profileDisplay.js';
test('formats complete Indian mobile numbers with +91 without changing storage',()=>{
 assert.equal(formatProfilePhone('9000012345'),'+91 90000 12345');assert.equal(formatProfilePhone('919000012345'),'+91 90000 12345');assert.equal(formatProfilePhone('+91 90000 12345'),'+91 90000 12345');
});
test('preserves explicit international country codes',()=>{assert.equal(formatProfilePhone('+44 7700 900123'),'+447700900123');assert.equal(formatProfilePhone('00447700900123'),'+447700900123')});
test('never invents a country for partial or unrecognized phone data',()=>{assert.equal(formatProfilePhone('12345'),'12345');assert.equal(formatProfilePhone(''), '');assert.equal(formatProfilePhone(null),'')});
