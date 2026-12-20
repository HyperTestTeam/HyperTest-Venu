import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import { ImageOff } from 'lucide-react';
import { getPrimaryProductImage, resolveProductImage } from '../../services/productCatalogService.js';

const failedImages = new Set();
function rememberFailedImage(key) {
  if (failedImages.size >= 128) failedImages.delete(failedImages.values().next().value);
  failedImages.add(key);
}

export default function ProductArtwork({
  product,
  className = '',
  isDemo = false,
  unavailable = false,
  imageSrc,
  alt = '',
  loading = 'lazy',
  fetchPriority,
  fallbackMessage = 'Image unavailable',
  fallbackIcon: FallbackIcon = ImageOff,
  onImageLoad,
  onImageError,
}) {
  const [failedKey, setFailedKey] = useState(null);
  const [loadedKey, setLoadedKey] = useState(null);
  const callbacksRef = useRef({ onImageLoad, onImageError });
  useLayoutEffect(() => {
    callbacksRef.current = { onImageLoad, onImageError };
  }, [onImageLoad, onImageError]);

  const hasExplicitSrc = imageSrc !== undefined;
  const source = hasExplicitSrc
    ? (imageSrc ? (product?.isApiProduct ? resolveProductImage(imageSrc) : imageSrc) : '')
    : getPrimaryProductImage(product);

  const imageKey = source ? `${source}::${product?.updatedAt || ''}` : '';
  const hasMissingImage = !imageKey || !product?.id;
  const hasFailedImage = Boolean(imageKey) && (failedKey === imageKey || failedImages.has(imageKey));
  const isLoaded = Boolean(imageKey) && loadedKey === imageKey;

  const handleImageLoad = useCallback(node => {
    setLoadedKey(imageKey);
    callbacksRef.current.onImageLoad?.(source, node.naturalWidth, node.naturalHeight);
  }, [imageKey, source]);

  const handleImgRef = useCallback(node => {
    if (!node || !imageKey) return;
    if (node.dataset.checkedImageKey === imageKey) return;
    node.dataset.checkedImageKey = imageKey;
    if (node.complete) {
      if (node.naturalWidth > 0) {
        handleImageLoad(node);
      } else {
        rememberFailedImage(imageKey);
        setFailedKey(imageKey);
        callbacksRef.current.onImageError?.(source);
      }
    }
  }, [handleImageLoad, imageKey, source]);

  const resolvedAlt = alt || product?.name || 'Product image';

  return (
    <div className={`zp-product-art ${className}`.trim()}>
      {hasMissingImage || hasFailedImage ? (
        <span
          className="zp-image-fallback"
          role="img"
          aria-label={`Image unavailable for ${product?.name || 'product'}`}
        >
          <FallbackIcon aria-hidden="true" size={28} />
          <span>{fallbackMessage}</span>
        </span>
      ) : (
        <>
          {!isLoaded && <span className="zp-art-skeleton zp-skeleton-block" aria-hidden="true" />}
          <img
            ref={handleImgRef}
            key={imageKey}
            src={source}
            alt={resolvedAlt}
            className={`zp-art-img ${isLoaded ? 'is-loaded' : 'is-loading'}`}
            width="800"
            height="800"
            loading={loading}
            fetchPriority={fetchPriority}
            decoding="async"
            draggable={false}
            onLoad={event => handleImageLoad(event.currentTarget)}
            onError={() => {
              rememberFailedImage(imageKey);
              setFailedKey(imageKey);
              callbacksRef.current.onImageError?.(source);
            }}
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
