import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  FileText,
  Info,
  Link2,
  Loader2,
  RefreshCw,
  Share2,
  ShieldAlert,
  Wallet,
} from 'lucide-react';
import { getProductGalleryImages } from '../../services/productCatalogService';
import { isActiveFlashDeal, isActiveTopDeal } from '../../services/productEligibility.js';
import AffiliateDialog from '../../components/AffiliateDialog';
import WhatsAppShareButton from '../../affiliate-links/WhatsAppShareButton';
import CopyLinkButton from '../../affiliate-links/CopyLinkButton';
import { useAffiliateLink } from '../../affiliate-links/useAffiliateLink';
import ProductImageGallery from './ProductImageGallery';
import ProductFacts from './ProductFacts';
import {
  getProductSpecifications,
  productMoney as money,
  productPresentation,
} from './productPresentation';
import './product-experience.css';

const LONG_DESCRIPTION_CHARS = 220;
const LONG_DESCRIPTION_LINES = 4;

export function ProductDialog({
  title,
  subtitle,
  children,
  footer,
  footerClassName = '',
  onClose,
  className = '',
}) {
  const [closing, setClosing] = useState(false);
  const [isScrollable, setIsScrollable] = useState(false);
  const timer = useRef(null);
  const contentRef = useRef(null);

  useEffect(() => () => clearTimeout(timer.current), []);

  useLayoutEffect(() => {
    const contentNode = contentRef.current;
    if (!contentNode) return undefined;
    contentNode.scrollTop = 0;

    const syncScrollable = () => {
      setIsScrollable(contentNode.scrollHeight > contentNode.clientHeight + 1);
    };

    syncScrollable();
    window.addEventListener('resize', syncScrollable);
    if (typeof ResizeObserver === 'undefined') {
      return () => window.removeEventListener('resize', syncScrollable);
    }
    const observer = new ResizeObserver(syncScrollable);
    observer.observe(contentNode);
    if (contentNode.firstElementChild) observer.observe(contentNode.firstElementChild);
    return () => {
      window.removeEventListener('resize', syncScrollable);
      observer.disconnect();
    };
  }, [title]);

  function handleResponsiveTabOrder(event) {
    if (event.key !== 'Tab' || !window.matchMedia('(max-width: 767px)').matches) return;
    const dialog = contentRef.current?.closest('dialog');
    if (!dialog) return;

    const getOrder = element => {
      if (element.matches('.af-close')) return 0;
      if (element === contentRef.current) return 1;
      if (element.closest('.zp-details-overview')) return 2;
      if (element.closest('.zp-details-affiliate')) return 3;
      if (element.closest('.zp-details-secondary')) return 4;
      if (element.closest('.zp-how-card')) return 5;
      if (element.closest('.zp-dialog-footer')) return 6;
      return 2;
    };

    const focusables = [...dialog.querySelectorAll(
      'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
    )]
      .filter(element => element.tabIndex >= 0 && element.getClientRects().length > 0)
      .map((element, index) => ({ element, index, order: getOrder(element) }))
      .sort((left, right) => left.order - right.order || left.index - right.index);
    const currentIndex = focusables.findIndex(({ element }) => element === document.activeElement);
    if (currentIndex < 0 || !focusables.length) return;

    const nextIndex = (currentIndex + (event.shiftKey ? -1 : 1) + focusables.length) % focusables.length;
    event.preventDefault();
    focusables[nextIndex].element.focus();
  }

  function close() {
    if (closing) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      onClose();
      return;
    }
    setClosing(true);
    timer.current = setTimeout(onClose, 180);
  }

  return (
    <AffiliateDialog
      title={title}
      hideTitle
      className={`zp-product-dialog ${closing ? 'zp-dialog-closing' : ''} ${className}`}
      onClose={close}
    >
      {titleId => (
        <div className="zp-dialog-shell" onKeyDown={handleResponsiveTabOrder}>
          <header className="zp-dialog-header">
            <h2 id={titleId}>{title}</h2>
            {subtitle && <p>{subtitle}</p>}
          </header>
          <div
            className="zp-dialog-content"
            ref={contentRef}
            tabIndex={isScrollable ? 0 : undefined}
            role={isScrollable ? 'region' : undefined}
            aria-label={isScrollable ? `${title} details` : undefined}
          >
            <div className="zp-dialog-body">{children}</div>
          </div>
          {footer ? (
            <footer className={`zp-dialog-footer ${footerClassName}`.trim()}>
              {footer}
            </footer>
          ) : null}
        </div>
      )}
    </AffiliateDialog>
  );
}

