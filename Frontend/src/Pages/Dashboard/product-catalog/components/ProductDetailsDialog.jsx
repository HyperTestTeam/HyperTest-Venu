import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import {
  Check,
  ChevronRight,
  Copy,
  FileText,
  Info,
  Link2,
  List,
  Loader2,
  RefreshCw,
  Share2,
  ShieldAlert,
  Wallet,
  X,
} from 'lucide-react';
import { getProductGalleryImages } from '../../services/productCatalogService';
import { isActiveFlashDeal, isActiveTopDeal } from '../../services/productEligibility.js';
import AffiliateDialog from '../../components/AffiliateDialog';
import WhatsAppShareButton from '../../affiliate-links/WhatsAppShareButton';
import CopyLinkButton from '../../affiliate-links/CopyLinkButton';
import { useAffiliateLink } from '../../affiliate-links/useAffiliateLink';
import ProductImageGallery from './ProductImageGallery';
import ProductFacts from './ProductFacts';
import { parseProductSizes } from './productSpecificationDisplay';
import {
  getProductSpecifications,
  productMoney as money,
  productPresentation,
} from './productPresentation';
import './product-experience.css';

const LONG_DESCRIPTION_CHARS = 180;
const LONG_DESCRIPTION_LINES = 3;
const MANY_SPECS_THRESHOLD = 6;
const SPEC_PREVIEW_COUNT = 8;

function subscribeMobileViewport(onStoreChange) {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return () => {};
  const mql = window.matchMedia('(max-width: 767px)');
  if (typeof mql.addEventListener === 'function') {
    mql.addEventListener('change', onStoreChange);
    return () => mql.removeEventListener('change', onStoreChange);
  }
  mql.addListener(onStoreChange);
  return () => mql.removeListener(onStoreChange);
}

function getMobileViewportSnapshot() {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    ? window.matchMedia('(max-width: 767px)').matches
    : false;
}

function useIsMobileViewport() {
  return useSyncExternalStore(subscribeMobileViewport, getMobileViewportSnapshot, () => false);
}

