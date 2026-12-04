import { useState } from 'react';
import { Copy, Link2, Share2 } from 'lucide-react';
import WhatsAppShareButton from './WhatsAppShareButton';
import CopyLinkButton from './CopyLinkButton';
import { useAffiliateLink } from './useAffiliateLink';
import SectionHeader from '../components/AffiliateSectionHeader';
import './affiliate-links.css';

const tools = ['Product preview', 'URL converter', 'Text replacer', 'Amazon tag', 'URL replacer'];

function Section({ title, children }) {
  return (
    <section className="af-section">
      <SectionHeader title={title} />
      {children}
    </section>
  );
}

function validHttpUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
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
  const [activeTool, setActiveTool] = useState('Product preview');
  const [input, setInput] = useState('');
  const [output, setOutput] = useState('');
  const [searchText, setSearchText] = useState('');
  const [replaceText, setReplaceText] = useState('');
  const [amazonTag, setAmazonTag] = useState('');
  const [oldUrl, setOldUrl] = useState('');
  const [newUrl, setNewUrl] = useState('');
  const [message, setMessage] = useState('');

  const clearTool = () => {
    setInput('');
    setOutput('');
    setSearchText('');
    setReplaceText('');
    setAmazonTag('');
    setOldUrl('');
    setNewUrl('');
    setMessage('');
  };

  const runTool = event => {
    event.preventDefault();
    setMessage('');

    if (activeTool === 'URL converter') {
      const links = input.split(/\s+/).map(link => link.trim()).filter(Boolean);
      if (!links.length) {
        setMessage('Enter at least one URL to validate.');
        return;
      }

      const valid = links.filter(validHttpUrl);
      setOutput(valid.join('\n'));
      setMessage(`${valid.length} valid URL(s) kept. ${links.length - valid.length} invalid URL(s) skipped.`);
      return;
    }

    if (activeTool === 'Text replacer') {
      if (!searchText) {
        setMessage('Enter the text you want to replace.');
        return;
      }
      if (!input) {
        setMessage('Enter text to update.');
        return;
      }
      setOutput(input.split(searchText).join(replaceText));
      setMessage('Text replacement completed.');
      return;
    }

    if (activeTool === 'Amazon tag') {
      if (!amazonTag.trim()) {
        setMessage('Enter your Amazon affiliate tag.');
        return;
      }
      const links = input.split(/\s+/).map(link => link.trim()).filter(Boolean);
      if (!links.length) {
        setMessage('Enter Amazon URLs to update.');
        return;
      }

      let updated = 0;
      const tagged = links.map(link => {
        try {
          const parsed = new URL(link);
          if (parsed.hostname.includes('amazon.') || parsed.hostname.includes('amzn.')) {
            parsed.searchParams.set('tag', amazonTag.trim());
            updated += 1;
            return parsed.toString();
          }
        } catch {
          return link;
        }
        return link;
      });
      setOutput(tagged.join('\n'));
      setMessage(`Amazon tag applied to ${updated} supported URL(s).`);
      return;
    }

    if (!oldUrl.trim()) {
      setMessage('Enter the URL or text you want to replace.');
      return;
    }
    if (!input) {
      setMessage('Enter content to update.');
      return;
    }
    setOutput(input.split(oldUrl).join(newUrl));
    setMessage('URL replacement completed.');
  };

  const copyOutput = async () => {
    if (!output.trim()) {
      setMessage('There is no converted content to copy.');
      return;
    }
    try {
      await navigator.clipboard.writeText(output);
      setMessage('Copied to clipboard.');
    } catch {
      setMessage('Copy unavailable. Select and copy the output manually.');
    }
  };

  const shareOutput = async () => {
    if (!output.trim()) {
      setMessage('Convert content before sharing.');
      return;
    }
    if (navigator.share) {
      try {
        await navigator.share({ title: 'Converted links', text: output });
        setMessage('Share window opened.');
      } catch (error) {
        if (error.name !== 'AbortError') setMessage('Unable to share the content.');
      }
    } else {
      await copyOutput();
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
              aria-selected={activeTool === tool}
              className={activeTool === tool ? 'active' : ''}
              key={tool}
              onClick={() => {
                setActiveTool(tool);
                setMessage('');
              }}
            >
              {tool}
            </button>
          ))}
        </div>

        {activeTool === 'Product preview' ? (
          <div className="af-link-preview-pane">
            <div className="af-links-tool-heading">
              <span className="af-links-tool-icon" aria-hidden="true">
                <Link2 size={20} />
              </span>
              <div>
                <h2>{isConverter ? 'Product link preview' : 'Demo short-link preview'}</h2>
                <p className="af-links-tool-subtitle">
                  Paste an approved store URL to inspect how the preview card renders.
                </p>
              </div>
            </div>
            <form className="af-links-form" onSubmit={convert}>
              <label htmlFor="af-url">Eligible Zaylo product URL</label>
              <div className="af-input-row">
                <input
                  id="af-url"
                  type="url"
                  placeholder="https://your-approved-store/products/product"
                  required
                  value={url}
                  onChange={event => setUrl(event.target.value)}
                  aria-describedby={urlError ? 'af-url-error' : undefined}
                />
                <button type="submit" className="af-primary">Preview demo link</button>
              </div>
              {urlError && <p id="af-url-error" className="af-links-error" role="alert">{urlError}</p>}
            </form>
            <p className="af-links-hint">
              Only exact domains in <code>VITE_ZAYLO_STORE_DOMAINS</code> are accepted. This preview does not create a tracked affiliate link or shorten the URL.
            </p>
            {catalog?.length > 0 && (
              <div className="af-links-samples">
                <h3>Or try an original sample product</h3>
                <div className="af-chips">
                  {catalog.map(product => (
                    <button
                      type="button"
                      key={product.id}
                      onClick={() => {
                        setHistory(items => [
                          { product, created: new Date().toLocaleTimeString('en-IN') },
                          ...items,
                        ].slice(0, 10));
                        setPreview(product);
                      }}
                    >
                      {product.name} →
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="af-link-workbench">
            <div className="af-links-tool-heading">
              <span className="af-links-tool-icon" aria-hidden="true">
                <Link2 size={20} />
              </span>
              <h2>{activeTool}</h2>
            </div>
            <p className="af-links-tool-description">
              {activeTool === 'URL converter'
                ? 'Validate and keep only HTTP or HTTPS URLs. This does not shorten or add tracking.'
                : activeTool === 'Text replacer'
                  ? 'Replace matching text in the content you enter.'
                  : activeTool === 'Amazon tag'
                    ? 'Add or replace the tag parameter on supported Amazon product URLs.'
                    : 'Replace an exact URL or text fragment throughout the content.'}
            </p>
            <form onSubmit={runTool}>
              <label htmlFor="af-link-input">Input</label>
              <textarea
                id="af-link-input"
                value={input}
                onChange={event => setInput(event.target.value)}
                placeholder={activeTool === 'Text replacer' ? 'Enter text to update' : 'Paste one or more URLs'}
                rows={5}
              />
              {activeTool === 'Text replacer' && (
                <div className="af-links-extra-fields">
                  <label>
                    Find text
                    <input value={searchText} onChange={event => setSearchText(event.target.value)} />
                  </label>
                  <label>
                    Replace with
                    <input value={replaceText} onChange={event => setReplaceText(event.target.value)} />
                  </label>
                </div>
              )}
              {activeTool === 'Amazon tag' && (
                <label className="af-links-extra-fields">
                  Amazon affiliate tag
                  <input value={amazonTag} onChange={event => setAmazonTag(event.target.value)} />
                </label>
              )}
              {activeTool === 'URL replacer' && (
                <div className="af-links-extra-fields">
                  <label>
                    Find URL or text
                    <input value={oldUrl} onChange={event => setOldUrl(event.target.value)} />
                  </label>
                  <label>
                    Replace with
                    <input value={newUrl} onChange={event => setNewUrl(event.target.value)} />
                  </label>
                </div>
              )}
              <div className="af-links-actions">
                <button type="button" onClick={clearTool}>Clear</button>
                <button type="submit" className="af-primary">Convert</button>
              </div>
            </form>
            <label htmlFor="af-link-output">Output</label>
            <textarea
              id="af-link-output"
              value={output}
              onChange={event => setOutput(event.target.value)}
              placeholder="Your converted content will appear here"
              rows={5}
            />
            <div className="af-links-actions">
              <button type="button" onClick={copyOutput}><Copy size={16} /> Copy</button>
              <button type="button" onClick={shareOutput}>Share</button>
            </div>
            {message && <p className="af-links-message" role="status">{message}</p>}
          </div>
        )}
      </section>

      {activeTool === 'Product preview' && (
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
              <p className="af-links-empty">
                {catalog?.length
                  ? 'No previews yet. Select a sample product or paste an eligible URL above.'
                  : 'No previews yet. Paste an eligible product URL above to generate a preview.'}
              </p>
            )}
          </div>
        </Section>
      )}
    </>
  );
}
