import { Link } from 'react-router-dom';
import {
  AlertCircle,
  BadgePercent,
  PackageOpen,
  Share2,
  Sparkles,
  TrendingUp,
  Zap,
} from 'lucide-react';
import { affiliatePath } from '../../DashboardCompat';
import './product-loading.css';

const COLLECTION_COPY = {
  trending: {
    Icon: TrendingUp,
    emptyTitle: 'No trending products right now',
    emptyDescription: 'Explore Zaylo Store to discover active products you can share.',
    tone: 'mint',
  },
  'new-arrivals': {
    Icon: Sparkles,
    emptyTitle: 'No new arrivals right now',
    emptyDescription: 'Fresh additions will appear here as new products are published.',
    tone: 'mint',
  },
  'flash-deals': {
    Icon: Zap,
    emptyTitle: 'No flash deals right now',
    emptyDescription: 'No active flash deals are running at the moment. Explore the store for all products.',
    tone: 'neutral',
  },
  'most-shared': {
    Icon: Share2,
    emptyTitle: 'No shared deals yet',
    emptyDescription: 'Explore products and start sharing your affiliate links.',
    unsupportedTitle: 'Sharing rankings unavailable',
    unsupportedDescription: 'Live sharing statistics are not provided by the catalog yet. Explore the store to browse products.',
    tone: 'mint',
  },
  'top-deals': {
    Icon: BadgePercent,
    emptyTitle: 'No top deals today',
    emptyDescription: 'No qualifying top deals are active today. Explore the store to browse all products.',
    tone: 'neutral',
  },
  store: {
    Icon: PackageOpen,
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
  const Icon = isError ? AlertCircle : (config.Icon || PackageOpen);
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
      <span className="zp-coming-soon-icon" aria-hidden="true">
        <Icon size={22} strokeWidth={2.2} />
      </span>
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
          Explore store
        </Link>
      )}
    </div>
  );
}
