import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate, useNavigationType } from 'react-router-dom';
import AffiliateHeader from '../navigation/AffiliateHeader';
import AffiliateSidebar from '../navigation/AffiliateSidebar';
import AffiliateFooter from '../navigation/AffiliateFooter';
import { navigation } from '../routes/affiliateNavigation';
import BrandLogo from '../DashboardCompat';
import AffiliateDialog from '../components/AffiliateDialog';
import WelcomeModal from '../onboarding/WelcomeModal';
import useWelcomeController from '../onboarding/useWelcomeController';
import {
  getStoredNotifications,
  saveStoredNotifications,
  subscribeNotifications,
  syncBackendNotifications,
} from '../notifications/notificationStore';
import '../styles/affiliate-dashboard.css';
import '../styles/affiliate-dashboard-refinements.css';
import { environment } from '../DashboardCompat';
import { ROUTES, affiliatePath } from '../DashboardCompat';
import { clearAuthSession, getAuthToken } from '../DashboardCompat';
import { logoutFromServer } from '../../../Services/api';
import {
  getStoredAuthToken,
  readStoredAuthSession,
  subscribeAuthSession,
} from '../../../Services/authSession';
import { affiliateLinkService, clearAffiliateLinkSessionState } from '../services/affiliateLinkService';
import { accountSessionStore, clearAccountSessionState, prefetchAccountSession } from '../../MyAccount/accountSessionStore';
import { clearEarningsSessionState, earningsSessionStore, prefetchEarningsSession } from '../services/earningsSessionStore';
import { getInitialEarningsSummary } from '../services/earningsSummaryService';

