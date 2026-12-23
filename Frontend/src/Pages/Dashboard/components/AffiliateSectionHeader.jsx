import { Link } from 'react-router-dom';
import {
  BadgePercent,
  ChevronRight,
  Share2,
  Sparkles,
  TrendingUp,
  Zap,
} from 'lucide-react';
import { affiliatePath } from '../DashboardCompat';
import './affiliate-section-header.css';

const COLLECTION_META = {
  trending: {
    Icon: TrendingUp,
    subtitle: 'Explore popular picks',
    accent: 'green',
  },
  'new-arrivals': {
    Icon: Sparkles,
    subtitle: 'Fresh additions to Zaylo',
    accent: 'purple',
  },
  'flash-deals': {
    Icon: Zap,
    subtitle: 'Explore limited-time offers',
    accent: 'amber',
  },
  'most-shared': {
    Icon: Share2,
    subtitle: 'Popular among partners',
    accent: 'blue',
  },
  'top-deals': {
    Icon: BadgePercent,
    subtitle: 'Featured offers for today',
    accent: 'green',
  },
};

export default function SectionHeader({
  title,
  to,
  disableViewAll = false,
  collection = '',
  subtitle = '',
}) {
  const meta = COLLECTION_META[collection] || null;
  const Icon = meta?.Icon || null;
  const resolvedSubtitle = subtitle || meta?.subtitle || '';

  return (
    <div
      className={`zp-section-header${meta ? ` has-collection is-accent-${meta.accent}` : ''}`}
      data-collection={collection || undefined}
    >
      <div className={`af-section-heading${meta ? ' zp-section-heading-row' : ''}`}>
        <div className="zp-section-heading-main">
          {Icon && (
            <span className="zp-section-icon" aria-hidden="true">
              <Icon size={22} strokeWidth={2.2} />
            </span>
          )}
          <div className="zp-section-heading-text">
            <h2>{title}</h2>
            {resolvedSubtitle && (
              <p className="zp-section-subtitle">{resolvedSubtitle}</p>
            )}
          </div>
        </div>
        {to && (
          disableViewAll ? (
            <button
              type="button"
              className="af-view zp-view-all is-disabled"
              disabled
              aria-disabled="true"
              title="Products for this collection are coming soon"
            >
              <span>View all</span>
              <ChevronRight size={16} strokeWidth={2.3} className="zp-view-all-arrow" aria-hidden="true" />
            </button>
          ) : (
            <Link to={affiliatePath(to)} className="af-view zp-view-all">
              <span>View all</span>
              <ChevronRight size={16} strokeWidth={2.3} className="zp-view-all-arrow" aria-hidden="true" />
            </Link>
          )
        )}
      </div>
      {meta && <div className="zp-section-accent-line" aria-hidden="true" />}
    </div>
  );
}
