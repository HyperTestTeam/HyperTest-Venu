import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import AffiliateHeader from '../navigation/AffiliateHeader';
import AffiliateSidebar from '../navigation/AffiliateSidebar';
import AffiliateFooter from '../navigation/AffiliateFooter';
import { navigation } from '../routes/affiliateNavigation';
import BrandLogo from '../DashboardCompat';
import AffiliateDialog from '../components/AffiliateDialog';
import WelcomeModal from '../onboarding/WelcomeModal';
import '../styles/affiliate-dashboard.css';
import '../styles/affiliate-dashboard-refinements.css';
import { environment } from '../DashboardCompat';
import { ROUTES, affiliatePath } from '../DashboardCompat';
import { clearAuthSession, getAuthToken } from '../DashboardCompat';

export default function AffiliateDashboardLayout() {
  const navigate = useNavigate(); const location = useLocation();
  const [auth] = useState(() => {
    if (!environment.demoDashboardEnabled || !getAuthToken(sessionStorage)) return null;
    return {
      name: sessionStorage.getItem('zaylopeUserName')?.trim() || '',
      email: sessionStorage.getItem('zaylopeEmail')?.trim() || '',
    };
  });
  const [hasToken] = useState(() => Boolean(getAuthToken(sessionStorage)));
  const [menu, setMenu] = useState(false); const [panel, setPanel] = useState(''); const [search, setSearch] = useState('');
  const [notifications, setNotifications] = useState([]); const [toast, setToast] = useState('');
  const [onboard, setOnboard] = useState(null); const header = useRef(null); const sidebar = useRef(null); const main = useRef(null); const panelButton = useRef(null);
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
  }, [panel]);
  const dismissIntro = () => setOnboard(null);
  const copyText = async text => { try { await navigator.clipboard.writeText(text); setToast('Copied to clipboard'); } catch {setToast('Copy unavailable. Select and copy the link from its preview.');} };
  const logout = () => {
    clearAuthSession(sessionStorage);
    navigate(ROUTES.login,{replace:true});
  };
  const togglePanel = (name, event) => { panelButton.current = event.currentTarget; setPanel(panel === name ? '' : name); };
  const go = () => {setMenu(false);setPanel('');setSearch(''); requestAnimationFrame(() => main.current?.focus());};
  if (!auth) return <div className="af-gate"><BrandLogo/><h1>{error ? 'Dashboard unavailable' : 'Opening your affiliate space…'}</h1><p role="status">{error || 'Checking your sign-in…'}</p><Link to={ROUTES.login}>Back to login</Link></div>;
  const name = auth.name || 'Member'; const email = auth.email; const unread = notifications.filter(n => !n.read).length;
  const nav = <AffiliateSidebar name={name} onNavigate={go}/>;
  const outletContext = {
    name,
    email,
    membership: null,
    notifications,
    setNotifications,
    copyText,
    notify: setToast,
    mockContentEnabled: environment.mockCatalogEnabled,
    logout,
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
        {...{ name, email, membershipStatus: null, menu, setMenu, search, setSearch, panel, setPanel, navigate, go, togglePanel, unread, notifications, setNotifications, logout }}
      />
      <div className="af-dashboard-scroll">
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
            <AffiliateDialog title="Explore ZayloPe" onClose={() => setMenu(false)}>
              <div className="af-drawer">{nav}</div>
            </AffiliateDialog>
          )}
          <main id="affiliate-main" className="af-main" tabIndex={-1} ref={main}>
            <div className="af-page-content">
              {environment.mockCatalogEnabled && (
                <p className="af-demo-note" role="status">
                  <span className="af-status-dot" aria-hidden="true" />
                  Development sample content enabled. Account, membership and earnings data remain live.
                </p>
              )}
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
      {onboard !== null && <WelcomeModal onClose={dismissIntro} />}
    </div>
  );
}
