import { CalendarDays } from 'lucide-react';
import SaleCampaignRow from './SaleCampaignRow';

export default function SaleCampaignTable({
  items = [],
  loading = false,
  error = '',
  pageSize = 4,
}) {
  if (loading) {
    return (
      <div className="zp-cal-table-wrap zp-cal-state" role="status" aria-live="polite">
        <p>Loading ZAYLO sale calendar…</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="zp-cal-table-wrap zp-cal-state" role="alert">
        <p>{error}</p>
      </div>
    );
  }

  if (!items.length) {
    return (
      <div className="zp-cal-table-wrap zp-cal-state zp-cal-empty" role="status">
        <CalendarDays size={28} aria-hidden="true" />
        <p>No ZAYLO demonstration campaigns scheduled right now.</p>
      </div>
    );
  }

  const fillerCount = Math.max(0, pageSize - items.length);

  return (
    <div className="zp-cal-table-wrap">
      <table className="zp-cal-table">
        <caption className="af-sr">ZAYLO demonstration sale calendar</caption>
        <thead>
          <tr>
            <th scope="col" className="zp-cal-th-campaign">ZAYLO Campaign</th>
            <th scope="col" className="zp-cal-th-period">Sale Period</th>
          </tr>
        </thead>
        <tbody>
          {items.map(campaign => (
            <SaleCampaignRow key={campaign.id} campaign={campaign} />
          ))}
          {fillerCount > 0 && Array.from({ length: fillerCount }, (_, idx) => (
            <tr key={`spacer-${idx}`} className="zp-cal-spacer-row" aria-hidden="true">
              <td colSpan={2} />
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
