import { ClipboardPaste, ExternalLink, Link2, Share2, Sparkles } from 'lucide-react';
import WhatsAppShareButton from './WhatsAppShareButton';
import CopyLinkButton from './CopyLinkButton';
import { useAffiliateLink } from './useAffiliateLink';
import SectionHeader from '../components/AffiliateSectionHeader';
import { products as fallbackSampleProducts } from '../mocks/productCatalogMockData';
import { pushNotification } from '../notifications/notificationStore';
import './affiliate-links.css';

const tools = ['Product preview'];
const MAX_SAMPLE_PRODUCTS = 6;

function Section({ title, children }) {
  return (
    <section className="af-section">
      <SectionHeader title={title} />
      {children}
    </section>
  );
}

function LinkPreviewHistoryRow({ entry, authContext, onShare }) {
  const { linkState, ensurePrepared } = useAffiliateLink({
    product: entry.product,
    userId: authContext?.userId || '',
    isAuthenticated: Boolean(authContext?.isAuthenticated),
    authResolved: Boolean(authContext?.authResolved),
    demoMode: Boolean(authContext?.demoMode),
    autoPrepare: false,
  });
  const isReady = linkState.status === 'ready' && Boolean(linkState.url);
  const isIdle = linkState.status === 'idle';
  const isPreparing = linkState.status === 'preparing';

  return (
    <div className="af-list-row">
      <span>
        {entry.product.name}
        <small>
          {entry.created}
          {linkState.trackingCode ? ` · ${linkState.trackingCode}` : ''}
          {linkState.isDemo ? ' · Demo, no tracking' : ''}
        </small>
      </span>
      <div className="af-list-actions">
        <WhatsAppShareButton
          product={entry.product}
          affiliateUrl={isReady ? linkState.url : ''}
          isDemo={Boolean(linkState.isDemo)}
          linkStatus={linkState.status}
          preparing={isPreparing}
          disabled={!isReady && !isIdle}
          onEnsurePrepared={ensurePrepared}
          onFallbackShare={onShare}
        />
        {typeof onShare === 'function' && (
          <button
            type="button"
            disabled={(!isReady && !isIdle) || isPreparing}
            onClick={async () => {
              if (isReady) {
                onShare(entry.product, linkState);
                return;
              }
              const resolved = await ensurePrepared();
              if (resolved?.status === 'ready' && resolved?.url) {
                onShare(entry.product, resolved);
              }
            }}
            aria-label={`Share ${entry.product.name}`}
          >
            <Share2 size={16} aria-hidden="true" /> Share
          </button>
        )}
        <CopyLinkButton
          linkState={linkState}
          productId={entry.product.id}
          productName={entry.product.name}
          userId={authContext?.userId || ''}
          onEnsurePrepared={ensurePrepared}
          buttonLabel="Copy"
        />
      </div>
    </div>
  );
}

function LiveLinkPreviewCard({ product, hasSelectedHistory, authContext, onShare, onFullPreview }) {
  const { linkState, ensurePrepared } = useAffiliateLink({
    product: product || { id: '' },
    userId: authContext?.userId || '',
    isAuthenticated: Boolean(authContext?.isAuthenticated),
    authResolved: Boolean(authContext?.authResolved),
    demoMode: Boolean(authContext?.demoMode),
    autoPrepare: false,
  });
  const isReady = linkState.status === 'ready' && Boolean(linkState.url);
  const isIdle = linkState.status === 'idle';
  const isPreparing = linkState.status === 'preparing';

  return (
    <aside className="af-live-preview-card" aria-label="Live link preview">
      <div className="af-live-preview-header">
        <span>Live Link Preview</span>
        <small>{hasSelectedHistory ? 'Selected preview' : 'Sample preview'}</small>
      </div>
      {product ? (
        <div className="af-live-preview-body">
          <div className="af-live-preview-top">
            <img
              src={product.image || `/affiliate/products/${product.id}.svg`}
              alt={product.name}
              width="68"
              height="68"
            />
            <div className="af-live-preview-info">
              <small>{product.category}</small>
              <h3>{product.name}</h3>
              <div className="af-live-preview-price">
                <strong>₹{product.price}</strong>
                <span className="af-pill">+{product.rate}% comm.</span>
              </div>
            </div>
          </div>
          <div className="af-live-preview-actions">
            <WhatsAppShareButton
              product={product}
              affiliateUrl={isReady ? linkState.url : ''}
              isDemo={Boolean(linkState.isDemo)}
              linkStatus={linkState.status}
              preparing={isPreparing}
              disabled={!isReady && !isIdle}
              onEnsurePrepared={ensurePrepared}
              onFallbackShare={onShare}
              className="af-primary"
              label="Share on WhatsApp"
            />
            <CopyLinkButton
              linkState={linkState}
              productId={product.id}
              productName={product.name}
              userId={authContext?.userId || ''}
              onEnsurePrepared={ensurePrepared}
              buttonLabel="Copy link"
            />
            <button type="button" onClick={() => onFullPreview(product)}>
              <ExternalLink size={15} aria-hidden="true" /> Full preview
            </button>
          </div>
        </div>
      ) : (
        <div className="af-live-preview-empty">
          <Link2 size={22} aria-hidden="true" />
          <p>Paste an eligible Zaylo store URL to preview the shareable affiliate card here.</p>
        </div>
      )}
    </aside>
  );
}

