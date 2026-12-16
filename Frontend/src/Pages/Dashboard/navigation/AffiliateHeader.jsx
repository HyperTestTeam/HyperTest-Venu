import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  Bell,
  CheckCheck,
  ChevronDown,
  ClipboardClock,
  Download,
  Link2,
  LogOut,
  Menu,
  Wallet,
} from 'lucide-react';
import BrandLogo from '../DashboardCompat';
import { affiliatePath } from '../DashboardCompat';
import { getSavedAvatar, subscribeAvatarChange } from '../../../Components/UserAvatar/avatarStorage';
import ProductSearchBar from './ProductSearchBar';
import {
  markAllNotificationsRead,
  markNotificationRead,
} from '../notifications/notificationStore';
import {
  formatEarningsAmount,
  formatInrFromPaise,
  getInitialEarningsSummary,
} from '../services/earningsSummaryService';

const DEFAULT_EARNINGS_STATE = {
  summary: getInitialEarningsSummary(),
  loading: false,
  refreshing: false,
  error: '',
  hasLoaded: false,
  lastUpdatedAt: null,
};

function FilledCircularUserIcon() {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="11" fill="#548AF5" />
      <circle cx="12" cy="9" r="3.4" fill="#ffffff" />
      <path d="M6.4 18.2c.9-2.8 3.1-4.3 5.6-4.3s4.7 1.5 5.6 4.3" fill="#ffffff" />
    </svg>
  );
}

function FilledTealUserIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="8.5" r="4.2" fill="#00B49D" />
      <path d="M4.5 20.5c0-3.8 3.3-6.4 7.5-6.4s7.5 2.6 7.5 6.4" fill="#00B49D" />
    </svg>
  );
}

