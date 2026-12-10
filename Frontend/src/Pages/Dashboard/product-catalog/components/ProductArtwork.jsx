import { useEffect, useState } from 'react';
import { ImageOff } from 'lucide-react';
import { resolveProductImage } from '../../services/productCatalogService.js';

export default function ProductArtwork({ product, className = '', isDemo = false, unavailable = false, imageSrc = '' }) {
  const [failedKey, setFailedKey] = useState(null);
  const [loadedKey, setLoadedKey] = useState(null);
  const source = (product?.isApiProduct ? resolveProductImage(imageSrc || product?.image) : (imageSrc || product?.image))
    || (product?.assetId ? `/affiliate/products/${product.assetId}.svg` : (!product?.isApiProduct && product?.id ? `/affiliate/products/${product.id}.svg` : ''));

  const imageKey = source ? `${source}::${product?.updatedAt || ''}` : '';
  useEffect(() => {
    setFailedKey(null);
    setLoadedKey(null);
  }, [imageKey]);
  const hasMissingImage = !imageKey || !product?.id;
  const hasFailedImage = Boolean(imageKey) && failedKey === imageKey;
  const isLoaded = Boolean(imageKey) && loadedKey === imageKey;

  return (
    <div className={`zp-product-art ${className}`.trim()} style={{ backgroundColor: product?.color || '#f4f7f5' }}>
      {hasMissingImage || hasFailedImage ? (
        <span
          className="zp-image-fallback"
          role="img"
          aria-label={`Image unavailable for ${product?.name || 'product'}`}
        >
          <ImageOff aria-hidden="true" size={28} />
          <span>Image unavailable</span>
        </span>
      ) : (
        <>
          {!isLoaded && <span className="zp-art-skeleton zp-skeleton-block" aria-hidden="true" />}
          <img
            key={imageKey}
            src={source}
            alt={product.name}
            className="zp-art-img"
            width="800"
            height="800"
            loading="lazy"
            decoding="async"
            onLoad={() => setLoadedKey(imageKey)}
            onError={() => setFailedKey(imageKey)}
          />
        </>
      )}
      {unavailable ? (
        <span className="zp-demo-label zp-unavailable-label">UNAVAILABLE</span>
      ) : isDemo ? (
        <span className="zp-demo-label">DEMO PRODUCT</span>
      ) : null}
    </div>
  );
}
