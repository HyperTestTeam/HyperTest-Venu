import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  ChevronLeft,
  ChevronRight,
  Download,
  IndianRupee,
  Link2,
  MousePointerClick,
  Search,
  Share2,
  ShoppingBag,
  Sparkles,
  X,
} from 'lucide-react';
import { sampleEarningsRecords } from '../mocks/sampleEarningsMockData';
import { affiliatePath } from '../DashboardCompat';
import './my-activity.css';

const PERIODS = [
  { value: '7d', label: 'Last 7 days' },
  { value: '30d', label: 'Last 30 days' },
  { value: 'all', label: 'All time' },
];

const WEEKLY_CLICKS = [
  { day: 'Mon', WhatsApp: 6, Telegram: 5, Instagram: 3, orders: 1 },
  { day: 'Tue', WhatsApp: 10, Telegram: 7, Instagram: 5, orders: 1 },
  { day: 'Wed', WhatsApp: 8, Telegram: 6, Instagram: 4, orders: 0 },
  { day: 'Thu', WhatsApp: 13, Telegram: 9, Instagram: 7, orders: 2 },
  { day: 'Fri', WhatsApp: 11, Telegram: 8, Instagram: 5, orders: 1 },
  { day: 'Sat', WhatsApp: 16, Telegram: 11, Instagram: 8, orders: 2 },
  { day: 'Sun', WhatsApp: 12, Telegram: 9, Instagram: 7, orders: 1 },
];

function buildSmoothPath(points) {
  if (points.length === 0) return '';
  if (points.length === 1) return `M ${points[0].x} ${points[0].y}`;
  let d = `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`;
  for (let i = 0; i < points.length - 1; i += 1) {
    const p0 = points[i];
    const p1 = points[i + 1];
    const cx = ((p0.x + p1.x) / 2).toFixed(1);
    d += ` C ${cx} ${p0.y.toFixed(1)}, ${cx} ${p1.y.toFixed(1)}, ${p1.x.toFixed(1)} ${p1.y.toFixed(1)}`;
  }
  return d;
}

function buildSampleLink(productName) {
  const slug = String(productName || 'product')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return `zaylope.in/r/${slug}`;
}

