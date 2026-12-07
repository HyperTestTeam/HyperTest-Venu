import { useEffect, useRef, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import AffiliateDialog from '../components/AffiliateDialog';
import WelcomeModal from '../onboarding/WelcomeModal';
import { initialNotifications } from '../notifications/notificationMockData';
import AffiliateFooter from '../navigation/AffiliateFooter';
import AffiliateHeader from '../navigation/AffiliateHeader';
import AffiliateSidebar from '../navigation/AffiliateSidebar';
import { navigation } from '../routes/affiliateNavigation';
import '../styles/affiliate-dashboard.css';
import '../styles/affiliate-dashboard-refinements.css';
import { affiliateLinkService } from '../services/affiliateLinkService';

export default function DashboardPreviewLayout() {
  const navigate = useNavigate();
  const location = useLocation();
  const [menu, setMenu] = useState(false);
  const [panel, setPanel] = useState('');
  const [search, setSearch] = useState('');
  const [notifications, setNotifications] = useState(initialNotifications);
  const [toast, setToast] = useState('');
  const [onboard, setOnboard] = useState(null);
  const header = useRef(null);
  const main = useRef(null);
  const panelButton = useRef(null);

  useEffect(() => {
    if (!toast) return undefined;
    const timer = setTimeout(() => setToast(''), 4000);
    return () => clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    if (!panel) return undefined;
    const outside = event => {
      if (!header.current?.contains(event.target)) setPanel('');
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
  }, [panel]);

  const go = () => {
    setMenu(false);
    setPanel('');
    setSearch('');
    requestAnimationFrame(() => main.current?.focus());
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
  const unread = notifications.filter(notification => !notification.read).length;
  const sidebar = <AffiliateSidebar name={name} onNavigate={go} />;
  const outletContext = {
    name,
    email,
    userId: email.trim().toLowerCase(),
    isAuthenticated: true,
    authResolved: true,
    membership: null,
    notifications,
    setNotifications,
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
    <div className="af-app">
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
          notifications,
          setNotifications,
          logout,
          demoMode: true,
        }}
      />
      <div className="af-dashboard-scroll">
        <div className="af-dashboard-body">
          <aside className="af-sidebar">{sidebar}</aside>
          {menu && (
            <AffiliateDialog title="Explore ZayloPe" className="af-navigation-dialog" onClose={() => setMenu(false)}>
              <div className="af-drawer"><AffiliateSidebar name={name} onNavigate={go} showBrand /></div>
            </AffiliateDialog>
          )}
          <main id="affiliate-main" className="af-main" tabIndex={-1} ref={main}>
            <div className="af-page-content">
              <p className="af-demo-note" role="status">
                <span className="af-status-dot" aria-hidden="true" />
                Development preview: sample data only. Membership, payments, earnings, and account changes are not connected.
              </p>
              <Outlet key={location.pathname} context={outletContext} />
            </div>
          </main>
        </div>
        <div className="af-shared-footer"><AffiliateFooter /></div>
      </div>
      <nav className="af-bottom" aria-label="Quick navigation">
        {['dashboard', 'store', 'converter', 'activity', 'account']
          .map(path => navigation.find(([route]) => route === path))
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
      {toast && <div role="status" className="af-toast">{toast}</div>}
      {onboard !== null && <WelcomeModal onClose={() => setOnboard(null)} />}
    </div>
  );
}
