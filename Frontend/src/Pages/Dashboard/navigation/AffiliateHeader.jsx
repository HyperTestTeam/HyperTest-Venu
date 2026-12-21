import { useEffect, useId, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  ChevronDown,
  Menu,
} from 'lucide-react';
import BrandLogo from '../DashboardCompat';
import { affiliatePath } from '../DashboardCompat';
import { getSavedAvatar, subscribeAvatarChange } from '../../../Components/UserAvatar/avatarStorage';
import ProductSearchBar from './ProductSearchBar';
import {
  formatEarningsAmount,
  formatInrFromPaise,
  getInitialEarningsSummary,
} from '../services/earningsSummaryService';
import { ApprovedIcon, EarningsWalletIcon, PendingCommissionIcon, WithdrawnIcon } from './EarningsIcons';
import useEarningsPosition from './useEarningsPosition';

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

function FilledBellIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" focusable="false">
      <path d="M12 2a1.75 1.75 0 0 0-1.75 1.75v.41A6.5 6.5 0 0 0 5.5 10.5v4.3l-1.57 2.1A1 1 0 0 0 4.73 18.5h14.54a1 1 0 0 0 .8-1.6l-1.57-2.1v-4.3a6.5 6.5 0 0 0-4.75-6.34v-.41A1.75 1.75 0 0 0 12 2Zm-2.5 18a2.5 2.5 0 0 0 5 0h-5Z" />
    </svg>
  );
}

function FilledUserIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" focusable="false">
      <circle cx="12" cy="7.5" r="4.25" />
      <path d="M4.2 19.6a1.4 1.4 0 0 0 1.4 1.4h12.8a1.4 1.4 0 0 0 1.4-1.4c0-3.7-3.5-6.1-7.8-6.1s-7.8 2.4-7.8 6.1Z" />
    </svg>
  );
}

function MyAccountFilledIcon() {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true" focusable="false">
      <circle cx="12" cy="12" r="10.5" fill="#508FF0" />
      <circle cx="12" cy="9.25" r="3.1" fill="#ffffff" />
      <path d="M6.4 18.6a6.4 6.4 0 0 1 11.2 0 10.45 10.45 0 0 1-11.2 0Z" fill="#ffffff" />
    </svg>
  );
}

