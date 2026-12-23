import { useCallback, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import useImageInspection from './useImageInspection';
import { ChevronLeft, ChevronRight, ImageOff, Maximize2, X } from 'lucide-react';
import { getProductGalleryImages } from '../../services/productCatalogService.js';
import ProductArtwork from './ProductArtwork';

const SWIPE_THRESHOLD_PX = 36;

export default function ProductImageGallery({
  product,
  images: explicitImages = null,
  isDemo = false,
  unavailable = false,
  className = '',
}) {
  const images = useMemo(
    () => (Array.isArray(explicitImages) ? explicitImages.filter(Boolean) : getProductGalleryImages(product)),
    [explicitImages, product],
  );
  const revision = product?.updatedAt || product?.id || '';
  const galleryKey = `${product?.id || ''}::${images.join('|')}`;

  const [selection, setSelection] = useState({ key: galleryKey, url: images[0] || '', index: 0 });
  const [imageStates, setImageStates] = useState({});
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [thumbnailNavigation, setThumbnailNavigation] = useState({
    isScrollable: false,
    canScrollBackward: false,
    canScrollForward: false,
  });

  const zoomTriggerRef = useRef(null);
  const thumbnailsRef = useRef(null);
  const selectedThumbnailRef = useRef(null);
  const lightboxThumbnailsRef = useRef(null);
  const lightboxSelectedRef = useRef(null);
  const suppressOpenRef = useRef(false);
  const currentGalleryKeyRef = useRef(galleryKey);
  const lightboxRef = useRef(null);
  const lightboxCloseRef = useRef(null);
  const previousActiveRef = useRef(null);
  const pointerStartRef = useRef(null);
  const lightboxTitleId = useId();

  const usableImages = useMemo(
    () => images.filter(url => imageStates[`${revision}::${url}`] !== 'error'),
    [images, imageStates, revision],
  );

  const safeIndex = useMemo(() => {
    if (!usableImages.length) return 0;
    if (selection.key !== galleryKey) return 0;
    const matched = usableImages.indexOf(selection.url);
    if (matched >= 0) return matched;
    const previousIndex = images.indexOf(selection.url);
    if (previousIndex >= 0) {
      for (let offset = 1; offset <= images.length; offset += 1) {
        const nextImage = images[(previousIndex + offset) % images.length];
        const nextIndex = usableImages.indexOf(nextImage);
        if (nextIndex >= 0) return nextIndex;
      }
    }
    return Math.min(Math.max(0, selection.index), usableImages.length - 1);
  }, [galleryKey, images, selection, usableImages]);

  const hasMultiple = usableImages.length > 1;
  const activeSrc = usableImages[safeIndex] || '';
  const activeStateKey = activeSrc ? `${revision}::${activeSrc}` : '';
  const activeStatus = activeSrc ? (imageStates[activeStateKey] || 'loading') : 'error';
  const canEnlarge = activeStatus !== 'loading' && activeStatus !== 'error';
  // The first usable image defines the frame even when a different thumbnail is selected.
  const orientation = imageStates[`${revision}::${usableImages[0]}`] || 'square';

  const productName = product?.name || 'ZAYLO product';
  const mainAlt = hasMultiple
    ? `${productName} — image ${safeIndex + 1} of ${usableImages.length}`
    : productName;

  const markLoaded = useCallback((url, width, height) => {
    if (!url) return;
    const ratio = width / height;
    const shape = ratio > 1.15 ? 'landscape' : ratio < 0.87 ? 'portrait' : 'square';
    const key = `${revision}::${url}`;
    setImageStates(prev => (prev[key] === shape ? prev : { ...prev, [key]: shape }));
  }, [revision]);

  const markError = useCallback(url => {
    if (!url) return;
    const key = `${revision}::${url}`;
    setImageStates(prev => (prev[key] === 'error' ? prev : { ...prev, [key]: 'error' }));
  }, [revision]);

  const handleThumbRef = useCallback((node, url) => {
    if (!node || !url) return;
    const key = `${revision}::${url}`;
    if (node.dataset.checkedImageKey === key) return;
    node.dataset.checkedImageKey = key;
    if (node.complete) {
      if (node.naturalWidth > 0) markLoaded(url, node.naturalWidth, node.naturalHeight);
      else markError(url);
    }
  }, [markError, markLoaded, revision]);

  const syncThumbnailNavigation = useCallback(() => {
    const rail = thumbnailsRef.current;
    if (!rail) return;
    const maxScroll = Math.max(0, rail.scrollWidth - rail.clientWidth);
    const next = {
      isScrollable: maxScroll > 1,
      canScrollBackward: maxScroll > 1 && rail.scrollLeft > 1,
      canScrollForward: maxScroll > 1 && rail.scrollLeft < maxScroll - 1,
    };
    setThumbnailNavigation(current => (
      current.isScrollable === next.isScrollable
      && current.canScrollBackward === next.canScrollBackward
      && current.canScrollForward === next.canScrollForward
        ? current
        : next
    ));
  }, []);

  const scrollThumbnails = useCallback(direction => {
    const rail = thumbnailsRef.current;
    if (!rail) return;
    rail.scrollBy({ left: direction * Math.max(1, rail.clientWidth * 0.8), behavior: 'smooth' });
  }, []);

  const goTo = useCallback(nextIndex => {
    if (!usableImages.length) return;
    const bounded = ((nextIndex % usableImages.length) + usableImages.length) % usableImages.length;
    setSelection({ key: galleryKey, url: usableImages[bounded], index: bounded });
  }, [galleryKey, usableImages]);

  const goPrev = useCallback(() => goTo(safeIndex - 1), [goTo, safeIndex]);
  const goNext = useCallback(() => goTo(safeIndex + 1), [goTo, safeIndex]);

  const inspection = useImageInspection({ open: lightboxOpen, src: activeSrc, onPrevious: goPrev, onNext: goNext });

  const openLightbox = event => {
    if (!canEnlarge) return;
    if (suppressOpenRef.current) { suppressOpenRef.current = false; return; }
    previousActiveRef.current = event?.currentTarget || document.activeElement;
    setLightboxOpen(true);
  };

  const closeLightbox = useCallback(() => {
    setLightboxOpen(false);
  }, []);

  useLayoutEffect(() => {
    if (currentGalleryKeyRef.current === galleryKey) return;
    currentGalleryKeyRef.current = galleryKey;
    setSelection({ key: galleryKey, url: images[0] || '', index: 0 });
    setImageStates({});
    setLightboxOpen(false);
    setThumbnailNavigation({
      isScrollable: false,
      canScrollBackward: false,
      canScrollForward: false,
    });
    if (thumbnailsRef.current) thumbnailsRef.current.scrollLeft = 0;
  }, [galleryKey, images]);

  useLayoutEffect(() => {
    const rail = thumbnailsRef.current;
    if (!rail) return undefined;

    syncThumbnailNavigation();
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', syncThumbnailNavigation);
      return () => window.removeEventListener('resize', syncThumbnailNavigation);
    }

    const observer = new ResizeObserver(syncThumbnailNavigation);
    observer.observe(rail);
    if (rail.parentElement) observer.observe(rail.parentElement);
    return () => observer.disconnect();
  }, [galleryKey, syncThumbnailNavigation, usableImages.length]);

  useLayoutEffect(() => {
    const dialog = lightboxRef.current;
    if (!lightboxOpen || !dialog) return undefined;
    const zoomEl = zoomTriggerRef.current;
    const prevEl = previousActiveRef.current;
    const bodyOverflow = document.body.style.overflow;
    const htmlOverflow = document.documentElement.style.overflow;
    const scrollPosition = { x: window.scrollX, y: window.scrollY };
    document.body.style.overflow = 'hidden';
    document.documentElement.style.overflow = 'hidden';
    if (!dialog.open) {
      dialog.showModal();
    }
    lightboxCloseRef.current?.focus({ preventScroll: true });
    return () => {
      if (dialog.open) dialog.close();
      document.body.style.overflow = bodyOverflow;
      document.documentElement.style.overflow = htmlOverflow;
      const target = prevEl?.isConnected ? prevEl : zoomEl;
      if (target?.isConnected) {
        target.focus({ preventScroll: true });
      }
      if (window.scrollX !== scrollPosition.x || window.scrollY !== scrollPosition.y) {
        window.scrollTo({ left: scrollPosition.x, top: scrollPosition.y, behavior: 'instant' });
      }
    };
  }, [lightboxOpen]);

  useLayoutEffect(() => {
    for (const [railRef, selectedRef] of [[thumbnailsRef, selectedThumbnailRef], [lightboxThumbnailsRef, lightboxSelectedRef]]) {
      const container = railRef.current;
      const selected = selectedRef.current;
      if (!container || !selected) continue;
      const containerBounds = container.getBoundingClientRect();
      const selectedBounds = selected.getBoundingClientRect();
      if (selectedBounds.left < containerBounds.left) container.scrollLeft -= containerBounds.left - selectedBounds.left;
      else if (selectedBounds.right > containerBounds.right) container.scrollLeft += selectedBounds.right - containerBounds.right;
    }
    syncThumbnailNavigation();
  }, [galleryKey, safeIndex, lightboxOpen, syncThumbnailNavigation]);

  const handleGalleryKeyDown = event => {
    if (!hasMultiple) return;
    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      goPrev();
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      goNext();
    } else if (event.key === 'Home') {
      event.preventDefault();
      goTo(0);
    } else if (event.key === 'End') {
      event.preventDefault();
      goTo(usableImages.length - 1);
    }
  };

  const handlePointerDown = event => {
    if (!hasMultiple) return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    suppressOpenRef.current = false;
    pointerStartRef.current = { x: event.clientX, y: event.clientY, id: event.pointerId };
  };

  const handlePointerUp = event => {
    const start = pointerStartRef.current;
    pointerStartRef.current = null;
    if (!start || !hasMultiple || start.id !== event.pointerId) return;
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    if (Math.abs(dx) >= SWIPE_THRESHOLD_PX && Math.abs(dx) > Math.abs(dy) * 1.2) {
      suppressOpenRef.current = true;
      if (dx < 0) {
        goNext();
      } else {
        goPrev();
      }
    }
  };

  const handlePointerCancel = () => {
    pointerStartRef.current = null;
  };

  const handleLightboxKeyDown = event => {
    event.stopPropagation();
    if (event.key === 'Escape') {
      event.preventDefault();
      closeLightbox();
      return;
    }
    if (hasMultiple && event.key === 'ArrowLeft') {
      event.preventDefault();
      goPrev();
      return;
    }
    if (hasMultiple && event.key === 'ArrowRight') {
      event.preventDefault();
      goNext();
      return;
    }
    if (hasMultiple && (event.key === 'Home' || event.key === 'End')) {
      event.preventDefault();
      goTo(event.key === 'Home' ? 0 : usableImages.length - 1);
      return;
    }
    if (event.key === 'Tab' && lightboxRef.current) {
      const focusables = [...lightboxRef.current.querySelectorAll(
        'button:not([disabled]), [tabindex]:not([tabindex="-1"])',
      )].filter(el => el.getClientRects().length > 0);
      if (!focusables.length) {
        event.preventDefault();
        return;
      }
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }
  };

  const renderThumbnails = (enlarged = false) => usableImages.map((image, index) => {
    const status = imageStates[`${revision}::${image}`] || 'loading';
    const isSelected = index === safeIndex;
    return (
      <button
        type="button"
        key={image}
        ref={isSelected ? (enlarged ? lightboxSelectedRef : selectedThumbnailRef) : null}
        className={`zp-thumb-btn ${isSelected ? 'is-selected' : ''}`.trim()}
        onClick={() => goTo(index)}
        aria-label={`View product image ${index + 1} of ${usableImages.length}`}
        aria-pressed={isSelected}
      >
        {status === 'loading' && <span className="zp-art-skeleton zp-skeleton-block" aria-hidden="true" />}
        <img
          ref={node => handleThumbRef(node, image)}
          src={image}
          alt=""
          width="60"
          height="60"
          loading="lazy"
          decoding="async"
          draggable={false}
          onLoad={event => markLoaded(image, event.currentTarget.naturalWidth, event.currentTarget.naturalHeight)}
          onError={() => markError(image)}
        />
      </button>
    );
  });

  return (
    <div
      className={`zp-gallery ${className}`.trim()}
      data-orientation={orientation}
      role="region"
      aria-label={`${productName} image gallery`}
      onKeyDown={handleGalleryKeyDown}
    >
      <div
        className={`zp-gallery-stage ${!activeSrc ? 'is-empty' : ''} ${hasMultiple ? 'has-multiple' : ''}`.trim()}
        data-orientation={orientation}
      >
        <div
          className="zp-gallery-frame"
          role="button"
          tabIndex={canEnlarge ? 0 : -1}
          aria-label={`Enlarge ${mainAlt}`}
          aria-disabled={!canEnlarge}
          onClick={openLightbox}
          onKeyDown={event => {
            if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); event.stopPropagation(); openLightbox(event); }
          }}
          onPointerDown={handlePointerDown}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerCancel}
        >
          <ProductArtwork
            preventUpscale
            retainPrevious
            product={product}
            imageSrc={activeSrc}
            alt={mainAlt}
            loading="eager"
            fetchPriority="high"
            isDemo={isDemo}
            unavailable={unavailable}
            fallbackMessage="Image unavailable"
            onImageLoad={markLoaded}
            onImageError={markError}
            className="zp-gallery-artwork"
          />
        </div>

        {hasMultiple && (
          <button
            type="button"
            className="zp-gallery-control zp-gallery-prev"
            onClick={goPrev}
            aria-label="Previous product image"
          >
            <span className="zp-gallery-control-face"><ChevronLeft size={18} aria-hidden="true" /></span>
          </button>
        )}

        {hasMultiple && (
          <button
            type="button"
            className="zp-gallery-control zp-gallery-next"
            onClick={goNext}
            aria-label="Next product image"
          >
            <span className="zp-gallery-control-face"><ChevronRight size={18} aria-hidden="true" /></span>
          </button>
        )}

        {activeSrc && (
          <button
            ref={zoomTriggerRef}
            type="button"
            className="zp-gallery-control zp-gallery-zoom"
            disabled={!canEnlarge}
            onClick={openLightbox}
            aria-label={`Enlarge ${mainAlt}`}
          >
            <span className="zp-gallery-control-face"><Maximize2 size={18} aria-hidden="true" /></span>
          </button>
        )}

        {hasMultiple && (
          <div className="zp-gallery-counter" aria-live="polite" aria-atomic="true">
            {`${safeIndex + 1} / ${usableImages.length}`}
          </div>
        )}
      </div>

      {hasMultiple && (
        <div className="zp-gallery-toolbar has-multiple">
          <div
            className={`zp-thumbnail-carousel ${thumbnailNavigation.isScrollable ? 'is-scrollable' : ''}`.trim()}
          >
            {thumbnailNavigation.isScrollable && (
              <button
                type="button"
                className="zp-thumbnail-scroll-btn"
                onClick={() => scrollThumbnails(-1)}
                disabled={!thumbnailNavigation.canScrollBackward}
                aria-label="Scroll thumbnails backward"
              >
                <ChevronLeft size={18} aria-hidden="true" />
              </button>
            )}
            <div
              ref={thumbnailsRef}
              className="zp-product-thumbnails"
              role="group"
              aria-label="Product image thumbnails"
              onScroll={syncThumbnailNavigation}
            >
              {renderThumbnails()}
            </div>
            {thumbnailNavigation.isScrollable && (
              <button
                type="button"
                className="zp-thumbnail-scroll-btn"
                onClick={() => scrollThumbnails(1)}
                disabled={!thumbnailNavigation.canScrollForward}
                aria-label="Scroll thumbnails forward"
              >
                <ChevronRight size={18} aria-hidden="true" />
              </button>
            )}
          </div>
        </div>
      )}

      {lightboxOpen && createPortal(
        <dialog
          ref={lightboxRef}
          className="zp-gallery-lightbox"
          aria-modal="true"
          aria-labelledby={lightboxTitleId}
          onCancel={event => {
            event.preventDefault();
            event.stopPropagation();
            closeLightbox();
          }}
          onKeyDown={handleLightboxKeyDown}
          onClick={event => {
            event.stopPropagation();
            if (event.target === event.currentTarget) {
              closeLightbox();
            }
          }}
        >
          <div className="zp-lightbox-shell">
            <header className="zp-lightbox-header">
              <div className="zp-lightbox-title-wrap">
                <h3 id={lightboxTitleId}>{productName}</h3>
                {hasMultiple && (
                  <span className="zp-lightbox-counter" aria-live="polite">
                    {`${safeIndex + 1} / ${usableImages.length}`}
                  </span>
                )}
              </div>
              <button
                ref={lightboxCloseRef}
                type="button"
                className="zp-lightbox-close"
                onClick={closeLightbox}
                aria-label="Close enlarged image preview"
              >
                <X size={20} aria-hidden="true" />
              </button>
            </header>

            <div
              className="zp-lightbox-body"
            >
              {hasMultiple && (
                <button
                  type="button"
                  className="zp-gallery-nav zp-gallery-prev zp-lightbox-nav"
                  onClick={goPrev}
                  aria-label="Previous product image"
                >
                  <ChevronLeft size={20} aria-hidden="true" />
                </button>
              )}

              <div className="zp-lightbox-media" {...inspection}>
                {activeStatus === 'error' || !activeSrc ? (
                  <span className="zp-image-fallback" role="img" aria-label={`Image unavailable for ${productName}`}>
                    <ImageOff size={36} aria-hidden="true" />
                    <span>Image unavailable</span>
                  </span>
                ) : (
                  <button type="button" className="zp-lightbox-image-toggle" aria-label="Zoom product image" aria-pressed="false">
                  <img
                    src={activeSrc}
                    alt={mainAlt}
                    className="zp-lightbox-img"
                    decoding="async"
                    draggable={false}
                    onError={() => markError(activeSrc)}
                  />
                  </button>
                )}
              </div>

              {hasMultiple && (
                <button
                  type="button"
                  className="zp-gallery-nav zp-gallery-next zp-lightbox-nav"
                  onClick={goNext}
                  aria-label="Next product image"
                >
                  <ChevronRight size={20} aria-hidden="true" />
                </button>
              )}
            </div>
            {hasMultiple && <div className="zp-lightbox-thumbnails">
              <div ref={lightboxThumbnailsRef} className="zp-product-thumbnails" role="group" aria-label="Enlarged product image thumbnails">
                {renderThumbnails(true)}
              </div>
            </div>}
          </div>
        </dialog>, document.body
      )}
    </div>
  );
}
