import { useEffect, useRef } from 'react';
import { AppLoading } from '../Components/Loading/LoadingFeedback';
import './auth.css';

// Lightweight startup gate: never mounts protected layouts, account data, or premature login forms.
export default function SessionShell({ status = 'INITIALIZING', unavailable = false, children }) {
  const statusRef = useRef(null);

  useEffect(() => {
    if (unavailable) statusRef.current?.focus();
  }, [unavailable]);

  const message = unavailable
    ? 'We’re having trouble connecting. Please check your connection and try again.'
    : status === 'LOGGING_OUT'
      ? 'Signing out…'
      : 'Preparing your workspace...';

  return (
    <AppLoading
      kind={unavailable ? 'error' : 'startup'}
      label={message}
      messageRef={statusRef}
      ariaBusy={!unavailable}
    >
      {children}
    </AppLoading>
  );
}
