import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  Bell,
  CheckCheck,
  ChevronDown,
  CircleUserRound,
  ClipboardClock,
  Download,
  LogOut,
  Menu,
  Wallet,
} from 'lucide-react';
import BrandLogo from '../DashboardCompat';
import { affiliatePath } from '../DashboardCompat';
import { getSavedAvatar, subscribeAvatarChange } from '../../../Components/UserAvatar/avatarStorage';
import ProductSearchBar from './ProductSearchBar';
import {
  formatEarningsAmount,
  formatInrFromPaise,
  getInitialEarningsSummary,
  rupeesToPaise,
} from '../services/earningsSummaryService';

const DEFAULT_EARNINGS_STATE = {
  summary: getInitialEarningsSummary(),
  loading: false,
  refreshing: false,
  error: '',
  hasLoaded: false,
  lastUpdatedAt: null,
};

function HeaderChevron() {
  return <ChevronDown size={18} strokeWidth={2.25} className="af-chevron" aria-hidden="true" />;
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
  logout,
  earningsState = DEFAULT_EARNINGS_STATE,
  onRefreshEarnings = null,
}) {
  const location = useLocation();
  const [customAvatar, setCustomAvatar] = useState(getSavedAvatar);
  const [online, setOnline] = useState(() => navigator.onLine);

  useEffect(() => {
    const sync = () => setOnline(navigator.onLine);
    window.addEventListener('online', sync);
    window.addEventListener('offline', sync);
    return () => { window.removeEventListener('online', sync); window.removeEventListener('offline', sync); };
  }, []);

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
      const behavior = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
      window.scrollTo({ top: 0, behavior });
    }
  };

  const totalEarningsFormatted = formatEarningsAmount(summary);
  const triggerValueText = !online ? 'Offline' : earningsError ? 'Unavailable' : isInitialLoading ? 'Loading…' : totalEarningsFormatted;

  const displayAmount = (paise) => {
    if (!online || earningsError) return '—';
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
        aria-expanded={menu} aria-haspopup="dialog" aria-controls={menu ? "af-navigation-drawer" : undefined}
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

      <div className="af-header-controls">
      <div className="af-header-action af-header-earnings">
        <button
          type="button"
          className="af-header-pill-btn af-earnings-trigger"
          aria-label={`Total earnings: ${triggerValueText}`}
          aria-expanded={panel === 'earnings'}
          onClick={(e) => togglePanel('earnings', e)}
        >
          <Wallet size={20} strokeWidth={2.25} color="var(--af-green, #007c59)" aria-hidden="true" />
          <span className="af-earnings-trigger-label">Earnings</span>
          <strong className="af-earnings-total">{triggerValueText}</strong>
          <HeaderChevron />
        </button>

        {panel === 'earnings' && (
          <div className="af-popover af-popover-earnings" role="region" aria-label="Earnings breakdown">
            <div className="af-earnings-rows">
              <div className="af-earnings-row">
                <span className="af-earnings-label">
                  <Download size={24} strokeWidth={2.5} color="#4385ED" aria-hidden="true" />
                  <span>Withdrawn</span>
                </span>
                <strong className="af-earnings-value">
                  {displayAmount(summary.redeemedPaise) ?? <span className="af-earnings-skeleton" aria-hidden="true" />}
                </strong>
              </div>

              <div className="af-earnings-row">
                <span className="af-earnings-label">
                  <CheckCheck size={24} strokeWidth={2.5} color="#009B68" aria-hidden="true" />
                  <span>Available balance</span>
                </span>
                <strong className="af-earnings-value">
                  {displayAmount(summary.approvedPaise) ?? <span className="af-earnings-skeleton" aria-hidden="true" />}
                </strong>
              </div>

              <div className="af-earnings-row">
                <span className="af-earnings-label">
                  <ClipboardClock size={24} strokeWidth={2.5} color="#815b13" aria-hidden="true" />
                  <span>Pending commission</span>
                </span>
                <strong className="af-earnings-value">
                  {displayAmount(rupeesToPaise(summary.raw?.pending_commission)) ?? <span className="af-earnings-skeleton" aria-hidden="true" />}
                </strong>
              </div>

              <div className="af-earnings-row">
                <span className="af-earnings-label">
                  <ClipboardClock size={24} strokeWidth={2.5} color="#EF657A" aria-hidden="true" />
                  <span>Pending withdrawal</span>
                </span>
                <strong className="af-earnings-value">
                  {displayAmount(summary.pendingPaise) ?? <span className="af-earnings-skeleton" aria-hidden="true" />}
                </strong>
              </div>
            </div>

            {(earningsError || !online) && (
              <div className="af-earnings-inline-error" role="alert">
                <span>{!online ? 'Reconnect to view current earnings.' : earningsError}</span>
                {typeof onRefreshEarnings === 'function' && (
                  <button
                    type="button"
                    className="af-earnings-retry-link"
                    disabled={isRefreshing || !online}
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
        <Link className="af-bell-btn" to={affiliatePath('notifications')} onClick={go} aria-label={unread == null ? 'Notifications' : `Notifications, ${unread} unread`}>
          <Bell size={20} strokeWidth={2.25} color="var(--af-green, #007c59)" aria-hidden="true" />
          {unread > 0 && <sup className="af-bell-badge">{unread > 99 ? '99+' : unread}</sup>}
        </Link>
      </div>

      <div className="af-header-action af-header-profile">
        <button
          type="button"
          className="af-header-pill-btn af-profile-trigger"
          aria-label="Profile menu"
          aria-expanded={panel === 'profile'}
          onClick={(e) => togglePanel('profile', e)}
        >
          <span className={`af-header-avatar${customAvatar ? ' has-image' : ''}`} aria-hidden="true">
            {customAvatar ? <img src={customAvatar} alt="" /> : <CircleUserRound size={20} strokeWidth={2.25} />}
          </span>
          <span className="af-profile-label">Profile</span>
          <HeaderChevron />
        </button>
        {panel === 'profile' && (
          <div className="af-popover af-popover-profile" role="menu" aria-label="Profile options">
            <Link className="af-menu-row" role="menuitem" to={affiliatePath('account')} onClick={go}>
              <CircleUserRound size={20} strokeWidth={2.25} aria-hidden="true" />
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
      </div>
    </header>
  );
}
