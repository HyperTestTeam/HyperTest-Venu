import { useState } from 'react';
import { ImageOff } from 'lucide-react';

export default function ProductArtwork({ product, className = '', isDemo = true, unavailable = false }) {
  const [failedSource, setFailedSource] = useState(null);
  const source = product?.image || (product?.assetId ? `/affiliate/products/${product.assetId}.svg` : `/affiliate/products/${product?.id}.svg`);

  return (
    <div className={`zp-product-art ${className}`.trim()} style={{ backgroundColor: product?.color || '#f4f7f5' }}>
      {failedSource === source || !product?.id ? (
        <span className="zp-image-fallback" role="img" aria-label={`Image unavailable for ${product?.name || 'product'}`}>
          <ImageOff aria-hidden="true" size={28} />
          <span>Image unavailable</span>
        </span>
      ) : (
        <img
          src={source}
          alt={product.name}
          width="800"
          height="800"
          loading="lazy"
          onError={() => setFailedSource(source)}
        />
      )}
      {unavailable ? (
        <span className="zp-demo-label zp-unavailable-label">UNAVAILABLE</span>
      ) : isDemo ? (
        <span className="zp-demo-label">DEMO PRODUCT</span>
      ) : null}
    </div>
  );
}
