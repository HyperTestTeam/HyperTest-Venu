
import { isValidMembershipId } from './affiliateMembership.js';
import { readStoredAuthSession } from '../../../Services/authSession.js';
import API from '../../../Services/api.js';
import {
  isValidProductId,
  normalizeOptionalVariantId,
} from './demoAffiliateLinkProvider.js';
import { savedAffiliateLinksStore } from './savedAffiliateLinksStore.js';

export const AFFILIATE_LINKS_ENDPOINT = 'registrations/affiliate/links/';

const REFERRAL_ID_PATTERN = /^[A-Za-z0-9]{12}$/;

export const DEFAULT_REFERRAL_ORIGIN = 'https://zaylope.in';

function taggedError(code, message) {
  return Object.assign(new Error(message), { code });
}

export function getConfiguredReferralOrigin() {
  const configured = typeof import.meta !== 'undefined'
    ? import.meta.env?.VITE_AFFILIATE_REFERRAL_ORIGIN
    : '';
  return typeof configured === 'string' && configured.trim()
    ? configured.trim()
    : DEFAULT_REFERRAL_ORIGIN;
}

function normalizeReferralOrigin(value) {
  if (typeof value !== 'string' || !value.trim()) return null;

  try {
    const parsed = new URL(value.trim());

    if (
      parsed.protocol !== 'https:' ||
      parsed.username ||
      parsed.password ||
      parsed.pathname !== '/' ||
      parsed.search ||
      parsed.hash
    ) {
      return null;
    }

    return parsed.origin;
  } catch {
    return null;
  }
}

function generateUniqueReferralId() {
  const characters =
    'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';

  const randomValues = new Uint8Array(12);

  if (!globalThis.crypto?.getRandomValues) {
    throw new Error('Secure random ID generation is unavailable.');
  }

  globalThis.crypto.getRandomValues(randomValues);

  return Array.from(
    randomValues,
    (value) => characters[value % characters.length]
  ).join('');
}

export function validateAffiliateResponseUrl(
  candidate,
  referralOrigin = getConfiguredReferralOrigin(),
  uniqueId = '',
  membershipId,
  productId
) {
  if (typeof candidate !== 'string' || !candidate.trim()) return null;

  const approvedOrigin = normalizeReferralOrigin(referralOrigin);

  if (!approvedOrigin) return null;

  try {
    const parsed = new URL(candidate.trim());
    const parts = parsed.pathname.split('/').filter(Boolean);

    if (parsed.protocol !== 'https:' || parsed.origin !== approvedOrigin) {
      return null;
    }

    if (parsed.username || parsed.password || parsed.hash) {
      return null;
    }

    if (
      parts.length !== 3 ||
      parts[0] !== 'r' ||
      !isValidMembershipId(parts[1])
    ) {
      return null;
    }

    if (membershipId && parts[1] !== membershipId) {
      return null;
    }

    if (parts[2] !== uniqueId || !REFERRAL_ID_PATTERN.test(uniqueId)) {
      return null;
    }

    if (parsed.pathname !== `/r/${parts[1]}/${parts[2]}`) {
      return null;
    }

    if ([...parsed.searchParams.keys()].some((key) => key !== 'product')) {
      return null;
    }

    if (parsed.searchParams.getAll('product').length !== 1) {
      return null;
    }

    const queryProduct = parsed.searchParams.get('product');

    if (
      !isValidProductId(queryProduct) ||
      queryProduct !== productId
    ) {
      return null;
    }

    return parsed.href;
  } catch {
    return null;
  }
}

/**
 * Production Django affiliate link provider.
 *
 * POST /api/v1/registrations/affiliate/links/
 *
 * Request:
 * {
 *   productId,
 *   variantId,
 *   uniqueId,
 *   affiliateUrl
 * }
 *
 * Response:
 * {
 *   success: true,
 *   created: true,
 *   link: {
 *     id,
 *     membership_id,
 *     product_id,
 *     variant_id,
 *     unique_id,
 *     affiliate_url
 *   }
 * }
 */
