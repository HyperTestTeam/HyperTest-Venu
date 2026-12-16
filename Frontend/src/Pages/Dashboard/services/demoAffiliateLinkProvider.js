import { isValidMembershipId } from './affiliateMembership.js';
/**
 * Demo-only affiliate link token generator and persistent user-product mapping.
 *
 * Important frontend-only limitations:
 * - Demo records are stored in namespaced browser localStorage (with an in-memory
 *   fallback if localStorage is restricted or unavailable). Storage is scoped to a
 *   single browser profile on a single device and cannot guarantee global token
 *   uniqueness across different devices or cross-device link synchronization.
 * - Demo links never track real purchases, clicks, or commissions. Production
 *   tracking links must be issued and persisted by the Django backend API.
 */

import { LEGACY_PRODUCT_ID_MAP, getProductById, products, resolveCanonicalProductId } from '../mocks/productCatalogMockData.js';

const BASE62_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
const BASE62_LEN = BASE62_ALPHABET.length; // 62
const MAX_UNBIASED_BYTE = Math.floor(256 / BASE62_LEN) * BASE62_LEN; // 248

export const DEFAULT_TOKEN_LENGTH = 12;
export const MIN_TOKEN_LENGTH = 8;
export const SCHEMA_VERSION = 1;
export const STORAGE_NAMESPACE = 'zaylope:affiliate_links:v1';
const MAX_COLLISION_RETRIES = 12;
const PRODUCT_ID_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;

// Pure-JS SHA-256 fallback used only when crypto.subtle is unavailable (e.g. non-secure test contexts).
function sha256FallbackHex(input) {
  const bytes = new TextEncoder().encode(input);
  const k = new Uint32Array([
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
  ]);
  const h = new Uint32Array([
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
    0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
  ]);
  const bitLen = bytes.length * 8;
  const paddedLen = Math.ceil((bytes.length + 9) / 64) * 64;
  const padded = new Uint8Array(paddedLen);
  padded.set(bytes);
  padded[bytes.length] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false);
  view.setUint32(paddedLen - 4, bitLen >>> 0, false);

  const w = new Uint32Array(64);
  const rotr = (x, n) => (x >>> n) | (x << (32 - n));

  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i += 1) w[i] = view.getUint32(offset + i * 4, false);
    for (let i = 16; i < 64; i += 1) {
      const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }
    let [a, b, c, d, e, f, g, hh] = h;
    for (let i = 0; i < 64; i += 1) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (hh + S1 + ch + k[i] + w[i]) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;
      hh = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }
    h[0] = (h[0] + a) >>> 0;
    h[1] = (h[1] + b) >>> 0;
    h[2] = (h[2] + c) >>> 0;
    h[3] = (h[3] + d) >>> 0;
    h[4] = (h[4] + e) >>> 0;
    h[5] = (h[5] + f) >>> 0;
    h[6] = (h[6] + g) >>> 0;
    h[7] = (h[7] + hh) >>> 0;
  }

  return Array.from(h, val => val.toString(16).padStart(8, '0')).join('');
}

export async function hashUserIdentifier(userId) {
  if (typeof userId !== 'string' || !userId.trim()) {
    throw new Error('A valid authenticated user identifier is required.');
  }
  const canonical = `zaylope-affiliate-v1:${userId.trim().toLowerCase()}`;
  if (globalThis.crypto?.subtle) {
    const digest = await globalThis.crypto.subtle.digest(
      'SHA-256',
      new TextEncoder().encode(canonical),
    );
    return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
  }
  return sha256FallbackHex(canonical);
}

export function isValidProductId(productId) {
  return typeof productId === 'string' && productId === productId.trim() && PRODUCT_ID_PATTERN.test(productId);
}

export function normalizeOptionalVariantId(variantId) {
  if (variantId == null || variantId === '') return null;
  if (typeof variantId !== 'string') return null;
  const trimmed = variantId.trim();
  return PRODUCT_ID_PATTERN.test(trimmed) ? trimmed : null;
}

