import { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ImageOff } from 'lucide-react';
import productLoadingSvg from '../../../../assets/loading/zaylo-product-loading.svg';
import { getProductGalleryImages, resolveProductImage } from '../../services/productCatalogService.js';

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
  fallbackIconSize = 28,
  onImageLoad,
  onImageError,
  preventUpscale = false,
  retainPrevious = false,
}) {
  const [failedKeys, setFailedKeys] = useState([]);
  const [loadedKey, setLoadedKey] = useState(null);
  const [intrinsicSize, setIntrinsicSize] = useState(null);
  const [revealed, setRevealed] = useState({ current: null, previous: null });
  const callbacksRef = useRef({ onImageLoad, onImageError });
  useLayoutEffect(() => {
    callbacksRef.current = { onImageLoad, onImageError };
  }, [onImageLoad, onImageError]);

  const hasExplicitSrc = imageSrc !== undefined;
  const candidates = useMemo(() => {
    if (hasExplicitSrc) {
      const explicit = imageSrc
        ? (product?.isApiProduct ? resolveProductImage(imageSrc) : imageSrc)
        : '';
      return explicit ? [explicit] : [];
    }
    if (!product?.id) return [];
    return getProductGalleryImages(product);
  }, [hasExplicitSrc, imageSrc, product]);

  const revision = product?.updatedAt || '';
  const source = candidates.find(url => {
    const key = `${url}::${revision}`;
    return !failedKeys.includes(key) && !failedImages.has(key);
  }) || '';

  const imageKey = source ? `${source}::${revision}` : '';
  const explicitKey = hasExplicitSrc && candidates[0] ? `${candidates[0]}::${revision}` : '';
  const explicitCachedFailure = Boolean(explicitKey) && !source && failedImages.has(explicitKey);

  useLayoutEffect(() => {
    if (explicitCachedFailure && candidates[0]) {
      callbacksRef.current.onImageError?.(candidates[0]);
    }
  }, [explicitCachedFailure, candidates]);

  const hasMissingImage = !imageKey || !product?.id;
  const isLoaded = Boolean(imageKey) && loadedKey === imageKey;

  const markImageFailed = useCallback((failedUrl, failedImageKey) => {
    rememberFailedImage(failedImageKey);
    setFailedKeys(prev => (prev.includes(failedImageKey) ? prev : [...prev, failedImageKey]));
    callbacksRef.current.onImageError?.(failedUrl);
  }, []);

  const handleImageLoad = useCallback(node => {
    if (retainPrevious) setRevealed(previous => previous.current?.key === imageKey ? previous : {
      current: { key: imageKey, source }, previous: previous.current,
    });
    if (preventUpscale) setIntrinsicSize({ key: imageKey, width: node.naturalWidth, height: node.naturalHeight });
    setLoadedKey(imageKey);
    callbacksRef.current.onImageLoad?.(source, node.naturalWidth, node.naturalHeight);
  }, [imageKey, source, preventUpscale, retainPrevious]);

  const handleImgRef = useCallback(node => {
    if (!node || !imageKey) return;
    if (node.dataset.checkedImageKey === imageKey) return;
    node.dataset.checkedImageKey = imageKey;
    if (node.complete) {
      if (node.naturalWidth > 0) {
        handleImageLoad(node);
      } else {
        markImageFailed(source, imageKey);
      }
    }
  }, [handleImageLoad, imageKey, markImageFailed, source]);

  const resolvedAlt = alt || product?.name || 'Product image';

  return (
    <div className={`zp-product-art ${className}`.trim()}>
      {hasMissingImage ? (
        <span
          className="zp-image-fallback"
          role="img"
          aria-label={`Image unavailable for ${product?.name || 'product'}`}
        >
          <FallbackIcon aria-hidden="true" size={fallbackIconSize} />
          {fallbackMessage && <span>{fallbackMessage}</span>}
        </span>
      ) : (
        <>
          {retainPrevious && (isLoaded ? revealed.previous : revealed.current)?.source && (
            <span className="zp-gallery-previous" aria-hidden="true">
              <img src={(isLoaded ? revealed.previous : revealed.current).source} alt="" decoding="async" draggable={false} />
            </span>
          )}
          {retainPrevious && !isLoaded && !(revealed.current?.source) ? (
            <span className="zp-art-loading-svg" role="status" aria-label="Loading product image">
              <img src={productLoadingSvg} alt="" width="48" height="48" decoding="async" draggable={false} />
            </span>
          ) : !isLoaded ? (
            <span className="zp-art-skeleton zp-skeleton-block" aria-hidden="true" />
          ) : null}
          <img
            ref={handleImgRef}
            key={imageKey}
            src={source}
            alt={resolvedAlt}
            className={`zp-art-img ${isLoaded ? 'is-loaded' : 'is-loading'}`}
            width="800"
            height="800"
            style={preventUpscale && intrinsicSize?.key === imageKey ? {
              maxWidth: `min(100%, ${intrinsicSize.width}px)`,
              maxHeight: `min(100%, ${intrinsicSize.height}px)`,
            } : undefined}
            loading={loading}
            fetchPriority={fetchPriority}
            decoding="async"
            draggable={false}
            onLoad={event => handleImageLoad(event.currentTarget)}
            onError={() => markImageFailed(source, imageKey)}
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
