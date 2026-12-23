import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  CalendarDays,
  Info,
  Package,
  CircleAlert,
  ChevronDown,
  Download,
  ExternalLink,
  IndianRupee,
  Link2,
  MousePointerClick,
  RefreshCw,
  Search,
  ShoppingBag,
  WifiOff,
  X,
} from 'lucide-react';
import { SelectField } from '../../../Components/Form';
import DateRangeFields from '../../../Components/Form/DateRangeFields';
import { Skeleton } from '../../../Components/Loading/SectionSkeleton';
import ActivityGuidance from './ActivityGuidance';
import CopyLinkButton from '../affiliate-links/CopyLinkButton';
import AffiliateDialog from '../components/AffiliateDialog';
import ProductArtwork from '../product-catalog/components/ProductArtwork';
import { authVersion, readStoredAuthSession, subscribeAuthSession } from '../../../Services/authSession';
import { affiliatePath } from '../DashboardCompat';
import ProductPagination from '../product-catalog/components/ProductPagination';
import { paginateItems } from '../product-catalog/paginationHelpers';
import { getCatalogSnapshot, subscribeCatalog } from '../services/productCatalogService';
import { savedAffiliateLinksStore } from '../services/savedAffiliateLinksStore';
import {
  ACTIVITY_PAGE_SIZES,
  ACTIVITY_PERIODS,
  ACTIVITY_SORT_OPTIONS,
  buildLinksCreatedTrend,
  getTrendScale,
  buildActivityCsv,
  enrichSavedLinks,
  filterLinksByDateRange,
  filterLinksByQuery,
  formatActivityDate,
  formatActivityDateTime,
  formatCompactUrlPreview,
  getCsvExportFilename,
  getSafeExternalUrl,
  isValidCustomDateRange,
  sortSavedLinks,
} from './activityLinksUtils';
import './my-activity.css';

const VALID_PERIODS = new Set(ACTIVITY_PERIODS.map(p => p.value));

function getLocalTodayInputValue() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function ActivityKpiCard({ label, icon: Icon, tone = 'green', value, helper, loading = false, descriptionId }) {
  return (
    <article className="af-activity-kpi" aria-describedby={descriptionId}>
      <span className={`af-kpi-icon af-kpi-icon-${tone}`} aria-hidden="true">
        <Icon size={20} strokeWidth={2.1} />
      </span>
      <div className="af-kpi-body">
        <small>{label}</small>
        <strong className="af-kpi-value">
          {loading ? <Skeleton className="af-kpi-skeleton" /> : value}
        </strong>
        {helper && <span className="af-kpi-tag">{helper}</span>}
      </div>
    </article>
  );
}

const DONUT_COLORS = ['#007c59', '#1d68b8', '#6d4aff', '#d97706', '#0f766e', '#64748b'];

function buildCategoryBreakdown(links = []) {
  const counts = new Map();
  let hasKnownCategory = false;
  for (const link of links) {
    const raw = typeof link?.productCategory === 'string' ? link.productCategory.trim() : '';
    const isUnknown = !raw || /^unavailable$/i.test(raw);
    const label = isUnknown ? 'Unknown category' : raw;
    if (!isUnknown) hasKnownCategory = true;
    counts.set(label, (counts.get(label) || 0) + 1);
  }
  const total = links.length;
  const rows = [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([label, count], index) => ({
      label,
      count,
      pct: total > 0 ? Math.round((count / total) * 1000) / 10 : 0,
      color: DONUT_COLORS[index % DONUT_COLORS.length],
    }));
  return { total, rows, hasKnownCategory };
}