export function productSharingRestriction(product) {
  if (!product || typeof product !== 'object' || !isValidProductId(product.id)) return 'This product is unavailable for affiliate sharing.';
  const status = String(product.status || '').trim().toLowerCase();
  const promotionStatus = String(product.promotionStatus || product.promotion?.status || '').trim().toLowerCase();
  if (['ended', 'expired'].includes(status) || ['ended', 'expired'].includes(promotionStatus)) return 'This promotion has ended. Sharing is unavailable.';
  if (promotionStatus === 'upcoming') return 'This promotion has not started yet.';
  if (product.available === false || product.isAvailable === false || product.inStock === false || ['unavailable', 'disabled'].includes(status)) return 'This product is currently unavailable for sharing.';
  if (product.eligible === false || product.isEligible === false || product.affiliateEligible === false) return 'This product is not eligible for affiliate sharing.';
  return null;
}

export function isProductEligible(product) {
  return productSharingRestriction(product) === null;
}

export function isValidDemoToken(token, minLength = MIN_TOKEN_LENGTH) {
  if (typeof token !== 'string' || token.length < minLength) return false;
  if (!/^[A-Za-z0-9]+$/.test(token)) return false;
  return /[A-Z]/.test(token) && /[a-z]/.test(token) && /[0-9]/.test(token);
}

export function generateDemoToken(length = DEFAULT_TOKEN_LENGTH, randomBytesFn) {
  if (!Number.isInteger(length) || length < MIN_TOKEN_LENGTH) {
    throw new RangeError(`Demo token length must be at least ${MIN_TOKEN_LENGTH}.`);
  }
  const getRandomValues = randomBytesFn || (
    globalThis.crypto?.getRandomValues
      ? bytes => globalThis.crypto.getRandomValues(bytes)
      : null
  );
  if (!getRandomValues) {
    throw new Error('crypto.getRandomValues is required for demo token generation.');
  }

  for (let attempt = 0; attempt < 64; attempt += 1) {
    let token = '';
    const buffer = new Uint8Array(length * 2);
    while (token.length < length) {
      getRandomValues(buffer);
      for (let i = 0; i < buffer.length && token.length < length; i += 1) {
        const byte = buffer[i];
        if (byte < MAX_UNBIASED_BYTE) {
          token += BASE62_ALPHABET[byte % BASE62_LEN];
        }
      }
    }
    if (isValidDemoToken(token, MIN_TOKEN_LENGTH)) {
      return token;
    }
  }

  throw new Error('Failed to generate a valid alphanumeric demo token.');
}

export function isValidDemoRecord(record, expectedUserKey, expectedProductId) {
  if (!record || typeof record !== 'object') return false;
  if (record.schemaVersion !== SCHEMA_VERSION) return false;
  if (record.membershipId !== undefined && !isValidMembershipId(record.membershipId)) return false;
  if (record.legacyTokens !== undefined && (!Array.isArray(record.legacyTokens) || !record.legacyTokens.every(token => isValidDemoToken(token)))) return false;
  const affiliateId = record.affiliateId || record.userKey;
  if (affiliateId !== expectedUserKey || record.productId !== expectedProductId) return false;
  if (record.compositeKey !== `${expectedUserKey}::${expectedProductId}`) return false;
  const token = record.uniqueId || record.trackingToken;
  if (!isValidDemoToken(token)) return false;
  if (record.trackingCode) {
    const matchesCanonical = record.trackingCode === `${expectedProductId}-${token}`;
    const matchesLegacy = typeof record.legacyProductId === 'string'
      && record.trackingCode === `${record.legacyProductId}-${token}`;
    if (!matchesCanonical && !matchesLegacy) return false;
  }
  if (typeof record.createdAt !== 'string' || !record.createdAt) return false;
  return true;
}

export function resolveApprovedStoreUrl(value, allowedHosts = getConfiguredStoreDomains()) {
  if (typeof value !== 'string' || !value.trim()) return null;
  const approvedHosts = (Array.isArray(allowedHosts) ? allowedHosts : String(allowedHosts || '').split(','))
    .map(host => String(host).trim().toLowerCase())
    .filter(Boolean);
  try {
    const parsed = new URL(value.trim());
    if (parsed.protocol !== 'https:' || parsed.port) return null;
    if (parsed.username || parsed.password) return null;
    if (!approvedHosts.includes(parsed.hostname.toLowerCase())) return null;
    return parsed.origin;
  } catch {
    return null;
  }
}