export default function AffiliateLinksPage({
  page,
  catalog,
  url,
  setUrl,
  urlError,
  convert,
  setHistory,
  setPreview,
  onShare,
  history,
  authContext = {},
}) {
  const isConverter = page === 'converter';

  const sampleProducts = (catalog?.length ? catalog : fallbackSampleProducts).slice(0, MAX_SAMPLE_PRODUCTS);
  const livePreviewProduct = history[0]?.product || sampleProducts[0] || null;

  const pasteUrl = async () => {
    try {
      const text = await navigator.clipboard?.readText();
      if (text) setUrl(text.trim());
    } catch {
      // Clipboard read not permitted; user can paste manually
    }
  };

  return (
    <>
      <div className="af-page-heading">
        <h1>{isConverter ? 'One link. More possibilities.' : 'Keep your links simple.'}</h1>
        <p>Create a clearly labeled demo link. Live affiliate tracking and URL shortening require backend integration.</p>
      </div>

      <section className="af-panel">
        <div className="af-links-tool-tabs" role="tablist" aria-label="Link tools">
          {tools.map(tool => (
            <button
              type="button"
              role="tab"
              aria-selected={true}
              className="active"
              key={tool}
            >
              <span className="af-tab-title-group">
                <span className="af-tab-badge" aria-hidden="true">
                  <Sparkles size={18} />
                </span>
                <span className="af-tab-text">
                  <span className="af-tab-title">{tool}</span>
                  <span className="af-tab-caption">Instant card preview, WhatsApp share &amp; copy-ready links</span>
                </span>
              </span>
              <span className="af-tab-pill">Active</span>
            </button>
          ))}
        </div>

        <div className="af-link-workbench-grid">
            <div className="af-link-preview-pane">
              <form className="af-links-form" onSubmit={convert}>
                <label htmlFor="af-url">Eligible Zaylo product URL</label>
                <div className="af-input-row">
                  <div className="af-url-input-wrap">
                    <input
                      id="af-url"
                      type="url"
                      placeholder="https://your-approved-store/products/product"
                      required
                      value={url}
                      onChange={event => setUrl(event.target.value)}
                      aria-describedby={urlError ? 'af-url-error' : undefined}
                    />
                    <button
                      type="button"
                      className="af-paste-btn"
                      onClick={pasteUrl}
                      title="Paste URL from clipboard"
                      aria-label="Paste URL from clipboard"
                    >
                      <ClipboardPaste size={15} aria-hidden="true" />
                      <span>Paste</span>
                    </button>
                  </div>
                  <button type="submit" className="af-primary">Preview demo link</button>
                </div>
                {urlError && <p id="af-url-error" className="af-links-error" role="alert">{urlError}</p>}
              </form>
              <p className="af-links-hint">
                Supports approved Zaylo store URLs · Demo preview (does not create a tracked affiliate link or shorten the URL).
              </p>
              {sampleProducts.length > 0 && (
                <div className="af-links-samples">
                  <h3>Or try a sample product</h3>
                  <div className="af-sample-grid">
                    {sampleProducts.map(product => (
                      <button
                        type="button"
                        key={product.id}
                        className={`af-sample-card${livePreviewProduct?.id === product.id ? ' active' : ''}`}
                        onClick={() => {
                          setHistory(items => [
                            { product, created: new Date().toLocaleTimeString('en-IN') },
                            ...items,
                          ].slice(0, 10));
                          pushNotification({
                            title: `Link preview ready: ${product.name}`,
                            text: `Selected ${product.name} (+${product.rate}% comm.) in Link Converter.`,
                            category: 'Link Tools',
                            actionLabel: 'Open Link Converter',
                            actionRoute: 'converter',
                            dedupeKey: `preview:${product.id}`,
                          });
                        }}
                      >
                        <img
                          src={product.image || `/affiliate/products/${product.id}.svg`}
                          alt=""
                          width="40"
                          height="40"
                          loading="lazy"
                        />
                        <span className="af-sample-meta">
                          <strong>{product.name}</strong>
                          <small>+{product.rate}% comm.</small>
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <LiveLinkPreviewCard
              product={livePreviewProduct}
              hasSelectedHistory={history.length > 0}
              authContext={authContext}
              onShare={onShare}
              onFullPreview={setPreview}
            />
          </div>
      </section>

      <Section title="This visit’s link previews">
        <div className="af-panel">
          {history.length ? history.map((entry, index) => (
            <LinkPreviewHistoryRow
              key={`${entry.product.id}-${index}`}
              entry={entry}
              authContext={authContext}
              onShare={onShare}
            />
          )) : (
            <div className="af-links-empty">
              <Link2 size={20} aria-hidden="true" />
              <p>No previews yet — pick a sample product or paste a URL above.</p>
            </div>
          )}
        </div>
      </Section>
    </>
  );
}
