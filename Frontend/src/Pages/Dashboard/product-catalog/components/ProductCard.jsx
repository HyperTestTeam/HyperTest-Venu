import { useAffiliateLink } from '../../affiliate-links/useAffiliateLink';
import ProductShareActions from '../../affiliate-links/ProductShareActions';
import ProductArtwork from './ProductArtwork';
import { productPresentation, productMoney as money } from './productPresentation';
import { isActiveFlashDeal } from '../../services/productEligibility.js';
import './product-experience.css';

export default function ProductCard({
  product,
  onShare,
  onPreview,
  authContext = {},
  popular = false,
  compact = false,
  showPromotionalBadge = true,
}) {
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

  return (
    <article
      className={`af-product zp-product-card ${compact ? 'zp-trending-card' : ''}`.trim()}
      data-product-id={product?.id || ''}
    >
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

      <div className="zp-card-body">
        <div className="zp-brand-row">
          <span className="zp-brand-badge">
            <span className="zp-brand-z" aria-hidden="true">Z</span>
            <span>{product?.brand || 'ZAYLO'}</span>
          </span>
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

        <p className={`zp-product-description${product?.description ? '' : ' is-empty'}`}>
          {product?.description || 'Description unavailable'}
        </p>

        <hr className="zp-card-divider" />

        <div className="zp-price-earnings">
          <div className="zp-price-col">
            <span className="zp-price-label">{info.priceLabel}</span>
            <strong className="zp-price-value">
              {info.hasPrice ? money(product.price) : 'Unavailable'}
            </strong>
            {info.showDiscount && (
              <span className="zp-price-discount">
                <del>{money(product.original)}</del>
                <span>{info.discount}% off</span>
              </span>
            )}
          </div>

          {info.earnings ? (
            <div className="zp-potential zp-earnings-col">
              <span className="zp-earn-pill">{info.earningRateLabel}</span>
              <span className="zp-earn-label">Potential earnings</span>
              <strong className="zp-earn-amount">{info.earnings}</strong>
              <small>{info.earningsSubLabel}</small>
            </div>
          ) : (
            <div className="zp-potential zp-earnings-col is-unavailable">
              <span className="zp-earn-unavailable">Earnings rate not available</span>
            </div>
          )}
        </div>

        <hr className="zp-card-divider" />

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
