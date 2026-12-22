import { Suspense, useCallback, useLayoutEffect, useState, useSyncExternalStore } from 'react';
import { AppLoading } from '../Components/Loading/LoadingFeedback';
import { AuthGate } from './AuthProvider';
import { authSession } from './session';

function DashboardReady({ children, onReady }) {
  // Commit only after the lazy shell is ready; remove the loader before paint.
  useLayoutEffect(onReady, [onReady]);
  return children;
}

export default function DashboardStartup({ children }) {
  const auth = useSyncExternalStore(authSession.subscribe, authSession.getSnapshot);
  const [ready, setReady] = useState(false);
  const markReady = useCallback(() => { setReady(true); }, []);
  const confirmed = auth.status === 'AUTHENTICATED' || (auth.status === 'REFRESHING' && auth.profile);
  const initializing = !confirmed && ['INITIALIZING', 'REFRESHING', 'LOGGING_OUT'].includes(auth.status);

  return <>
    {(initializing || (confirmed && !ready)) && <AppLoading label={auth.status === 'LOGGING_OUT' ? 'Signing out…' : undefined} />}
    <Suspense fallback={null}>
      <AuthGate protectedRoute loadingFallback={null}>
        <DashboardReady onReady={markReady}>{children}</DashboardReady>
      </AuthGate>
    </Suspense>
  </>;
}