export function DemoProductLink({ product, linkState, userId = '', onEnsurePrepared }) {
  const resolvedUrl = linkState?.status === 'ready' && linkState?.url ? linkState.url : '';
  const isPreparing = linkState?.status === 'preparing';

  const headingId = useId();

  return (
    <section className="zp-demo-link" aria-labelledby={headingId} aria-busy={isPreparing}>
      <h3 id={headingId}><Link2 size={20} aria-hidden="true" /> Your affiliate link</h3>
      <input
        readOnly
        value={resolvedUrl}
        placeholder={isPreparing ? '' : 'Link unavailable'}
        aria-labelledby={headingId}
        onFocus={event => event.target.select()}
        onClick={event => event.target.select()}
      />
      {resolvedUrl ? (
        <CopyLinkButton
          linkState={linkState}
          productId={product?.id || ''}
          productName={product?.name || 'product'}
          userId={userId}
          showManualFallback={false}
          iconSize={20}
          className="zp-dialog-copy-btn"
        />
      ) : linkState?.canRetry && !isPreparing && onEnsurePrepared ? (
        <button type="button" className="zp-copy-btn" onClick={onEnsurePrepared}>Retry link</button>
      ) : (
        <button type="button" className="zp-copy-btn" disabled>
          <Copy size={20} aria-hidden="true" /> Copy Link
        </button>
      )}
      <small role="status">
        {isPreparing ? 'Preparing your affiliate link…'
          : resolvedUrl ? (linkState.isDemo ? 'Preview links do not track purchases.' : 'Qualifying purchases through this link are tracked.')
            : linkState?.reason}
      </small>
    </section>
  );
}

export default function ProductDetailsDialog(props) {
  return <ProductQuickView key={props.product.id} {...props} />;
}

