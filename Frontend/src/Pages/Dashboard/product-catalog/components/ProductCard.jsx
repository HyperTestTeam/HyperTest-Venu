import { Share2, Copy } from 'lucide-react';
import { money, campaigns, campaignStatus } from '../../mocks/productCatalogMockData';
import WhatsAppShareButton from '../../affiliate-links/WhatsAppShareButton';
import ProductArtwork from './ProductArtwork';
import ProductFacts from './ProductFacts';
import './product-experience.css';

export default function ProductCard({ product, onShare, onPreview, copy, popular = false, compact = false }) {
  const campaign = campaigns.find(item => item.category === product.category);
  const status = campaign && campaignStatus(campaign);

  if (compact) return <article className="af-product zp-trending-card">
    <button type="button" className="zp-art-button" onClick={() => onPreview(product)} aria-label={`Preview ${product.name}`}><ProductArtwork product={product} /></button>
    <div className="zp-card-body"><small>{product.category}</small><h3><button type="button" onClick={() => onPreview(product)}>{product.name}</button></h3><ProductFacts product={product} /><div className="zp-card-actions"><WhatsAppShareButton product={product} label="WhatsApp" /><button type="button" onClick={() => onShare(product)} aria-label={`More sharing options for ${product.name}`}><Share2 size={18} aria-hidden="true" /><span>Share</span></button></div></div>
  </article>;

  return (
    <article className="af-product">
      <button className="af-product-image" onClick={() => onPreview(product)} aria-label={`Preview ${product.name}`}>
        <img src={`/affiliate/products/${product.id}.svg`} alt={product.name} loading="lazy" width="800" height="800" />
        <span>DEMO PRODUCT</span>
      </button>
      <div className="af-product-body">
        <small>ZAYLO · {product.category}</small>
        <h3><button onClick={() => onPreview(product)}>{product.name}</button></h3>
        {popular && <small>{product.shares} sample shares</small>}
        <div className="af-product-price">
          {campaign && (
            <small className="af-campaign-status">
              Demo {status} · {status === 'Upcoming' ? 'Starts' : 'Ends'} {status === 'Upcoming' ? campaign.start : campaign.end}
            </small>
          )}
          <div className="af-product-price-details">
            <strong>{money(product.price)}</strong>
            <del>{money(product.original)}</del>
            <small>{Math.round((1 - product.price / product.original) * 100)}% off · sample</small>
          </div>
          <span className="af-pill">Sample {product.rate}% commission</span>
        </div>
        <div className="af-share-row">
          <WhatsAppShareButton product={product} className="af-primary" label="WhatsApp" />
          <button onClick={() => onShare(product)} aria-label={`Share ${product.name}`}>
            <Share2 size={18} aria-hidden="true" />
            <span>Share on</span>
          </button>
        </div>
        <button className="af-copy" onClick={() => copy(product)}>
          <Copy size={16} aria-hidden="true" /> Copy demo link
        </button>
      </div>
    </article>
  );
}
