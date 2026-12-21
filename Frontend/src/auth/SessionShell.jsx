import { useEffect, useRef, useState } from 'react';
import { AppLoading } from '../Components/Loading/LoadingFeedback';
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
      : 'Opening ZayloPe…';

  const hint = !unavailable && slowCheck && status !== 'LOGGING_OUT'
    ? 'Still connecting to ZayloPe. Please wait a moment…'
    : '';

  return (
    <AppLoading
      kind={unavailable ? 'error' : 'startup'}
      label={message}
      hint={hint}
      messageRef={statusRef}
      ariaBusy={!unavailable}
    >
      {children}
    </AppLoading>
  );
}
