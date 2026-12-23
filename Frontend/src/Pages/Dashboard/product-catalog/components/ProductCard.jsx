import { memo, useState } from 'react';
import { Info, Wallet } from 'lucide-react';
import { useAffiliateLink } from '../../affiliate-links/useAffiliateLink';
import ProductShareActions from '../../affiliate-links/ProductShareActions';
import ProductArtwork from './ProductArtwork';
import zayloLogo from '../../../../assets/brand/zaylo-shopping-cart.webp';
import { productPresentation, productMoney as money } from './productPresentation';
import { isActiveFlashDeal } from '../../services/productEligibility.js';
import './product-experience.css';

function ProductCard({
  product,
  onShare,
  onPreview,
  authContext = {},
  popular = false,
  compact = false,
  showPromotionalBadge = true,
}) {
  const [infoOpen, setInfoOpen] = useState(false);
  const info = productPresentation(product);

  const { linkState, ensurePrepared } = useAffiliateLink({
    product,
    userId: authContext.userId || '',
    isAuthenticated: Boolean(authContext.isAuthenticated),
    authResolved: Boolean(authContext.authResolved),
    demoMode: Boolean(authContext.demoMode),
    autoPrepare: false,
  });

  const isDemoProduct = !product?.isApiProduct && info.isDemo;
  const isUnavailable = !info.eligible;
  const isFlash = isActiveFlashDeal(product);
  const primaryBadge = isFlash ? { label: 'Flash Deal', className: 'zp-product-badge-flash' }
    : product?.isTodayTopDeal ? { label: 'Top Deal' }
      : product?.isBestSeller ? { label: 'Best Seller' }
        : product?.isTrending ? { label: 'Trending' }
          : (product?.isMostShared || product?.shares > 0) ? { label: 'Most Shared' } : null;

  const rawBrand = typeof product?.brand === 'string' ? product.brand.trim() : '';
  const isZayloBrand = !rawBrand || /^zaylo$/i.test(rawBrand);

  const categoryParts = [product?.category, product?.subCategory]
    .map(part => (typeof part === 'string' ? part.trim() : ''))
    .filter(Boolean);
  const categoryLabel = categoryParts
    .filter((part, index, list) => list.findIndex(item => item.toLowerCase() === part.toLowerCase()) === index)
    .join(' · ');

  return (
    <article
      className={`af-product zp-product-card ${compact ? 'zp-trending-card' : ''}${isUnavailable ? ' is-unavailable' : ''}`.trim()}
      data-product-id={product?.id || ''}
    >
      <div className="zp-art-shell">
        <button
          type="button"
          className="zp-art-button"
          onClick={() => onPreview?.(product)}
          aria-label={`Preview ${product?.name || 'product'}`}
        >
          <ProductArtwork
            product={product}
            isDemo={isDemoProduct}
            unavailable={isUnavailable}
          />
          {showPromotionalBadge && primaryBadge && (
            <div className="zp-card-badges" aria-label="Product highlights">
              <span className={`zp-product-badge ${primaryBadge.className || ''}`.trim()}>{primaryBadge.label}</span>
            </div>
          )}
        </button>
      </div>

      <div className="zp-card-body">
        <div className="zp-brand-row">
          <div className="zp-meta-left">
            <span className="zp-brand-badge">
              {isZayloBrand ? (
                <span className="zp-brand-logo-frame">
                  <img
                    className="zp-brand-logo-image"
                    src={zayloLogo}
                    width="1672"
                    height="941"
                    alt="ZAYLO"
                    decoding="async"
                    draggable={false}
                  />
                </span>
              ) : (
                <span className="zp-brand-name">{rawBrand}</span>
              )}
            </span>
            {categoryLabel && (
              <span className="zp-card-category" title={categoryLabel}>
                {categoryLabel}
              </span>
            )}
          </div>
          {showPromotionalBadge && popular && Number.isFinite(product?.shares) && (
            <span className="zp-popular-chip">{product.shares} {info.isDemo ? 'sample shares' : 'shares'}</span>
          )}
        </div>

        <h3 className="zp-product-title">
          <button
            type="button"
            title={product?.name || undefined}
            onClick={() => onPreview?.(product)}
          >
            {product?.name || 'Untitled product'}
          </button>
        </h3>

        <div className="zp-price-row">
          <span className="zp-price-label">{info.priceLabel}</span>
          <div className="zp-price-main">
            <strong className="zp-price-value">
              {info.hasPrice ? money(product.price) : 'Unavailable'}
            </strong>
            {info.showDiscount && (
              <span className="zp-price-discount">
                <del>{money(product.original)}</del>
                <span className="zp-discount-badge">{info.discount}% off</span>
              </span>
            )}
          </div>
        </div>

        {info.earnings ? (
          <div className="zp-potential zp-earnings-box">
            <div className="zp-earn-head">
              <span className="zp-earn-title">
                <Wallet size={15} strokeWidth={2} aria-hidden="true" />
                <span className="zp-earn-label">Potential earnings</span>
              </span>
              <span className="zp-earn-info-wrap">
                <button
                  type="button"
                  className="zp-earn-info-btn"
                  aria-label="Earnings eligibility information"
                  aria-expanded={infoOpen}
                  title={info.eligibilityText}
                  onClick={() => setInfoOpen(open => !open)}
                  onBlur={() => setInfoOpen(false)}
                >
                  <Info size={14} strokeWidth={2} aria-hidden="true" />
                </button>
                {infoOpen && (
                  <span className="zp-earn-tooltip" role="tooltip">
                    {info.eligibilityText}
                  </span>
                )}
              </span>
            </div>
            <div className="zp-earn-values">
              <strong className="zp-earn-amount">{info.earnings}</strong>
              <span className="zp-earn-pill">{info.earningRateLabel}</span>
            </div>
          </div>
        ) : (
          <div className="zp-potential zp-earnings-box is-unavailable">
            <span className="zp-earn-unavailable">Earnings rate not available</span>
          </div>
        )}

        <ProductShareActions
          product={product}
          linkState={linkState}
          userId={authContext.userId || ''}
          onShare={onShare}
          onEnsurePrepared={ensurePrepared}
        />
      </div>
    </article>
  );
}

export default memo(ProductCard);
