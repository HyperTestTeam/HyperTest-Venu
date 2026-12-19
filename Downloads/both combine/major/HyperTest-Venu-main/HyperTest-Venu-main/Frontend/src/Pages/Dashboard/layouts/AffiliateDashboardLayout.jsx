import useCopyLinkNotice from '../affiliate-links/useCopyLinkNotice';
import CopyLinkNotice, { CopyLinkActivityAction } from '../affiliate-links/CopyLinkNotice';
import { authSession } from '../../../auth/session.js';
import { useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate, useNavigationType } from 'react-router-dom';
import AffiliateHeader from '../navigation/AffiliateHeader';
import AffiliateSidebar from '../navigation/AffiliateSidebar';
import useSidebarPreference from '../navigation/useSidebarPreference';
import AffiliateFooter from '../navigation/AffiliateFooter';
import { navigation } from '../routes/affiliateNavigation';
import BrandLogo from '../DashboardCompat';
import AffiliateDialog from '../components/AffiliateDialog';
import WelcomeModal from '../onboarding/WelcomeModal';
import useWelcomeController from '../onboarding/useWelcomeController';
import { useNotificationState } from '../notifications/notificationState';
import '../styles/affiliate-dashboard.css';
import '../styles/affiliate-dashboard-refinements.css';
import '../navigation/sidebar.css';
import { environment } from '../DashboardCompat';
import { ROUTES, affiliatePath } from '../DashboardCompat';
import { getAuthToken } from '../DashboardCompat';
import { affiliateLinkService } from '../services/affiliateLinkService';
import { accountSessionStore, prefetchAccountSession } from '../../MyAccount/accountSessionStore';
import { earningsSessionStore, prefetchEarningsSession } from '../services/earningsSessionStore';
import { getInitialEarningsSummary } from '../services/earningsSummaryService';