function getConfiguredStoreDomains() {
  const configured = typeof import.meta !== 'undefined' ? import.meta.env?.VITE_ZAYLO_STORE_DOMAINS : '';
  return typeof configured === 'string'
    ? configured.split(',').map(host => host.trim().toLowerCase()).filter(Boolean)
    : [];
}

export function buildDemoDestinationUrl({
  productId,
  membershipId,
  uniqueId,
  trackingCode,
  origin,
  basePath = '/r',
  storeUrl = '',
}) {
  if (!isValidProductId(productId)) return null;
  const token = uniqueId || trackingCode;
  if (typeof token !== 'string' || !token) return null;

  // New share links always enter the public referral resolver. Store redirects
  // happen only after the resolver validates the stored mapping.
  if (membershipId !== undefined) {
    if (!isValidMembershipId(membershipId) || !/^[A-Za-z0-9]{12}$/.test(token)) return null;
    try {
      const source = new URL(origin);
      if (!['http:', 'https:'].includes(source.protocol) || source.username || source.password) return null;
      return `${source.origin}/r/${membershipId}/${encodeURIComponent(token)}?product=${encodeURIComponent(productId)}&demo=1`;
    } catch { return null; }
  }
  const approvedStoreOrigin = resolveApprovedStoreUrl(storeUrl);
  if (approvedStoreOrigin) {
    return `${approvedStoreOrigin}/product/${encodeURIComponent(productId)}?ref=${encodeURIComponent(token)}&demo=1`;
  }

  if (!origin || typeof origin !== 'string') return null;
  let parsedOrigin;
  try {
    parsedOrigin = new URL(origin);
  } catch {
    return null;
  }
  if (!['http:', 'https:'].includes(parsedOrigin.protocol)) return null;

  const normalizedPath = basePath.startsWith('/') ? basePath.replace(/\/+$/, '') : `/${basePath.replace(/\/+$/, '')}`;
  if (normalizedPath === '/p' || normalizedPath === '/r') {
    return `${parsedOrigin.origin}${normalizedPath}/${encodeURIComponent(token)}?product=${encodeURIComponent(productId)}&demo=1`;
  }

  const refValue = trackingCode || token;
  return `${parsedOrigin.origin}${normalizedPath || '/demo/product'}?product=${encodeURIComponent(productId)}&ref=${encodeURIComponent(refValue)}&demo=1`;
}

function buildRecord({ userKey, productId, token, membershipId, variantId = null }) {
  return {
    schemaVersion: SCHEMA_VERSION,
    ...(membershipId ? { membershipId } : {}),
    compositeKey: `${userKey}::${productId}`,
    affiliateId: userKey,
    userKey,
    productId,
    variantId: normalizeOptionalVariantId(variantId),
    uniqueId: token,
    trackingToken: token,
    trackingCode: `${productId}-${token}`,
    createdAt: new Date().toISOString(),
  };
}

