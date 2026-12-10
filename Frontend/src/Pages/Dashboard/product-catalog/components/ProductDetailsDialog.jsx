import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { Copy, FileText, Link2, Share2 } from 'lucide-react';
import { resolveProductImage } from '../../services/productCatalogService';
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
    observer.observe(node.firstElementChild);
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
            {subtitle && <p>{subtitle}</p>}
          </header>
          <div
            className="zp-dialog-content"
            ref={contentRef}
            tabIndex={scrollFocusable ? 0 : undefined}
            role={scrollFocusable ? 'region' : undefined}
            aria-label={scrollFocusable ? `${title} details` : undefined}
          >
            <div className="zp-dialog-body">{children}</div>
          </div>
          <footer className="zp-dialog-footer">{footer}</footer>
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
  const [selectedImage, setSelectedImage] = useState('');
  const [loadedImages, setLoadedImages] = useState([]);
  const description = typeof product.description === 'string' ? product.description.trim() : '';
  const info = productPresentation(product);
  const { linkState, ensurePrepared } = useAffiliateLink({
    product,
    userId: authContext.userId || '',
    isAuthenticated: Boolean(authContext.isAuthenticated),
    authResolved: Boolean(authContext.authResolved),
    demoMode: Boolean(authContext.demoMode),
    autoPrepare: true,
  });

  const isReady = linkState.status === 'ready' && Boolean(linkState.url);
  const isPreparing = linkState.status === 'preparing';
  const gallery = Array.isArray(product.gallery)
    ? [...new Set(product.gallery.map(image => product.isApiProduct ? resolveProductImage(image) : image)
      .filter(image => typeof image === 'string' && image.trim()))]
    : [];
  const imageSrc = selectedImage || product.image || gallery[0];
  const showThumbnails = gallery.filter(image => loadedImages.includes(image)).length > 1;

  return (
    <ProductDialog
      title="Product Details"
      onClose={onClose}
      footer={(
        <>
          <WhatsAppShareButton
            product={product}
            affiliateUrl={isReady ? linkState.url : ''}
            isDemo={Boolean(linkState.isDemo)}
            linkStatus={linkState.status}
            preparing={isPreparing}
            disabled={!isReady}
          />
          <button
            type="button"
            disabled={!isReady}
            onClick={() => onShare(product, linkState)}
          >
            <Share2 size={20} aria-hidden="true" /> Share Product
          </button>
        </>
      )}
    >
      <div className="zp-details-grid">
        <div className="zp-details-gallery">
          <ProductArtwork
            product={product}
            imageSrc={imageSrc}
            unavailable={!info.eligible}
          />
          {gallery.length > 1 && (
            <div className="zp-product-thumbnails" role="group" aria-label="Product images" hidden={!showThumbnails}>
              {gallery.map((image, index) => (
                <button
                  type="button"
                  key={image}
                  hidden={!loadedImages.includes(image)}
                  onClick={() => setSelectedImage(image)}
                  aria-label={`View product image ${index + 1}`}
                  aria-pressed={imageSrc === image}
                >
                  <img
                    src={image}
                    alt=""
                    onLoad={() => setLoadedImages(current => current.includes(image) ? current : [...current, image])}
                    onError={() => setLoadedImages(current => current.filter(loaded => loaded !== image))}
                  />
                </button>
              ))}
            </div>
          )}
        </div>
        <div className="zp-details-info">
          {product.category && <small>{product.category}</small>}
          <h3>{product.name}</h3>
          <ProductFacts product={product} />
        </div>
      </div>

      {description && (
        <section className="zp-description-section">
          <h3><FileText size={20} aria-hidden="true" /> Product Description</h3>
          <p className="zp-details-description">{description}</p>
        </section>
      )}

      <DemoProductLink
        key={`${authContext.userId || 'guest'}::${product.id}`}
        product={product}
        linkState={linkState}
        userId={authContext.userId || ''}
        onEnsurePrepared={ensurePrepared}
      />
    </ProductDialog>
  );
}
