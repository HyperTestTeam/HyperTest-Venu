import { useState } from 'react';
import { ImageOff } from 'lucide-react';
export default function ProductArtwork({ product, className = '' }) {
  const [failedSource, setFailedSource] = useState(null);
  const source = `/affiliate/products/${product.id}.svg`;
  return <div className={`zp-product-art ${className}`} style={{ backgroundColor: product.color || '#eef4ef' }}>
    {failedSource === source ? <span className="zp-image-fallback" role="img" aria-label={`Image unavailable for ${product.name}`}><ImageOff aria-hidden="true" size={32} /><span>Image unavailable</span></span> : <img src={source} alt={product.name} width="280" height="280" loading="lazy" onError={() => setFailedSource(source)} />}
    <span className="zp-demo-label">DEMO PRODUCT</span>
  </div>;
}