export function migrateLegacyDemoStore(parsed) {
  if (!parsed || typeof parsed !== 'object' || parsed.schemaVersion !== SCHEMA_VERSION || !parsed.records || typeof parsed.records !== 'object') {
    return { store: { schemaVersion: SCHEMA_VERSION, records: {} }, migrated: false };
  }

  const migratedRecords = {};
  let migrated = false;
  const entries = Object.entries(parsed.records);

  // First pass: keep canonical records intact so legacy entries never overwrite them.
  for (const [key, value] of entries) {
    const affiliateId = value?.affiliateId || value?.userKey;
    if (!value || !affiliateId || !isValidProductId(value.productId)) continue;
    if (!Object.hasOwn(LEGACY_PRODUCT_ID_MAP, value.productId)) {
      if (isValidDemoRecord(value, affiliateId, value.productId) && key === value.compositeKey) {
        migratedRecords[key] = value;
      }
    }
  }

  // Second pass: migrate legacy descriptive IDs (e.g. 'tote' -> 'ZYL100001') without losing tokens or creating duplicates.
  for (const [key, value] of entries) {
    const affiliateId = value?.affiliateId || value?.userKey;
    if (!value || !affiliateId || !isValidProductId(value.productId)) continue;
    if (!Object.hasOwn(LEGACY_PRODUCT_ID_MAP, value.productId)) continue;
    if (!isValidDemoRecord(value, affiliateId, value.productId) || key !== value.compositeKey) continue;

    const canonicalProductId = resolveCanonicalProductId(value.productId);
    const canonicalCompositeKey = `${affiliateId}::${canonicalProductId}`;
    migrated = true;

    if (migratedRecords[canonicalCompositeKey]) {
      // Canonical record already exists; attach legacyProductId reference if absent and drop duplicate legacy entry.
      const legacyToken = value.uniqueId || value.trackingToken;
      const current = migratedRecords[canonicalCompositeKey];
      if (legacyToken !== (current.uniqueId || current.trackingToken)) {
        migratedRecords[canonicalCompositeKey] = {
          ...current, legacyTokens: [...new Set([...(current.legacyTokens || []), legacyToken])],
        };
      }
      if (!migratedRecords[canonicalCompositeKey].legacyProductId) {
        migratedRecords[canonicalCompositeKey] = {
          ...migratedRecords[canonicalCompositeKey],
          legacyProductId: value.productId,
        };
      }
      continue;
    }

    const token = value.uniqueId || value.trackingToken;
    migratedRecords[canonicalCompositeKey] = {
      ...value,
      schemaVersion: SCHEMA_VERSION,
      compositeKey: canonicalCompositeKey,
      affiliateId,
      userKey: affiliateId,
      productId: canonicalProductId,
      legacyProductId: value.productId,
      uniqueId: token,
      trackingToken: token,
      trackingCode: value.trackingCode || `${value.productId}-${token}`,
    };
  }

  return {
    store: { schemaVersion: SCHEMA_VERSION, records: migratedRecords },
    migrated,
  };
}

export function createMemoryLinkStorage() {
  const records = new Map();
  const tokens = new Set();

  return {
    storageType: 'memory',
    async getRecord(userKey, productId) {
      const compositeKey = `${userKey}::${productId}`;
      const record = records.get(compositeKey);
      return isValidDemoRecord(record, userKey, productId) ? { ...record } : null;
    },
    async getRecordByUniqueId(uniqueId) {
      if (typeof uniqueId !== 'string' || !uniqueId) return null;
      for (const record of records.values()) {
        const token = record.uniqueId || record.trackingToken;
        if ((token === uniqueId || record.legacyTokens?.includes(uniqueId)) && isValidDemoRecord(record, record.affiliateId || record.userKey, record.productId)) {
          return { ...record };
        }
      }
      return null;
    },
    async getOrCreateRecord({ userKey, productId, membershipId, legacyUserKey, createToken, maxRetries = MAX_COLLISION_RETRIES }) {
      const compositeKey = `${userKey}::${productId}`;
      let existing = records.get(compositeKey);
      const legacyKey = `${legacyUserKey}::${productId}`;
      const legacy = records.get(legacyKey);
      if (!existing && membershipId && isValidDemoRecord(legacy, legacyUserKey, productId)) {
        existing = { ...legacy, membershipId, userKey, affiliateId: userKey, compositeKey };
        records.set(compositeKey, existing);
        records.delete(legacyKey);
      }
      if (isValidDemoRecord(existing, userKey, productId)) {
        return { record: { ...existing }, created: false, collisions: 0, storageType: 'memory' };
      }

      if (existing) {
        const staleToken = existing.uniqueId || existing.trackingToken;
        if (typeof staleToken === 'string') tokens.delete(staleToken);
        records.delete(compositeKey);
      }

      let collisions = 0;
      for (let attempt = 0; attempt < maxRetries; attempt += 1) {
        const trackingToken = createToken();
        if (!isValidDemoToken(trackingToken)) {
          throw new Error('Generated demo token did not meet format requirements.');
        }
        if (tokens.has(trackingToken)) {
          collisions += 1;
          continue;
        }
        const record = buildRecord({ userKey, productId, token: trackingToken, membershipId });
        tokens.add(trackingToken);
        records.set(compositeKey, record);
        return { record: { ...record }, created: true, collisions, storageType: 'memory' };
      }

      throw new Error('Unable to allocate a unique demo tracking token after retries.');
    },
    async clearAllForTests() {
      records.clear();
      tokens.clear();
    },
  };
}

