import { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import Navbar from '../../Components/Navbar/Navbar';
import Footer from '../../Components/Footer/Footer';
import { money, products } from '../Dashboard/mocks/productCatalogMockData';
import {
  resolveApprovedStoreUrl,
  resolvePublicProductDestination,
} from '../Dashboard/services/demoAffiliateLinkProvider';
import './PublicAffiliateProductPage.css';

export default function PublicAffiliateProductPage() {
  const { uniqueId = '', membershipId } = useParams();
  const [searchParams] = useSearchParams();
  const queryProductId = searchParams.get('product') || '';
  const queryRef = searchParams.get('ref') || '';
  const invalidMemberQuery = membershipId !== undefined && (searchParams.getAll('product').length !== 1 || searchParams.getAll('demo').length !== 1 || searchParams.get('demo') !== '1' || Boolean(queryRef));

  const resolutionKey = `${membershipId ?? ''}:${uniqueId}:${queryProductId}:${queryRef}`;
  const [lookup, setLookup] = useState(null);
  const resolution = invalidMemberQuery
    ? { status: 'invalid_product', product: null, error: 'The referral URL parameters are invalid or ambiguous.' }
    : lookup?.key === resolutionKey ? lookup.value : null;

  useEffect(() => {
    let active = true;
    if (invalidMemberQuery) return undefined;
    resolvePublicProductDestination({
      uniqueId,
      membershipId,
      queryProductId,
      queryRef,
      catalog: products,
    })
      .then(result => {
        if (active) setLookup({ key: resolutionKey, value: result });
      })
      .catch(() => {
        if (active) {
          setLookup({ key: resolutionKey, value: {
            status: 'not_found',
            product: null,
            canonicalProductId: null,
            trackingRef: '',
            error: 'Unable to resolve this demo product link.',
          } });
        }
      });

    return () => {
      active = false;
    };
  }, [uniqueId, membershipId, queryProductId, queryRef, invalidMemberQuery, resolutionKey]);

  const approvedStoreOrigin = resolveApprovedStoreUrl(import.meta.env.VITE_ZAYLO_STORE_URL || '');
  const product = resolution?.status === 'resolved' ? resolution.product : null;
  const trackingRef = resolution?.trackingRef || '';

  useEffect(() => {
    if (!approvedStoreOrigin || resolution?.status !== 'resolved' || !product?.id) return;
    const refQuery = trackingRef ? `?ref=${encodeURIComponent(trackingRef)}&demo=1` : '?demo=1';
    window.location.replace(
      `${approvedStoreOrigin}/products/${encodeURIComponent(product.id)}${refQuery}`,
    );
  }, [approvedStoreOrigin, resolution?.status, product?.id, trackingRef]);

  const artworkSrc = product
    ? product.image || `/affiliate/products/${product.assetId || product.id}.svg`
    : '';

  return (
    <>
      <Navbar />
      <main className="zp-public-product-page">
        <div className="zp-public-product-shell">
          <div className="zp-public-demo-banner" role="status">
            <strong>Demo ZAYLO Product Destination</strong>
            <span>
              {approvedStoreOrigin
                ? 'Redirecting you to the ZAYLO product page...'
                : 'Preview only. Production attribution depends on the Django backend, and the live ZAYLO e-commerce store URL is not configured yet.'}
            </span>
          </div>

          {!resolution ? (
            <section className="zp-public-card" aria-busy="true">
              <p>Resolving demo product preview...</p>
            </section>
          ) : !product ? (
            <section className="zp-public-card zp-public-empty">
              <h1>
                {['invalid_token', 'invalid_membership'].includes(resolution.status)
                  ? 'Invalid affiliate link token'
                  : ['product_mismatch', 'membership_mismatch'].includes(resolution.status)
                    ? 'Affiliate link identity or product mismatch'
                    : 'Demo product preview unavailable'}
              </h1>
              <p>{resolution.error}</p>
              <Link className="zp-public-home-link" to="/">
                Back to ZayloPe Home
              </Link>
            </section>
          ) : (
            <article className="zp-public-card zp-public-product-grid">
              <div className="zp-public-artwork" style={{ backgroundColor: product.color || '#f4f7f5' }}>
                <img
                  src={artworkSrc}
                  alt={product.name}
                  width="320"
                  height="320"
                />
                <span className="zp-public-demo-tag">DEMO PRODUCT</span>
              </div>

              <div className="zp-public-details">
                <p className="zp-public-brand">ZAYLO · {product.category}</p>
                <h1>{product.name}</h1>

                <div className="zp-public-pricing">
                  <strong>{money(product.price)}</strong>
                  {Number.isFinite(product.original) && product.original > product.price && (
                    <>
                      <del>{money(product.original)}</del>
                      <span className="zp-public-discount">
                        {Math.round((1 - product.price / product.original) * 100)}% off · sample
                      </span>
                    </>
                  )}
                </div>

                <p className="zp-public-ref">
                  Canonical ID: <code>{product.id}</code>
                  {trackingRef && (
                    <>
                      {' · '}Demo token: <code>{trackingRef}</code>
                    </>
                  )}
                </p>

                <p className="zp-public-note">
                  Displayed prices and details are sample catalog data. Demo links stored in browser
                  localStorage do not sync across devices or perform verified purchase attribution;
                  production attribution depends on the Django backend.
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
