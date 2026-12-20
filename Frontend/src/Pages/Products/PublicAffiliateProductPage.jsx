import { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import API from '../../Services/api';
import Navbar from '../../Components/Navbar/Navbar';
import Footer from '../../Components/Footer/Footer';
import { products as demoCatalog } from '../Dashboard/mocks/productCatalogMockData';
import { loadCatalog } from '../Dashboard/services/productCatalogService';
import ProductImageGallery from '../Dashboard/product-catalog/components/ProductImageGallery';
import { getProductSpecifications, productPresentation, productMoney as money } from '../Dashboard/product-catalog/components/productPresentation';
import {
  resolveApprovedStoreUrl,
  resolvePublicProductDestination,
} from '../Dashboard/services/demoAffiliateLinkProvider';
import { validateStoreUrl } from '../Dashboard/services/productCatalogService';
import './PublicAffiliateProductPage.css';

export default function PublicAffiliateProductPage() {
  const { uniqueId = '', membershipId, productId: pathProductId = '' } = useParams();
  const [searchParams] = useSearchParams();
  const queryProductId = pathProductId || searchParams.get('product') || '';
  const queryRef = searchParams.get('ref') || '';
  const isProductionPath = Boolean(pathProductId);
  const isDemoLink = searchParams.get('demo') === '1';
  const hasDemoParam = searchParams.has('demo');
  const invalidMemberQuery = membershipId !== undefined && !isProductionPath && (
    isDemoLink
      ? (searchParams.getAll('product').length !== 1 || searchParams.getAll('demo').length !== 1 || Boolean(queryRef))
      : (hasDemoParam || searchParams.getAll('product').length > 1)
  );

  const resolutionKey = `${membershipId ?? ''}:${queryProductId}:${uniqueId}:${queryRef}`;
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
    const resolveDemoOrCatalog = () => loadCatalog({ signal: controller.signal })
      .catch(() => [])
      .then(apiCatalog => {
        const mergedMap = new Map();
        for (const item of [...(Array.isArray(apiCatalog) ? apiCatalog : []), ...demoCatalog]) {
          if (item?.id && !mergedMap.has(item.id)) mergedMap.set(item.id, item);
        }
        return resolvePublicProductDestination({
          uniqueId,
          membershipId,
          queryProductId,
          queryRef,
          demo: isDemoLink,
          catalog: [...mergedMap.values()],
        });
      });

    const resolveLink = async () => {
      if (membershipId && uniqueId && !isDemoLink) {
        try {
          const { data } = await API.get(
            `registrations/affiliate/resolve/${encodeURIComponent(membershipId)}/${encodeURIComponent(uniqueId)}/`,
            {
              params: queryProductId ? { product: queryProductId } : undefined,
              signal: controller.signal,
              skipAuth: true,
            },
          );
          if (data?.success && data.product_id) {
            return {
              status: 'resolved',
              product: { id: String(data.product_id), name: 'ZAYLO Product', price: 0 },
              canonicalProductId: String(data.product_id),
              trackingRef: data.unique_id || uniqueId,
              membershipId: data.membership_id || membershipId,
              source: 'backend_referral',
              error: null,
            };
          }
        } catch (err) {
          if (err?.response?.status && err.response.status < 500) {
            return {
              status: 'not_found',
              product: null,
              canonicalProductId: null,
              trackingRef: uniqueId,
              error: err.response?.data?.message || 'Invalid affiliate referral link.',
            };
          }
        }
      }
      return resolveDemoOrCatalog();
    };

    resolveLink()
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
  }, [uniqueId, membershipId, queryProductId, queryRef, invalidMemberQuery, resolutionKey, retryNonce]);

  const rawConfiguredStoreUrl = (import.meta.env.VITE_ZAYLO_STORE_URL || '').trim();
  const configuredDomains = (import.meta.env.VITE_ZAYLO_STORE_DOMAINS || '')
    .split(',')
    .map(host => host.trim().toLowerCase())
    .filter(Boolean);
  let fallbackDomainFromUrl = '';
  try {
    if (rawConfiguredStoreUrl) fallbackDomainFromUrl = new URL(rawConfiguredStoreUrl).hostname.toLowerCase();
  } catch {
    fallbackDomainFromUrl = '';
  }
  const configuredStoreOrigin = resolveApprovedStoreUrl(
    rawConfiguredStoreUrl,
    configuredDomains.length > 0 ? configuredDomains : (fallbackDomainFromUrl ? [fallbackDomainFromUrl] : []),
  );
  const approvedStoreOrigin = configuredStoreOrigin || 'https://ecommerce-final-pearl-nu.vercel.app';
  const product = resolution?.status === 'resolved' ? resolution.product : null;
  const trackingRef = resolution?.trackingRef || '';
  const resolvedMembershipId = resolution?.membershipId || membershipId || '';
  const info = productPresentation(product);
  let approvedProductUrl = '';
  if (product?.productUrl) {
    try {
      approvedProductUrl = validateStoreUrl(product.productUrl, import.meta.env.VITE_ZAYLO_STORE_DOMAINS || '');
    } catch {
      approvedProductUrl = '';
    }
  }

  const buildStoreRedirectUrl = () => {
    if ((!approvedStoreOrigin && !approvedProductUrl) || resolution?.status !== 'resolved' || !product?.id) return '';
    const baseDestination = approvedProductUrl || `${approvedStoreOrigin}/product/${encodeURIComponent(product.id)}`;
    try {
      const target = new URL(baseDestination);
      if (target.pathname.startsWith('/products/')) {
        target.pathname = target.pathname.replace(/^\/products\//, '/product/');
      }
      if (trackingRef) {
        target.searchParams.set('aff_token', trackingRef);
        target.searchParams.set('ref', trackingRef);
      }
      if (resolvedMembershipId) {
        target.searchParams.set('aff_member', resolvedMembershipId);
      }
      if (info.isDemo && !resolvedMembershipId) {
        target.searchParams.set('demo', '1');
      }
      return target.href;
    } catch {
      return '';
    }
  };

  const storeRedirectUrl = buildStoreRedirectUrl();

  useEffect(() => {
    if (!storeRedirectUrl) return;
    window.location.replace(storeRedirectUrl);
  }, [storeRedirectUrl]);

  return (
    <>
      <Navbar />
      <main className="zp-public-product-page">
        <div className="zp-public-product-shell">
          <div className="zp-public-demo-banner" role="status">
            <strong>{product && !info.isDemo ? 'ZAYLO Product Destination' : 'Demo ZAYLO Product Destination'}</strong>
            <span>
              {approvedStoreOrigin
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

                <div className="zp-public-actions">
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
