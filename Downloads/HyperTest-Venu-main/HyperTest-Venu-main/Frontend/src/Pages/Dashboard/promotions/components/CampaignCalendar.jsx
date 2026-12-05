import { useId, useMemo, useState } from 'react';
import { campaigns as defaultCampaigns } from '../../mocks/productCatalogMockData';
import {
  SALE_CALENDAR_PAGE_SIZE,
  getKolkataDateString,
  paginateSaleCampaigns,
  sortSaleCampaigns,
} from '../saleCalendarModel';
import SaleCalendarHeader from './SaleCalendarHeader';
import SaleCampaignTable from './SaleCampaignTable';
import './sale-calendar.css';

function SaleCalendarDecor() {
  return (
    <div className="zp-cal-decor" aria-hidden="true">
      <svg className="zp-cal-decor-left" viewBox="0 0 120 120" fill="none">
        <rect x="26" y="42" width="56" height="62" rx="12" fill="currentColor" opacity="0.16" />
        <path d="M40 42V32a14 14 0 0 1 28 0v10" stroke="currentColor" strokeWidth="6" strokeLinecap="round" opacity="0.22" />
        <circle cx="84" cy="40" r="18" fill="currentColor" opacity="0.14" />
        <text x="84" y="45" textAnchor="middle" fontSize="16" fontWeight="800" fill="currentColor" opacity="0.35">%</text>
      </svg>
      <svg className="zp-cal-decor-right" viewBox="0 0 120 120" fill="none">
        <rect x="22" y="24" width="76" height="72" rx="14" fill="currentColor" opacity="0.14" />
        <rect x="22" y="24" width="76" height="20" rx="8" fill="currentColor" opacity="0.18" />
        <circle cx="42" cy="64" r="6" fill="currentColor" opacity="0.26" />
        <circle cx="62" cy="64" r="6" fill="currentColor" opacity="0.2" />
        <circle cx="80" cy="64" r="6" fill="currentColor" opacity="0.2" />
        <circle cx="42" cy="82" r="6" fill="currentColor" opacity="0.2" />
        <circle cx="62" cy="82" r="6" fill="currentColor" opacity="0.26" />
      </svg>
    </div>
  );
}

export function SaleCalendarSection({
  campaigns = defaultCampaigns,
  loading = false,
  error = '',
  pageSize = SALE_CALENDAR_PAGE_SIZE,
  today = getKolkataDateString(),
}) {
  const headingId = useId();
  const [page, setPage] = useState(0);

  const sorted = useMemo(
    () => sortSaleCampaigns(campaigns, today),
    [campaigns, today],
  );

  const pagination = useMemo(
    () => paginateSaleCampaigns(sorted, page, pageSize),
    [sorted, page, pageSize],
  );

  return (
    <section className="af-calendar zp-sale-calendar" aria-labelledby={headingId}>
      <SaleCalendarDecor />
      <div className="zp-cal-inner">
        <SaleCalendarHeader
          headingId={headingId}
          pageIndex={pagination.pageIndex}
          totalPages={pagination.totalPages}
          hasPrev={pagination.hasPrev}
          hasNext={pagination.hasNext}
          onPrev={() => setPage(current => Math.max(0, current - 1))}
          onNext={() => setPage(current => Math.min(pagination.totalPages - 1, current + 1))}
        />
        <SaleCampaignTable
          items={pagination.items}
          loading={loading}
          error={error}
          pageSize={pageSize}
        />
        <p className="zp-cal-footnote">
          Demonstration campaigns in Asia/Kolkata (IST). Dates and status indicators are illustrative samples only.
        </p>
      </div>
    </section>
  );
}

export default SaleCalendarSection;
