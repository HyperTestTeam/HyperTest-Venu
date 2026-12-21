import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Bell,
  Calendar as CalendarIcon,
  Check,
  CheckCheck,
  ChevronLeft,
  ChevronRight,
  CircleAlert,
  Gift,
  Search,
  ShieldCheck,
  ShoppingBag,
  SlidersHorizontal,
  Trash2,
  Wallet,
  X,
  Zap,
} from 'lucide-react';
import { affiliatePath } from '../DashboardCompat';
import { notificationState, useNotificationState } from './notificationState';
import './notifications.css';

const ICONS = {
  product: ShoppingBag,
  flash_deal: Zap,
  affiliate_order: ShoppingBag,
  commission: Wallet,
  payout: Wallet,
  membership: Gift,
  account_security: ShieldCheck,
  system: Bell,
  warning: CircleAlert,
};

const CATEGORY_LABELS = {
  product: 'Products',
  flash_deal: 'Flash Deals',
  affiliate_order: 'Orders',
  commission: 'Commissions',
  payout: 'Payouts',
  membership: 'Membership',
  account_security: 'Security',
  system: 'System',
  warning: 'Alerts',
};

const CATEGORY_GROUPS = [
  {
    label: 'Shopping & Deals',
    options: [
      { value: 'product', label: 'Products' },
      { value: 'flash_deal', label: 'Flash Deals' },
    ],
  },
  {
    label: 'Earnings & Orders',
    options: [
      { value: 'affiliate_order', label: 'Orders' },
      { value: 'commission', label: 'Commissions' },
      { value: 'payout', label: 'Payouts' },
    ],
  },
  {
    label: 'Account & System',
    options: [
      { value: 'membership', label: 'Membership' },
      { value: 'account_security', label: 'Security' },
      { value: 'system', label: 'System' },
    ],
  },
];

const DATE_PRESETS = [
  { value: 'all', label: 'All dates' },
  { value: 'today', label: 'Today' },
  { value: 'yesterday', label: 'Yesterday' },
  { value: '7d', label: 'Last 7 days' },
  { value: '30d', label: 'Last 30 days' },
];

const PAGE_SIZE_OPTIONS = [5, 10, 20, 50];

function buildPageNumbers(current, total) {
  if (total <= 7) {
    return Array.from({ length: total }, (_, i) => i + 1);
  }
  const pages = [1];
  const start = Math.max(2, current - 1);
  const end = Math.min(total - 1, current + 1);
  if (start > 2) pages.push('ellipsis-start');
  for (let p = start; p <= end; p += 1) pages.push(p);
  if (end < total - 1) pages.push('ellipsis-end');
  pages.push(total);
  return pages;
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const fullDate = new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
const shortDate = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short' });
const selectedDateFmt = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
const monthYearFmt = new Intl.DateTimeFormat('en-IN', { month: 'long', year: 'numeric' });
const relative = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });

