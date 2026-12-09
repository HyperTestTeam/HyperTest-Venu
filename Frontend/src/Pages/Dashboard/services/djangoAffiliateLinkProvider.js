import { isValidMembershipId } from './affiliateMembership.js';
import API from '../../../Services/api.js';
import { isValidProductId, normalizeOptionalVariantId } from './demoAffiliateLinkProvider.js';

export const AFFILIATE_LINKS_ENDPOINT = 'affiliate/links/';

const REFERRAL_ID_PATTERN = /^[A-Za-z0-9]{12}$/;

function getConfiguredReferralOrigin() {
  return typeof import.meta !== 'undefined' && import.meta.env?.VITE_AFFILIATE_REFERRAL_ORIGIN
    ? import.meta.env.VITE_AFFILIATE_REFERRAL_ORIGIN
    : '';
}

function normalizeReferralOrigin(value) {
  if (typeof value !== 'string' || !value.trim()) return null;
  try {
    const parsed = new URL(value.trim());
    if (parsed.protocol !== 'https:' || parsed.username || parsed.password) return null;
    if (parsed.pathname !== '/' || parsed.search || parsed.hash) return null;
    return parsed.origin;
  } catch {
    return null;
  }
}

export function validateAffiliateResponseUrl(candidate, referralOrigin = getConfiguredReferralOrigin(), uniqueId = '', membershipId, productId) {
  if (typeof candidate !== 'string' || !candidate.trim()) return null;
  const approvedOrigin = normalizeReferralOrigin(referralOrigin);
  if (!approvedOrigin) return null;
  try {
    const parsed = new URL(candidate.trim());
    const parts = parsed.pathname.split('/').filter(Boolean);
    const memberRoute = parts.length === 3 && parts[0] === 'r';
    const token = uniqueId || (memberRoute ? parts[2] : parsed.pathname.slice(1));
    if (parsed.protocol !== 'https:' || parsed.origin !== approvedOrigin) return null;
    if (parsed.username || parsed.password || parsed.hash || !REFERRAL_ID_PATTERN.test(token)) return null;
    if (memberRoute) {
      if (parsed.pathname !== `/r/${parts[1]}/${token}`) return null;
      if (!isValidMembershipId(parts[1]) || (membershipId && parts[1] !== membershipId) || parts[2] !== token) return null;
      if ([...parsed.searchParams.keys()].some(key => key !== 'product')) return null;
      if (parsed.searchParams.getAll('product').length > 1) return null;
      const queryProduct = parsed.searchParams.get('product');
      if (queryProduct && (!isValidProductId(queryProduct) || (productId && productId !== queryProduct))) return null;
      return parsed.href;
    }
    // Existing backend-issued short URLs remain valid; never invent attribution.
    if (parsed.search || parsed.pathname !== `/${token}`) return null;
    return `${parsed.origin}${parsed.pathname}`;
  } catch {
    return null;
  }
}

/**
 * Production Django API affiliate link provider.
 *
 * Proposed API contract:
 * POST /api/v1/affiliate/links/
 * Request:  { productId: string, variantId?: string }
 * Response: { productId: string, uniqueId?: string, uniqueToken?: string,
 *   shortUrl?: string, affiliateUrl?: string, isNew: boolean }
 *
 * Membership-aware responses additionally return membershipId and a URL under
 * /r/{membershipId}/{uniqueId}. The backend must resolve uniqueId to its stored
 * mapping and compare membershipId AND productId before attributing earnings.
 * URL identity alone is never proof of ownership. Legacy responses remain readable.
 * The Django backend derives the authenticated affiliate identity from the
 * request Authorization token/session, never from client-supplied user IDs.
 */
export function createDjangoAffiliateLinkProvider({
  apiClient = API,
  referralOrigin = getConfiguredReferralOrigin(),
} = {}) {
  return async function requestDjangoAffiliateLink({ product, membershipId, variantId = null }) {
    const productId = typeof product === 'string' ? product : product?.id;
    if (!isValidProductId(productId)) {
      throw new Error('Invalid product ID.');
    }

    const payload = { productId };
    const normalizedVariant = normalizeOptionalVariantId(variantId ?? product?.variantId);
    if (normalizedVariant) {
      payload.variantId = normalizedVariant;
    }

    const response = await apiClient.post(AFFILIATE_LINKS_ENDPOINT, payload);
    const data = response?.data;

    if (!data || typeof data !== 'object') {
      throw new Error('Malformed affiliate link response from backend.');
    }

    const returnedProductId = typeof data.productId === 'string' ? data.productId.trim() : '';
    if (returnedProductId !== productId) {
      throw new Error('Backend affiliate link response productId mismatch.');
    }

    const uniqueId = typeof (data.uniqueId || data.uniqueToken) === 'string'
      ? (data.uniqueId || data.uniqueToken).trim() : '';
    const returnedUrl = data.shortUrl || data.affiliateUrl;
    const shortUrl = validateAffiliateResponseUrl(returnedUrl, referralOrigin, uniqueId, membershipId, productId);

    if (data.membershipId != null && data.membershipId !== membershipId) throw new Error('Backend referral membership mismatch.');
    if (shortUrl?.includes('/r/') && (!membershipId || data.membershipId !== membershipId)) throw new Error('Backend must return the stored referral membership.');

    if (!REFERRAL_ID_PATTERN.test(uniqueId) || !shortUrl) {
      throw new Error('Backend affiliate link response missing a valid 12-character ID or configured referral URL.');
    }

    return {
      productId,
      uniqueId,
      shortUrl,
      url: shortUrl,
      trackingCode: uniqueId,
      trackingToken: uniqueId,
      isNew: Boolean(data.isNew),
    };
  };
}
