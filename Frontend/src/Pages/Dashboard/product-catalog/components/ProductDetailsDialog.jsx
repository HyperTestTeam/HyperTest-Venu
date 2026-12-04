import { useEffect, useRef, useState } from 'react';
import { Check, Copy, Link as LinkIcon, Share2 } from 'lucide-react';
import AffiliateDialog from '../../components/AffiliateDialog';
import WhatsAppShareButton from '../../affiliate-links/WhatsAppShareButton';
import { demoLink } from '../../services/productCatalogService';
import ProductArtwork from './ProductArtwork';
import ProductFacts from './ProductFacts';
import './product-experience.css';

export function ProductDialog({ title, subtitle, children, footer, onClose, className = '' }) {
  const [closing, setClosing] = useState(false);
  const timer = useRef(null);
  const shell = useRef(null);
  useEffect(() => () => clearTimeout(timer.current), []);
  useEffect(() => {
    const trap = event => {
      if (event.key !== 'Tab') return;
      const dialog = shell.current?.closest('dialog');
      const items = [...(dialog?.querySelectorAll('button:not(:disabled),a[href],input:not(:disabled),[tabindex="0"]') || [])];
      const first = items[0], last = items.at(-1);
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
    };
    document.addEventListener('keydown', trap, true);
    return () => document.removeEventListener('keydown', trap, true);
  }, []);
  function close() {
    if (closing) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { onClose(); return; }
    setClosing(true);
    timer.current = setTimeout(onClose, 180);
  }
  return <AffiliateDialog title={title} hideTitle className={`zp-product-dialog ${closing ? 'zp-dialog-closing' : ''} ${className}`} onClose={close}>
    {titleId => <div className="zp-dialog-shell" ref={shell}><header className="zp-dialog-header"><h2 id={titleId}>{title}</h2><p>{subtitle}</p></header><div className="zp-dialog-content">{children}</div><footer className="zp-dialog-footer">{footer}</footer></div>}
  </AffiliateDialog>;
}

export function DemoProductLink({ product }) {
  const [copyState, setCopyState] = useState('idle');
  let link = '';
  try { link = demoLink(product); } catch { /* Display a recoverable link error below. */ }
  async function copy() {
    setCopyState('copying');
    try { await navigator.clipboard.writeText(link); setCopyState('copied'); }
    catch { setCopyState('error'); }
  }
  return <div className="zp-demo-link"><label><span><LinkIcon size={16} aria-hidden="true" /> Demo link preview</span><input readOnly value={link} aria-label="Demo product link preview" onFocus={event => event.target.select()} /></label><button type="button" disabled={!link || copyState === 'copying'} onClick={copy}>{copyState === 'copied' ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}{copyState === 'copying' ? 'Copying…' : copyState === 'copied' ? 'Copied' : 'Copy Link'}</button><small role="status">{!link ? 'Demo link unavailable. Close and reopen to retry.' : copyState === 'error' ? 'Copy unavailable. Select the link and copy it manually.' : copyState === 'copied' ? 'Demo link copied to clipboard.' : 'Preview only · no live affiliate tracking'}</small></div>;
}

export default function ProductDetailsDialog({ product, onClose, onShare }) {
  return <ProductDialog title="Product details" subtitle="Discover, share and earn." onClose={onClose} footer={<><WhatsAppShareButton product={product} /><button type="button" onClick={() => onShare(product)}><Share2 size={18} aria-hidden="true" /> More sharing options</button></>}>
    <div className="zp-details-grid"><ProductArtwork product={product} /><div className="zp-details-info"><small>{product.category}</small><h3>{product.name}</h3><ProductFacts product={product} /></div></div><DemoProductLink key={product.id} product={product} /><p className="zp-product-disclaimer">Demo product. Prices and potential earnings are illustrative.</p>
  </ProductDialog>;
}
