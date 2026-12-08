import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link as LinkIcon, Share2 } from 'lucide-react';
import AffiliateDialog from '../../components/AffiliateDialog';
import WhatsAppShareButton from '../../affiliate-links/WhatsAppShareButton';
import CopyLinkButton from '../../affiliate-links/CopyLinkButton';
import { useAffiliateLink } from '../../affiliate-links/useAffiliateLink';
import ProductArtwork from './ProductArtwork';
import ProductFacts from './ProductFacts';
import { productPresentation } from './productPresentation';
import './product-experience.css';

export function ProductDialog({ title, subtitle, children, footer, onClose, className = '' }) {
  const [closing, setClosing] = useState(false);
  const [scrollFocusable, setScrollFocusable] = useState(false);
  const timer = useRef(null);
  const contentRef = useRef(null);

  useEffect(() => () => clearTimeout(timer.current), []);

  useLayoutEffect(() => {
    const node = contentRef.current;
    if (!node) return undefined;
    node.scrollTop = 0;

    const syncScrollable = () => {
      setScrollFocusable(node.scrollHeight > node.clientHeight + 1);
    };
    syncScrollable();
    if (typeof ResizeObserver === 'undefined') return undefined;
    const observer = new ResizeObserver(syncScrollable);
    observer.observe(node);
    return () => observer.disconnect();
  }, [title]);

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
        <div className="zp-dialog-shell">
          <header className="zp-dialog-header">
            <h2 id={titleId}>{title}</h2>
            <p>{subtitle}</p>
          </header>
          <div
            className="zp-dialog-content"
            ref={contentRef}
            tabIndex={scrollFocusable ? 0 : undefined}
            role={scrollFocusable ? 'region' : undefined}
            aria-label={scrollFocusable ? `${title} details` : undefined}
          >
            {children}
          </div>
          <footer className="zp-dialog-footer">{footer}</footer>
        </div>
      )}
    </AffiliateDialog>
  );
}

export function DemoProductLink({ product, linkState, userId = '', onEnsurePrepared }) {
  const resolvedUrl = linkState?.status === 'ready' && linkState?.url ? linkState.url : '';
  const trackingCode = linkState?.trackingCode || '';
  const isDemo = linkState?.isDemo !== false;
  const isPreparing = linkState?.status === 'preparing';

  return (
    <div className="zp-demo-link">
      <label>
        <span>
          <LinkIcon size={16} aria-hidden="true" />
          {isDemo ? 'Unique demo link preview' : 'Affiliate tracking link'}
          {trackingCode && <code className="zp-tracking-code-badge">{trackingCode}</code>}
        </span>
        <input
          readOnly
          value={isPreparing ? 'Preparing unique link...' : resolvedUrl}
          placeholder={linkState?.reason || 'Link unavailable'}
          aria-label={isDemo ? 'Demo product link preview' : 'Affiliate tracking link'}
          onFocus={event => event.target.select()}
          onClick={event => event.target.select()}
        />
      </label>
      <CopyLinkButton
        linkState={linkState}
        productId={product?.id || ''}
        productName={product?.name || 'product'}
        userId={userId}
        onEnsurePrepared={onEnsurePrepared}
        showManualFallback={false}
        className="zp-dialog-copy-btn"
      />
      <small role="status">
        {isPreparing
          ? 'Preparing your user-specific link…'
          : !resolvedUrl
            ? linkState?.reason || 'Affiliate link unavailable.'
            : isDemo
              ? 'Demo preview only · no live affiliate tracking or cross-device sync'
              : 'Ready to share'}
      </small>
    </div>
  );
}

export default function ProductDetailsDialog({ product, onClose, onShare, authContext = {} }) {
  const info = productPresentation(product);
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
  const isPreparing = linkState.status === 'preparing';

  return (
    <ProductDialog
      title="Product details"
      subtitle="Discover, share and earn."
      onClose={onClose}
      footer={(
        <>
          <WhatsAppShareButton
            product={product}
            affiliateUrl={isReady ? linkState.url : ''}
            isDemo={Boolean(linkState.isDemo)}
            linkStatus={linkState.status}
            preparing={isPreparing}
            disabled={!isReady && !isIdle}
            onEnsurePrepared={ensurePrepared}
            onFallbackShare={onShare}
            label="Share on WhatsApp"
          />
          <button
            type="button"
            disabled={(!isReady && !isIdle) || isPreparing}
            onClick={async () => {
              if (isReady) {
                onShare(product, linkState);
                return;
              }
              const resolved = await ensurePrepared();
              if (resolved?.status === 'ready' && resolved?.url) {
                onShare(product, resolved);
              }
            }}
          >
            <Share2 size={18} aria-hidden="true" /> More sharing options
          </button>
        </>
      )}
    >
      <div className="zp-details-grid">
        <ProductArtwork
          product={product}
          isDemo={linkState.status === 'ready' ? linkState.isDemo : info.isDemo}
          unavailable={!info.eligible}
        />
        <div className="zp-details-info">
          <small>ZAYLO · {product.category}</small>
          <h3>{product.name}</h3>
          <ProductFacts product={product} />
        </div>
      </div>

      <DemoProductLink
        key={`${authContext.userId || 'guest'}::${product.id}`}
        product={product}
        linkState={linkState}
        userId={authContext.userId || ''}
        onEnsurePrepared={ensurePrepared}
      />

      <p className="zp-product-disclaimer">
        {info.isDemo
          ? 'Demo product. Displayed prices, earning rates and demo link identifiers are illustrative and do not track live purchases.'
          : 'Affiliate commission rates apply to eligible completed purchases.'}
      </p>
    </ProductDialog>
  );
}
