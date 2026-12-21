import { useEffect, useRef, useState } from 'react';
import BrandLogo from '../Components/BrandLogo/BrandLogo';
import { MotionArtwork } from '../Components/Loading/LoadingFeedback';
import './auth.css';

// Lightweight startup gate: never mounts protected layouts, account data, or premature login forms.
export default function SessionShell({ status = 'INITIALIZING', unavailable = false, children }) {
  const [slowCheck, setSlowCheck] = useState(false);
  const statusRef = useRef(null);

  useEffect(() => {
    if (unavailable) statusRef.current?.focus();
  }, [unavailable]);

  useEffect(() => {
    if (unavailable) return undefined;
    const timer = setTimeout(() => setSlowCheck(true), 4000);
    return () => clearTimeout(timer);
  }, [unavailable]);

  const message = unavailable
    ? 'We’re having trouble connecting. Please check your connection and try again.'
    : status === 'LOGGING_OUT'
      ? 'Signing out…'
      : 'Restoring your session…';

  return (
    <main className="auth-session-status" aria-busy={!unavailable}>
      <BrandLogo className="auth-startup-logo" linked={false} />
      <MotionArtwork kind={unavailable ? 'error' : 'startup'} />
      <p ref={statusRef} tabIndex={-1} className="auth-startup-message" role="status" aria-live="polite">
        {message}
      </p>
      {!unavailable && slowCheck && status !== 'LOGGING_OUT' && (
        <p className="auth-startup-hint">Still connecting to ZayloPe. Please wait a moment…</p>
      )}
      {children}
    </main>
  );
}
