import { useEffect, useState } from 'react';
import productLoadingSvg from '../../../../assets/loading/zaylo-product-loading.svg';
import './product-loading.css';

export const COLLECTION_LOADING_MESSAGES = {
  workspace: 'Preparing your workspace…',
  trending: 'Loading trending products…',
  'new-arrivals': 'Discovering new arrivals…',
  'flash-deals': 'Finding the latest deals…',
  'most-shared': 'Loading popular products…',
  'top-deals': 'Finding today’s top deals…',
  store: 'Loading products…',
  search: 'Finding matching products…',
};

const SLOW_RESPONSE_MS = 5000;

export function CollectionLoadingNotice({ collection = 'store', message = '' }) {
  const [slow, setSlow] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), SLOW_RESPONSE_MS);
    return () => clearTimeout(timer);
  }, []);

  const initialLabel = message || COLLECTION_LOADING_MESSAGES[collection] || COLLECTION_LOADING_MESSAGES.store;
  const label = slow ? 'Still loading products…' : initialLabel;

  return (
    <p className="zp-loading-notice" role="status" aria-live="polite" data-slow={slow ? 'true' : 'false'}>
      <span className="zp-loading-notice-dot" aria-hidden="true" />
      <span>{label}</span>
    </p>
  );
}

export default function ProductCardSkeleton({ compact = false }) {
  return (
    <article
      className={`af-product zp-product-card zp-card-skeleton ${compact ? 'zp-trending-card' : ''}`.trim()}
      aria-hidden="true"
    >
      <div className="zp-product-art zp-skeleton-art">
        <img
          src={productLoadingSvg}
          alt=""
          width="64"
          height="64"
          className="zp-skeleton-bag"
          decoding="async"
          draggable={false}
        />
      </div>
      <div className="zp-card-body">
        <div className="zp-skeleton-brand-row">
          <span className="zp-skeleton-block zp-skeleton-brand" />
          <span className="zp-skeleton-block zp-skeleton-category" />
        </div>
        <div className="zp-skeleton-title-group">
          <span className="zp-skeleton-block zp-skeleton-title" />
          <span className="zp-skeleton-block zp-skeleton-title is-short" />
        </div>
        <div className="zp-skeleton-price">
          <span className="zp-skeleton-block zp-skeleton-price-label" />
          <span className="zp-skeleton-block zp-skeleton-price-value" />
        </div>
        <span className="zp-skeleton-block zp-skeleton-earnings" />
        <div className="zp-skeleton-actions">
          <span className="zp-skeleton-block" />
          <span className="zp-skeleton-block" />
        </div>
        <span className="zp-skeleton-block zp-skeleton-copy" />
      </div>
    </article>
  );
}

export function ProductGridSkeleton({ count = 6, collection = 'store', message = '' }) {
  return (
    <div className="zp-loading-wrap" aria-busy="true">
      <CollectionLoadingNotice collection={collection} message={message} />
      <div className="af-product-grid">
        {Array.from({ length: count }, (_, i) => <ProductCardSkeleton key={i} />)}
      </div>
    </div>
  );
}