function resolveBrowserLocalStorage(storageArea) {
  if (storageArea !== undefined) return storageArea;
  try {
    return typeof globalThis !== 'undefined' && globalThis.localStorage ? globalThis.localStorage : null;
  } catch {
    return null;
  }
}

export function createLocalStorageLinkStorage(
  storageArea,
  namespace = STORAGE_NAMESPACE,
) {
  const fallbackMemory = createMemoryLinkStorage();

  function getStorage() {
    const resolved = resolveBrowserLocalStorage(storageArea);
    if (!resolved || typeof resolved.getItem !== 'function' || typeof resolved.setItem !== 'function') {
      return null;
    }
    return resolved;
  }

  function readStore(storage) {
    const raw = storage.getItem(namespace);
    if (!raw) {
      return { schemaVersion: SCHEMA_VERSION, records: {} };
    }
    let parsed;
    try {
      parsed = JSON.parse(raw);
    } catch {
      return { schemaVersion: SCHEMA_VERSION, records: {} };
    }
    const { store, migrated } = migrateLegacyDemoStore(parsed);
    if (migrated) {
      try {
        writeStore(storage, store);
      } catch {
        /* Safe if storage is read-only; migrated map is still used in memory. */
      }
    }
    return store;
  }

  function writeStore(storage, store) {
    storage.setItem(namespace, JSON.stringify(store));
  }

  return {
    storageType: 'localStorage',
    namespace,
    async getRecord(userKey, productId) {
      const storage = getStorage();
      if (!storage) {
        return fallbackMemory.getRecord(userKey, productId);
      }
      try {
        const store = readStore(storage);
        const record = store.records[`${userKey}::${productId}`];
        return isValidDemoRecord(record, userKey, productId) ? { ...record } : null;
      } catch {
        return fallbackMemory.getRecord(userKey, productId);
      }
    },
    async getRecordByUniqueId(uniqueId) {
      if (typeof uniqueId !== 'string' || !uniqueId) return null;
      const storage = getStorage();
      if (!storage) {
        return fallbackMemory.getRecordByUniqueId(uniqueId);
      }
      try {
        const store = readStore(storage);
        for (const record of Object.values(store.records)) {
          const token = record.uniqueId || record.trackingToken;
          if (token === uniqueId || record.legacyTokens?.includes(uniqueId)) {
            return { ...record };
          }
        }
        return null;
      } catch {
        return fallbackMemory.getRecordByUniqueId(uniqueId);
      }
    },
    async getOrCreateRecord({ userKey, productId, membershipId, legacyUserKey, createToken, maxRetries = MAX_COLLISION_RETRIES }) {
      const storage = getStorage();
      if (!storage) {
        const fallbackResult = await fallbackMemory.getOrCreateRecord({
          userKey,
          productId,
          membershipId,
          legacyUserKey,
          createToken,
          maxRetries,
        });
        return { ...fallbackResult, storageDegraded: true };
      }

      try {
        const compositeKey = `${userKey}::${productId}`;
        const store = readStore(storage);
        let existing = store.records[compositeKey];
        const legacyKey = `${legacyUserKey}::${productId}`;
        const legacy = store.records[legacyKey];
        if (!existing && membershipId && isValidDemoRecord(legacy, legacyUserKey, productId)) {
          existing = { ...legacy, membershipId, userKey, affiliateId: userKey, compositeKey };
          store.records[compositeKey] = existing;
          delete store.records[legacyKey];
          writeStore(storage, store);
        }
        if (isValidDemoRecord(existing, userKey, productId)) {
          return { record: { ...existing }, created: false, collisions: 0, storageType: 'localStorage' };
        }

        const usedTokens = new Set();
        for (const record of Object.values(store.records)) {
          const existingToken = record.uniqueId || record.trackingToken;
          if (typeof existingToken === 'string') {
            usedTokens.add(existingToken);
          }
        }

        let collisions = 0;
        for (let attempt = 0; attempt < maxRetries; attempt += 1) {
          const trackingToken = createToken();
          if (!isValidDemoToken(trackingToken)) {
            throw new Error('Generated demo token did not meet format requirements.');
          }
          if (usedTokens.has(trackingToken)) {
            collisions += 1;
            continue;
          }

          const record = buildRecord({ userKey, productId, token: trackingToken, membershipId });
          store.records[compositeKey] = record;
          writeStore(storage, store);
          return { record: { ...record }, created: true, collisions, storageType: 'localStorage' };
        }

        throw new Error('Unable to allocate a unique demo tracking token after retries.');
      } catch (error) {
        if (
          error?.message?.includes('Unable to allocate a unique demo tracking token')
          || error?.message?.includes('Generated demo token did not meet format requirements')
        ) {
          throw error;
        }
        const fallbackResult = await fallbackMemory.getOrCreateRecord({
          userKey,
          productId,
          membershipId,
          legacyUserKey,
          createToken,
          maxRetries,
        });
        return { ...fallbackResult, storageDegraded: true };
      }
    },
    async clearAllForTests() {
      const storage = getStorage();
      if (storage && typeof storage.removeItem === 'function') {
        try {
          storage.removeItem(namespace);
        } catch {
          /* Ignore cleanup failures in restricted storage contexts. */
        }
      }
      await fallbackMemory.clearAllForTests();
    },
  };
}