export default function AffiliateDashboardLayout() {
  const navigate = useNavigate(); const location = useLocation();
  const navigationType = useNavigationType();
  const [auth, setAuth] = useState(() => {
    const token = getAuthToken(sessionStorage);
    if (!environment.demoDashboardEnabled || !token) return null;
    const stored = readStoredAuthSession();
    return {
      token,
      name: stored.name?.trim() || '',
      email: stored.email?.trim() || '',
    };
  });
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

  useEffect(() => {
    return subscribeAuthSession((eventType) => {
      if (eventType === 'logout') {
        clearAccountSessionState();
        clearEarningsSessionState();
        clearAffiliateLinkSessionState();
        setAuth(null);
        return;
      }
      const token = getStoredAuthToken();
      if (!token) {
        setAuth(null);
        return;
      }
      const stored = readStoredAuthSession();
      setAuth({
        token,
        name: stored.name?.trim() || '',
        email: stored.email?.trim() || '',
      });
    });
  }, []);
  const routeKey = `${location.pathname}${location.search}`;
  const [menuState, setMenuState] = useState({ open: false, routeKey: '' });
  const [panelState, setPanelState] = useState({ name: '', routeKey: '' });
  const [search, setSearch] = useState('');
  const [notifications, setNotificationsState] = useState(() => getStoredNotifications());
  const [toast, setToast] = useState('');

  const setNotifications = useCallback((updater) => {
    setNotificationsState((prev) => {
      const next = typeof updater === 'function' ? updater(prev) : updater;
      saveStoredNotifications(next);
      return next;
    });
  }, []);

  useEffect(() => {
    const unsubscribe = subscribeNotifications((next) => {
      setNotificationsState(next);
    });
    return unsubscribe;
  }, []);

  useEffect(() => {
    if (!hasToken) return undefined;
    const initialTimer = setTimeout(() => {
      if (typeof document === 'undefined' || document.visibilityState === 'visible') {
        syncBackendNotifications();
      }
    }, 1500);
    const interval = setInterval(() => {
      if (typeof document === 'undefined' || document.visibilityState === 'visible') {
        syncBackendNotifications();
      }
    }, 30000);
    return () => {
      clearTimeout(initialTimer);
      clearInterval(interval);
    };
  }, [hasToken]);
  const [onboard, setOnboard] = useState(null); const header = useRef(null); const sidebar = useRef(null); const main = useRef(null); const dashboardScroll = useRef(null); const panelButton = useRef(null);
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
  const scrollPositions = useRef(new Map());
  const previousRoute = useRef(null);
  const capturedRoute = useRef(null);
  const captureScrollPosition = event => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const link = event.target.closest?.('a[href]');
    if (!link || (link.target && link.target !== '_self')) return;
    const destination = new URL(link.href, window.location.href);
    if (destination.origin !== window.location.origin || destination.pathname === location.pathname) return;
    const container = dashboardScroll.current;
    scrollPositions.current.set(location.key, window.matchMedia('(max-width: 600px)').matches ? container?.scrollTop ?? 0 : window.scrollY);
    capturedRoute.current = location.key;
  };
  useLayoutEffect(() => {
    const container = dashboardScroll.current;
    const positions = scrollPositions.current;
    const usesContainer = window.matchMedia('(max-width: 600px)').matches;
    const scrollOwner = usesContainer ? container : window;
    const previous = previousRoute.current;
    let restorationObserver;
    const restorationEvents = new AbortController();
    if (previous && previous.pathname !== location.pathname && !location.hash) {
      const saved = navigationType === 'POP' ? positions.get(location.key) : null;
      scrollOwner?.scrollTo({ top: saved ?? 0, left: 0, behavior: 'instant' });
      if (saved > 0 && 'ResizeObserver' in window) {
        const currentPosition = () => usesContainer ? container?.scrollTop ?? 0 : window.scrollY;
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
        positions.set(location.key, usesContainer ? container?.scrollTop ?? 0 : window.scrollY);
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
    const key = e => { if (e.key === 'Escape') { setPanel(''); panelButton.current?.focus(); } if (['ArrowDown','ArrowUp'].includes(e.key)) { const items = [...header.current.querySelectorAll('.af-popover a,.af-popover button')]; if (!items.length) return; e.preventDefault(); const next = items.indexOf(document.activeElement) + (e.key === 'ArrowDown' ? 1 : -1); items[(next+items.length)%items.length]?.focus(); } };
    document.addEventListener('pointerdown', outside); document.addEventListener('keydown', key);
    return () => { document.removeEventListener('pointerdown', outside); document.removeEventListener('keydown', key); };
  }, [panel, setPanel]);
  const dismissIntro = () => setOnboard(null);
  const copyText = async text => { try { await navigator.clipboard.writeText(text); setToast('Copied to clipboard'); } catch {setToast('Copy unavailable. Select and copy the link from its preview.');} };
  const logout = async () => {
    await logoutFromServer();
    clearAccountSessionState();
    clearEarningsSessionState();
    clearAffiliateLinkSessionState();
    clearAuthSession(sessionStorage);
    navigate(ROUTES.login,{replace:true});
  };
  useLayoutEffect(() => {
    if (!auth?.token || !auth?.email?.trim()) return;
    prefetchAccountSession({ token: auth.token, email: auth.email });
    prefetchEarningsSession({ token: auth.token, email: auth.email });
  }, [auth]);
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
  }, [auth]);
  useEffect(() => {
    affiliateLinkService.setAuthContext({
      userId: auth?.email || '',
      isAuthenticated: Boolean(auth && getAuthToken(sessionStorage) && auth?.email?.trim()),
      authResolved: true,
      demoMode: environment.demoAffiliateLinksEnabled,
    });
  }, [auth]);
  const recordAutomaticIntroduction = useWelcomeController({ auth, onboard, setOnboard });
  const togglePanel = (name, event) => { panelButton.current = event.currentTarget; setPanel(panel === name ? '' : name); };
  const go = () => {setMenu(false);setPanel('');setSearch(''); requestAnimationFrame(() => main.current?.focus({ preventScroll: true }));};
  if (!auth) return <div className="af-gate"><BrandLogo/><h1>{error ? 'Dashboard unavailable' : 'Opening your affiliate space…'}</h1><p role="status">{error || 'Checking your sign-in…'}</p><Link to={ROUTES.login}>Back to login</Link></div>;
  const name = (typeof accountProfile?.full_name === 'string' && accountProfile.full_name.trim()) || auth.name || 'Member';
  const email = auth.email; const unread = notifications.filter(n => !n.read).length;
  const membership = (accountProfile?.membership_id || accountProfile?.membership_status || accountProfile?.membership_type)
    ? {
        id: accountProfile.membership_id || '',
        status: accountProfile.membership_status || '',
        type: accountProfile.membership_type || '',
      }
    : null;
  const membershipStatus = membership?.status ? String(membership.status).trim().toUpperCase() : null;
  const nav = <AffiliateSidebar name={name} isActiveMember={membershipStatus === 'ACTIVE'} onNavigate={go}/>;
  const outletContext = {
    name,
    email,
    userId: email.trim().toLowerCase(),
    isAuthenticated: Boolean(auth && getAuthToken(sessionStorage) && email.trim()),
    authResolved: Boolean(auth),
    membership,
    notifications,
    setNotifications,
    copyText,
    notify: setToast,
    mockContentEnabled: environment.mockCatalogEnabled,
    // Keep the affiliate provider mode in the same authenticated outlet
    // context consumed by AffiliateDashboardPage and product cards.
    demoMode: environment.demoAffiliateLinksEnabled,
    logout,
    modalBlocked: onboard !== null || menu || Boolean(panel),
    replayIntroduction: () => {
      setPanel('');
      setMenu(false);
      setOnboard(0);
    },
  };
  return (
    <div className="af-app" onClickCapture={captureScrollPosition}>
      <a className="af-skip" href="#affiliate-main">Skip to content</a>
      <AffiliateHeader
        headerRef={header}
        {...{ name, email, membershipStatus, menu, setMenu, search, setSearch, panel, setPanel, navigate, go, togglePanel, unread, notifications, setNotifications, logout, earningsState }}
        onRefreshEarnings={() =>
          auth?.token && auth?.email
            ? earningsSessionStore.loadEarnings({ token: auth.token, email: auth.email, force: true }).catch(() => null)
            : Promise.resolve(null)
        }
      />
      <div className="af-dashboard-scroll" ref={dashboardScroll}>
        <div className="af-dashboard-body">
          <aside
            className="af-sidebar"
            ref={node => {
              sidebar.current = node;
              if (node) {
                try {
                  node.scrollTop = Number(sessionStorage.getItem('af-sidebar-scroll') || 0);
                } catch {
                  /* Optional preference. */
                }
              }
            }}
            onScroll={event => {
              try {
                sessionStorage.setItem('af-sidebar-scroll', String(event.currentTarget.scrollTop));
              } catch {
                /* Optional UI preference. */
              }
            }}
          >
            {nav}
          </aside>
          {menu && (
            <AffiliateDialog title="Explore ZayloPe" className="af-navigation-dialog" hideTitle onClose={() => setMenu(false)}>
              {titleId => (
                <div className="af-drawer">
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
        <div className="af-shared-footer"><AffiliateFooter /></div>
      </div>
      <nav className="af-bottom" aria-label="Quick navigation">
        {['dashboard', 'store', 'converter', 'activity', 'account']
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
      {toast && <div role="status" className="af-toast">{toast}</div>}
      {onboard !== null && <WelcomeModal onClose={dismissIntro} onOpened={recordAutomaticIntroduction} campaign={onboard?.kind === 'campaign' ? onboard.campaign : null} />}
    </div>
  );
}
