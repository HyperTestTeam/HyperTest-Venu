import { useLayoutEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, History, LoaderCircle, RefreshCw, X } from 'lucide-react';
import { Skeleton } from '../../Components/Loading/SectionSkeleton';
import AffiliateDialog from '../Dashboard/components/AffiliateDialog';
import { getPaginationItems, paginateItems } from '../Dashboard/product-catalog/paginationHelpers';
import { COUPON_HISTORY_PAGE_SIZE, formatDate } from './earningsUtils';
import CouponCopy from './CouponCopy';
import goldenCoupon from '../../assets/icons/zaylope-golden-coupon-v2.svg';

const LOADING_ROWS = Array.from({ length: 5 }, (_, index) => index);

export default function CouponHistoryDialog({ resource, coupons, revision, online, onRetry, onClose }) {
  const [selection, setSelection] = useState({ page: 1, revision });
  const scrollRegion = useRef(null);
  const title = useRef(null);
  const requestedPage = selection.revision === revision ? selection.page : 1;
  const { items, currentPage, totalPages, totalItems, startItem, endItem, showPagination } =
    paginateItems(coupons, requestedPage, COUPON_HISTORY_PAGE_SIZE);
  const hasSnapshot = Array.isArray(resource.data?.coupons);
  const hasRows = coupons.length > 0;
  const initialLoading = online && resource.loading && (!hasSnapshot || !hasRows);
  const initialFailure = !hasRows && !initialLoading && (!online || Boolean(resource.error) || (!hasSnapshot && !resource.loading));
  const backgroundIssue = hasRows && (!online || Boolean(resource.error));
  const showCount = hasSnapshot && !initialLoading;
  const pageItems = getPaginationItems(currentPage, totalPages);
  const latestId = coupons[0]?.id;

  useLayoutEffect(() => {
    if (scrollRegion.current) scrollRegion.current.scrollTop = 0;
  }, [currentPage, revision]);

  function changePage(page) {
    if (page === currentPage || page < 1 || page > totalPages) return;
    setSelection({ page, revision });
  }

  function retry() {
    title.current?.focus({ preventScroll: true });
    void onRetry();
  }

  return <AffiliateDialog
    title="Coupon History"
    hideTitle
    closeIcon={<X size={20} strokeWidth={1.75} aria-hidden="true" />}
    className="ep-coupon-dialog ep-history-dialog"
    onClose={onClose}
  >
    {titleId => <>
      <header className="ep-coupon-history-heading">
        <span className="ep-icon-tile"><History size={20} strokeWidth={1.75} aria-hidden="true" /></span>
        <div>
          <h2 id={titleId} ref={title} tabIndex={-1}>Coupon History</h2>
          <p className="ep-coupon-count">{showCount && `${totalItems.toLocaleString('en-IN')} ${totalItems === 1 ? 'coupon' : 'coupons'} generated`}</p>
        </div>
        {online && resource.loading && <LoaderCircle className="ep-spinning ep-history-loader" size={20} strokeWidth={1.75} aria-hidden="true" />}
      </header>
      <div className="ep-sr" role="status" aria-live="polite">
        {online && resource.loading ? 'Loading coupon history' : ''}
      </div>
      <div className="ep-coupon-history-scroll" ref={scrollRegion} role="region" aria-label="Generated coupons" tabIndex={0} aria-busy={online && resource.loading}>
        {backgroundIssue && <div className="ep-history-refresh-issue" role={resource.error ? 'alert' : 'status'}>
          <span>{online ? resource.error : 'You’re offline. Showing previously loaded coupons.'}</span>
          <button className="ep-button" type="button" disabled={!online} onClick={retry}>
            <RefreshCw size={16} strokeWidth={1.75} aria-hidden="true" />Retry
          </button>
        </div>}
        {initialFailure ? <div className="ep-coupon-history-state">
          <p role="alert">{online ? resource.error || 'Unable to load coupon history.' : 'Reconnect to load coupon history.'}</p>
          <button className="ep-button" type="button" disabled={!online} onClick={retry}>
            <RefreshCw size={20} strokeWidth={1.75} aria-hidden="true" />Retry
          </button>
        </div> : initialLoading ? <ul className="ep-coupon-history-list" aria-hidden="true">
          {LOADING_ROWS.map(row => <li key={row} className="ep-coupon-history-row">
            <Skeleton className="ep-history-icon-skeleton" />
            <div className="ep-coupon-history-info"><Skeleton /><Skeleton /></div>
            <Skeleton className="ep-history-copy-skeleton" />
          </li>)}
        </ul> : !items.length ? <div className="ep-coupon-history-state">
          <MotionArtwork kind="noCoupons" size={64} />
          <h3>No coupons generated yet</h3>
          <p>Coupons you generate will appear here.</p>
        </div> : <ul className="ep-coupon-history-list">
          {items.map(coupon => {
            const expired = Boolean(coupon.is_used || coupon.status === 'EXPIRED');
            return <li key={coupon.id} className="ep-coupon-history-row">
              <img className="ep-golden-coupon" src={goldenCoupon} width={80} height={52} alt="" />
              <div className="ep-coupon-history-info">
                <div className="ep-history-code-line">
                  <code>{coupon.coupon_code}</code>
                  {expired
                    ? <span className="ep-history-expired">Expired</span>
                    : coupon.id === latestId && <span className="ep-history-latest">Latest</span>}
                </div>
                <time dateTime={coupon.created_at}>{formatDate(coupon.created_at)}</time>
              </div>
              {expired
                ? <span className="ep-history-expired">Used</span>
                : <CouponCopy code={coupon.coupon_code} label={`Copy coupon ${coupon.coupon_code}`} />}
            </li>;
          })}
        </ul>}
      </div>
      <footer className={initialLoading ? 'ep-coupon-history-footer ep-history-footer-loading' : 'ep-coupon-history-footer'}>
        <p className="ep-history-range" role="status" aria-live="polite">
          {showCount && (totalItems > 0
            ? `Showing ${startItem === endItem ? startItem : `${startItem}–${endItem}`} of ${totalItems.toLocaleString('en-IN')}`
            : 'Showing 0 of 0')}
        </p>
        {showPagination && <nav className="ep-history-pagination" aria-label="Coupon history pagination">
          <button type="button" className="ep-button" aria-label="Previous page" disabled={currentPage === 1} onClick={() => changePage(currentPage - 1)}>
            <ChevronLeft size={20} strokeWidth={1.75} aria-hidden="true" /><span>Previous</span>
          </button>
          <ul className="ep-history-page-numbers">
            {pageItems.map(item => typeof item === 'number'
              ? <li key={item}><button type="button" className="ep-button" aria-label={`Page ${item}`}
                aria-current={item === currentPage ? 'page' : undefined}
                onClick={() => changePage(item)}>{item}</button></li>
              : <li key={item} className="ep-history-page-gap" aria-hidden="true">…</li>)}
          </ul>
          <span className="ep-history-page-compact" aria-current="page">Page {currentPage} of {totalPages}</span>
          <button type="button" className="ep-button" aria-label="Next page" disabled={currentPage === totalPages} onClick={() => changePage(currentPage + 1)}>
            <span>Next</span><ChevronRight size={20} strokeWidth={1.75} aria-hidden="true" />
          </button>
        </nav>}
      </footer>
    </>}
  </AffiliateDialog>;
}
import { MotionArtwork } from '../../Components/Loading/LoadingFeedback';