function LogoutArrowIcon() {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#F06D89" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      <path d="M13 4.5H7.2A2.7 2.7 0 0 0 4.5 7.2v9.6a2.7 2.7 0 0 0 2.7 2.7H13" />
      <path d="M9.5 12h10" />
      <path d="m16 8.5 3.5 3.5L16 15.5" />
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
  logout,
  earningsState = DEFAULT_EARNINGS_STATE,
}) {
  const location = useLocation();
  const earningsId = useId();
  const earningsStatusId = useId();
  const earningsTrigger = useRef(null);
  const earningsPopup = useRef(null);
  const profileTrigger = useRef(null);
  const profilePopup = useRef(null);
  useEarningsPosition(panel === 'earnings', earningsTrigger, earningsPopup);
  useEarningsPosition(panel === 'profile', profileTrigger, profilePopup, { minWidth: 0 });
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
  const hasConfirmedValues = Boolean(earningsState?.hasLoaded && summary.status === 'available');
  const triggerValueText = hasConfirmedValues ? totalEarningsFormatted : !online ? 'Offline' : earningsError ? 'Unavailable' : isInitialLoading ? 'Loading…' : totalEarningsFormatted;
  const earningsStatus = !online
    ? hasConfirmedValues ? 'Offline. Showing last confirmed earnings.' : 'Offline. Earnings unavailable.'
    : earningsError
      ? hasConfirmedValues ? 'Unable to refresh. Showing last confirmed earnings.' : earningsError
      : isInitialLoading ? 'Loading earnings.' : isRefreshing ? 'Refreshing earnings. Showing last confirmed values.' : '';

  const displayAmount = (paise) => {
    if (!hasConfirmedValues && (!online || earningsError)) return '—';
    if (isInitialLoading) return null;
    if (summary?.status !== 'available') return '—';
    return formatInrFromPaise(paise);
  };
  const earningsRows = [
    { label: 'Withdrawn', Icon: WithdrawnIcon, tone: 'withdrawn', value: displayAmount(summary.redeemedPaise) },
    { label: 'Approved', description: 'Available balance', Icon: ApprovedIcon, tone: 'available', value: displayAmount(summary.approvedPaise) },
    { label: 'Pending', description: 'Pending commission', Icon: PendingCommissionIcon, tone: 'pending', value: displayAmount(summary.pendingCommissionPaise) },
  ];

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
          ref={earningsTrigger}
          aria-label={`Total earnings: ${triggerValueText}`}
          aria-expanded={panel === 'earnings'}
          aria-controls={panel === 'earnings' ? earningsId : undefined}
          aria-describedby={earningsStatus ? earningsStatusId : undefined}
          title={earningsStatus || `Total earnings: ${triggerValueText}`}
          onClick={(e) => togglePanel('earnings', e)}
        >
          <EarningsWalletIcon />
          <span className="af-earnings-trigger-label">Earnings</span>
          <strong className="af-earnings-total">{triggerValueText}</strong>
          <HeaderChevron />
        </button>
        <span id={earningsStatusId} className="af-sr" role="status">{earningsStatus}</span>

        {panel === 'earnings' && (
          <div ref={earningsPopup} id={earningsId} className="af-popover af-popover-earnings" role="region" aria-label="Earnings breakdown"
            aria-busy={isInitialLoading || isRefreshing} aria-describedby={earningsStatus ? earningsStatusId : undefined}>
            <dl className="af-earnings-rows">
              {earningsRows.map(({ label, description, Icon, tone, value }) => (
                <div className={`af-earnings-row${value?.length > 14 ? ' af-earnings-row--wide' : ''}`} key={tone}>
                  <dt className="af-earnings-label">
                    <span className={`af-earnings-icon af-earnings-icon--${tone}`}><Icon size={24} strokeWidth={2.25} aria-hidden="true" /></span>
                    <span aria-label={description ? `${label}: ${description}` : undefined} title={description}>{label}</span>
                  </dt>
                  <dd className="af-earnings-value">
                    {value === null ? <><span className="af-earnings-skeleton" aria-hidden="true" /><span className="af-sr">Loading</span></>
                      : value === '—' ? <><span aria-hidden="true">—</span><span className="af-sr">Unavailable</span></> : value}
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        )}
      </div>

      <div className="af-header-action af-header-notifications">
        <Link className="af-bell-btn" to={affiliatePath('notifications')} onClick={go} aria-label={unread == null ? 'Notifications' : `Notifications, ${unread} unread`}>
          <FilledBellIcon />
          {unread > 0 && <sup className="af-bell-badge">{unread > 99 ? '99+' : unread}</sup>}
        </Link>
      </div>

      <div className="af-header-action af-header-profile">
        <button
          type="button"
          className="af-header-pill-btn af-profile-trigger"
          ref={profileTrigger}
          aria-label="Profile menu"
          aria-expanded={panel === 'profile'}
          onClick={(e) => togglePanel('profile', e)}
        >
          <span className={`af-header-avatar${customAvatar ? ' has-image' : ''}`} aria-hidden="true">
            {customAvatar ? <img src={customAvatar} alt="" /> : <FilledUserIcon />}
          </span>
          <span className="af-profile-label">Profile</span>
          <HeaderChevron />
        </button>
        {panel === 'profile' && (
          <div ref={profilePopup} className="af-popover af-popover-profile" role="menu" aria-label="Profile options">
            <Link className="af-menu-row" role="menuitem" to={affiliatePath('account')} onClick={go}>
              <MyAccountFilledIcon />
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
              <LogoutArrowIcon />
              <span>Logout</span>
            </button>
          </div>
        )}
      </div>
      </div>
    </header>
  );
}
