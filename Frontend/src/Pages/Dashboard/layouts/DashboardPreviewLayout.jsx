import useCopyLinkNotice from '../affiliate-links/useCopyLinkNotice';
import CopyLinkNotice from '../affiliate-links/CopyLinkNotice';
import { useCallback, useEffect, useRef, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Suspense } from 'react';
import ZayloPeLoader from '../../../Components/ZayloPeLoader';
import getRouteLoadingMessage from '../../../Components/Loading/routeLoadingMessage';
import AffiliateDialog from '../components/AffiliateDialog';
import WelcomeModal from '../onboarding/WelcomeModal';
import { useNotificationState } from '../notifications/notificationState';
import AffiliateFooter from '../navigation/AffiliateFooter';
import AffiliateHeader from '../navigation/AffiliateHeader';
import AffiliateSidebar from '../navigation/AffiliateSidebar';
import useSidebarPreference from '../navigation/useSidebarPreference';
import { navigation } from '../routes/affiliateNavigation';
import '../styles/affiliate-dashboard.css';
import '../styles/affiliate-dashboard-refinements.css';
import '../navigation/sidebar.css';
import { affiliateLinkService } from '../services/affiliateLinkService';

export default function DashboardPreviewLayout() {
  const navigate = useNavigate();
  const location = useLocation();
  const routeKey = `${location.pathname}${location.search}`;
  const [menuState, setMenuState] = useState({ open: false, routeKey: '' });
  const [panelState, setPanelState] = useState({ name: '', routeKey: '' });
  const [search, setSearch] = useState('');
  const [toast, setToast] = useState('');
  useCopyLinkNotice(setToast);
  const [onboard, setOnboard] = useState(null);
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
  const header = useRef(null);
  const main = useRef(null);
  const dashboardScroll = useRef(null);
  const panelButton = useRef(null);

  useEffect(() => {
    if (typeof toast !== 'string' || !toast) return undefined;
    const timer = setTimeout(() => setToast(''), 4000);
    return () => clearTimeout(timer);
  }, [toast]);
  const dismissCopyToast = useCallback(() => setToast(current => (
    current && typeof current === 'object' ? '' : current
  )), []);

  useEffect(() => {
    if (!panel) return undefined;
    const outside = event => {
      const boundary = panel === 'earnings' ? header.current?.querySelector('.af-header-earnings') : header.current;
      if (!boundary?.contains(event.target)) setPanel('');
    };
    const onKeyDown = event => {
      if (event.key === 'Escape') {
        setPanel('');
        panelButton.current?.focus();
      }
    };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [panel, setPanel]);

  const go = () => {
    setMenu(false);
    setPanel('');
    setSearch('');
    requestAnimationFrame(() => main.current?.focus({ preventScroll: true }));
  };
  const togglePanel = (name, event) => {
    panelButton.current = event.currentTarget;
    setPanel(current => current === name ? '' : name);
  };
  const copyText = async text => {
    try {
      await navigator.clipboard.writeText(text);
      setToast('Copied sample link');
    } catch {
      setToast('Copy unavailable. Select and copy the link from its preview.');
    }
  };
  const logout = () => setToast('Sign-out is not available in the development preview.');
  const name = 'Preview Member';
  const email = 'preview@example.test';
  useEffect(() => {
    affiliateLinkService.setAuthContext({
      userId: email,
      isAuthenticated: true,
      authResolved: true,
      demoMode: true,
    });
  }, [email]);
  const notificationSnapshot = useNotificationState({ loadCount: true });
  const unread = notificationSnapshot.countStatus === 'ready' || notificationSnapshot.saving ? notificationSnapshot.count : null;
  const sidebar = <AffiliateSidebar name={name} onNavigate={go} compact={sidebarState.compact} />;
  const outletContext = {
    name,
    email,
    userId: email.trim().toLowerCase(),
    isAuthenticated: true,
    authResolved: true,
    membership: null,
    copyText,
    notify: setToast,
    logout,
    demoMode: true,
    modalBlocked: onboard !== null || menu || Boolean(panel),
    replayIntroduction: () => {
      setPanel('');
      setMenu(false);
      setOnboard(0);
    },
  };

  return (
    <div className="af-app af-sidebar-shell">
      <a className="af-skip" href="#affiliate-main">Skip to content</a>
      <AffiliateHeader
        headerRef={header}
        {...{
          name,
          email,
          membershipStatus: null,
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
          demoMode: true,
        }}
      />
      <div className="af-dashboard-scroll" ref={dashboardScroll}>
        <div className="af-dashboard-body">
          <aside className="af-sidebar">{sidebar}</aside>
          {menu && (
            <AffiliateDialog title="Navigation" className="af-navigation-dialog" hideTitle onClose={() => setMenu(false)}>
              {titleId => (
                <div className="af-drawer" id="af-navigation-drawer">
                  <AffiliateSidebar name={name} onNavigate={go} showBrand isDrawer titleId={titleId} />
                </div>
              )}
            </AffiliateDialog>
          )}
          <main id="affiliate-main" className="af-main" tabIndex={-1} ref={main}>
            <div className="af-page-content">
              <p className="af-demo-note" role="status">
                <span className="af-status-dot" aria-hidden="true" />
                Development preview: sample data only. Membership, payments, earnings, and account changes are not connected.
              </p>
              <Suspense fallback={<ZayloPeLoader scope="content" label={getRouteLoadingMessage(location.pathname)} />}>
                <Outlet key={location.pathname} context={outletContext} />
              </Suspense>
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
            <NavLink end to={`/dashboard-preview/${path}`} key={path} onClick={go}>
              <Icon size={20} aria-hidden="true" />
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
      {typeof toast === 'string' && toast && <div role="status" className="af-toast">{toast}</div>}
      {typeof toast === 'object' && <CopyLinkNotice toast={toast} onDismiss={dismissCopyToast} />}
      {onboard !== null && <WelcomeModal onClose={() => setOnboard(null)} />}
    </div>
  );
}