function toIsoDay(value) {
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function relativeTime(value, now) {
  const minutes = Math.max(0, Math.round((now - new Date(value).getTime()) / 60000));
  if (minutes < 1) return 'Just now';
  if (minutes < 60) return relative.format(-minutes, 'minute');
  if (minutes < 1440 && toIsoDay(value) === toIsoDay(now)) {
    return relative.format(-Math.round(minutes / 60), 'hour');
  }
  if (toIsoDay(value) === toIsoDay(now - 86400000)) return 'Yesterday';
  return shortDate.format(new Date(value));
}

function groupLabel(value, now) {
  if (!value) return 'Earlier';
  const iso = toIsoDay(value);
  if (iso === toIsoDay(now)) return 'Today';
  if (iso === toIsoDay(now - 86400000)) return 'Yesterday';
  return selectedDateFmt.format(new Date(value));
}

function NotificationCalendar({ items, selectedDate, onSelectDate }) {
  const today = useMemo(() => new Date(), []);
  const todayIso = toIsoDay(today);
  const [cursorMonth, setCursorMonth] = useState(
    () => new Date(today.getFullYear(), today.getMonth(), 1),
  );

  const countsByDay = useMemo(() => {
    const map = new Map();
    for (const item of items) {
      if (!item.createdAt) continue;
      const key = toIsoDay(item.createdAt);
      if (!key) continue;
      const prev = map.get(key) || { total: 0, unread: 0 };
      map.set(key, {
        total: prev.total + 1,
        unread: prev.unread + (item.read ? 0 : 1),
      });
    }
    return map;
  }, [items]);

  const year = cursorMonth.getFullYear();
  const month = cursorMonth.getMonth();
  const firstDayOffset = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  const cells = [];
  for (let i = 0; i < firstDayOffset; i += 1) cells.push(null);
  for (let day = 1; day <= daysInMonth; day += 1) {
    const dateObj = new Date(year, month, day);
    const iso = toIsoDay(dateObj);
    const stats = countsByDay.get(iso);
    cells.push({
      day,
      iso,
      isToday: iso === todayIso,
      isSelected: iso === selectedDate,
      total: stats?.total || 0,
      unread: stats?.unread || 0,
    });
  }

  return (
    <aside className="nc-calendar-card" aria-label="Filter notifications by calendar date">
      <div className="nc-calendar-head">
        <div className="nc-calendar-title">
          <CalendarIcon size={16} aria-hidden="true" />
          <strong>Notification Calendar</strong>
        </div>
        <button
          type="button"
          className="nc-calendar-today-btn"
          onClick={() => {
            setCursorMonth(new Date(today.getFullYear(), today.getMonth(), 1));
            onSelectDate(selectedDate === todayIso ? '' : todayIso);
          }}
        >
          Today
        </button>
      </div>

      <div className="nc-calendar-nav">
        <button
          type="button"
          className="nc-cal-nav-btn"
          aria-label="Previous month"
          onClick={() => setCursorMonth(new Date(year, month - 1, 1))}
        >
          <ChevronLeft size={16} aria-hidden="true" />
        </button>
        <span>{monthYearFmt.format(cursorMonth)}</span>
        <button
          type="button"
          className="nc-cal-nav-btn"
          aria-label="Next month"
          onClick={() => setCursorMonth(new Date(year, month + 1, 1))}
        >
          <ChevronRight size={16} aria-hidden="true" />
        </button>
      </div>

      <div className="nc-calendar-weekdays" aria-hidden="true">
        {WEEKDAYS.map((w) => (
          <span key={w}>{w}</span>
        ))}
      </div>

      <div className="nc-calendar-grid">
        {cells.map((cell, idx) =>
          cell ? (
            <button
              key={cell.iso}
              type="button"
              className={`nc-cal-day${cell.isToday ? ' is-today' : ''}${
                cell.isSelected ? ' is-selected' : ''
              }${cell.total > 0 ? ' has-items' : ''}`}
              onClick={() => onSelectDate(cell.isSelected ? '' : cell.iso)}
              aria-pressed={cell.isSelected}
              aria-label={`${selectedDateFmt.format(new Date(cell.iso))}${
                cell.total > 0 ? `, ${cell.total} notification${cell.total === 1 ? '' : 's'}` : ''
              }`}
              title={
                cell.total > 0
                  ? `${cell.total} notification${cell.total === 1 ? '' : 's'}`
                  : 'No notifications'
              }
            >
              <span>{cell.day}</span>
              {cell.total > 0 && (
                <i
                  className={`nc-cal-dot${cell.unread > 0 ? ' is-unread' : ''}`}
                  aria-hidden="true"
                />
              )}
            </button>
          ) : (
            <span key={`empty-${idx}`} className="nc-cal-empty" aria-hidden="true" />
          ),
        )}
      </div>

      <div className="nc-calendar-legend">
        <span>
          <i className="nc-cal-dot is-unread" /> Unread
        </span>
        <span>
          <i className="nc-cal-dot" /> Read
        </span>
        {selectedDate && (
          <button
            type="button"
            className="nc-calendar-clear"
            onClick={() => onSelectDate('')}
          >
            Clear date
          </button>
        )}
      </div>
    </aside>
  );
}

function NotificationRow({ item, onMarkRead, onDelete, saving, now }) {
  const Icon = ICONS[item.category] || Bell;
  const [broken, setBroken] = useState(false);
  const path = item.destination?.replace(/^\/dashboard\/?/, '');
  const categoryLabel = CATEGORY_LABELS[item.category] || 'Update';

  return (
    <li className={`nc-row${item.read ? '' : ' is-unread'} nc-category-${item.category}`}>
      <span className="nc-icon" aria-hidden="true">
        {item.imageUrl && !broken ? (
          <img
            src={item.imageUrl}
            alt=""
            referrerPolicy="no-referrer"
            onError={() => setBroken(true)}
          />
        ) : (
          <Icon size={20} strokeWidth={2} />
        )}
      </span>

      <div className="nc-content">
        <div className="nc-row-meta">
          <span className={`nc-status-tag ${item.read ? 'is-read' : 'is-unread'}`}>
            {item.read ? 'Read' : 'Unread'}
          </span>
          <span className="nc-category-tag">{categoryLabel}</span>
          {item.createdAt && (
            <time
              className="nc-time"
              dateTime={item.createdAt}
              title={fullDate.format(new Date(item.createdAt))}
            >
              {relativeTime(item.createdAt, now)} · {fullDate.format(new Date(item.createdAt))}
            </time>
          )}
        </div>

        <h3>
          {!item.read && <span className="nc-dot" aria-hidden="true" />}
          {item.title}
        </h3>
        <p>{item.message}</p>

        <div className="nc-row-actions">
          {!item.read && (
            <button
              type="button"
              className="nc-mark-one"
              disabled={saving}
              onClick={() => void onMarkRead(item.id)}
              aria-label={`Mark as read: ${item.title}`}
            >
              <Check size={14} aria-hidden="true" />
              <span>Mark as read</span>
            </button>
          )}

          {item.destination && (
            <Link
              className="nc-open-link"
              to={affiliatePath(path)}
              onClick={() => {
                if (!item.read) void onMarkRead(item.id);
              }}
            >
              <span>Open</span>
              <ChevronRight size={15} aria-hidden="true" />
            </Link>
          )}

          <button
            type="button"
            className="nc-delete-one"
            disabled={saving}
            onClick={() => void onDelete(item.id)}
            aria-label={`Delete notification: ${item.title}`}
          >
            <Trash2 size={14} aria-hidden="true" />
            <span>Delete</span>
          </button>
        </div>
      </div>
    </li>
  );
}

export default function NotificationsPage() {
  const navigate = useNavigate();
  const [statusFilter, setStatusFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [datePreset, setDatePreset] = useState('all');
  const [selectedDate, setSelectedDate] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [failed, setFailed] = useState(false);
  const [now, setNow] = useState(() => Date.now());

  const { count, countStatus, pages, status, saving } = useNotificationState({ loadCount: true });
  const apiFilter = statusFilter === 'unread' ? 'unread' : 'all';
  const page = pages[apiFilter];
  const phase = status[apiFilter];
  const loading = !phase || phase === 'loading';
  const unavailable = phase === 'unavailable';

  useEffect(() => {
    if (!phase) void notificationState.loadPage(apiFilter);
  }, [apiFilter, phase]);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 60000);
    return () => window.clearInterval(timer);
  }, []);

  async function save(id) {
    setFailed(false);
    try {
      if (id) await notificationState.markAsRead(id);
      else await notificationState.markAllAsRead();
    } catch {
      setFailed(true);
    }
  }

  async function handleDelete(id) {
    setFailed(false);
    try {
      await notificationState.deleteNotification(id);
    } catch {
      setFailed(true);
    }
  }

  async function handleClearAll() {
    setFailed(false);
    try {
      await notificationState.clearAllNotifications();
    } catch {
      setFailed(true);
    }
  }

  const retry = () => {
    void notificationState.loadCount();
    void notificationState.loadPage(apiFilter, page?.nextCursor);
  };

  const allLoadedItems = useMemo(
    () => (pages.all?.items?.length ? pages.all.items : page?.items || []),
    [pages.all?.items, page?.items],
  );

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const todayIso = toIsoDay(now);
    const yesterdayIso = toIsoDay(now - 86400000);
    const start7d = now - 6 * 86400000;
    const start30d = now - 29 * 86400000;

    return (page?.items || []).filter((item) => {
      if (statusFilter === 'read' && !item.read) return false;
      if (statusFilter === 'unread' && item.read) return false;
      if (categoryFilter !== 'all' && item.category !== categoryFilter) return false;

      if (q) {
        const hay = `${item.title} ${item.message} ${CATEGORY_LABELS[item.category] || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }

      if (selectedDate) {
        if (!item.createdAt || toIsoDay(item.createdAt) !== selectedDate) return false;
      } else if (datePreset !== 'all') {
        if (!item.createdAt) return false;
        const itemIso = toIsoDay(item.createdAt);
        const itemMs = new Date(item.createdAt).getTime();
        if (datePreset === 'today' && itemIso !== todayIso) return false;
        if (datePreset === 'yesterday' && itemIso !== yesterdayIso) return false;
        if (datePreset === '7d' && itemMs < start7d) return false;
        if (datePreset === '30d' && itemMs < start30d) return false;
      }

      return true;
    });
  }, [page?.items, statusFilter, categoryFilter, searchQuery, selectedDate, datePreset, now]);

  const totalItems = filteredItems.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const startIndex = (safePage - 1) * pageSize;
  const endIndex = Math.min(startIndex + pageSize, totalItems);
  const paginatedItems = useMemo(
    () => filteredItems.slice(startIndex, endIndex),
    [filteredItems, startIndex, endIndex],
  );
  const pageNumbers = useMemo(
    () => buildPageNumbers(safePage, totalPages),
    [safePage, totalPages],
  );

  const groups = useMemo(() => {
    const list = [];
    for (const item of paginatedItems) {
      const label = groupLabel(item.createdAt, now);
      if (list.at(-1)?.label !== label) list.push({ label, items: [] });
      list.at(-1).items.push(item);
    }
    return list;
  }, [paginatedItems, now]);

  const hasActiveFilters =
    statusFilter !== 'all' ||
    categoryFilter !== 'all' ||
    datePreset !== 'all' ||
    Boolean(selectedDate) ||
    Boolean(searchQuery.trim());

  const resetFilters = () => {
    setStatusFilter('all');
    setCategoryFilter('all');
    setDatePreset('all');
    setSelectedDate('');
    setSearchQuery('');
    setCurrentPage(1);
  };

  const goToPage = (nextPage) => {
    const clamped = Math.max(1, Math.min(totalPages, nextPage));
    setCurrentPage(clamped);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <section className="nc-page" aria-labelledby="nc-title">
      <header className="nc-hero-bar">
        <div className="nc-heading">
          <button
            type="button"
            className="nc-back-btn"
            aria-label="Back to dashboard"
            onClick={() => navigate(window.history.state?.idx > 0 ? -1 : affiliatePath())}
          >
            <ArrowLeft size={20} aria-hidden="true" />
          </button>
          <div>
            <div className="nc-title-row">
              <h1 id="nc-title">Notifications</h1>
              <span className="nc-summary-pill">
                {countStatus === 'ready' || saving ? `${count} unread` : 'Syncing…'}
              </span>
            </div>
            <p className="nc-subtitle">
              Filter updates by status, category, or pick a date on the calendar.
            </p>
          </div>
        </div>

        {!unavailable && (
          <div className="nc-hero-actions">
            <button
              type="button"
              className="nc-mark-all"
              disabled={!page || saving || !count}
              onClick={() => save()}
            >
              <CheckCheck size={17} aria-hidden="true" />
              <span>Mark all as read</span>
            </button>
            <button
              type="button"
              className="nc-clear-all"
              disabled={!page?.items?.length || saving}
              onClick={handleClearAll}
            >
              <Trash2 size={16} aria-hidden="true" />
              <span>Clear all</span>
            </button>
          </div>
        )}
      </header>

      {!unavailable && (
        <div className="nc-layout">
          <div className="nc-feed-col">
            <div className="nc-filter-card">
              <div className="nc-toolbar">
                <div className="nc-filters" role="group" aria-label="Notification status filter">
                  <button
                    type="button"
                    aria-pressed={statusFilter === 'all'}
                    onClick={() => {
                      setStatusFilter('all');
                      setCurrentPage(1);
                    }}
                  >
                    All
                  </button>
                  <button
                    type="button"
                    aria-pressed={statusFilter === 'unread'}
                    onClick={() => {
                      setStatusFilter('unread');
                      setCurrentPage(1);
                    }}
                  >
                    Unread{' '}
                    <span className="nc-count" aria-live="polite">
                      {countStatus === 'ready' || saving ? count : '–'}
                    </span>
                  </button>
                  <button
                    type="button"
                    aria-pressed={statusFilter === 'read'}
                    onClick={() => {
                      setStatusFilter('read');
                      setCurrentPage(1);
                    }}
                  >
                    Read
                  </button>
                </div>

                <div className="nc-filter-controls">
                  <label className="nc-select-wrap" aria-label="Filter by category">
                    <SlidersHorizontal size={14} aria-hidden="true" />
                    <select
                      value={categoryFilter}
                      onChange={(e) => {
                        setCategoryFilter(e.target.value);
                        setCurrentPage(1);
                      }}
                    >
                      <option value="all">All categories</option>
                      {CATEGORY_GROUPS.map((group) => (
                        <optgroup key={group.label} label={group.label}>
                          {group.options.map((cat) => (
                            <option key={cat.value} value={cat.value}>
                              {cat.label}
                            </option>
                          ))}
                        </optgroup>
                      ))}
                    </select>
                  </label>

                  <label className="nc-select-wrap" aria-label="Filter by date range">
                    <CalendarIcon size={14} aria-hidden="true" />
                    <select
                      value={selectedDate ? 'custom' : datePreset}
                      onChange={(e) => {
                        const val = e.target.value;
                        if (val === 'custom') return;
                        setSelectedDate('');
                        setDatePreset(val);
                        setCurrentPage(1);
                      }}
                    >
                      {DATE_PRESETS.map((preset) => (
                        <option key={preset.value} value={preset.value}>
                          {preset.label}
                        </option>
                      ))}
                      {selectedDate && (
                        <option value="custom">
                          {selectedDateFmt.format(new Date(selectedDate))}
                        </option>
                      )}
                    </select>
                  </label>

                  <div className="nc-search-wrap">
                    <Search size={15} aria-hidden="true" />
                    <input
                      type="search"
                      value={searchQuery}
                      onChange={(e) => {
                        setSearchQuery(e.target.value);
                        setCurrentPage(1);
                      }}
                      placeholder="Search notifications..."
                      aria-label="Search notifications"
                    />
                    {searchQuery && (
                      <button
                        type="button"
                        className="nc-search-clear"
                        aria-label="Clear search"
                        onClick={() => {
                          setSearchQuery('');
                          setCurrentPage(1);
                        }}
                      >
                        <X size={14} aria-hidden="true" />
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {(categoryFilter !== 'all' || datePreset !== 'all' || selectedDate || searchQuery.trim()) && (
                <div className="nc-active-filters" role="status" aria-live="polite">
                  <span className="nc-active-label">Active:</span>

                  {categoryFilter !== 'all' && (
                    <span className="nc-active-pill">
                      <span>{CATEGORY_LABELS[categoryFilter] || categoryFilter}</span>
                      <button
                        type="button"
                        aria-label="Remove category filter"
                        onClick={() => {
                          setCategoryFilter('all');
                          setCurrentPage(1);
                        }}
                      >
                        <X size={12} aria-hidden="true" />
                      </button>
                    </span>
                  )}

                  {selectedDate ? (
                    <span className="nc-active-pill">
                      <CalendarIcon size={12} aria-hidden="true" />
                      <span>{selectedDateFmt.format(new Date(selectedDate))}</span>
                      <button
                        type="button"
                        aria-label="Clear selected calendar date"
                        onClick={() => {
                          setSelectedDate('');
                          setCurrentPage(1);
                        }}
                      >
                        <X size={12} aria-hidden="true" />
                      </button>
                    </span>
                  ) : (
                    datePreset !== 'all' && (
                      <span className="nc-active-pill">
                        <span>{DATE_PRESETS.find((p) => p.value === datePreset)?.label}</span>
                        <button
                          type="button"
                          aria-label="Remove date filter"
                          onClick={() => {
                            setDatePreset('all');
                            setCurrentPage(1);
                          }}
                        >
                          <X size={12} aria-hidden="true" />
                        </button>
                      </span>
                    )
                  )}

                  {searchQuery.trim() && (
                    <span className="nc-active-pill">
                      <span>“{searchQuery.trim()}”</span>
                      <button
                        type="button"
                        aria-label="Clear search filter"
                        onClick={() => {
                          setSearchQuery('');
                          setCurrentPage(1);
                        }}
                      >
                        <X size={12} aria-hidden="true" />
                      </button>
                    </span>
                  )}

                  <button type="button" className="nc-active-reset" onClick={resetFilters}>
                    Reset all
                  </button>
                </div>
              )}
            </div>

            {failed && (
              <p role="alert" className="nc-error">
                Couldn’t save your change. Please try again.
              </p>
            )}

            {groups.map((group, index) => (
              <section className="nc-group" key={`${group.label}-${index}`} aria-label={group.label}>
                <h2>
                  {group.label}
                  <span>{group.items.length}</span>
                </h2>
                <ul className="nc-list">
                  {group.items.map((item) => (
                    <NotificationRow
                      key={item.id}
                      item={item}
                      onMarkRead={save}
                      onDelete={handleDelete}
                      saving={saving}
                      now={now}
                    />
                  ))}
                </ul>
              </section>
            ))}

            {loading && !page?.items.length && (
              <div role="status" aria-label="Loading notifications" className="nc-skeletons">
                {[0, 1, 2].map((index) => (
                  <div className="nc-skeleton" key={index}>
                    <span />
                    <div>
                      <span />
                      <span />
                    </div>
                  </div>
                ))}
              </div>
            )}

            {(phase === 'error' || countStatus === 'error') && (
              <div role="alert" className="nc-message">
                <p>{phase === 'error' ? 'Couldn’t load notifications.' : 'Couldn’t load the unread count.'}</p>
                <button type="button" onClick={phase === 'error' ? retry : notificationState.loadCount}>
                  Try again
                </button>
              </div>
            )}

            {phase === 'ready' && filteredItems.length === 0 && (
              <div className="nc-message" role="status">
                <Bell />
                <h2>
                  {hasActiveFilters
                    ? 'No notifications match your filters'
                    : statusFilter === 'unread'
                      ? 'No unread notifications'
                      : 'No notifications yet'}
                </h2>
                <p>
                  {hasActiveFilters
                    ? 'Try clearing your search, category, or calendar date filter.'
                    : 'New product alerts, commission updates, and announcements will appear here.'}
                </p>
                {hasActiveFilters && (
                  <button type="button" onClick={resetFilters}>
                    Reset all filters
                  </button>
                )}
              </div>
            )}

            {totalItems > 0 && (
              <nav className="nc-pagination" aria-label="Notifications pagination">
                <div className="nc-pagination-meta">
                  <span className="nc-pagination-summary">
                    Showing <strong>{startIndex + 1}</strong>–<strong>{endIndex}</strong> of{' '}
                    <strong>{totalItems}</strong>
                  </span>
                  <label className="nc-page-size">
                    <span>Per page</span>
                    <select
                      value={pageSize}
                      onChange={(e) => {
                        setPageSize(Number(e.target.value));
                        setCurrentPage(1);
                      }}
                      aria-label="Notifications per page"
                    >
                      {PAGE_SIZE_OPTIONS.map((size) => (
                        <option key={size} value={size}>
                          {size}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                <div className="nc-pagination-controls">
                  <button
                    type="button"
                    className="nc-page-btn nc-page-nav"
                    disabled={safePage <= 1}
                    onClick={() => goToPage(safePage - 1)}
                    aria-label="Previous page"
                  >
                    <ChevronLeft size={16} aria-hidden="true" />
                    <span>Prev</span>
                  </button>

                  <div className="nc-page-numbers">
                    {pageNumbers.map((entry) =>
                      typeof entry === 'number' ? (
                        <button
                          key={entry}
                          type="button"
                          className={`nc-page-btn${entry === safePage ? ' is-active' : ''}`}
                          aria-current={entry === safePage ? 'page' : undefined}
                          aria-label={`Page ${entry}`}
                          onClick={() => goToPage(entry)}
                        >
                          {entry}
                        </button>
                      ) : (
                        <span key={entry} className="nc-page-ellipsis" aria-hidden="true">
                          …
                        </span>
                      ),
                    )}
                  </div>

                  <button
                    type="button"
                    className="nc-page-btn nc-page-nav"
                    disabled={safePage >= totalPages}
                    onClick={() => goToPage(safePage + 1)}
                    aria-label="Next page"
                  >
                    <span>Next</span>
                    <ChevronRight size={16} aria-hidden="true" />
                  </button>
                </div>
              </nav>
            )}

            {page?.nextCursor && (
              <div className="nc-load-more">
                <button
                  type="button"
                  disabled={phase === 'loading-more'}
                  onClick={() => void notificationState.loadPage(apiFilter, page.nextCursor)}
                >
                  {phase === 'loading-more' ? 'Loading more…' : 'Load more notifications'}
                </button>
              </div>
            )}
          </div>

          <div className="nc-calendar-col">
            <NotificationCalendar
              items={allLoadedItems}
              selectedDate={selectedDate}
              onSelectDate={(iso) => {
                setSelectedDate(iso);
                if (iso) setDatePreset('all');
                setCurrentPage(1);
              }}
            />
          </div>
        </div>
      )}

      {unavailable && (
        <div role="status" className="nc-message">
          <Bell />
          <h2>Notifications are unavailable</h2>
          <p>Please check back later for updates.</p>
        </div>
      )}
    </section>
  );
}
import { MotionArtwork, LoadingFeedback } from '../../../Components/Loading/LoadingFeedback';