function ProductQuickView({ product, onClose, onShare, authContext = {} }) {
  const [sharingPending, setSharingPending] = useState(false);
  const [descExpanded, setDescExpanded] = useState(false);
  const [copiedId, setCopiedId] = useState(false);
  const sharingRef = useRef(false);
  const copyIdTimerRef = useRef(null);
  const descriptionId = useId();
  const linkHeadingId = useId();
  const shareEarnHeadingId = useId();

  useEffect(() => () => {
    if (copyIdTimerRef.current) clearTimeout(copyIdTimerRef.current);
  }, []);

  const description = typeof product.description === 'string' ? product.description.trim() : '';
  const isLongDescription = description.length > LONG_DESCRIPTION_CHARS
    || description.split(/\r?\n/).length > LONG_DESCRIPTION_LINES;
  const info = productPresentation(product);
  const gallery = useMemo(() => getProductGalleryImages(product), [product]);
  const specs = useMemo(() => getProductSpecifications(product), [product]);

  const productIdText = (typeof product.sku === 'string' && product.sku.trim())
    || (typeof product.productId === 'string' && product.productId.trim())
    || (typeof product.id === 'string' && product.id.trim())
    || '';

  const { linkState, ensurePrepared } = useAffiliateLink({
    product,
    userId: authContext.userId || '',
    isAuthenticated: Boolean(authContext.isAuthenticated),
    authResolved: Boolean(authContext.authResolved),
    demoMode: Boolean(authContext.demoMode),
    autoPrepare: false,
  });

  const isReady = linkState.status === 'ready' && Boolean(linkState.url);
  const isIdle = linkState.status === 'idle';
  const isPreparing = linkState.status === 'preparing' || sharingPending;
  const isUnavailable = !isReady && !isIdle && !isPreparing && !linkState?.canRetry;
  const resolvedUrl = isReady ? linkState.url : '';
  const isPreviewLink = Boolean(linkState.isDemo || authContext.demoMode);

  const isFlash = isActiveFlashDeal(product);
  const isTopDeal = isActiveTopDeal(product);
  const hasStockInfo = product.isApiProduct && (typeof product.inStock === 'boolean' || Number.isFinite(product.stockQuantity));
  const inStock = !hasStockInfo || (product.inStock === true && product.stockQuantity !== 0);
  const categoryTrail = [product.category, product.subCategory]
    .filter(value => typeof value === 'string' && value.trim())
    .join(' · ');

  const showEarnings = info.eligible && info.earnings !== null;
  const commission = product.commissionType === 'fixed' && Number.isFinite(product.commissionValue) && product.commissionValue >= 0
    ? { value: money(product.commissionValue), label: 'Fixed commission' }
    : info.hasRate
      ? { value: `${product.rate}%`, label: 'Commission rate' }
      : null;
  const canRetryLink = linkState.canRetry && !isPreparing && ensurePrepared;

  const trackingDisclosure = !info.eligible || linkState.status === 'unavailable' || linkState.status === 'unauthenticated'
    ? (linkState.reason || info.eligibilityText)
    : isPreviewLink
      ? 'Preview links do not track purchases or generate actual commissions.'
      : isPreparing
        ? 'Preparing your personalized affiliate link…'
        : isReady
          ? 'Qualifying purchases through this link are tracked for affiliate commission.'
          : 'Use Copy Link to access your affiliate link.';

  const hasSecondaryContent = Boolean(description || specs.length > 0 || productIdText);

  const handleCopyProductId = async () => {
    if (!productIdText || !navigator?.clipboard?.writeText) return;
    try {
      await navigator.clipboard.writeText(productIdText);
      setCopiedId(true);
      if (copyIdTimerRef.current) clearTimeout(copyIdTimerRef.current);
      copyIdTimerRef.current = setTimeout(() => setCopiedId(false), 2000);
    } catch {
      /* Clipboard restricted */
    }
  };

  const handleShare = async () => {
    if (sharingRef.current || isPreparing || isUnavailable) return;
    if (isReady) {
      onShare?.(product, linkState);
      return;
    }
    if (typeof ensurePrepared !== 'function') return;
    sharingRef.current = true;
    setSharingPending(true);
    try {
      const resolved = await ensurePrepared();
      if (resolved?.status === 'ready' && resolved?.url) {
        onShare?.(product, resolved);
      }
    } finally {
      setSharingPending(false);
      sharingRef.current = false;
    }
  };

  const footerContent = (
    <div className="zp-footer-actions">
      <WhatsAppShareButton
        product={product}
        affiliateUrl={resolvedUrl}
        isDemo={Boolean(linkState.isDemo)}
        linkStatus={linkState.status}
        preparing={isPreparing}
        disabled={isUnavailable}
        onEnsurePrepared={ensurePrepared}
        onFallbackShare={onShare}
        label="WhatsApp"
        iconSize={20}
        className="zp-modal-wa-btn"
      />

      <CopyLinkButton
        linkState={linkState}
        productId={product?.id || ''}
        productName={product?.name || 'product'}
        userId={authContext.userId || ''}
        onEnsurePrepared={ensurePrepared}
        showManualFallback={false}
        showReason={false}
        iconSize={20}
        className="zp-modal-copy-btn"
      />

      <button
        type="button"
        className="zp-share-btn zp-modal-share-btn"
        disabled={isUnavailable || isPreparing}
        aria-busy={isPreparing}
        onClick={handleShare}
        aria-label={
          isPreparing
            ? `Preparing share link for ${product?.name || 'product'}`
            : isUnavailable
              ? `Share unavailable for ${product?.name || 'product'}`
              : `Share ${product?.name || 'product'}`
        }
        title={isUnavailable && linkState?.reason ? linkState.reason : undefined}
      >
        {isPreparing
          ? <Loader2 size={20} aria-hidden="true" className="zp-spin" />
          : <Share2 size={20} aria-hidden="true" />}
        <span>{isPreparing ? 'Preparing...' : 'Share'}</span>
      </button>
    </div>
  );

  return (
    <ProductDialog
      title="Product Details"
      className="zp-product-details-dialog"
      onClose={onClose}
      footer={footerContent}
      footerClassName="zp-affiliate-dialog-footer"
    >
      <div className="zp-details-layout">
        <div className="zp-details-primary">
          <div className="zp-details-overview">
            <ProductImageGallery
              product={product}
              images={gallery}
              isDemo={!product?.isApiProduct && info.isDemo}
              unavailable={!info.eligible}
            />

            <section className="zp-details-summary" aria-label="Product summary">
              <div className="zp-details-meta-row">
                <div className="zp-details-identity">
                  <span className="zp-brand-badge">
                    <span className="zp-brand-z" aria-hidden="true">Z</span>
                    <span>{product?.brand || 'ZAYLO'}</span>
                  </span>
                  {categoryTrail && (
                    <>
                      <span className="zp-meta-sep" aria-hidden="true">·</span>
                      <span className="zp-details-category">{categoryTrail}</span>
                    </>
                  )}
                </div>

                <div className="zp-details-status-group">
                  {hasStockInfo && (
                    <span
                      className={`zp-stock-pill ${inStock ? 'is-in-stock' : 'is-out-stock'}`}
                      title={inStock && Number.isFinite(product.stockQuantity) && product.stockQuantity > 0
                        ? `${product.stockQuantity} available`
                        : undefined}
                    >
                      {inStock ? 'In stock' : 'Out of stock'}
                    </span>
                  )}
                  {isFlash && <span className="zp-product-badge zp-product-badge-flash">Flash Deal</span>}
                  {!isFlash && isTopDeal && <span className="zp-product-badge">Top Deal</span>}
                  {!info.eligible && (
                    <span className="zp-stock-pill is-affiliate-off">Affiliate disabled</span>
                  )}
                </div>
              </div>

              <h3 className="zp-details-title">{product?.name || 'Untitled ZAYLO product'}</h3>

              <div className="zp-details-pricing">
                <div className="zp-product-prices">
                  <strong>{info.hasPrice ? money(product.price) : 'Price unavailable'}</strong>
                  {Number.isFinite(product.original) && product.original > 0 && (
                    <del className="zp-mrp" aria-label={`MRP ${money(product.original)}`}>
                      {money(product.original)}
                    </del>
                  )}
                  {info.showDiscount && info.discount > 0 && (
                    <span className="zp-discount-pill">{info.discount}% OFF</span>
                  )}
                </div>

                {info.hasPrice && Number.isFinite(product.original) && product.original > product.price && (
                  <p className="zp-customer-savings">
                    You save {money(product.original - product.price)}
                  </p>
                )}
              </div>
            </section>
          </div>

          {hasSecondaryContent && (
            <div className="zp-details-secondary">
              {description && (
                <section className="zp-description-section" aria-label="Product Description">
                  <h4><FileText size={16} aria-hidden="true" /> Product Description</h4>
                  <p id={descriptionId} className={`zp-details-description ${isLongDescription && !descExpanded ? 'is-clamped' : ''}`.trim()}>
                    {description}
                  </p>
                  {isLongDescription && (
                    <button
                      type="button"
                      className="zp-read-more-btn"
                      aria-controls={descriptionId}
                      aria-expanded={descExpanded}
                      onClick={() => setDescExpanded(prev => !prev)}
                    >
                      {descExpanded ? 'Read less' : 'Read more'}
                    </button>
                  )}
                </section>
              )}

              {specs.length > 0 && (
                <section className="zp-specs-section" aria-label="Specifications">
                  <h4><Info size={16} aria-hidden="true" /> Specifications</h4>
                  <ProductFacts specs={specs} />
                </section>
              )}

              {productIdText && (
                <div className="zp-product-id-meta">
                  <span className="zp-product-id-label">
                    Product ID: <code>{productIdText}</code>
                  </span>
                  <button
                    type="button"
                    className={`zp-product-id-copy ${copiedId ? 'is-copied' : ''}`.trim()}
                    onClick={handleCopyProductId}
                    aria-label={copiedId ? `Copied product ID ${productIdText}` : `Copy product ID ${productIdText}`}
                    title={copiedId ? 'Product ID copied' : 'Copy Product ID'}
                  >
                    {copiedId ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="zp-details-right">
          <aside
            className={`zp-details-affiliate ${!info.eligible ? 'is-ineligible' : ''}`.trim()}
            aria-labelledby={shareEarnHeadingId}
          >
            <h3 id={shareEarnHeadingId} className="zp-affiliate-col-heading">Share &amp; Earn</h3>

            {showEarnings ? (
              <div className="zp-earnings-card">
                <div className="zp-earnings-label">
                  <Wallet size={20} aria-hidden="true" />
                  <span>Potential earnings</span>
                </div>
                <div className="zp-earnings-metrics">
                  <div className="zp-earnings-metric">
                    <strong className="zp-earnings-amount">{info.earnings}</strong>
                    <span className="zp-earnings-sub">Per eligible sale</span>
                  </div>
                  {commission && (
                    <div className="zp-earnings-metric">
                      <strong className="zp-earnings-rate">{commission.value}</strong>
                      <span className="zp-earnings-sub">{commission.label}</span>
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div className="zp-earnings-card is-unavailable">
                <h4 className="zp-earnings-label">
                  <Wallet size={20} aria-hidden="true" />
                  Commission unavailable
                </h4>
                <p>Earnings information is currently unavailable for this product.</p>
              </div>
            )}

            <section className="zp-affiliate-link-card" aria-busy={isPreparing}>
              <h4 id={linkHeadingId} className="zp-affiliate-link-heading">
                <Link2 size={18} aria-hidden="true" />
                <span>Your affiliate link</span>
              </h4>
              <input
                type="text"
                readOnly
                className="zp-footer-link-input"
                value={resolvedUrl}
                placeholder={isPreparing ? 'Preparing your affiliate link…' : isIdle ? 'Use Copy Link to access your link' : 'Link unavailable'}
                title={resolvedUrl || undefined}
                aria-labelledby={linkHeadingId}
                onFocus={event => event.target.select()}
                onClick={event => event.target.select()}
              />
              <p
                className={`zp-tracking-disclosure ${!info.eligible || isUnavailable ? 'is-warning' : isPreviewLink ? 'is-preview' : 'is-verified'}`}
                role="status"
              >
                {!info.eligible || isUnavailable
                  ? <ShieldAlert size={16} aria-hidden="true" />
                  : isPreviewLink
                    ? <Info size={16} aria-hidden="true" />
                    : <CheckCircle2 size={16} aria-hidden="true" />}
                <span>{trackingDisclosure}</span>
              </p>
              {canRetryLink && (
                <button type="button" className="zp-retry-link-btn" onClick={ensurePrepared}>
                  <RefreshCw size={14} aria-hidden="true" />
                  <span>Retry</span>
                </button>
              )}
            </section>
          </aside>

          <section className="zp-how-card" aria-label="How affiliate earning works">
            <h4 className="zp-how-heading">How it works</h4>
            <ol className="zp-how-list">
              <li>
                <span className="zp-how-icon" aria-hidden="true">
                  <Link2 size={18} />
                </span>
                <div>
                  <strong>1. Copy your link</strong>
                  <p>Get your personalized affiliate link.</p>
                </div>
              </li>
              <li>
                <span className="zp-how-icon" aria-hidden="true">
                  <Share2 size={18} />
                </span>
                <div>
                  <strong>2. Share the product</strong>
                  <p>Promote it through WhatsApp or social media.</p>
                </div>
              </li>
              <li>
                <span className="zp-how-icon" aria-hidden="true">
                  <Wallet size={18} />
                </span>
                <div>
                  <strong>{!info.eligible ? '3. Sharing unavailable' : '3. Earn commission'}</strong>
                  <p>
                    {!info.eligible
                      ? 'Only eligible products can earn commission.'
                      : isPreviewLink
                        ? 'Earn on eligible purchases when tracking is enabled.'
                        : 'Credited on eligible purchases through your link.'}
                  </p>
                </div>
              </li>
            </ol>
          </section>
        </div>
      </div>
    </ProductDialog>
  );
}