export default function MyActivityPage({
  period,
  setPeriod,
  history = [],
  demoMode = false,
}) {
  const [query, setQuery] = useState('');
  const [viewMode, setViewMode] = useState(() => (demoMode ? 'sample' : 'sample'));
  const [hoveredDay, setHoveredDay] = useState(null);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(5);
  const searchInputRef = useRef(null);

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key !== '/' || e.metaKey || e.ctrlKey || e.altKey) return;
      const tag = document.activeElement?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      e.preventDefault();
      searchInputRef.current?.focus();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const isSample = viewMode === 'sample';
  const records = useMemo(() => (isSample ? sampleEarningsRecords : []), [isSample]);

  const filteredRecords = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    return records.filter((item) => {
      if (!normalizedQuery) return true;
      return (
        item.product.toLowerCase().includes(normalizedQuery) ||
        buildSampleLink(item.product).toLowerCase().includes(normalizedQuery)
      );
    });
  }, [records, query]);

  const totals = useMemo(() => {
    const clicks = filteredRecords.reduce((sum, r) => sum + (r.clicks || 0), 0);
    const orders = filteredRecords.reduce((sum, r) => sum + (r.orders || 0), 0);
    const cancelledOrders = filteredRecords.reduce((sum, r) => sum + (r.cancelledOrders || 0), 0);
    const commissions = filteredRecords.reduce(
      (sum, r) => sum + Number(r.commission ?? r.amount ?? 0),
      0,
    );
    return {
      linksShared: history.length + (isSample ? records.length : 0),
      clicks,
      orders,
      cancelledOrders,
      commissions,
    };
  }, [filteredRecords, history.length, isSample, records.length]);

  const totalPages = Math.max(1, Math.ceil(filteredRecords.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const pageStartIndex = (currentPage - 1) * pageSize;
  const paginatedRecords = useMemo(
    () => filteredRecords.slice(pageStartIndex, pageStartIndex + pageSize),
    [filteredRecords, pageStartIndex, pageSize],
  );

  const weeklyChart = useMemo(() => {
    const series = WEEKLY_CLICKS.map((d, idx) => {
      let clicks = 0;
      if (isSample) {
        clicks = d.WhatsApp + d.Telegram + d.Instagram;
      } else if (idx === WEEKLY_CLICKS.length - 1) {
        clicks = history.length;
      }
      return {
        day: d.day,
        clicks,
        orders: isSample ? d.orders : 0,
      };
    });

    const totalClicks = series.reduce((sum, item) => sum + item.clicks, 0);
    const avgClicks = Math.round(totalClicks / series.length);
    const peakPoint = series.reduce((best, cur) => (cur.clicks > best.clicks ? cur : best), series[0]);
    const rawMax = Math.max(4, ...series.map((s) => s.clicks));
    const yMax = Math.ceil(rawMax / 4) * 4;
    const width = 460;
    const height = 156;
    const padLeft = 32;
    const padRight = 14;
    const padTop = 16;
    const padBottom = 26;
    const plotW = width - padLeft - padRight;
    const plotH = height - padTop - padBottom;

    const points = series.map((item, idx) => {
      const x = padLeft + (idx / Math.max(1, series.length - 1)) * plotW;
      const y = padTop + plotH - (item.clicks / yMax) * plotH;
      return { ...item, x, y };
    });

    const linePath = buildSmoothPath(points);
    const areaPath = points.length
      ? `${linePath} L ${points[points.length - 1].x.toFixed(1)} ${(padTop + plotH).toFixed(1)} L ${points[0].x.toFixed(1)} ${(padTop + plotH).toFixed(1)} Z`
      : '';
    const yTicks = [yMax, Math.round((yMax * 2) / 3), Math.round(yMax / 3), 0].map((val) => ({
      val,
      y: padTop + plotH - (val / yMax) * plotH,
    }));

    return {
      width,
      height,
      padTop,
      padBottom,
      padLeft,
      padRight,
      plotH,
      points,
      linePath,
      areaPath,
      yTicks,
      totalClicks,
      avgClicks,
      peakPoint,
    };
  }, [isSample, history.length]);

  const exportCsv = () => {
    const headers = ['Date', 'Product', 'Link', 'Clicks', 'Orders', 'Cancelled Orders', 'Commission (INR)'];
    const rows = filteredRecords.map((r) => {
      const link = r.link || `https://${buildSampleLink(r.product)}`;
      const commission = Number(r.commission ?? r.amount ?? 0);
      const cancelled = r.cancelledOrders || 0;
      return [
        r.date,
        `"${r.product.replaceAll('"', '""')}"`,
        link,
        r.clicks,
        r.orders,
        cancelled,
        commission,
      ].join(',');
    });
    const csv = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `zaylope-activity-${isSample ? 'sample' : 'live'}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="af-activity-page">
      <div className="af-activity-top">
        <div className="af-page-heading">
          <h1>My Activity</h1>
          <p>
            {isSample
              ? 'Sample preview · Illustrative clicks, conversions, and channel trends alongside your live session.'
              : 'Live view · Track your session link previews and connected order attribution.'}
          </p>
        </div>
        <div className="af-activity-controls">
          <div className="af-mode-toggle" role="group" aria-label="Activity data mode">
            <button
              type="button"
              className={isSample ? 'active' : ''}
              onClick={() => {
                setViewMode('sample');
                setPage(1);
              }}
            >
              <Sparkles size={14} aria-hidden="true" />
              Sample preview
            </button>
            <button
              type="button"
              className={!isSample ? 'active' : ''}
              onClick={() => {
                setViewMode('live');
                setPage(1);
              }}
            >
              Live
            </button>
          </div>
          <button
            type="button"
            className="af-export-btn"
            onClick={exportCsv}
            disabled={filteredRecords.length === 0}
          >
            <Download size={15} aria-hidden="true" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      <section className="af-activity-stats" aria-label="Activity summary">
        <article className="af-activity-kpi">
          <span className="af-kpi-icon" aria-hidden="true">
            <Share2 size={18} />
          </span>
          <div className="af-kpi-body">
            <small>Links Shared</small>
            <strong>{totals.linksShared}</strong>
            <span className="af-kpi-tag">{history.length} this visit</span>
          </div>
        </article>
        <article className="af-activity-kpi af-kpi-accent">
          <span className="af-kpi-icon" aria-hidden="true">
            <MousePointerClick size={18} />
          </span>
          <div className="af-kpi-body">
            <small>Total Clicks</small>
            <strong>{totals.clicks}</strong>
            <span className="af-kpi-tag">{isSample ? '3 channels' : 'Awaiting feed'}</span>
          </div>
        </article>
        <article className="af-activity-kpi">
          <span className="af-kpi-icon" aria-hidden="true">
            <ShoppingBag size={18} />
          </span>
          <div className="af-kpi-body">
            <small>Qualifying Orders</small>
            <strong>{totals.orders}</strong>
            <span className="af-kpi-tag">
              {isSample ? `${totals.cancelledOrders} cancelled` : 'No live orders'}
            </span>
          </div>
        </article>
        <article className="af-activity-kpi">
          <span className="af-kpi-icon" aria-hidden="true">
            <IndianRupee size={18} />
          </span>
          <div className="af-kpi-body">
            <small>Commissions</small>
            <strong>₹{totals.commissions.toLocaleString('en-IN')}</strong>
            <span className="af-kpi-tag">{isSample ? 'Estimated payout' : 'No live payout'}</span>
          </div>
        </article>
      </section>

      <div className="af-activity-split">
        <section className="af-panel af-activity-card">
          <div className="af-activity-card-head">
            <h2>7-Day Clicks Trend</h2>
            <small>
              {weeklyChart.totalClicks} total · Avg {weeklyChart.avgClicks}/day
              {weeklyChart.peakPoint?.clicks > 0 ? ` · Peak ${weeklyChart.peakPoint.day}` : ''}
            </small>
          </div>
          <div className="af-weekly-trend">
            <div className="af-chart-wrap" onMouseLeave={() => setHoveredDay(null)}>
              {hoveredDay !== null && weeklyChart.points[hoveredDay] && (
                <div
                  className="af-chart-tooltip"
                  style={{
                    left: `${(weeklyChart.points[hoveredDay].x / weeklyChart.width) * 100}%`,
                  }}
                >
                  <strong>{weeklyChart.points[hoveredDay].day}</strong>
                  <span>
                    {weeklyChart.points[hoveredDay].clicks} clicks ·{' '}
                    {weeklyChart.points[hoveredDay].orders} orders
                  </span>
                </div>
              )}
              <svg
                viewBox={`0 0 ${weeklyChart.width} ${weeklyChart.height}`}
                className="af-trend-svg"
                role="img"
                aria-label={`7-day clicks trend showing ${weeklyChart.totalClicks} total clicks`}
              >
                <defs>
                  <linearGradient id="afClicksAreaGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#007c59" stopOpacity="0.24" />
                    <stop offset="100%" stopColor="#007c59" stopOpacity="0.01" />
                  </linearGradient>
                </defs>

                {weeklyChart.yTicks.map((tick) => (
                  <g key={tick.val}>
                    <line
                      x1={weeklyChart.padLeft}
                      y1={tick.y}
                      x2={weeklyChart.width - weeklyChart.padRight}
                      y2={tick.y}
                      className="af-chart-grid"
                    />
                    <text
                      x={weeklyChart.padLeft - 8}
                      y={tick.y + 3.5}
                      textAnchor="end"
                      className="af-chart-axis-text"
                    >
                      {tick.val}
                    </text>
                  </g>
                ))}

                {weeklyChart.areaPath && (
                  <path d={weeklyChart.areaPath} fill="url(#afClicksAreaGrad)" />
                )}
                {weeklyChart.linePath && (
                  <path
                    d={weeklyChart.linePath}
                    fill="none"
                    stroke="#007c59"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                  />
                )}

                {weeklyChart.points.map((pt, idx) => {
                  const isActive = hoveredDay === idx;
                  return (
                    <g
                      key={pt.day}
                      className="af-chart-point-group"
                      onMouseEnter={() => setHoveredDay(idx)}
                      onFocus={() => setHoveredDay(idx)}
                      tabIndex={0}
                    >
                      {isActive && (
                        <line
                          x1={pt.x}
                          y1={weeklyChart.padTop}
                          x2={pt.x}
                          y2={weeklyChart.padTop + weeklyChart.plotH}
                          className="af-chart-guide"
                        />
                      )}
                      <circle cx={pt.x} cy={pt.y} r="14" fill="transparent" />
                      <circle
                        cx={pt.x}
                        cy={pt.y}
                        r={isActive ? 5.5 : 3.75}
                        className={isActive ? 'af-chart-dot active' : 'af-chart-dot'}
                      />
                      <text
                        x={pt.x}
                        y={weeklyChart.height - 6}
                        textAnchor="middle"
                        className={isActive ? 'af-chart-day active' : 'af-chart-day'}
                      >
                        {pt.day}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>
          </div>
        </section>

        <section className="af-panel af-activity-card">
          <div className="af-activity-card-head">
            <h2>This Visit’s Link Activity</h2>
            <small>{history.length} recent</small>
          </div>
          {history.length > 0 ? (
            <ul className="af-recent-list">
              {history.slice(0, 6).map((entry, idx) => (
                <li key={`${entry.product.id}-${idx}`} className="af-recent-item">
                  <img
                    src={entry.product.image || `/affiliate/products/${entry.product.id}.svg`}
                    alt=""
                    width="38"
                    height="38"
                  />
                  <div className="af-recent-info">
                    <strong>{entry.product.name}</strong>
                    <small>Previewed at {entry.created}</small>
                  </div>
                  <span className="af-pill">+{entry.product.rate}% comm.</span>
                </li>
              ))}
            </ul>
          ) : (
            <div className="af-activity-empty-mini">
              <Activity size={22} aria-hidden="true" />
              <p>No links previewed in this session yet.</p>
              <Link to={affiliatePath('converter')} className="af-empty-link-btn">
                Open Link Converter
              </Link>
            </div>
          )}
        </section>
      </div>

      <section className="af-panel">
        <div className="af-activity-log-head">
          <div>
            <h2>Sharing &amp; Conversion Log</h2>
            <p>
              {isSample
                ? 'Illustrative activity records showing how channel attribution renders.'
                : 'Live order attribution will appear here once connected to the tracking service.'}
            </p>
          </div>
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
                aria-label="Search activity by product or link"
              />
              {query ? (
                <>
                  <span className="af-search-count">
                    {filteredRecords.length} {filteredRecords.length === 1 ? 'match' : 'matches'}
                  </span>
                  <button
                    type="button"
                    className="af-search-clear"
                    onClick={() => {
                      setQuery('');
                      setPage(1);
                      searchInputRef.current?.focus();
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
            <select
              value={period || '30d'}
              onChange={(e) => {
                setPeriod(e.target.value);
                setPage(1);
              }}
              aria-label="Filter by time period"
            >
              {PERIODS.map((p) => (
                <option key={p.value} value={p.value}>
                  {p.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {filteredRecords.length > 0 ? (
          <>
            <div className="af-table-wrap">
              <table className="af-activity-table">
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Product</th>
                    <th>Link</th>
                    <th>Clicks</th>
                    <th>Orders</th>
                    <th>Cancelled Orders</th>
                    <th>Commission</th>
                  </tr>
                </thead>
                <tbody>
                  {paginatedRecords.map((record, index) => {
                    const cancelled = record.cancelledOrders || 0;
                    const commission = Number(record.commission ?? record.amount ?? 0);
                    return (
                      <tr key={`${record.date}-${record.product}-${pageStartIndex + index}`}>
                        <td data-label="Date">{record.date}</td>
                        <td data-label="Product">
                          <strong>{record.product}</strong>
                        </td>
                        <td data-label="Link">
                          <Link to={affiliatePath('converter')} className="af-table-link">
                            <Link2 size={13} aria-hidden="true" />
                            <span>{record.link || buildSampleLink(record.product)}</span>
                          </Link>
                        </td>
                        <td data-label="Clicks">{record.clicks}</td>
                        <td data-label="Orders">{record.orders}</td>
                        <td data-label="Cancelled Orders">
                          <span
                            className={
                              cancelled > 0
                                ? 'af-cancel-badge af-cancel-nonzero'
                                : 'af-cancel-badge'
                            }
                          >
                            {cancelled}
                          </span>
                        </td>
                        <td data-label="Commission">
                          <span className="af-commission-pill">
                            ₹{commission.toLocaleString('en-IN')}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="af-activity-pagination" aria-label="Activity log pagination">
              <div className="af-pagination-info">
                <span>
                  Showing <strong>{pageStartIndex + 1}–{Math.min(pageStartIndex + pageSize, filteredRecords.length)}</strong> of{' '}
                  <strong>{filteredRecords.length}</strong>
                </span>
                <label className="af-rows-select">
                  <span>Rows:</span>
                  <select
                    value={pageSize}
                    onChange={(e) => {
                      setPageSize(Number(e.target.value));
                      setPage(1);
                    }}
                    aria-label="Rows per page"
                  >
                    <option value={5}>5</option>
                    <option value={10}>10</option>
                    <option value={20}>20</option>
                  </select>
                </label>
              </div>
              <div className="af-pagination-controls">
                <button
                  type="button"
                  className="af-page-btn"
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  disabled={currentPage <= 1}
                >
                  <ChevronLeft size={15} aria-hidden="true" />
                  <span>Prev</span>
                </button>
                {Array.from({ length: totalPages }, (_, idx) => idx + 1).map((pageNum) => (
                  <button
                    key={pageNum}
                    type="button"
                    className={`af-page-num${pageNum === currentPage ? ' active' : ''}`}
                    onClick={() => setPage(pageNum)}
                    aria-current={pageNum === currentPage ? 'page' : undefined}
                  >
                    {pageNum}
                  </button>
                ))}
                <button
                  type="button"
                  className="af-page-btn"
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  disabled={currentPage >= totalPages}
                >
                  <span>Next</span>
                  <ChevronRight size={15} aria-hidden="true" />
                </button>
              </div>
            </div>
          </>
        ) : (
          <div className="af-activity-empty-table">
            <Activity size={22} aria-hidden="true" />
            <p>
              {isSample
                ? 'No activity records match your current filters.'
                : 'No live order attribution records yet. Create and share links in Link Converter to get started.'}
            </p>
          </div>
        )}
      </section>
    </div>
  );
}