export default function AffiliateHeader({
  headerRef,
  email = '',
  menu,
  setMenu,
  search,
  setSearch,
  panel,
  setPanel,
  navigate,
  go,
  togglePanel,
  unread,
  notifications,
  setNotifications,
  logout,
  earningsState = DEFAULT_EARNINGS_STATE,
  onRefreshEarnings = null,
}) {
  const location = useLocation();
  const [customAvatar, setCustomAvatar] = useState(getSavedAvatar);

  useEffect(() => {
    const syncAvatar = () => setCustomAvatar(getSavedAvatar());
    syncAvatar();
    return subscribeAvatarChange(syncAvatar);
  }, [email]);

  const summary = earningsState?.summary || getInitialEarningsSummary();
  const isInitialLoading = Boolean(earningsState?.loading && !earningsState?.hasLoaded);
  const isRefreshing = Boolean(earningsState?.refreshing);
  const earningsError = earningsState?.error || '';
  const dashboardHomePath = affiliatePath('dashboard');
  const handleLogoClick = event => {
    if (location.pathname === dashboardHomePath) {
      event.preventDefault();
      const scroller = document.querySelector('.af-dashboard-scroll');
      const behavior = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
      if (scroller) scroller.scrollTo({ top: 0, behavior });
      else window.scrollTo({ top: 0, behavior });
    }
  };

  const totalEarningsFormatted = formatEarningsAmount(summary);
  const triggerValueText = isInitialLoading ? 'Loading…' : totalEarningsFormatted;

  const displayAmount = (paise) => {
    if (isInitialLoading) return null;
    if (summary?.status !== 'available') return '—';
    return formatInrFromPaise(paise);
  };

  return (
    <header className="af-header" ref={headerRef}>
      <button
        type="button"
        className="af-menu-toggle"
        aria-label={menu ? 'Close navigation' : 'Open navigation'}
        aria-expanded={menu}
        onClick={() => setMenu(open => !open)}
      >
        <Menu size={20} aria-hidden="true" />
      </button>

      <BrandLogo to={dashboardHomePath} alt="ZayloPe dashboard" onClick={handleLogoClick} />

      <ProductSearchBar
        search={search}
        setSearch={setSearch}
        isOpen={panel === 'search'}
        onOpen={() => setPanel('search')}
        onClose={() => setPanel(current => (current === 'search' ? '' : current))}
        navigate={navigate}
        go={go}
      />

      <Link className="af-quick" to={affiliatePath('converter')} onClick={go}>
        <Link2 size={17} aria-hidden="true" />
        <span>Create a link</span>
      </Link>

      <div className="af-header-action af-header-earnings">
        <button
          type="button"
          className="af-header-pill-btn af-earnings-trigger"
          aria-label={`Earnings: ${totalEarningsFormatted}`}
          aria-expanded={panel === 'earnings'}
          onClick={(e) => togglePanel('earnings', e)}
        >
          <Wallet size={19} strokeWidth={2.5} color="var(--af-green, #007c59)" aria-hidden="true" />
          <span className="af-earnings-trigger-label">Earnings</span>
          <strong className="af-earnings-total">{triggerValueText}</strong>
          <ChevronDown size={15} className="af-chevron" aria-hidden="true" />
        </button>

        {panel === 'earnings' && (
          <div className="af-popover af-popover-earnings" role="region" aria-label="Earnings breakdown">
            <div className="af-earnings-rows">
              <div className="af-earnings-row">
                <span className="af-earnings-label">
                  <Download size={24} strokeWidth={2.5} color="#4385ED" aria-hidden="true" />
                  <span>Redeemed</span>
                </span>
                <strong className="af-earnings-value">
                  {displayAmount(summary.redeemedPaise) ?? <span className="af-earnings-skeleton" aria-hidden="true" />}
                </strong>
              </div>

              <div className="af-earnings-row">
                <span className="af-earnings-label">
                  <CheckCheck size={24} strokeWidth={2.5} color="#009B68" aria-hidden="true" />
                  <span>Approved</span>
                </span>
                <strong className="af-earnings-value">
                  {displayAmount(summary.approvedPaise) ?? <span className="af-earnings-skeleton" aria-hidden="true" />}
                </strong>
              </div>

              <div className="af-earnings-row">
                <span className="af-earnings-label">
                  <ClipboardClock size={24} strokeWidth={2.5} color="#EF657A" aria-hidden="true" />
                  <span>Pending</span>
                </span>
                <strong className="af-earnings-value">
                  {displayAmount(summary.pendingPaise) ?? <span className="af-earnings-skeleton" aria-hidden="true" />}
                </strong>
              </div>
            </div>

            {earningsError && (
              <div className="af-earnings-inline-error" role="alert">
                <span>{earningsError}</span>
                {typeof onRefreshEarnings === 'function' && (
                  <button
                    type="button"
                    className="af-earnings-retry-link"
                    disabled={isRefreshing}
                    onClick={() => onRefreshEarnings()}
                  >
                    Retry
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      <div className="af-header-action af-header-notifications">
        <button
          type="button"
          className="af-bell-btn"
          aria-label={`Notifications, ${unread} unread`}
          aria-expanded={panel === 'notifications'}
          onClick={(e) => togglePanel('notifications', e)}
        >
          <Bell size={20} fill="#00B49D" color="#00B49D" aria-hidden="true" />
          {unread > 0 && <sup className="af-bell-badge">{unread}</sup>}
        </button>
        {panel === 'notifications' && (
          <div className="af-popover af-popover-notifications">
            <div className="af-popover-head">
              <h3>Notifications</h3>
              {unread > 0 && (
                <button
                  type="button"
                  className="af-mark-read-btn"
                  onClick={() => {
                    markAllNotificationsRead();
                    setNotifications((list) => list.map((item) => ({ ...item, read: true })));
                  }}
                >
                  <CheckCheck size={14} aria-hidden="true" />
                  <span>Mark all read</span>
                </button>
              )}
            </div>
            {notifications.length > 0 ? (
              <div className="af-notif-list">
                {notifications.slice(0, 4).map((n) => (
                  <button
                    key={n.id}
                    type="button"
                    className={`af-notif-item ${n.read ? 'is-read' : 'is-unread'}`}
                    onClick={() => {
                      markNotificationRead(n, true);
                      setNotifications((list) =>
                        list.map((item) => (item.id === n.id ? { ...item, read: true } : item))
                      );
                    }}
                  >
                    {!n.read && <span className="af-notif-dot" aria-hidden="true" />}
                    <span>{n.title}</span>
                  </button>
                ))}
              </div>
            ) : (
              <p className="af-popover-empty">You&apos;re all caught up.</p>
            )}
            <Link className="af-popover-footer-link" to={affiliatePath('notifications')} onClick={go}>
              View all notifications →
            </Link>
          </div>
        )}
      </div>

      <div className="af-header-action af-header-profile">
        <button
          type="button"
          className="af-header-pill-btn af-profile-trigger"
          aria-label="Profile menu"
          aria-expanded={panel === 'profile'}
          onClick={(e) => togglePanel('profile', e)}
        >
          <span className="af-header-avatar" aria-hidden="true">
            {customAvatar ? <img src={customAvatar} alt="" /> : <FilledTealUserIcon />}
          </span>
          <span className="af-profile-label">Profile</span>
          <ChevronDown size={15} className="af-chevron" aria-hidden="true" />
        </button>
        {panel === 'profile' && (
          <div className="af-popover af-popover-profile" role="menu" aria-label="Profile options">
            <Link className="af-menu-row" role="menuitem" to={affiliatePath('account')} onClick={go}>
              <FilledCircularUserIcon />
              <span>My Account</span>
            </Link>
            <div className="af-menu-divider" role="separator" />
            <button
              type="button"
              className="af-menu-row"
              role="menuitem"
              onClick={() => {
                go();
                logout();
              }}
            >
              <LogOut size={24} strokeWidth={2.5} color="#F16B83" aria-hidden="true" />
              <span>Logout</span>
            </button>
          </div>
        )}
      </div>
    </header>
  );
}
