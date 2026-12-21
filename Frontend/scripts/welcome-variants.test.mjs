import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { welcomeConfig } from '../src/Pages/Dashboard/onboarding/welcomeConfig.js';
import { introductionDate, welcomePeriod } from '../src/Pages/Dashboard/utils/onboarding.js';

test('business-time greetings cover every boundary, including midnight', () => {
  for (const [time, expected] of [
    ['00:00:00', 'night'], ['04:59:59', 'night'], ['05:00:00', 'morning'], ['11:59:59', 'morning'],
    ['12:00:00', 'afternoon'], ['16:59:59', 'afternoon'], ['17:00:00', 'evening'],
    ['20:59:59', 'evening'], ['21:00:00', 'night'], ['23:59:59', 'night'],
  ]) assert.equal(welcomePeriod(new Date(`2026-12-19T${time}+05:30`)), expected, time);
  assert.equal(introductionDate(new Date('2026-12-19T18:29:59Z')), '2026-12-19');
  assert.equal(introductionDate(new Date('2026-12-19T18:30:00Z')), '2026-12-20');
});

test('all five supplied illustrations preserve their shared local SVG contract', async () => {
  assert.deepEqual(Object.keys(welcomeConfig), ['registration', 'morning', 'afternoon', 'evening', 'night']);
  for (const [variant, config] of Object.entries(welcomeConfig)) {
    assert.match(config.artwork, new RegExp(`welcome-${variant}\\.svg$`));
    const svg = await readFile(new URL(config.artwork), 'utf8');
    assert.match(svg, /viewBox="0 0 640 320"/);
    assert.match(svg, /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg"/);
    assert.doesNotMatch(svg, /<\s*(?:script|image|foreignObject|filter|animate)\b|<!DOCTYPE|<!ENTITY|\b(?:href|onload|onclick)\s*=/i);
    assert.ok(config.title && config.description);
  }
  assert.match(welcomeConfig.registration.description, /commission on eligible purchases/);
});
