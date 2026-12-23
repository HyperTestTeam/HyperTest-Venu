import { test } from 'node:test';
import assert from 'node:assert/strict';

// Polyfill minimal browser globals for Node unit testing.
function makeMemoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { map.set(k, String(v)); },
    removeItem: (k) => { map.delete(k); },
    clear: () => { map.clear(); },
  };
}

globalThis.localStorage = makeMemoryStorage();
globalThis.sessionStorage = makeMemoryStorage();

const { default: API } = await import('../src/Services/api.js');
const {
  classifyPhotoError,
  configureProfilePhotoBackend,
  deleteLocalProfilePhoto,
  normalizeApplicantId,
  photoUrl,
  readLocalProfilePhoto,
  resetProfilePhotoBackend,
  validatePhotoFile,
} = await import('../src/Components/UserAvatar/profilePhotoService.js');

const TINY_DATA_URL = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

test('normalizeApplicantId accepts safe integer or alphanumeric IDs only', () => {
  assert.equal(normalizeApplicantId(42), '42');
  assert.equal(normalizeApplicantId('usr_42-a'), 'usr_42-a');
  assert.equal(normalizeApplicantId(-1), '');
  assert.equal(normalizeApplicantId('../evil'), '');
  assert.equal(normalizeApplicantId(''), '');
});

test('validatePhotoFile matches the backend JPG/PNG and 5 MB upload contract', () => {
  const maxBytes = 5 * 1024 * 1024;
  assert.equal(validatePhotoFile(null), 'Choose a photo first.');
  assert.equal(validatePhotoFile({ size: 0, type: 'image/png' }), 'Choose a photo first.');
  assert.equal(validatePhotoFile({ size: maxBytes + 1, type: 'image/png' }), 'Choose an image no larger than 5 MB.');
  assert.equal(validatePhotoFile({ size: maxBytes, type: 'image/jpeg' }), '');
  assert.equal(validatePhotoFile({ size: maxBytes, type: 'image/png' }), '');
  assert.equal(validatePhotoFile({ size: 100, type: 'image/gif' }), 'Choose a JPG or PNG image.');
  assert.equal(validatePhotoFile({ size: 100, type: 'image/webp' }), 'Choose a JPG or PNG image.');
  assert.equal(validatePhotoFile({ size: 100, type: 'image/jpeg' }), '');
  assert.equal(validatePhotoFile({ size: 100, type: 'image/png' }), '');
});

test('photoUrl allows only credential-free HTTPS URLs', () => {
  assert.equal(photoUrl('https://cdn.example.test/a.webp'), 'https://cdn.example.test/a.webp');
  assert.equal(photoUrl('http://cdn.example.test/a.webp'), '');
  assert.equal(photoUrl('https://user:pass@cdn.example.test/a.webp'), '');
  assert.equal(photoUrl('javascript:alert(1)'), '');
  assert.equal(photoUrl('//evil.example.test/a.webp'), '');

  const previousBaseURL = API.defaults.baseURL;
  try {
    API.defaults.baseURL = 'https://api.example.test/api/v1/';
    assert.equal(photoUrl('/media/profile_photos/avatar.jpg'), 'https://api.example.test/media/profile_photos/avatar.jpg');

    API.defaults.baseURL = 'http://cdn.example.test/api/v1/';
    assert.equal(photoUrl('/media/profile_photos/avatar.jpg'), '');
  } finally {
    API.defaults.baseURL = previousBaseURL;
  }
});

test('local photo storage isolates by applicant ID, rejects mismatches, and upgrades legacy email key', () => {
  const store = makeMemoryStorage();
  store.setItem('zaylope:profile_photo:v1:id:42', JSON.stringify({
    version: 1, applicantId: '42', email: 'a@example.test', dataUrl: TINY_DATA_URL,
  }));
  assert.equal(readLocalProfilePhoto({ applicantId: 42, email: 'a@example.test' }, store), TINY_DATA_URL);
  assert.equal(readLocalProfilePhoto({ applicantId: 43, email: 'a@example.test' }, store), '');

  // Mismatched applicantId entry must be discarded.
  store.setItem('zaylope:profile_photo:v1:id:44', JSON.stringify({
    version: 1, applicantId: '42', email: 'c@example.test', dataUrl: TINY_DATA_URL,
  }));
  assert.equal(readLocalProfilePhoto({ applicantId: 44, email: 'c@example.test' }, store), '');
  assert.equal(store.getItem('zaylope:profile_photo:v1:id:44'), null);

  // Legacy email-keyed entry upgrades cleanly into the applicant-ID key.
  store.setItem('zaylope:profile_photo:v1:legacy@example.test', JSON.stringify({
    version: 1, email: 'legacy@example.test', dataUrl: TINY_DATA_URL,
  }));
  assert.equal(readLocalProfilePhoto({ applicantId: 55, email: 'legacy@example.test' }, store), TINY_DATA_URL);
  assert.equal(store.getItem('zaylope:profile_photo:v1:legacy@example.test'), null);
  assert.ok(store.getItem('zaylope:profile_photo:v1:id:55'));

  deleteLocalProfilePhoto({ applicantId: 42, email: 'a@example.test' }, store);
  assert.equal(readLocalProfilePhoto({ applicantId: 42, email: 'a@example.test' }, store), '');
});

test('classifyPhotoError distinguishes invalid, auth, storage, network, and server errors', () => {
  assert.match(classifyPhotoError({ response: { status: 401 } }), /session expired/i);
  assert.equal(classifyPhotoError({ response: { status: 413 } }), 'Choose an image no larger than 5 MB.');
  assert.match(classifyPhotoError({ response: { status: 503 } }), /unavailable/i);
  assert.match(classifyPhotoError({ response: { status: 500 } }), /server encountered/i);
  assert.match(classifyPhotoError({ isAxiosError: true }), /Network error/i);
  assert.equal(
    classifyPhotoError({
      response: {
        status: 400,
        data: { profile_image: ['Only PNG, JPG and JPEG images are allowed.'] },
      },
    }),
    'Only PNG, JPG and JPEG images are allowed.',
  );

  // Custom backend contract field error mapping (mocked contract test).
  configureProfilePhotoBackend({ field: 'avatar_url' });
  try {
    assert.match(classifyPhotoError({ response: { status: 400, data: { avatar_url: ['Invalid avatar.'] } } }), /Invalid avatar/);
  } finally {
    resetProfilePhotoBackend();
  }
});