async function defaultLockProvider(lockName, fn) {
  if (typeof navigator !== 'undefined' && navigator.locks?.request) {
    return navigator.locks.request(lockName, () => fn());
  }
  return fn();
}

function getConfiguredDemoStoreUrl() {
  return typeof import.meta !== 'undefined' && import.meta.env?.VITE_ZAYLO_STORE_URL
    ? import.meta.env.VITE_ZAYLO_STORE_URL
    : '';
}

export function createDemoAffiliateLinkProvider({
  storage = createLocalStorageLinkStorage(),
  tokenGenerator = () => generateDemoToken(DEFAULT_TOKEN_LENGTH),
  lockProvider = defaultLockProvider,
  storeUrl = getConfiguredDemoStoreUrl(),
} = {}) {
  return {
    async getOrCreateLink({ userId, membershipId, product, origin, basePath = '/r', storeUrl: callStoreUrl = storeUrl }) {
      if (!isProductEligible(product) || !isValidMembershipId(membershipId)) {
        return {
          status: 'unavailable',
          mode: 'unavailable',
          isDemo: true,
          url: null,
          shortUrl: null,
          uniqueId: null,
          isNew: false,
          trackingCode: null,
          trackingToken: null,
          reason: 'Product or Membership ID is unavailable for affiliate links.',
        };
      }

      const legacyUserKey = await hashUserIdentifier(userId);
      const userKey = await hashUserIdentifier(membershipId);
      const lockName = `zaylope-affiliate-link:${userKey}:${product.id}`;

      const result = await lockProvider(lockName, () =>
        storage.getOrCreateRecord({
          userKey,
          productId: product.id,
          membershipId,
          legacyUserKey,
          createToken: () => {
            const token = tokenGenerator();
            if (!/^[A-Za-z0-9]{12}$/.test(token)) throw new Error('Generated demo token did not meet format requirements.');
            return token;
          },
        }),
      );

      const uniqueId = result.record.uniqueId || result.record.trackingToken;
      const url = buildDemoDestinationUrl({
        productId: product.id,
        membershipId,
        uniqueId,
        trackingCode: result.record.trackingCode,
        origin,
        basePath,
        storeUrl: callStoreUrl,
      });

      if (!url) {
        return {
          status: 'unavailable',
          mode: 'demo',
          isDemo: true,
          url: null,
          shortUrl: null,
          uniqueId,
          isNew: false,
          trackingCode: result.record.trackingCode,
          trackingToken: uniqueId,
          userKey,
          productId: product.id,
          created: result.created,
          collisions: result.collisions,
          storageType: result.storageType,
          storageDegraded: Boolean(result.storageDegraded),
          reason: 'No approved demo destination URL is available in this environment.',
        };
      }

      return {
        status: 'ready',
        mode: 'demo',
        isDemo: true,
        url,
        shortUrl: url,
        uniqueId,
        isNew: Boolean(result.created),
        trackingCode: result.record.trackingCode,
        trackingToken: uniqueId,
        userKey,
        productId: product.id,
        created: result.created,
        collisions: result.collisions,
        storageType: result.storageType,
        storageDegraded: Boolean(result.storageDegraded),
        reason: null,
      };
    },
    async getExistingLink({ userId, membershipId, product, origin, basePath = '/r', storeUrl: callStoreUrl = storeUrl }) {
      if (!isValidMembershipId(membershipId) || !isProductEligible(product) || typeof userId !== 'string' || !userId.trim()) {
        return null;
      }
      const legacyUserKey = await hashUserIdentifier(userId);
      const userKey = await hashUserIdentifier(membershipId);
      const record = await storage.getRecord(userKey, product.id);
      if (!record) {
        // Adoption preserves the old token and performs no generation on hydration.
        const legacy = await storage.getRecord(legacyUserKey, product.id);
        if (!legacy) return null;
        return this.getOrCreateLink({ userId, membershipId, product, origin, basePath, storeUrl: callStoreUrl });
      }
      const uniqueId = record.uniqueId || record.trackingToken;
      const url = buildDemoDestinationUrl({
        productId: product.id,
        membershipId,
        uniqueId,
        trackingCode: record.trackingCode,
        origin,
        basePath,
        storeUrl: callStoreUrl,
      });
      return {
        status: url ? 'ready' : 'unavailable',
        mode: 'demo',
        isDemo: true,
        url,
        shortUrl: url,
        uniqueId,
        isNew: false,
        trackingCode: record.trackingCode,
        trackingToken: uniqueId,
        userKey,
        productId: product.id,
        created: false,
        collisions: 0,
        storageType: storage.storageType,
        reason: url ? null : 'No approved demo destination URL is available in this environment.',
      };
    },
    async getRecordByUniqueId(uniqueId) {
      if (typeof storage.getRecordByUniqueId !== 'function') return null;
      return storage.getRecordByUniqueId(uniqueId);
    },
  };
}

