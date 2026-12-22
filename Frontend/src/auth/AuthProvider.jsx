import { useEffect, useSyncExternalStore } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import SessionShell from './SessionShell';
import SectionSkeleton from '../Components/Loading/SectionSkeleton';
import { authSession } from './session.js';
import { onboardingRequired, safeReturnPath } from './contract.js';
import './auth.css';
export function AuthProvider({ children }) {
  useEffect(() => { void authSession.restore(); }, []);
  return children;
}
const useAuth = () => useSyncExternalStore(authSession.subscribe, authSession.getSnapshot);
function SessionStatus({ status, initializationReason, unavailable, returnTo, path }) {
  const navigate = useNavigate();
  const actions = unavailable && <div className="auth-shell-actions"><button onClick={() => authSession.restore({ force: true })}>Try again</button><Link to="/">Back to Home</Link><Link to="/login" state={{ returnTo }}>Go to login</Link><button onClick={() => { void authSession.logout().then(() => navigate('/login', { replace: true })); }}>Sign out on this device</button></div>;
  if (path === '/register') return <main className="auth-registration-loading" aria-busy={!unavailable}><p role="status">{unavailable ? 'We’re having trouble connecting. Please check your connection and try again.' : 'Opening your registration details…'}</p>{actions}<SectionSkeleton kind="membership" label="Loading registration details" count={2} /></main>;
  return <SessionShell status={status} initializationReason={initializationReason} unavailable={unavailable}>{actions}</SessionShell>;
}
export function AuthGate({ children, protectedRoute = false, loadingFallback }) {
  const auth = useAuth();
  const location = useLocation();
  const confirmed = auth.status === 'AUTHENTICATED' || (auth.status === 'REFRESHING' && auth.profile);
  const isLoginRoute = location.pathname === '/login';
  // The public homepage never depends on a protected API or redirects after background restoration.
  if (location.pathname === '/' || (!protectedRoute && !isLoginRoute && location.pathname !== '/register' && !confirmed)) return children;
  if (!confirmed && ['INITIALIZING', 'REFRESHING', 'LOGGING_OUT'].includes(auth.status)) {
    if (loadingFallback !== undefined) return loadingFallback;
    return <SessionStatus status={auth.status} initializationReason={auth.initializationReason} path={location.pathname} returnTo={safeReturnPath(location.pathname + location.search + location.hash)} />;
  }
  if (!confirmed && auth.status === 'TEMPORARILY_UNAVAILABLE' && !isLoginRoute) {
    return <SessionStatus status={auth.status} unavailable path={location.pathname} returnTo={safeReturnPath(location.pathname + location.search + location.hash)} />;
  }
  if (confirmed) {
    if (onboardingRequired(auth.profile)) {
      if (location.pathname !== '/register') return <Navigate to="/register" replace state={{ googleOnboarding: true }} />;
    } else if (!protectedRoute) {
      return <Navigate to={safeReturnPath(location.state?.returnTo)} replace />;
    }
  } else if (protectedRoute) {
    return <Navigate to="/login" replace state={{ returnTo: safeReturnPath(location.pathname + location.search + location.hash), expired: auth.status === 'UNAUTHENTICATED' }} />;
  }
  return children;
}
