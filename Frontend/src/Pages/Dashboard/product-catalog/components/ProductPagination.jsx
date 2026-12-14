import { ChevronLeft, ChevronRight } from 'lucide-react';
import { PRODUCTS_PER_PAGE, getPaginationItems } from '../paginationHelpers';

export default function ProductPagination({
  currentPage = 1,
  totalPages = 0,
  totalItems = 0,
  pageSize = PRODUCTS_PER_PAGE,
  onPageChange,
}) {
  if (totalItems <= pageSize || totalPages <= 1) return null;

  const startItem = (currentPage - 1) * pageSize + 1;
  const endItem = Math.min(startItem + pageSize - 1, totalItems);
  const rangeText = `Showing ${startItem}–${endItem} of ${totalItems} ${totalItems === 1 ? 'product' : 'products'}`;
  const items = getPaginationItems(currentPage, totalPages);

  const selectPage = nextPage => {
    if (nextPage < 1 || nextPage > totalPages || nextPage === currentPage) return;
    onPageChange?.(nextPage);
  };

  return (
    <nav className="zp-pagination-nav" aria-label="Product pagination">
      <p className="zp-pagination-summary" role="status" aria-live="polite">
        {rangeText}
      </p>
      <ul className="zp-pagination-list">
        <li>
          <button
            type="button"
            className="zp-page-btn zp-page-nav-btn"
            onClick={() => selectPage(currentPage - 1)}
            disabled={currentPage <= 1}
            aria-label="Previous page"
          >
            <ChevronLeft size={18} aria-hidden="true" />
            <span>Previous</span>
          </button>
        </li>
        {items.map(item => (
          typeof item === 'number' ? (
            <li key={item}>
              <button
                type="button"
                className={`zp-page-btn ${item === currentPage ? 'is-active' : ''}`.trim()}
                onClick={() => selectPage(item)}
                aria-current={item === currentPage ? 'page' : undefined}
                aria-label={item === currentPage ? `Page ${item}, current page` : `Go to page ${item}`}
              >
                {item}
              </button>
            </li>
          ) : (
            <li key={item} className="zp-pagination-ellipsis-item" aria-hidden="true">
              <span className="zp-pagination-ellipsis">…</span>
            </li>
          )
        ))}
        <li>
          <button
            type="button"
            className="zp-page-btn zp-page-nav-btn"
            onClick={() => selectPage(currentPage + 1)}
            disabled={currentPage >= totalPages}
            aria-label="Next page"
          >
            <span>Next</span>
            <ChevronRight size={18} aria-hidden="true" />
          </button>
        </li>
      </ul>
    </nav>
  );
}