export async function lookupDemoRecordByUniqueId(uniqueId, storageArea) {
  const storage = createLocalStorageLinkStorage(storageArea);
  return storage.getRecordByUniqueId(uniqueId);
}

function extractTokenFromRef(ref) {
  if (typeof ref !== 'string' || !ref.trim()) return '';
  const trimmed = ref.trim();
  if (isValidDemoToken(trimmed)) return trimmed;
  const dashIdx = trimmed.lastIndexOf('-');
  if (dashIdx > 0) {
    const suffix = trimmed.slice(dashIdx + 1);
    if (isValidDemoToken(suffix)) return suffix;
  }
  return trimmed;
}

export async function resolvePublicProductDestination({
  membershipId,
  uniqueId = '',
  queryProductId = '',
  queryRef = '',
  catalog = products,
  storageArea,
  demo = false,
} = {}) {
  if (membershipId !== undefined && (!isValidMembershipId(membershipId) || !/^[A-Za-z0-9]{12}$/.test(uniqueId))) {
    return { status: 'invalid_membership', product: null, error: 'This referral URL has an invalid Membership ID or referral ID.' };
  }
  const rawToken = typeof uniqueId === 'string' && uniqueId.trim()
    ? uniqueId.trim()
    : extractTokenFromRef(queryRef);

  if (uniqueId && !isValidDemoToken(uniqueId.trim())) {
    return {
      status: 'invalid_token',
      product: null,
      canonicalProductId: null,
      trackingRef: '',
      source: null,
      error: 'This affiliate link token is invalid or malformed.',
    };
  }

  if (!uniqueId && queryRef && !isValidDemoToken(rawToken)) {
    return {
      status: 'invalid_token',
      product: null,
      canonicalProductId: null,
      trackingRef: '',
      source: null,
      error: 'This affiliate link reference is invalid or malformed.',
    };
  }

  if (queryProductId && !isValidProductId(queryProductId)) {
    return {
      status: 'invalid_product',
      product: null,
      canonicalProductId: null,
      trackingRef: rawToken,
      source: null,
      error: 'The requested product parameter is invalid.',
    };
  }

  // Real Django product IDs are already canonical. Only use the legacy map
  // when resolving older demo-catalog identifiers.
  const exactCatalogProduct = queryProductId
    ? catalog.find(item => item?.id != null && String(item.id) === String(queryProductId))
    : null;
  const canonicalQueryId = exactCatalogProduct?.id || (queryProductId ? resolveCanonicalProductId(queryProductId) : null);
  if (membershipId !== undefined && (!canonicalQueryId || queryProductId !== canonicalQueryId)) {
    return { status: 'invalid_product', product: null, error: 'A canonical product ID is required for this referral.' };
  }

  if (rawToken) {
    const record = await lookupDemoRecordByUniqueId(rawToken, storageArea);
    if (record) {
      if (membershipId !== undefined && record.membershipId !== membershipId) {
        return { status: 'membership_mismatch', product: null, error: 'The Membership ID does not match this stored referral.' };
      }
      const canonicalRecordId = resolveCanonicalProductId(record.productId);
      if (canonicalQueryId && canonicalQueryId !== canonicalRecordId) {
        return {
          status: 'product_mismatch',
          product: null,
          canonicalProductId: canonicalRecordId,
          trackingRef: rawToken,
          source: 'token_mapping',
          error: 'The product parameter does not match the product associated with this affiliate link token.',
        };
      }
      const product = getProductById(canonicalRecordId, catalog);
      if (!product) {
        return {
          status: 'not_found',
          product: null,
          canonicalProductId: canonicalRecordId,
          trackingRef: rawToken,
          source: 'token_mapping',
          error: 'The product referenced by this affiliate link is unavailable.',
        };
      }
      return {
        status: 'resolved',
        product,
        canonicalProductId: product.id,
        trackingRef: rawToken,
        source: 'token_mapping',
        error: null,
      };
    }
    if ((uniqueId || queryRef) && !(demo && canonicalQueryId)) {
      return {
        status: 'not_found',
        product: null,
        canonicalProductId: null,
        trackingRef: rawToken,
        source: null,
        error: 'This affiliate link is unknown, expired, or was created on another device. Please request a new link from the affiliate.',
      };
    }
  }

  if (membershipId !== undefined && !demo) return { status: 'not_found', product: null, error: 'No stored mapping exists for this referral.' };

  if (canonicalQueryId) {
    const product = getProductById(canonicalQueryId, catalog);
    if (!product) {
      return {
        status: 'not_found',
        product: null,
        canonicalProductId: null,
        trackingRef: rawToken || '',
        source: 'query_fallback',
        error: 'No matching product was found in the demonstration catalog.',
      };
    }
    return {
      status: 'resolved',
      product,
      canonicalProductId: product.id,
      trackingRef: rawToken || '',
      source: 'query_fallback',
      error: null,
    };
  }

  // Explicit demo links for API products are intentionally cross-device:
  // demo mode validates the token shape and resolves the real product from
  // the public catalog, without requiring the creator's localStorage.
  if (demo && rawToken && canonicalQueryId) {
    const product = getProductById(canonicalQueryId, catalog);
    if (product) return {
      status: 'resolved', product, canonicalProductId: product.id,
      trackingRef: rawToken, source: 'demo_api_catalog', error: null,
    };
  }

  return {
    status: 'not_found',
    product: null,
    canonicalProductId: null,
    trackingRef: rawToken || '',
    source: null,
    error: 'This demo affiliate link could not be matched to a product in this browser. Demo links are stored only in local browser storage on the creator’s device and do not resolve across devices until the Django backend and ZAYLO store are connected.',
  };
}
