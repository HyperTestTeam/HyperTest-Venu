import { ChevronLeft, ChevronRight } from 'lucide-react';

export default function SaleCalendarPagination({
  pageIndex,
  totalPages,
  hasPrev,
  hasNext,
  onPrev,
  onNext,
}) {
  return (
    <div className="zp-cal-pagination" role="group" aria-label="Sale calendar pagination">
      <span className="zp-cal-page-badge" aria-live="polite">
        {pageIndex + 1} / {totalPages}
      </span>
      <button
        type="button"
        className={`zp-cal-nav-btn ${hasPrev ? 'is-active' : ''}`}
        aria-label="Previous sale calendar page"
        disabled={!hasPrev}
        onClick={onPrev}
      >
        <ChevronLeft size={20} aria-hidden="true" />
      </button>
      <button
        type="button"
        className={`zp-cal-nav-btn ${hasNext ? 'is-active' : ''}`}
        aria-label="Next sale calendar page"
        disabled={!hasNext}
        onClick={onNext}
      >
        <ChevronRight size={20} aria-hidden="true" />
      </button>
    </div>
  );
}
