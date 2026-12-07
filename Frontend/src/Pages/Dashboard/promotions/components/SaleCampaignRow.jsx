import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { affiliatePath } from '../../DashboardCompat';
import { getProductById } from '../../mocks/productCatalogMockData';
import { formatCampaignDateRange, resolveCampaignDestination } from '../saleCalendarModel';
import SaleStatusIndicator from './SaleStatusIndicator';

export default function SaleCampaignRow({ campaign }) {
  const product = getProductById(campaign.product);
  const artSrc = product?.image || `/affiliate/products/${product?.assetId || 'tote'}.svg`;
  const artColor = product?.color || '#eef4ef';
  const formattedRange = formatCampaignDateRange(campaign.start, campaign.end);
  const destination = resolveCampaignDestination(campaign, campaign.status, affiliatePath('store'));
  const categoryLabel = campaign.displayCategory || campaign.category || 'ZAYLO';

  const actionLabel = campaign.status === 'Live'
    ? `Explore ${campaign.name} (Live)`
    : campaign.status === 'Upcoming'
      ? `View details for upcoming ${campaign.name} (${formattedRange})`
      : `View ended campaign details for ${campaign.name}`;

  return (
    <tr className={`zp-cal-row zp-cal-row-${campaign.status.toLowerCase()}`}>
      <td className="zp-cal-col-campaign">
        <div className="zp-cal-campaign-cell">
          <div className="zp-cal-art" style={{ backgroundColor: artColor }}>
            <img src={artSrc} alt="" width="58" height="58" loading="lazy" />
          </div>
          <div className="zp-cal-text">
            <strong>{campaign.name}</strong>
            <span>{categoryLabel} · ZAYLO</span>
          </div>
        </div>
      </td>
      <td className="zp-cal-col-period">
        <div className="zp-cal-period-cell">
          <div className="zp-cal-period-meta">
            <time className="zp-cal-dates" dateTime={`${campaign.start}/${campaign.end}`}>
              {formattedRange}
            </time>
            <SaleStatusIndicator status={campaign.status} />
          </div>
          <Link
            className="zp-cal-view-link"
            to={destination}
            aria-label={actionLabel}
          >
            <span>View</span>
            <ArrowRight size={15} aria-hidden="true" />
          </Link>
        </div>
      </td>
    </tr>
  );
}