export function createDjangoAffiliateLinkProvider({
  apiClient = API,
  referralOrigin = getConfiguredReferralOrigin(),
} = {}) {
  return async function requestDjangoAffiliateLink({
    product,
    membershipId,
    variantId = null,
  }) {
    const productId =
      typeof product === 'string' ? product : product?.id;

    if (!isValidProductId(productId)) {
      throw taggedError('affiliate_product_invalid', 'Invalid product ID.');
    }

    if (!isValidMembershipId(membershipId)) {
      throw taggedError('affiliate_membership_invalid', 'Invalid or missing membership ID.');
    }

    const approvedOrigin = normalizeReferralOrigin(referralOrigin);

    if (!approvedOrigin) {
      throw taggedError('affiliate_origin_invalid', 'Invalid affiliate referral website URL.');
    }

    const uniqueId = generateUniqueReferralId();

    const referralUrl = new URL(
      `/r/${membershipId}/${uniqueId}`,
      approvedOrigin
    );

    referralUrl.searchParams.set('product', String(productId));

    const affiliateUrl = referralUrl.href;

    const payload = {
      productId: String(productId),
      uniqueId,
      affiliateUrl,
    };

    const normalizedVariant = normalizeOptionalVariantId(
      variantId ?? product?.variantId
    );

    if (normalizedVariant) {
      payload.variantId = normalizedVariant;
    }

    const sessionAtStart = readStoredAuthSession();
    const response = await apiClient.post(
      AFFILIATE_LINKS_ENDPOINT,
      payload
    );

    const data = response?.data;

    if (!data || typeof data !== 'object' || !data.link) {
      throw taggedError('affiliate_response_invalid', 'Malformed affiliate link response from backend.');
    }

    const savedLink = data.link;

    if (String(savedLink.product_id) !== String(productId)) {
      throw taggedError('affiliate_response_invalid', 'Backend affiliate link response product mismatch.');
    }

    if ((normalizeOptionalVariantId(savedLink.variant_id) || '') !== (normalizedVariant || '')) {
      throw taggedError('affiliate_response_invalid', 'Backend affiliate link response variant mismatch.');
    }

    if (savedLink.membership_id !== membershipId) {
      throw taggedError('affiliate_response_invalid', 'Backend affiliate link membership mismatch.');
    }

    if (savedLink.unique_id !== uniqueId) {
      throw taggedError('affiliate_response_invalid', 'Backend affiliate link ID mismatch.');
    }

    const shortUrl = validateAffiliateResponseUrl(
      savedLink.affiliate_url,
      approvedOrigin,
      uniqueId,
      membershipId,
      productId
    );

    if (!shortUrl) {
      throw taggedError('affiliate_response_invalid', 'Backend returned an invalid affiliate referral URL.');
    }

    const currentSession = readStoredAuthSession();
    if (currentSession.token !== sessionAtStart.token || currentSession.email !== sessionAtStart.email) {
      throw taggedError('affiliate_session_changed', 'Active account changed while saving the affiliate link.');
    }
    if (sessionAtStart.token && sessionAtStart.email) {
      const hadCollection = savedAffiliateLinksStore.getState(sessionAtStart).hasLoaded;
      savedAffiliateLinksStore.upsertSavedLink(savedLink);
      // Reused records retain their authoritative date; reconcile only missing timestamps.
      if (hadCollection && !savedAffiliateLinksStore.getState(sessionAtStart).links.find(item => String(item.id) === String(savedLink.id))?.created_at) {
        void savedAffiliateLinksStore.loadLinks({ ...sessionAtStart, force: true }).then(links => {
          // An older in-flight GET may have joined the save; fetch its missing timestamp once.
          if (links?.some(item => String(item.id) === String(savedLink.id) && !item.created_at)) {
            return savedAffiliateLinksStore.loadLinks({ ...sessionAtStart, force: true });
          }
          return null;
        }).catch(() => {});
      }
    }

    return {
      linkId: savedLink.id,
      productId,
      membershipId,
      uniqueId,
      shortUrl,
      url: shortUrl,
      trackingCode: uniqueId,
      trackingToken: uniqueId,
      isNew: Boolean(data.created),
      link: savedLink,
    };
  };
}