export function ProductDialog({
  title,
  subtitle,
  children,
  footer,
  footerClassName = '',
  onClose,
  className = '',
  closeIcon,
  closeLabel = 'Close dialog',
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

  function close() {
    if (closing) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      onClose();
      return;
    }
    setClosing(true);
    timer.current = setTimeout(onClose, 140);
  }

  return (
    <AffiliateDialog
      title={title}
      hideTitle
      className={`zp-product-dialog ${closing ? 'zp-dialog-closing' : ''} ${className}`}
      onClose={close}
      closeIcon={closeIcon}
      closeLabel={closeLabel}
    >
      {titleId => (
        <div className="zp-dialog-shell">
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
  const isMobile = useIsMobileViewport();
  const [sharingPending, setSharingPending] = useState(false);
  const [descExpanded, setDescExpanded] = useState(false);
  const [specsExpanded, setSpecsExpanded] = useState(false);
  const [copiedId, setCopiedId] = useState(false);
  const [idCopyFailed, setIdCopyFailed] = useState(false);
  const sharingRef = useRef(false);
  const copyIdTimerRef = useRef(null);
  const descriptionId = useId();
  const specsId = useId();
  const shareEarnHeadingId = useId();
  const howItWorksHeadingId = useId();

  useEffect(() => () => {
    if (copyIdTimerRef.current) clearTimeout(copyIdTimerRef.current);
  }, []);

  const description = typeof product.description === 'string' ? product.description.trim() : '';
  const isLongDescription = description.length > LONG_DESCRIPTION_CHARS
    || description.split(/\r?\n/).length > LONG_DESCRIPTION_LINES;
  const info = productPresentation(product);
  const gallery = useMemo(() => getProductGalleryImages(product), [product]);
  const specs = useMemo(() => getProductSpecifications(product), [product]);
  const hasManySpecs = specs.length > SPEC_PREVIEW_COUNT;
  const visibleSpecs = hasManySpecs && !specsExpanded ? specs.slice(0, SPEC_PREVIEW_COUNT) : specs;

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
  const hasDisplayPrice = Number.isFinite(product.price) && product.price >= 0;
  const hasSavings = info.hasPrice && Number.isFinite(product.original) && product.original > product.price;
  const brandText = typeof product.brand === 'string' && product.brand.trim() ? product.brand.trim() : '';
  const categoryTrail = [product.category, product.subCategory]
    .map(value => (typeof value === 'string' ? value.trim() : ''))
    .filter(Boolean)
    .filter((value, index, list) => list.findIndex(item => item.toLowerCase() === value.toLowerCase()) === index)
    .join(' / ');

  const showEarnings = info.eligible && info.earnings !== null;
  const commission = product.commissionType === 'fixed' && Number.isFinite(product.commissionValue) && product.commissionValue >= 0
    ? { value: money(product.commissionValue), label: 'Fixed commission' }
    : info.hasRate
      ? { value: `${product.rate}%`, label: 'Commission rate' }
      : null;
  const canRetryLink = linkState.canRetry && !isPreparing && ensurePrepared;

  const useWideSpecifications = isMobile || !description || specs.length > MANY_SPECS_THRESHOLD
    || specs.some(spec => spec.value.length > 160 || (spec.key === 'size' && parseProductSizes(spec.value).length > 12));

  const statusNote = (!info.eligible || linkState.status === 'unavailable' || linkState.status === 'unauthenticated')
    ? (linkState.reason || info.eligibilityText)
    : linkState.canRetry && linkState.reason
      ? linkState.reason
      : isPreviewLink
        ? 'Preview links do not track purchases or generate actual commissions.'
        : '';

  const handleCopyProductId = async () => {
    if (!productIdText) return;
    try {
      if (!navigator?.clipboard?.writeText) throw new Error('Clipboard unavailable');
      await navigator.clipboard.writeText(productIdText);
      setIdCopyFailed(false);
      setCopiedId(true);
      if (copyIdTimerRef.current) clearTimeout(copyIdTimerRef.current);
      copyIdTimerRef.current = setTimeout(() => setCopiedId(false), 2000);
    } catch {
      setCopiedId(false);
      setIdCopyFailed(true);
    }
  };

  const handleShare = async () => {
    if (sharingRef.current || isPreparing || isUnavailable) return;
    if (!isReady && typeof ensurePrepared !== 'function') return;
    sharingRef.current = true;
    setSharingPending(true);
    try {
      const resolved = isReady ? linkState : await ensurePrepared();
      if (resolved?.status === 'ready' && resolved?.url) {
        await onShare?.(product, resolved);
      }
    } finally {
      setSharingPending(false);
      sharingRef.current = false;
    }
  };

  const sharingBlock = (
    <div className="zp-details-share-controls">
      <div className="zp-details-action-stack">
        <CopyLinkButton
          linkState={linkState}
          productId={product?.id || ''}
          productName={product?.name || 'product'}
          userId={authContext.userId || ''}
          onEnsurePrepared={ensurePrepared}
          showReason={false}
          iconSize={19}
          className="zp-modal-copy-wrap"
        />

        <div className="zp-details-secondary-actions">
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
            iconSize={19}
            className="zp-modal-wa-btn"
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
              ? <Loader2 size={19} aria-hidden="true" className="zp-spin" />
              : <Share2 size={19} aria-hidden="true" />}
            <span>{isPreparing ? 'Preparing...' : 'Share'}</span>
          </button>
        </div>
      </div>

      {!isMobile && statusNote && (
        <p
          className={`zp-tracking-disclosure ${!info.eligible || isUnavailable ? 'is-warning' : isPreviewLink ? 'is-preview' : ''}`}
          role="status"
        >
          {!info.eligible || isUnavailable
            ? <ShieldAlert size={16} aria-hidden="true" />
            : <Info size={16} aria-hidden="true" />}
          <span>{statusNote}</span>
        </p>
      )}

      {!isMobile && canRetryLink && (
        <button type="button" className="zp-retry-link-btn" onClick={ensurePrepared}>
          <RefreshCw size={14} aria-hidden="true" />
          <span>Retry</span>
        </button>
      )}
    </div>
  );

  const descriptionBlock = description ? (
    <section className="zp-description-section" aria-label="Description">
      <h4><FileText size={20} strokeWidth={1.9} aria-hidden="true" /> Description</h4>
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
  ) : null;

  const specificationsBlock = specs.length ? (
    <section className="zp-specs-section" aria-label="Specifications">
      <h4><List size={20} strokeWidth={1.9} aria-hidden="true" /> Specifications</h4>
      <div id={specsId} className="zp-specs-box">
        <ProductFacts specs={visibleSpecs} />
        {hasManySpecs && (
          <button
            type="button"
            className="zp-read-more-btn"
            aria-controls={specsId}
            aria-expanded={specsExpanded}
            onClick={() => setSpecsExpanded(prev => !prev)}
          >
            {specsExpanded ? 'Show fewer specifications' : `Show all specifications (${specs.length})`}
          </button>
        )}
      </div>
    </section>
  ) : null;

  return (
    <ProductDialog
      title="Product Details"
      className="zp-product-details-dialog"
      onClose={onClose}
      closeIcon={<X size={20} strokeWidth={2} aria-hidden="true" />}
      closeLabel="Close product details"
    >
      <div className="zp-details-modal-content">
        <div className="zp-details-primary-grid">
          <div className="zp-details-left-col">
            <ProductImageGallery
              product={product}
              images={gallery}
              isDemo={!product?.isApiProduct && info.isDemo}
              unavailable={!info.eligible}
            />

            <section className="zp-details-summary" aria-label="Product summary">
              <div className="zp-details-meta-row">
                <div className="zp-details-identity">
                  {brandText && <span className="zp-details-brand">{brandText}</span>}
                  {brandText && categoryTrail && <span className="zp-meta-sep" aria-hidden="true">/</span>}
                  {categoryTrail && <span className="zp-details-category">{categoryTrail}</span>}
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
                  <strong>{hasDisplayPrice ? money(product.price) : 'Price unavailable'}</strong>
                  {hasSavings && (
                    <del className="zp-mrp" aria-label={`Original price ${money(product.original)}`}>
                      {money(product.original)}
                    </del>
                  )}
                  {info.showDiscount && info.discount > 0 && (
                    <span className="zp-discount-pill">{info.discount}% OFF</span>
                  )}
                </div>

                {hasSavings && (
                  <p className="zp-customer-savings">
                    Customer saves {money(product.original - product.price)}
                  </p>
                )}
              </div>
            </section>
            {!isMobile && descriptionBlock}
          </div>

          <aside
            className={`zp-details-right-col ${!info.eligible ? 'is-ineligible' : ''}`.trim()}
            aria-labelledby={shareEarnHeadingId}
          >
            <div className="zp-share-earn-intro">
              <h3 id={shareEarnHeadingId} className="zp-affiliate-col-heading">Share &amp; Earn</h3>
              <p className="zp-affiliate-col-sub">Recommend products and earn commission.</p>
            </div>

            {showEarnings ? (
              <div className="zp-earnings-card">
                <div className="zp-earnings-top">
                  <Wallet size={20} strokeWidth={1.9} aria-hidden="true" className="zp-earnings-wallet-icon" />
                  <span className="zp-earnings-label">Your potential earnings</span>
                </div>
                <div className={`zp-earnings-metrics${info.earnings?.length > 13 || commission?.value.length > 12 ? ' is-stacked' : ''}`}>
                  <div className="zp-earnings-metric">
                    <strong className="zp-earnings-amount">{info.earnings}</strong>
                    <span className="zp-earnings-sub">Per eligible sale</span>
                  </div>
                  {commission && (
                    <div className="zp-earnings-metric zp-earnings-metric-rate">
                      <strong className="zp-earnings-rate">{commission.value}</strong>
                      <span className="zp-earnings-sub">{commission.label}</span>
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div className="zp-earnings-card is-unavailable">
                <div className="zp-earnings-top">
                  <Wallet size={20} strokeWidth={1.9} aria-hidden="true" />
                  <h4 className="zp-earnings-label">Commission unavailable</h4>
                </div>
                <p>Earnings information is currently unavailable for this product.</p>
              </div>
            )}

            {sharingBlock}

            {isMobile && statusNote && (
              <p
                className={`zp-tracking-disclosure ${!info.eligible || isUnavailable ? 'is-warning' : isPreviewLink ? 'is-preview' : ''}`}
                role="status"
              >
                {!info.eligible || isUnavailable
                  ? <ShieldAlert size={16} aria-hidden="true" />
                  : <Info size={16} aria-hidden="true" />}
                <span>{statusNote}</span>
              </p>
            )}

            <section className="zp-how-card" aria-labelledby={howItWorksHeadingId}>
              <h4 id={howItWorksHeadingId} className="zp-how-heading">How it works</h4>
              <ol className="zp-how-steps">
                <li className="zp-how-step">
                  <span className="zp-how-icon-wrap" aria-hidden="true">
                    <Link2 size={24} strokeWidth={2.2} className="zp-how-glyph" />
                  </span>
                  <span className="zp-how-connector" aria-hidden="true">
                    <ChevronRight size={13} strokeWidth={2.4} className="zp-how-arrow" />
                  </span>
                  <span className="zp-how-label">Copy link</span>
                  <span className="zp-how-sub">Get your link</span>
                </li>
                <li className="zp-how-step">
                  <span className="zp-how-icon-wrap" aria-hidden="true">
                    <Share2 size={24} strokeWidth={2.2} className="zp-how-glyph" />
                  </span>
                  <span className="zp-how-connector" aria-hidden="true">
                    <ChevronRight size={13} strokeWidth={2.4} className="zp-how-arrow" />
                  </span>
                  <span className="zp-how-label">Share</span>
                  <span className="zp-how-sub">Share your link</span>
                </li>
                <li className="zp-how-step">
                  <span className="zp-how-icon-wrap" aria-hidden="true">
                    <Wallet size={24} strokeWidth={2.2} className="zp-how-glyph" />
                  </span>
                  <span className="zp-how-label">Earn</span>
                  <span className="zp-how-sub">Get commission</span>
                </li>
              </ol>
              <p className="zp-how-note">
                {!info.eligible
                  ? 'Only eligible products can earn commission.'
                  : 'Earn commission on eligible purchases.'}
              </p>
            </section>
            {!useWideSpecifications && specificationsBlock}
          </aside>
        </div>

        {isMobile && descriptionBlock}

        {useWideSpecifications && specificationsBlock && (
          <div className="zp-details-wide-specifications">{specificationsBlock}</div>
        )}

        {productIdText && (
          <div className="zp-product-id-bar">
            <span className="zp-product-id-caption">Product ID:</span>
            <code className="zp-product-id-code">{productIdText}</code>
            <button
              type="button"
              className={`zp-product-id-copy ${copiedId ? 'is-copied' : ''}`.trim()}
              onClick={handleCopyProductId}
              aria-label={copiedId ? `Copied product ID ${productIdText}` : `Copy product ID ${productIdText}`}
              title={copiedId ? 'Copied!' : 'Copy Product ID'}
            >
              {copiedId ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}
              {copiedId && <span>Copied!</span>}
            </button>
            <span className="af-sr" role="status" aria-live="polite">
              {copiedId ? `Product ID ${productIdText} copied to clipboard.` : idCopyFailed ? 'Unable to copy Product ID. Select the displayed ID and copy manually.' : ''}
            </span>
          </div>
        )}
      </div>
    </ProductDialog>
  );
}
