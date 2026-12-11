import SaleCalendarPagination from './SaleCalendarPagination';

export default function SaleCalendarHeader({
  headingId,
  pageIndex,
  totalPages,
  hasPrev,
  hasNext,
  onPrev,
  onNext,
}) {
  return (
    <header className="zp-cal-header">
      <div className="zp-cal-heading">
        <h2 id={headingId}>Sale Calendar</h2>
        <p>Discover upcoming ZAYLO sales and plan your promotions. (Demo data · IST)</p>
      </div>
      <SaleCalendarPagination
        pageIndex={pageIndex}
        totalPages={totalPages}
        hasPrev={hasPrev}
        hasNext={hasNext}
        onPrev={onPrev}
        onNext={onNext}
      />
    </header>
  );
}
