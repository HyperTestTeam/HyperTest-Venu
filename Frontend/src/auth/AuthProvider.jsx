import { useEffect, useSyncExternalStore } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import BrandLogo from '../Components/BrandLogo/BrandLogo';
import { authSession } from './session.js';
import { onboardingRequired, safeReturnPath } from './contract.js';
import './auth.css';
export function AuthProvider({ children }) {
  useEffect(() => { void authSession.restore(); }, []);
  return children;
}
const useAuth = () => useSyncExternalStore(authSession.subscribe, authSession.getSnapshot);
function SessionStatus({ unavailable, returnTo }) {
  const navigate = useNavigate();
  return <main className="auth-session-status" aria-live="polite"><BrandLogo /><p role="status">{unavailable ? 'Your account is temporarily unavailable. Please check your connection and try again.' : 'Checking your ZAYLOPe session…'}</p>{unavailable && <><button onClick={() => authSession.restore({ force: true })}>Try again</button><Link to="/login" state={{ returnTo }}>Go to login</Link><button onClick={() => { void authSession.logout().then(() => navigate('/login', { replace: true })); }}>Sign out on this device</button></>}</main>;
}
export function AuthGate({ children, protectedRoute = false }) {
  const auth = useAuth();
  const location = useLocation();
  if (auth.status === 'TEMPORARILY_UNAVAILABLE' && !protectedRoute && location.pathname !== '/register') return children;
  const confirmed = auth.status === 'AUTHENTICATED' || (auth.status === 'REFRESHING' && auth.profile);
  if (!confirmed && ['INITIALIZING', 'REFRESHING', 'LOGGING_OUT', 'TEMPORARILY_UNAVAILABLE'].includes(auth.status)) return <SessionStatus unavailable={auth.status === 'TEMPORARILY_UNAVAILABLE'} returnTo={safeReturnPath(location.pathname + location.search + location.hash)} />;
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