export default function AffiliateDashboardLayout() {
  const navigate = useNavigate(); const location = useLocation();
  const navigationType = useNavigationType();
  const auth = useSyncExternalStore(authSession.subscribe, authSession.getSnapshot);
  const [accountProfile, setAccountProfile] = useState(() =>
    auth?.token && auth?.email
      ? accountSessionStore.peekDisplayProfile({ token: auth.token, email: auth.email })?.data || null
      : null,
  );
  const [earningsState, setEarningsState] = useState(() =>
    auth?.token && auth?.email
      ? earningsSessionStore.getEarningsState({ token: auth.token, email: auth.email })
      : { summary: getInitialEarningsSummary(), loading: false, refreshing: false, error: '', hasLoaded: false, lastUpdatedAt: null },
  );
  const hasToken = Boolean(auth?.token);

  const routeKey = `${location.pathname}${location.search}`;
  const [menuState, setMenuState] = useState({ open: false, routeKey: '' });
  const [panelState, setPanelState] = useState({ name: '', routeKey: '' });
  const [search, setSearch] = useState('');
  const notificationSnapshot = useNotificationState({ loadCount: true });
  const [toast, setToast] = useState('');
  useCopyLinkNotice(setToast);
  const [onboard, setOnboard] = useState(null); const header = useRef(null); const main = useRef(null); const dashboardScroll = useRef(null); const panelButton = useRef(null);
  const menu = menuState.open && menuState.routeKey === routeKey && onboard === null;
  const panel = panelState.routeKey === routeKey ? panelState.name : '';
  const setMenu = useCallback(updater => setMenuState(prev => {
    const current = prev.open && prev.routeKey === routeKey;
    const next = typeof updater === 'function' ? updater(current) : Boolean(updater);
    return { open: next, routeKey: next ? routeKey : '' };
  }), [routeKey]);
  const setPanel = useCallback(updater => setPanelState(prev => {
    const current = prev.routeKey === routeKey ? prev.name : '';
    const next = typeof updater === 'function' ? updater(current) : (updater || '');
    return { name: next, routeKey: next ? routeKey : '' };
  }), [routeKey]);
  const sidebarState = useSidebarPreference(setMenu);
  const scrollPositions = useRef(new Map());
  const previousRoute = useRef(null);
  const capturedRoute = useRef(null);
  const captureScrollPosition = event => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const link = event.target.closest?.('a[href]');
    if (!link || (link.target && link.target !== '_self')) return;
    const destination = new URL(link.href, window.location.href);
    if (destination.origin !== window.location.origin || destination.pathname === location.pathname) return;
    scrollPositions.current.set(location.key, window.scrollY);
    capturedRoute.current = location.key;
  };
  useLayoutEffect(() => {
    const positions = scrollPositions.current;
    const scrollOwner = window;
    const previous = previousRoute.current;
    let restorationObserver;
    const restorationEvents = new AbortController();
    if (previous && previous.pathname !== location.pathname && !location.hash) {
      const saved = navigationType === 'POP' ? positions.get(location.key) : null;
      scrollOwner?.scrollTo({ top: saved ?? 0, left: 0, behavior: 'instant' });
      if (saved > 0 && 'ResizeObserver' in window) {
        const currentPosition = () => window.scrollY;
        const stopRestoring = () => {
          restorationObserver?.disconnect();
          restorationEvents.abort();
        };
        if (currentPosition() < saved) {
          restorationObserver = new ResizeObserver(() => {
            scrollOwner?.scrollTo({ top: saved, left: 0, behavior: 'instant' });
            if (currentPosition() >= saved) stopRestoring();
          });
          if (main.current) restorationObserver.observe(main.current);
          for (const type of ['wheel', 'touchstart', 'pointerdown', 'keydown']) {
            window.addEventListener(type, stopRestoring, { signal: restorationEvents.signal, passive: true });
          }
        }
      }
    }
    previousRoute.current = { key: location.key, pathname: location.pathname };
    capturedRoute.current = null;
    return () => {
      restorationObserver?.disconnect();
      restorationEvents.abort();
      if (capturedRoute.current !== location.key) {
        positions.set(location.key, window.scrollY);
      }
    };
  }, [location.key, location.pathname, location.hash, navigationType]);
  const error = hasToken && !environment.demoDashboardEnabled
    ? 'Dashboard access is unavailable until the backend provides authenticated profile and membership APIs.'
    : '';
  useEffect(() => {
    if (!hasToken) {
      navigate(ROUTES.login, { replace: true });
    }
  }, [hasToken, navigate]);
  useEffect(() => { if (!toast) return; const id = setTimeout(() => setToast(''), 4000); return () => clearTimeout(id); }, [toast]);
  useEffect(() => {
    if (!panel) return;
    const outside = e => { if (!header.current?.contains(e.target)) setPanel(''); };
    const key = e => {
      if (e.key === 'Escape') { setPanel(''); panelButton.current?.focus(); }
      if (panel !== 'search' && ['ArrowDown', 'ArrowUp'].includes(e.key)) {
        const items = [...header.current.querySelectorAll('.af-popover a,.af-popover button')];
        if (!items.length) return;
        e.preventDefault();
        const next = items.indexOf(document.activeElement) + (e.key === 'ArrowDown' ? 1 : -1);
        items[(next + items.length) % items.length]?.focus();
      }
    };
    document.addEventListener('pointerdown', outside); document.addEventListener('keydown', key);
    return () => { document.removeEventListener('pointerdown', outside); document.removeEventListener('keydown', key); };
  }, [panel, setPanel]);
  const dismissIntro = () => setOnboard(null);
  const copyText = async text => { try { await navigator.clipboard.writeText(text); setToast('Copied to clipboard'); } catch {setToast('Copy unavailable. Select and copy the link from its preview.');} };
  const logout = async () => {
    await authSession.logout();
    navigate('/login', { replace: true });
  };
  useLayoutEffect(() => {
    if (!auth?.token || !auth?.email?.trim()) return;
    prefetchAccountSession({ token: auth.token, email: auth.email });
    prefetchEarningsSession({ token: auth.token, email: auth.email });
  }, [auth.token, auth.email]);
  useEffect(() => {
    if (!auth?.token || !auth?.email?.trim()) return undefined;
    const unsubProfile = accountSessionStore.subscribe(() => {
      setAccountProfile(accountSessionStore.peekDisplayProfile({ token: auth.token, email: auth.email })?.data || null);
    });
    const unsubEarnings = earningsSessionStore.subscribe(() => {
      setEarningsState(earningsSessionStore.getEarningsState({ token: auth.token, email: auth.email }));
    });
    return () => {
      unsubProfile();
      unsubEarnings();
    };
  }, [auth.token, auth.email]);
  useEffect(() => {
    affiliateLinkService.setAuthContext({
      userId: auth?.email || '',
      isAuthenticated: Boolean(auth && getAuthToken(sessionStorage) && auth?.email?.trim()),
      authResolved: true,
      demoMode: false,
    });
  }, [auth.token, auth.email]);
  const recordAutomaticIntroduction = useWelcomeController({ auth, onboard, setOnboard });
  const togglePanel = (name, event) => { panelButton.current = event.currentTarget; setPanel(panel === name ? '' : name); };
  const go = () => {setMenu(false);setPanel('');setSearch(''); requestAnimationFrame(() => main.current?.focus({ preventScroll: true }));};
  if (!auth) return <div className="af-gate"><BrandLogo/><h1>{error ? 'Dashboard unavailable' : 'Opening your affiliate space…'}</h1><p role="status">{error || 'Checking your sign-in…'}</p><Link to={ROUTES.login}>Back to login</Link></div>;
  const name = (typeof accountProfile?.full_name === 'string' && accountProfile.full_name.trim()) || auth.name || 'Member';
  const email = auth.email; const unread = notificationSnapshot.countStatus === 'ready' || notificationSnapshot.saving ? notificationSnapshot.count : null;
  const membership = (accountProfile?.membership_id || accountProfile?.membership_status || accountProfile?.membership_type)
    ? {
        id: accountProfile.membership_id || '',
        status: accountProfile.membership_status || '',
        type: accountProfile.membership_type || '',
      }
    : null;
  const membershipStatus = membership?.status ? String(membership.status).trim().toUpperCase() : null;
  const nav = <AffiliateSidebar name={name} isActiveMember={membershipStatus === 'ACTIVE'} onNavigate={go} compact={sidebarState.compact} />;
  const outletContext = {
    name,
    email,
    userId: email.trim().toLowerCase(),
    isAuthenticated: Boolean(auth && getAuthToken(sessionStorage) && email.trim()),
    authResolved: Boolean(auth),
    membership,
    copyText,
    notify: setToast,
    mockContentEnabled: environment.mockCatalogEnabled,
    // Keep the affiliate provider mode in the same authenticated outlet
    // context consumed by AffiliateDashboardPage and product cards.
    demoMode: false,
    logout,
    modalBlocked: onboard !== null || menu || Boolean(panel),
    replayIntroduction: () => {
      setPanel('');
      setMenu(false);
      setOnboard(0);
    },
  };
  return (
    <div className="af-app af-sidebar-shell" onClickCapture={captureScrollPosition}>
      <a className="af-skip" href="#affiliate-main">Skip to content</a>
      <AffiliateHeader
        headerRef={header}
        {...{ name, email, membershipStatus, menu, setMenu, search, setSearch, panel, setPanel, navigate, go, togglePanel, unread, logout, earningsState }}
        onRefreshEarnings={() =>
          auth?.token && auth?.email
            ? earningsSessionStore.loadEarnings({ token: auth.token, email: auth.email, force: true }).catch(() => null)
            : Promise.resolve(null)
        }
      />
      <div className="af-dashboard-scroll" ref={dashboardScroll}>
        <div className="af-dashboard-body">
          <aside className="af-sidebar">
            {nav}
          </aside>
          {menu && (
            <AffiliateDialog title="Navigation" className="af-navigation-dialog" hideTitle onClose={() => setMenu(false)}>
              {titleId => (
                <div className="af-drawer" id="af-navigation-drawer">
                  <AffiliateSidebar name={name} isActiveMember={membershipStatus === 'ACTIVE'} onNavigate={go} showBrand isDrawer titleId={titleId} />
                </div>
              )}
            </AffiliateDialog>
          )}
          <main id="affiliate-main" className="af-main" tabIndex={-1} ref={main}>
            <div className="af-page-content">
              <Outlet key={location.pathname} context={outletContext} />
            </div>
          </main>
        </div>
        <div className="af-shared-footer"><AffiliateFooter scrollContainerRef={dashboardScroll} /></div>
      </div>
      <nav className="af-bottom" aria-label="Quick navigation">
        {['dashboard', 'store', 'activity', 'account']
          .map(path => navigation.find(([route]) => route === path))
          .filter(Boolean)
          .map(([path, label, Icon]) => (
            <NavLink
              end
              to={affiliatePath(path)}
              key={path}
              onClick={go}
            >
              <Icon size={20} />
              <span>
                {path === 'converter'
                  ? 'Create Link'
                  : path === 'account'
                    ? 'Profile'
                    : label.replace('My ', '').replace('Zaylo ', '')}
              </span>
            </NavLink>
          ))}
      </nav>
      {toast && <div role="status" className={`af-toast${typeof toast === 'object' ? ' af-copy-notice' : ''}`}>{typeof toast === 'string' ? toast : <><CopyLinkNotice />{toast.confirmed && <CopyLinkActivityAction />}</>}</div>}
      {onboard !== null && <WelcomeModal onClose={dismissIntro} onOpened={recordAutomaticIntroduction} campaign={onboard?.kind === 'campaign' ? onboard.campaign : null} />}
    </div>
  );
}
