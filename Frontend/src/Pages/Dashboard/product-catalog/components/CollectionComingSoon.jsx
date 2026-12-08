import { AlertCircle, Gift, Share2, ShoppingBag, TrendingUp, Zap } from 'lucide-react';
import './product-loading.css';

const COLLECTION_COPY = {
  trending: {
    Icon: TrendingUp,
    description: 'No trending products available right now.',
    tone: 'mint',
  },
  'flash-deals': {
    Icon: Zap,
    description: 'No qualifying flash deals available right now.',
    tone: 'neutral',
  },
  'most-shared': {
    Icon: Share2,
    description: 'No sharing data available yet.',
    tone: 'mint',
  },
  'top-deals': {
    Icon: Gift,
    description: 'No top deals available today.',
    tone: 'neutral',
  },
  store: {
    Icon: ShoppingBag,
    description: 'No products available right now.',
    tone: 'mint',
  },
};

export default function CollectionComingSoon({
  collection = 'store',
  variant = 'empty',
  errorMessage = '',
  onRetry = null,
}) {
  const config = COLLECTION_COPY[collection] || COLLECTION_COPY.store;
  const isError = variant === 'error';
  const Icon = isError ? AlertCircle : config.Icon;

  return (
    <div
      className={`zp-coming-soon ${isError ? 'is-error' : `is-${config.tone}`}`}
      role={isError ? 'alert' : 'status'}
      aria-live={isError ? 'assertive' : 'polite'}
      data-collection={collection}
      data-state={variant}
    >
      <span className="zp-coming-soon-icon" aria-hidden="true">
        <Icon size={22} strokeWidth={2} />
      </span>
      <div className="zp-coming-soon-copy">
        <h3>{isError ? 'Products temporarily unavailable' : 'Coming Soon'}</h3>
        <p>{isError ? (errorMessage || 'Products could not be loaded. Please try again.') : config.description}</p>
      </div>
      {isError && typeof onRetry === 'function' && (
        <button type="button" className="zp-coming-soon-retry" onClick={onRetry}>
          Retry
        </button>
      )}
    </div>
  );
}
