import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { googleButtonWidth, initializeGoogleIdentity, loadGoogleIdentity, registerGoogleHandler } from './googleIdentity';

export default function GoogleSignInButton({ onSuccess, onError, text = 'continue_with', shape = 'pill', size = 'large', theme = 'outline' }) {
  const container = useRef(null);
  const latest = useRef({ onSuccess, onError });
  const clientId = String(import.meta.env.VITE_GOOGLE_CLIENT_ID || '').trim();
  const isMissingConfig = !clientId || clientId === 'local-dev-google-client-id';
  const [error, setError] = useState(() =>
    isMissingConfig
      ? 'Google sign-in requires a valid VITE_GOOGLE_CLIENT_ID in Frontend/.env.'
      : '',
  );
  useLayoutEffect(() => { latest.current = { onSuccess, onError }; }, [onSuccess, onError]);
  useEffect(() => {
    if (isMissingConfig) return undefined;
    let active = true;
    let observer;
    const host = container.current;
    const registration = registerGoogleHandler(latest);
    loadGoogleIdentity().then(api => {
      if (!active) return;
      initializeGoogleIdentity(api, clientId);
      let renderedWidth = 0;
      const render = () => {
        const available = host.getBoundingClientRect().width;
        if (!active || available < 1) return;
        const width = googleButtonWidth(available);
        if (width === renderedWidth) return;
        renderedWidth = width;
        host.replaceChildren();
        api.renderButton(host, { type: 'standard', text, shape, size, theme, width, click_listener: registration.click });
      };
      observer = new ResizeObserver(render);
      observer.observe(host);
      render();
    }).catch(() => { if (active) setError('Google sign-in is unavailable. Please try again later.'); });
    return () => { active = false; registration.release(); observer?.disconnect(); host.replaceChildren(); };
  }, [clientId, isMissingConfig, text, shape, size, theme]);
  return (
    <div style={{ width: '100%', maxWidth: 400, minWidth: 0, marginInline: 'auto' }}>
      {!isMissingConfig && <div ref={container} style={{ width: '100%', minHeight: 44 }} />}
      {error && <p role="status" style={{ margin: '6px 0 0', fontSize: 13, color: '#b91c1c', textAlign: 'center' }}>{error}</p>}
    </div>
  );
}
