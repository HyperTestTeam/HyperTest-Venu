import { Link } from 'react-router-dom';
import { MotionArtwork } from '../../../../Components/Loading/LoadingFeedback';
import { affiliatePath } from '../../DashboardCompat';
import './product-loading.css';

const COLLECTION_COPY = {
  trending: {
    emptyTitle: 'No trending products right now',
    emptyDescription: 'Explore Zaylo Store to discover active products you can share.',
    tone: 'mint',
  },
  'flash-deals': {
    emptyTitle: 'No flash deals right now',
    emptyDescription: 'No active flash deals are running at the moment. Explore Zaylo Store for all products.',
    tone: 'neutral',
  },
  'most-shared': {
    emptyTitle: 'No most shared deals yet',
    emptyDescription: 'No products have sharing counts yet. Explore Zaylo Store to start sharing.',
    unsupportedTitle: 'Sharing rankings unavailable',
    unsupportedDescription: 'Live sharing statistics are not provided by the catalog yet. Explore Zaylo Store to browse products.',
    tone: 'mint',
  },
  'top-deals': {
    emptyTitle: 'No top deals today',
    emptyDescription: 'No qualifying top deals are active today. Explore Zaylo Store to browse all products.',
    tone: 'neutral',
  },
  store: {
    emptyTitle: 'No products available',
    emptyDescription: 'There are no active products in the store right now. Please check back later.',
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
  const isUnsupported = variant === 'unsupported';
  const title = isError
    ? 'Products temporarily unavailable'
    : isUnsupported
      ? (config.unsupportedTitle || 'Feature unavailable')
      : config.emptyTitle;
  const description = isError
    ? (errorMessage || 'Products could not be loaded. Please try again.')
    : isUnsupported
      ? (config.unsupportedDescription || 'This collection is not currently supported.')
      : config.emptyDescription;
  const showStoreAction = !isError && collection !== 'store';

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
        <h3>{title}</h3>
        <p>{description}</p>
      </div>
      {isError && typeof onRetry === 'function' && (
        <button type="button" className="zp-coming-soon-retry" onClick={onRetry}>
          Retry
        </button>
      )}
      {showStoreAction && (
        <Link className="zp-coming-soon-action" to={affiliatePath('store')}>
          Explore Zaylo Store
        </Link>
      )}
    </div>
  );
}