function LinksByCategoryDonut({ links }) {
  const { total, rows } = useMemo(() => buildCategoryBreakdown(links), [links]);
  const radius = 56;
  const circumference = 2 * Math.PI * radius;
  let offset = 0;

  return (
    <section className="af-panel af-activity-donut" aria-labelledby="af-donut-heading">
      <div className="af-activity-section-heading">
        <div>
          <h2 id="af-donut-heading">Links by category</h2>
          <p>Distribution of saved links in this period</p>
        </div>
      </div>
      <div className="af-donut-layout">
        <div className="af-donut-ring-wrap">
          <svg
            className="af-donut-svg"
            viewBox="0 0 144 144"
            role="img"
            aria-label={`Links by category: ${total} total saved links`}
          >
            <circle cx="72" cy="72" r={radius} fill="none" stroke="#edf2ee" strokeWidth="18" />
            {rows.map(row => {
              const seg = total > 0 ? (row.count / total) * circumference : 0;
              const dashArray = `${seg} ${circumference}`;
              const dashOffset = -offset;
              offset += seg;
              return (
                <circle
                  key={row.label}
                  cx="72"
                  cy="72"
                  r={radius}
                  fill="none"
                  stroke={row.color}
                  strokeWidth="18"
                  strokeDasharray={dashArray}
                  strokeDashoffset={dashOffset}
                  transform="rotate(-90 72 72)"
                >
                  <title>{`${row.label}: ${row.count} (${row.pct}%)`}</title>
                </circle>
              );
            })}
          </svg>
          <div className="af-donut-center" aria-hidden="true">
            <strong>{total.toLocaleString('en-IN')}</strong>
            <span>{total === 1 ? 'link' : 'links'}</span>
          </div>
        </div>
        <ul className="af-donut-legend">
          {rows.map(row => (
            <li key={row.label}>
              <span className="af-donut-swatch" style={{ backgroundColor: row.color }} aria-hidden="true" />
              <span className="af-donut-label" title={row.label}>{row.label}</span>
              <span className="af-donut-metric">
                <strong>{row.count}</strong>
                <small>{row.pct}%</small>
              </span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

function LinksCreatedTrend({ links, period, customRange, loading, error }) {
  const trend = useMemo(() => buildLinksCreatedTrend(links, period, customRange), [links, period, customRange]);
  const { ticks, ceiling } = getTrendScale(trend.points.map(point => point.value));
  const chartRef = useRef(null);
  const [chartWidth, setChartWidth] = useState(640);
  useEffect(() => {
    const node = chartRef.current;
    if (!node || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(entries => setChartWidth(Math.max(240, entries[0].contentRect.width - 40)));
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  const plot = { left: 30, top: 14, width: Math.max(160, chartWidth - 46), height: 148 };
  const count = trend.points.length;
  const xFor = index => (count <= 1 ? plot.left + plot.width / 2 : plot.left + (index / (count - 1)) * plot.width);
  const yFor = value => plot.top + plot.height * (1 - value / Math.max(1, ceiling));
  const linePoints = trend.points.map((point, index) => `${xFor(index)},${yFor(point.value)}`).join(' ');
  const areaPath = count > 0
    ? `M ${xFor(0)},${plot.top + plot.height} L ${trend.points.map((point, index) => `${xFor(index)},${yFor(point.value)}`).join(' L ')} L ${xFor(count - 1)},${plot.top + plot.height} Z`
    : '';
  const labelStep = Math.max(1, Math.ceil(count / Math.max(2, Math.floor(plot.width / 82))));
  const rangeLabel = trend.granularity === 'hour' ? 'Today, by hour'
    : trend.granularity === 'day' ? 'Daily'
      : trend.granularity === 'week' ? 'Weekly'
        : trend.granularity === 'year' ? 'Yearly' : 'Monthly';
  const chartSummary = `${trend.totalDatedLinks} saved links in this period, grouped ${trend.granularity === 'hour' ? 'by hour' : trend.granularity === 'day' ? 'by day' : trend.granularity === 'week' ? 'by week' : trend.granularity === 'year' ? 'by year' : 'by month'}.`;

  return (
    <section ref={chartRef} className="af-panel af-activity-trend" aria-labelledby="af-trend-heading">
      <div className="af-activity-section-heading af-trend-head">
        <div>
          <h2 id="af-trend-heading">Product Link Activity</h2>
          <p>Your affiliate links over time · {rangeLabel} · {trend.rangeLabel}</p>
        </div>
        {!loading && !error && trend.totalDatedLinks > 0 && (
          <span className="af-trend-total">{trend.totalDatedLinks.toLocaleString('en-IN')} saved links in this period</span>
        )}
      </div>
      {loading ? <div className="af-trend-skeleton" role="status" aria-label="Loading saved link trend"><Skeleton /></div>
        : error ? <p className="af-activity-inline-state" role="status">Trend unavailable until saved links load.</p>
          : !links.length ? <p className="af-activity-inline-state">No saved links are available for this period.</p>
          : trend.totalDatedLinks === 0 ? <p className="af-activity-inline-state">Saved links do not have usable saved timestamps for this trend.</p>
              : <>
                <p className="af-sr">{chartSummary}</p>
                <svg className="af-trend-chart" viewBox={`0 0 ${chartWidth} 196`} role="img" aria-label={chartSummary}>
                  <defs>
                    <linearGradient id="af-trend-area-fill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#007c59" stopOpacity="0.2" />
                      <stop offset="100%" stopColor="#007c59" stopOpacity="0.01" />
                    </linearGradient>
                  </defs>
                  {ticks.map(value => {
                    const y = yFor(value);
                    return (
                      <g key={value}>
                        <text x="22" y={y + 4} textAnchor="end" className="af-chart-label">{value}</text>
                        <line x1={plot.left} y1={y} x2={plot.left + plot.width} y2={y} className="af-trend-gridline" />
                      </g>
                    );
                  })}
                  {areaPath && <path d={areaPath} fill="url(#af-trend-area-fill)" />}
                  {count > 1 && <polyline points={linePoints} fill="none" stroke="#007c59" strokeWidth="2.2" strokeLinejoin="round" strokeLinecap="round" />}
                  {trend.points.map((point, index) => {
                    const cx = xFor(index);
                    const cy = yFor(point.value);
                    return (
                      <g key={point.startMs}>
                        <circle cx={cx} cy={cy} r="3.5" className="af-trend-dot">
                          <title>{`${point.label}: ${point.value} saved ${point.value === 1 ? 'link' : 'links'}`}</title>
                        </circle>
                        {(index % labelStep === 0 || index === count - 1) && (
                          <text x={cx} y="186" textAnchor="middle" className="af-chart-label">{point.label}</text>
                        )}
                      </g>
                    );
                  })}
                </svg>
                {trend.invalidDateCount > 0 && (
                  <p className="af-activity-inline-state">{trend.invalidDateCount} link{trend.invalidDateCount === 1 ? ' has' : 's have'} no valid saved timestamp and {trend.invalidDateCount === 1 ? 'is' : 'are'} omitted.</p>
                )}
                <details className="af-trend-data">
                  <summary><ChevronDown size={14} aria-hidden="true" />View breakdown</summary>
                  <ul>{trend.points.map((point, index) => <li key={`${point.label}-${index}`}><span>{point.label}</span><strong>{point.value}</strong></li>)}</ul>
                </details>
              </>}
    </section>
  );
}

export function SavedLinkActions({ link, userId }) {
  const safeHref = getSafeExternalUrl(link.affiliate_url);
  return <div className="af-row-actions">
    <CopyLinkButton
      key={`${link.id}:${link.affiliate_url}`}
      linkState={{ status: safeHref ? 'ready' : 'unavailable', url: safeHref ? link.affiliate_url : '', linkId: link.id, isDemo: false }}
      userId={userId}
      productId={`${link.product_id}:${link.id}`}
      productName={link.productLabel}
      className="af-activity-copy"
      showReason={false}
      iconSize={16}
    />
    {safeHref ? <a href={safeHref} target="_blank" rel="noopener noreferrer" className="af-action-btn af-open-action" aria-label={`Open affiliate link for ${link.productLabel} in new tab`}><ExternalLink size={16} aria-hidden="true" /><span>Open Link</span></a>
      : <span className="af-action-btn is-disabled" aria-disabled="true">Unavailable</span>}
  </div>;
}

export default function MyActivityPage({
  period: propPeriod = 'all',
  setPeriod,
  catalog: propCatalog = [],
  demoMode = false,
}) {
  const sessionVer = useSyncExternalStore(subscribeAuthSession, authVersion, () => '');
  const { token, email } = readStoredAuthSession();
  const isAuthenticated = Boolean(token && email?.trim());
  const isPreview = Boolean(demoMode) && !isAuthenticated;

  return (
    <ActivityContent
      key={`${sessionVer}:${email || ''}:${isPreview}`}
      token={token}
      email={email}
      isAuthenticated={isAuthenticated}
      isPreview={isPreview}
      propPeriod={propPeriod}
      setPeriod={setPeriod}
      propCatalog={propCatalog}
    />
  );
}

function ActivityContent({
  token,
  email,
  isAuthenticated,
  isPreview,
  propPeriod,
  setPeriod,
  propCatalog,
}) {
  const [linksState, setLinksState] = useState(() => savedAffiliateLinksStore.getState({ token, email }));
  const [storeCatalog, setStoreCatalog] = useState(() => getCatalogSnapshot().catalog);
  const [online, setOnline] = useState(() => (typeof navigator !== 'undefined' ? navigator.onLine : true));
  const [localPeriod, setLocalPeriod] = useState(() => (VALID_PERIODS.has(propPeriod) ? propPeriod : 'all'));
  const [customRange, setCustomRange] = useState({ from: '', to: '' });
  const [query, setQuery] = useState('');
  const [detailLink, setDetailLink] = useState(null);
  const [sortBy, setSortBy] = useState('newest');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(5);
  const searchInputRef = useRef(null);

  const activePeriod = typeof setPeriod === 'function'
    ? (VALID_PERIODS.has(propPeriod) ? propPeriod : 'all')
    : localPeriod;

  const handlePeriodChange = useCallback((nextPeriod) => {
    const normalized = VALID_PERIODS.has(nextPeriod) ? nextPeriod : 'all';
    if (typeof setPeriod === 'function') setPeriod(normalized);
    else setLocalPeriod(normalized);
    setPage(1);
  }, [setPeriod]);

  useEffect(() => {
    const unsubLinks = savedAffiliateLinksStore.subscribe(() => {
      setLinksState(savedAffiliateLinksStore.getState({ token, email }));
    });
    const unsubCatalog = subscribeCatalog(items => {
      setStoreCatalog(Array.isArray(items) ? items : []);
    });
    const handleOnline = () => {
      setOnline(true);
      if (isAuthenticated && !isPreview) {
        void savedAffiliateLinksStore.loadLinks({ token, email, force: true }).catch(() => {});
      }
    };
    const handleOffline = () => setOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      unsubLinks();
      unsubCatalog();
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [token, email, isAuthenticated, isPreview]);

  useEffect(() => {
    if (!isAuthenticated || isPreview || !online) return;
    void savedAffiliateLinksStore.loadLinks({ token, email }).catch(() => {});
  }, [isAuthenticated, isPreview, online, token, email]);

  const effectiveCatalog = useMemo(() => {
    if (Array.isArray(propCatalog) && propCatalog.length > 0) return propCatalog;
    return storeCatalog;
  }, [propCatalog, storeCatalog]);

  const enrichedLinks = useMemo(
    () => enrichSavedLinks(linksState.links, effectiveCatalog),
    [linksState.links, effectiveCatalog],
  );

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key !== '/' || e.metaKey || e.ctrlKey || e.altKey) return;
      const tag = document.activeElement?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || document.activeElement?.isContentEditable || document.querySelector('dialog[open]')) return;
      e.preventDefault();
      searchInputRef.current?.focus({ preventScroll: true });
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const invalidCustomRange = activePeriod === 'custom' && !isValidCustomDateRange(customRange.from, customRange.to);

  const periodFilteredLinks = useMemo(() => {
    if (!isAuthenticated || isPreview) return [];
    if (invalidCustomRange) return [];
    return filterLinksByDateRange(enrichedLinks, activePeriod, customRange);
  }, [isAuthenticated, isPreview, invalidCustomRange, enrichedLinks, activePeriod, customRange]);

  const matchingLinks = useMemo(() => {
    const searched = filterLinksByQuery(periodFilteredLinks, query);
    return sortSavedLinks(searched, sortBy);
  }, [periodFilteredLinks, query, sortBy]);

  const pagination = useMemo(
    () => paginateItems(matchingLinks, page, pageSize),
    [matchingLinks, page, pageSize],
  );

  // Persist the clamp so later refreshes cannot resurrect an invalid requested page.
  if (page !== pagination.currentPage) setPage(pagination.currentPage);
  const [previousPeriod, setPreviousPeriod] = useState(activePeriod);
  if (previousPeriod !== activePeriod) {
    setPreviousPeriod(activePeriod);
    setPage(1);
  }

  const handleRefresh = useCallback(() => {
    if (!isAuthenticated || isPreview || !online || linksState.refreshing) return;
    void savedAffiliateLinksStore.loadLinks({ token, email, force: true }).catch(() => {});
  }, [isAuthenticated, isPreview, online, linksState.refreshing, token, email]);

  const canExportCsv = isAuthenticated
    && !isPreview
    && linksState.hasLoaded
    && !invalidCustomRange
    && matchingLinks.length > 0;

  const exportCsv = () => {
    if (!canExportCsv) return;
    const csvContent = buildActivityCsv(matchingLinks);
    const blob = new Blob([`\uFEFF${csvContent}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = getCsvExportFilename();
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const resetFilters = () => {
    setQuery('');
    handlePeriodChange('all');
    setCustomRange({ from: '', to: '' });
    setPage(1);
  };

  const initialLoading = isAuthenticated && !isPreview && linksState.loading && !linksState.hasLoaded && online;
  const initialError = isAuthenticated && !isPreview && !linksState.hasLoaded ? linksState.error : '';
  const refreshError = isAuthenticated && !isPreview && linksState.hasLoaded ? linksState.error : '';

  const linksCreatedValue = !isAuthenticated || isPreview || !linksState.hasLoaded
    ? '—'
    : periodFilteredLinks.length.toLocaleString('en-IN');

  const hasAllPeriodSummary = activePeriod === 'all' && Boolean(linksState.summary);
  const linkClicksValue = !isAuthenticated || isPreview || !linksState.hasLoaded
    ? '—'
    : (hasAllPeriodSummary
        ? Number(linksState.summary.total_clicks || 0)
        : periodFilteredLinks.reduce((sum, item) => sum + Number(item.click_count || 0), 0)
      ).toLocaleString('en-IN');

  const ordersCountValue = !isAuthenticated || isPreview || !linksState.hasLoaded
    ? '—'
    : (hasAllPeriodSummary
        ? Number(linksState.summary.total_orders || 0)
        : periodFilteredLinks.reduce((sum, item) => sum + Number(item.order_count || 0), 0)
      ).toLocaleString('en-IN');

  const commissionEarnedValue = !isAuthenticated || isPreview || !linksState.hasLoaded
    ? '—'
    : `₹${(hasAllPeriodSummary
        ? Number(linksState.summary.total_commission || 0)
        : periodFilteredLinks.reduce((sum, item) => sum + Number(item.commission_earned || 0), 0)
      ).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

  const maxDateValue = getLocalTodayInputValue();
  const hasFiltersApplied = Boolean(query.trim()) || activePeriod !== 'all';

  return (
    <div className="af-activity-page">
      {detailLink && <AffiliateDialog title="Link Details" className="af-activity-detail-dialog" closeIcon={<X size={20} aria-hidden="true" />} onClose={() => setDetailLink(null)}>
        <dl id="af-link-details-content">
          <div><dt>Product</dt><dd>{detailLink.productLabel}</dd></div>
          <div><dt>Product ID</dt><dd>{detailLink.product_id || 'Unavailable'}</dd></div>
          {detailLink.variant_id && <div><dt>Variant ID</dt><dd>{detailLink.variant_id}</dd></div>}
          <div><dt>Category</dt><dd>{detailLink.productCategory || 'Unavailable'}</dd></div>
          <div><dt>Link clicks</dt><dd>{Number(detailLink.click_count || 0).toLocaleString('en-IN')}</dd></div>
          <div><dt>Orders</dt><dd>{Number(detailLink.order_count || 0).toLocaleString('en-IN')}</dd></div>
          <div><dt>Commission earned</dt><dd>₹{Number(detailLink.commission_earned || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</dd></div>
          <div><dt>Date added</dt><dd>{formatActivityDateTime(detailLink.created_at)}</dd></div>
          <div><dt>Affiliate URL</dt><dd>{detailLink.affiliate_url}</dd></div>
        </dl>
        <SavedLinkActions link={detailLink} userId={email} />
      </AffiliateDialog>}

      <header className="af-activity-top">
        <div className="af-page-heading">
          <h1>My Activity</h1>
          <p>Track your links and affiliate performance.</p>
        </div>
        <ActivityGuidance firstTime={isAuthenticated && linksState.hasLoaded && enrichedLinks.length === 0} />
      </header>
      <div className="af-activity-toolbar">
        <div className="af-activity-controls">
          <div className="af-period-control">
            <CalendarDays size={16} aria-hidden="true" />
            <SelectField
              id="af-activity-period"
              compact
              aria-label="Reporting period"
              value={activePeriod}
              options={ACTIVITY_PERIODS}
              onChange={(e) => handlePeriodChange(e.target.value)}
            />
          </div>
          <button
            type="button"
            className="af-activity-btn"
            onClick={handleRefresh}
            disabled={!isAuthenticated || isPreview || !online || linksState.refreshing}
            aria-label="Refresh saved affiliate links"
            aria-busy={Boolean(linksState.refreshing && online)}
          >
            {linksState.refreshing && online ? <MotionArtwork kind="refresh" size={20} /> : <RefreshCw size={16} aria-hidden="true" />}
            <span>Refresh</span>
          </button>
          <details className={`af-export-menu${canExportCsv ? '' : ' is-disabled'}`} onToggle={event => { if (!canExportCsv && event.currentTarget.open) event.currentTarget.open = false; }}>
            <summary
              className="af-activity-btn"
              aria-label={canExportCsv ? 'Download product link report' : 'Download report unavailable: no exportable links'}
              aria-disabled={!canExportCsv}
              tabIndex={canExportCsv ? undefined : -1}
              onClick={event => { if (!canExportCsv) event.preventDefault(); }}
            >
              <Download size={16} aria-hidden="true" />
              <span>Download report</span>
              <ChevronDown size={14} aria-hidden="true" />
            </summary>
            {canExportCsv && (
              <div className="af-export-options" role="group" aria-label="Export formats">
                <button type="button" onClick={event => { exportCsv(); event.currentTarget.closest('details').open = false; }}>Download CSV (.csv)</button>
              </div>
            )}
          </details>
        </div>
      </div>

      {activePeriod === 'custom' && (
        <div className="af-custom-range-bar" role="region" aria-label="Custom date range">
          <DateRangeFields
            id="af-activity-custom-range"
            from={customRange.from}
            to={customRange.to}
            max={maxDateValue}
            invalid={invalidCustomRange}
            onChange={(next) => {
              setCustomRange(next);
              setPage(1);
            }}
          />
          {(customRange.from || customRange.to) && (
            <button
              type="button"
              className="af-activity-btn af-range-clear-btn"
              onClick={() => {
                setCustomRange({ from: '', to: '' });
                setPage(1);
              }}
            >
              Clear dates
            </button>
          )}
        </div>
      )}

      {!online && (
        <p className="af-activity-notice" role="status">
          <WifiOff size={18} aria-hidden="true" />
          <span>You’re offline. Saved affiliate links cannot be refreshed until you reconnect.</span>
        </p>
      )}

      {(isPreview || !isAuthenticated) && (
        <p className="af-activity-notice" role="status">
          <CircleAlert size={18} aria-hidden="true" />
          <span>{isPreview ? 'Preview mode. Sign in to view and manage your saved affiliate links.' : 'Sign in to view your saved affiliate links.'}</span>
        </p>
      )}

      {initialLoading ? (
        <LoadingFeedback scope="page" kind="activity" label="Loading your activity…" />
      ) : (<>
      <section className="af-activity-stats" aria-label="Activity summary">
        <ActivityKpiCard
          label="Product links"
          icon={Link2}
          tone="green"
          loading={initialLoading}
          value={linksCreatedValue}
          helper={!isAuthenticated || isPreview ? 'Sign in required' : initialError ? 'Request failed' : 'Saved affiliate links'}
        />
        <ActivityKpiCard
          label="Link clicks"
          icon={MousePointerClick}
          tone="blue"
          loading={initialLoading}
          value={linkClicksValue}
          helper={!isAuthenticated || isPreview ? 'Sign in required' : initialError ? 'Request failed' : 'Total link clicks'}
        />
        <ActivityKpiCard
          label="Orders"
          icon={ShoppingBag}
          tone="gold"
          loading={initialLoading}
          value={ordersCountValue}
          helper={!isAuthenticated || isPreview ? 'Sign in required' : initialError ? 'Request failed' : 'Referral orders'}
        />
        <ActivityKpiCard
          label="Commission earned"
          icon={IndianRupee}
          tone="green"
          loading={initialLoading}
          value={commissionEarnedValue}
          helper={!isAuthenticated || isPreview ? 'Sign in required' : initialError ? 'Request failed' : 'Credited to your wallet'}
        />
      </section>

      {!(isAuthenticated && linksState.hasLoaded && enrichedLinks.length === 0) && (() => {
        const showDonut = periodFilteredLinks.length > 0 && buildCategoryBreakdown(periodFilteredLinks).hasKnownCategory;
        return (
          <div className={`af-activity-analytics-grid${showDonut ? ' has-donut' : ''}`}>
            <LinksCreatedTrend links={periodFilteredLinks} period={activePeriod} customRange={customRange} loading={initialLoading} error={initialError} />
            {showDonut && <LinksByCategoryDonut links={periodFilteredLinks} />}
          </div>
        );
      })()}

      <section className="af-panel af-activity-links-panel" aria-labelledby="af-links-heading">
        <div className="af-activity-log-head">
          <div>
            <h2 id="af-links-heading">My Product Links</h2>
            <p>Find and share your saved affiliate links.</p>
          </div>

          {!isPreview && isAuthenticated && (linksState.hasLoaded || query) && (
            <div className="af-activity-filters">
              <div className="af-activity-search">
                <span className="af-search-icon-badge" aria-hidden="true">
                  <Search size={14} />
                </span>
                <input
                  ref={searchInputRef}
                  type="search"
                  placeholder="Search product or link..."
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setPage(1);
                  }}
                  aria-label="Search saved affiliate links by product or URL"
                />
                {query ? (
                  <>
                    <span className="af-search-count">
                      {matchingLinks.length} {matchingLinks.length === 1 ? 'match' : 'matches'}
                    </span>
                    <button
                      type="button"
                      className="af-search-clear"
                      onClick={() => {
                        setQuery('');
                        setPage(1);
                        searchInputRef.current?.focus({ preventScroll: true });
                      }}
                      aria-label="Clear search"
                    >
                      <X size={13} aria-hidden="true" />
                    </button>
                  </>
                ) : (
                  <kbd className="af-search-kbd" title="Press / to focus search">
                    /
                  </kbd>
                )}
              </div>

              <div className="af-sort-control">
                <SelectField
                  id="af-activity-sort"
                  compact
                  aria-label="Sort affiliate links"
                  value={sortBy}
                  options={ACTIVITY_SORT_OPTIONS}
                  onChange={(e) => {
                    setSortBy(e.target.value);
                    setPage(1);
                  }}
                />
              </div>

              {linksState.hasLoaded && (
                <label className="af-rows-select">
                  <span>Show:</span>
                  <SelectField
                    id="af-activity-page-size"
                    compact
                    aria-label="Links per page"
                    value={String(pageSize)}
                    options={ACTIVITY_PAGE_SIZES.map(size => ({ value: String(size), label: String(size) }))}
                    onChange={(e) => {
                      setPageSize(Number(e.target.value));
                      setPage(1);
                    }}
                  />
                </label>
              )}
            </div>
          )}
        </div>

        {refreshError && (
          <div className="af-activity-error af-refresh-error" role="alert">
            <CircleAlert size={18} aria-hidden="true" />
            <span>Unable to refresh affiliate links. Showing cached results. ({refreshError})</span>
            <button type="button" className="af-activity-btn" onClick={handleRefresh} disabled={!online}>
              Retry
            </button>
          </div>
        )}

        {isPreview || !isAuthenticated ? (
          <div className="af-activity-empty-table">
            <Activity size={22} aria-hidden="true" />
            <p>Sign in with your affiliate account to view and copy your saved product links.</p>
          </div>
        ) : initialError ? (
          <div className="af-activity-error" role="alert">
            <CircleAlert size={20} aria-hidden="true" />
            <div className="af-error-copy">
              <strong>Unable to load affiliate links</strong>
              <span>{initialError}</span>
            </div>
            <button type="button" className="af-activity-btn" onClick={handleRefresh} disabled={!online}>
              Retry
            </button>
          </div>
        ) : !online && !linksState.hasLoaded ? (
          <div className="af-activity-empty-table">
            <MotionArtwork kind="offline" size={64} />
            <p>Reconnect to the internet to load your saved affiliate links.</p>
          </div>
        ) : enrichedLinks.length === 0 ? (
          <div className="af-activity-empty-table">
            <MotionArtwork kind="noLinks" size={64} />
            <strong>Your first earning link starts here.</strong>
            <p>Explore products, copy a link and share it with others. Your product links will appear here automatically once added to your account.</p>
            <Link to={affiliatePath('store')} className="af-empty-link-btn">
              Explore Zaylo Store
            </Link>
          </div>
        ) : pagination.totalItems === 0 ? (
          <div className="af-activity-empty-table">
            <Search size={22} aria-hidden="true" />
            <strong>No matching links</strong>
            <p>Try changing your search or date range.</p>
            {hasFiltersApplied && (
              <button type="button" className="af-activity-btn" onClick={resetFilters}>
                Clear filters
              </button>
            )}
          </div>
        ) : (
          <>
            <div className="af-table-wrap">
              <table className="af-activity-table">
                <thead>
                  <tr>
                    <th scope="col">Date added</th>
                    <th scope="col">Product</th>
                    <th scope="col">Affiliate link</th>
                    <th scope="col">Clicks</th>
                    <th scope="col" className="af-actions-col">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {pagination.items.map(link => {
                    const urlPreview = formatCompactUrlPreview(link.affiliate_url);
                    return (
                      <tr key={String(link.id)}>
                        <td data-label="Date added" className="af-date-cell">
                          <time
                            dateTime={link.created_at || undefined}
                            title={formatActivityDateTime(link.created_at)}
                          >
                            {formatActivityDate(link.created_at)}
                          </time>
                        </td>
                        <td data-label="Product" className="af-product-cell">
                          <div className="af-product-display">
                            <ProductArtwork
                              product={link.catalogProduct || { id: link.product_id, name: link.productLabel }}
                              className="af-activity-product-art"
                              alt={link.hasCatalogMatch ? link.productName : ''}
                              fallbackMessage="Image unavailable"
                              fallbackIcon={Package}
                            />
                            <div className="af-product-info">
                              <strong title={link.productLabel} className={link.hasCatalogMatch ? 'af-product-name' : 'af-product-name is-unavailable'}>
                                {link.productLabel}
                              </strong>
                              <span className="af-product-meta">
                                {link.productCategory}
                                </span>
                            </div>
                          </div>
                        </td>
                        <td data-label="Affiliate link" className="af-link-cell">
                          <div className="af-link-presentation">
                            <span className="af-url-preview">
                              <Link2 size={14} aria-hidden="true" />
                              <span>{urlPreview}</span>
                            </span>
                            <button type="button" className="af-details-trigger" aria-haspopup="dialog" aria-expanded={detailLink?.id === link.id} aria-controls={detailLink?.id === link.id ? 'af-link-details-content' : undefined} onClick={() => setDetailLink(link)} aria-label={`View link details for ${link.productLabel}`}><Info size={14} aria-hidden="true" />Link Details</button>
                          </div>
                        </td>
                        <td data-label="Clicks" className="af-clicks-cell">
                          {Number(link.click_count || 0).toLocaleString('en-IN')}
                        </td>
                        <td data-label="Actions" className="af-actions-cell">
                          <SavedLinkActions link={link} userId={email} />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {pagination.showPagination && (
              <div className="af-activity-pagination-wrap">
                <ProductPagination
                  currentPage={pagination.currentPage}
                  totalPages={pagination.totalPages}
                  totalItems={pagination.totalItems}
                  pageSize={pagination.pageSize}
                  onPageChange={setPage}
                  itemLabel="links"
                  ariaLabel="Saved affiliate links pagination"
                  compactSummary
                />
              </div>
            )}
            {!pagination.showPagination && pagination.totalItems > 0 && (
              <p className="af-activity-record-summary" role="status">Showing {pagination.startItem}–{pagination.endItem} of {pagination.totalItems} links</p>
            )}
          </>
        )}
        {linksState.hasLoaded && !pagination.totalItems && <p className="af-activity-record-summary" role="status">Showing 0 of 0 links</p>}
      </section>
      </>)}
    </div>
  );
}
import { LoadingFeedback, MotionArtwork } from '../../../Components/Loading/LoadingFeedback';
