import { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import Navbar from '../../Components/Navbar/Navbar';
import Footer from '../../Components/Footer/Footer';
import API from '../../Services/api';
import productAPI from '../../Services/productAPI';
import { environment } from '../Dashboard/DashboardCompat';
import { products as demoCatalog } from '../Dashboard/mocks/productCatalogMockData';
import { isValidMembershipId } from '../Dashboard/services/affiliateMembership';
import {
  loadCatalog,
  normalizeApiProduct,
  resolveCatalogProduct,
  validateStoreUrl,
} from '../Dashboard/services/productCatalogService';
import ProductImageGallery from '../Dashboard/product-catalog/components/ProductImageGallery';
import {
  getProductSpecifications,
  productPresentation,
  productMoney as money,
} from '../Dashboard/product-catalog/components/productPresentation';
import {
  isValidProductId,
  resolveApprovedStoreUrl,
  resolvePublicProductDestination,
} from '../Dashboard/services/demoAffiliateLinkProvider';
import './PublicAffiliateProductPage.css';

const REFERRAL_ID_PATTERN = /^[A-Za-z0-9]{12}$/;

function parseReferralParams({ membershipId, pathProductId = '', searchParams }) {
  const queryProductId = pathProductId || searchParams.get('product') || '';
  const queryRef = searchParams.get('ref') || '';
  const isProductionPath = Boolean(pathProductId);
  const hasDemoParam = searchParams.has('demo');
  const isDemoQuery = searchParams.get('demo') === '1';
  const malformedDemoParam = hasDemoParam && (searchParams.getAll('demo').length !== 1 || !isDemoQuery);
  const invalidMemberQuery = membershipId !== undefined
    && !isProductionPath
    && (searchParams.getAll('product').length !== 1 || malformedDemoParam || Boolean(queryRef));

  return {
    queryProductId,
    queryRef,
    isDemoQuery,
    invalidMemberQuery,
  };
}

function buildStoreProductRedirectUrl({
  product,
  trackingRef = '',
  membershipId = '',
  isDemo = false,
  storeUrl = environment.zayloStoreUrl,
  storeDomains = environment.zayloStoreDomains,
} = {}) {
  if (!product?.id) return '';

  const approvedStoreOrigin = resolveApprovedStoreUrl(storeUrl, storeDomains);
  let approvedProductUrl = '';

  if (product?.productUrl) {
    try {
      approvedProductUrl = validateStoreUrl(product.productUrl, storeDomains);
    } catch {
      approvedProductUrl = '';
    }
  }

  const baseDestination = approvedProductUrl
    || (approvedStoreOrigin ? `${approvedStoreOrigin}/product/${encodeURIComponent(product.id)}` : '');
  if (!baseDestination) return '';

  const destinationUrl = new URL(baseDestination);
  if (trackingRef) destinationUrl.searchParams.set('ref', trackingRef);
  if (membershipId) destinationUrl.searchParams.set('member', membershipId);
  if (isDemo) destinationUrl.searchParams.set('demo', '1');
  return destinationUrl.href;
}

async function resolveReferralDestination({
  uniqueId = '',
  membershipId,
  queryProductId = '',
  queryRef = '',
  isDemoQuery = false,
  demoCatalogItems = demoCatalog,
  signal,
  catalogLoader = loadCatalog,
  singleProductFetcher = (id, reqConfig) => productAPI.get(`products/${encodeURIComponent(id)}/`, reqConfig),
  referralVerifier = (memberId, tokenId, productId, reqConfig) => API.get(
    `registrations/affiliate/resolve/${encodeURIComponent(memberId)}/${encodeURIComponent(tokenId)}/`,
    { params: { product: productId }, ...reqConfig },
  ),
} = {}) {
  let apiCatalog = [];
  let catalogError = null;

  try {
    const loaded = await catalogLoader({ signal });
    if (Array.isArray(loaded)) {
      apiCatalog = loaded;
    }
  } catch (err) {
    if (err?.name === 'AbortError' || err?.code === 'ERR_CANCELED') throw err;
    catalogError = err;
  }

  let singleApiProduct = null;
  const foundInCatalog = queryProductId && resolveCatalogProduct(queryProductId, apiCatalog);
  if (queryProductId && !foundInCatalog && isValidProductId(queryProductId)) {
    try {
      const response = await singleProductFetcher(queryProductId, { signal, timeout: 45_000 });
      const normalized = normalizeApiProduct(response?.data ?? response);
      if (normalized) {
        singleApiProduct = normalized;
      }
    } catch (err) {
      if (err?.name === 'AbortError' || err?.code === 'ERR_CANCELED') throw err;
    }
  }

  const mergedMap = new Map();
  for (const item of [...apiCatalog, ...(singleApiProduct ? [singleApiProduct] : []), ...demoCatalogItems]) {
    if (item?.id && !mergedMap.has(item.id)) {
      mergedMap.set(item.id, item);
    }
  }
  const combinedCatalog = [...mergedMap.values()];

  if (membershipId !== undefined && !isDemoQuery) {
    if (!isValidMembershipId(membershipId) || !REFERRAL_ID_PATTERN.test(uniqueId)) {
      return {
        status: 'invalid_membership',
        product: null,
        canonicalProductId: null,
        trackingRef: '',
        error: 'This referral URL has an invalid Membership ID or referral ID.',
      };
    }

    if (!isValidProductId(queryProductId)) {
      return {
        status: 'invalid_product',
        product: null,
        canonicalProductId: null,
        trackingRef: uniqueId,
        error: 'A canonical product ID is required for this referral.',
      };
    }

    try {
      const data = (await referralVerifier(membershipId, uniqueId, queryProductId, {
        signal,
        timeout: 45_000,
        skipAuth: true,
      }))?.data;

      if (!data?.success) {
        return {
          status: 'not_found',
          product: null,
          canonicalProductId: null,
          trackingRef: uniqueId,
          error: data?.message || 'This affiliate referral link is invalid or inactive.',
        };
      }

      const resolvedProductId = String(data.product_id || queryProductId).trim();
      const matchedProduct = resolveCatalogProduct(resolvedProductId, combinedCatalog);

      if (!matchedProduct) {
        return {
          status: catalogError ? 'error' : 'not_found',
          product: null,
          canonicalProductId: resolvedProductId,
          trackingRef: uniqueId,
          error: catalogError
            ? 'The product could not be loaded right now.'
            : 'The product referenced by this affiliate link is unavailable.',
        };
      }

      return {
        status: 'resolved',
        product: matchedProduct,
        canonicalProductId: matchedProduct.id,
        trackingRef: uniqueId,
        membershipId: data.membership_id || membershipId,
        source: 'backend_referral',
        error: null,
      };
    } catch (err) {
      if (err?.name === 'AbortError' || err?.code === 'ERR_CANCELED') throw err;
      const statusCode = err?.response?.status;
      if (statusCode === 400 || statusCode === 404) {
        return {
          status: 'not_found',
          product: null,
          canonicalProductId: null,
          trackingRef: uniqueId,
          error: err?.response?.data?.message || 'This affiliate referral link is invalid or inactive.',
        };
      }
      return {
        status: 'error',
        product: null,
        canonicalProductId: null,
        trackingRef: uniqueId,
        error: 'The referral link could not be verified right now. Please try again.',
      };
    }
  }

  if (catalogError && combinedCatalog.length === 0) {
    throw catalogError;
  }

  return resolvePublicProductDestination({
    uniqueId,
    membershipId,
    queryProductId,
    queryRef,
    demo: isDemoQuery,
    catalog: combinedCatalog,
  });
}

export default function PublicAffiliateProductPage() {
  const { uniqueId = '', membershipId, productId: pathProductId = '' } = useParams();
  const [searchParams] = useSearchParams();
  const {
    queryProductId,
    queryRef,
    isDemoQuery,
    invalidMemberQuery,
  } = parseReferralParams({ membershipId, pathProductId, searchParams });

  const resolutionKey = `${membershipId ?? ''}:${queryProductId}:${uniqueId}:${queryRef}:${isDemoQuery ? '1' : '0'}`;
  const [lookup, setLookup] = useState(null);
  const [retryNonce, setRetryNonce] = useState(0);
  const resolution = invalidMemberQuery
    ? { status: 'invalid_product', product: null, error: 'The referral URL parameters are invalid or ambiguous.' }
    : lookup?.key === resolutionKey ? lookup.value : null;

  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    if (invalidMemberQuery) return undefined;

    const timeout = setTimeout(() => controller.abort(), 45_000);
    resolveReferralDestination({
      uniqueId,
      membershipId,
      queryProductId,
      queryRef,
      isDemoQuery,
      signal: controller.signal,
    })
      .then(result => {
        if (active) setLookup({ key: resolutionKey, value: result });
      })
      .catch(() => {
        if (active) {
          setLookup({
            key: resolutionKey,
            value: {
              status: 'error',
              product: null,
              canonicalProductId: null,
              trackingRef: '',
              error: 'The product could not be loaded right now.',
            },
          });
        }
      });

    return () => {
      active = false;
      clearTimeout(timeout);
      controller.abort();
    };
  }, [uniqueId, membershipId, queryProductId, queryRef, isDemoQuery, invalidMemberQuery, resolutionKey, retryNonce]);

  const product = resolution?.status === 'resolved' ? resolution.product : null;
  const trackingRef = resolution?.trackingRef || '';
  const info = productPresentation(product);
  const redirectUrl = product?.id
    ? buildStoreProductRedirectUrl({
        product,
        trackingRef,
        membershipId: resolution?.membershipId || membershipId || '',
        isDemo: isDemoQuery,
      })
    : '';

  useEffect(() => {
    if (!redirectUrl || resolution?.status !== 'resolved') return;
    window.location.replace(redirectUrl);
  }, [redirectUrl, resolution?.status]);

  return (
    <>
      <Navbar />
      <main className="zp-public-product-page">
        <div className="zp-public-product-shell">
          <div className="zp-public-demo-banner" role="status">
            <strong>{product && (!info.isDemo || !isDemoQuery) ? 'ZAYLO Product Destination' : 'Demo ZAYLO Product Destination'}</strong>
            <span>
              {redirectUrl
                ? 'Redirecting you to the ZAYLO product page...'
                : 'Preview only. Production attribution depends on the Django backend, and the live ZAYLO e-commerce store URL is not configured yet.'}
            </span>
          </div>

          {!resolution ? (
            <section className="zp-public-card" aria-busy="true">
              <p>Resolving product destination...</p>
            </section>
          ) : !product ? (
            <section className="zp-public-card zp-public-empty">
              <h1>
                {['invalid_token', 'invalid_membership'].includes(resolution.status)
                  ? 'Invalid affiliate link token'
                  : ['product_mismatch', 'membership_mismatch'].includes(resolution.status)
                    ? 'Affiliate link identity or product mismatch'
                    : 'Product destination unavailable'}
              </h1>
              <p>{resolution.error}</p>
              {resolution.status === 'error' ? (
                <button type="button" className="zp-public-home-link" onClick={() => { setLookup(null); setRetryNonce(value => value + 1); }}>
                  Try again
                </button>
              ) : (
                <Link className="zp-public-home-link" to="/">Back to ZayloPe Home</Link>
              )}
            </section>
          ) : (
            <article className="zp-public-card zp-public-product-grid" data-product-id={product.id}>
              <ProductImageGallery
                product={product}
                className="zp-public-gallery"
                isDemo={info.isDemo}
                unavailable={!info.eligible}
              />

              <div className="zp-public-details">
                <p className="zp-public-brand">
                  {[product.brand || 'ZAYLO', product.category, product.subCategory].filter(Boolean).join(' · ')}
                </p>
                <h1>{product.name}</h1>

                <div className="zp-public-pricing">
                  <strong>{info.hasPrice ? money(product.price) : 'Price unavailable'}</strong>
                  {info.showDiscount && (
                    <>
                      <del>{money(product.original)}</del>
                      <span className="zp-public-discount">
                        {info.discount}% off{info.isDemo ? ' · sample' : ''}
                      </span>
                    </>
                  )}
                </div>

                {product.description && (
                  <p className="zp-public-description">{product.description}</p>
                )}

                {(() => {
                  const specs = getProductSpecifications(product).slice(0, 4);
                  if (!specs.length) return null;
                  return (
                    <dl className="zp-public-specs">
                      {specs.map(spec => (
                        <div key={spec.key} className="zp-public-spec-row">
                          <dt>{spec.label}</dt>
                          <dd>{spec.value}</dd>
                        </div>
                      ))}
                    </dl>
                  );
                })()}

                <p className="zp-public-ref">
                  Canonical ID: <code>{product.id}</code>
                  {trackingRef && (
                    <>
                      {' · '}Referral token: <code>{trackingRef}</code>
                    </>
                  )}
                </p>

                <p className="zp-public-note">
                  {product.commissionType === 'fixed' && info.earnings
                    ? `Estimated affiliate earnings: ${info.earnings} (Fixed commission).`
                    : info.hasRate && info.earnings
                      ? `Estimated affiliate earnings: ${info.earnings} (${product.rate}%).`
                      : 'Earnings rate not available.'}
                </p>

                <div className="zp-public-actions" style={{ display: 'flex', flexWrap: 'wrap', gap: '12px' }}>
                  {redirectUrl && (
                    <a className="zp-public-home-link" href={redirectUrl}>
                      Continue to Product on ZAYLO
                    </a>
                  )}
                  <Link className="zp-public-home-link" to="/">
                    Explore ZayloPe
                  </Link>
                </div>
              </div>
            </article>
          )}
        </div>
      </main>
      <Footer />
    </>
  );
}
