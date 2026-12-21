import { MotionArtwork } from '../../../../Components/Loading/LoadingFeedback';
import './product-loading.css';

const COLLECTION_COPY = {
  trending: {
    description: 'No trending products available right now.',
    tone: 'mint',
  },
  'flash-deals': {
    description: 'No qualifying flash deals available right now.',
    tone: 'neutral',
  },
  'most-shared': {
    description: 'No sharing data available yet.',
    tone: 'mint',
  },
  'top-deals': {
    description: 'No top deals available today.',
    tone: 'neutral',
  },
  store: {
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

  return (
    <div
      className={`zp-coming-soon ${isError ? 'is-error' : `is-${config.tone}`}`}
      role={isError ? 'alert' : 'status'}
      aria-live={isError ? 'assertive' : 'polite'}
      data-collection={collection}
      data-state={variant}
    >
      <MotionArtwork kind={isError ? 'error' : 'noProducts'} size={64} />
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
