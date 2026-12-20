import { Link } from 'react-router-dom';
import { ArrowUpRight } from 'lucide-react';
import { affiliatePath } from '../DashboardCompat';

export default function SectionHeader({ title, to, disableViewAll = false }) {
  return (
    <div className="af-section-heading">
      <h2>{title}</h2>
      {to && (
        disableViewAll ? (
          <button
            type="button"
            className="af-view is-disabled"
            disabled
            aria-disabled="true"
            title="Products for this collection are coming soon"
          >
            View all <ArrowUpRight size={16} />
          </button>
        ) : (
          <Link to={affiliatePath(to)} className="af-view">
            View all <ArrowUpRight size={16} />
          </Link>
        )
      )}
    </div>
  );
}
