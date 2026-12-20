import { useEffect, useRef, useState } from 'react';
import BrandLogo from '../Components/BrandLogo/BrandLogo';
import SectionSkeleton, { Skeleton } from '../Components/Loading/SectionSkeleton';
import './auth.css';

// Only neutral placeholders: no authenticated layout, account cache, avatar or private request is mounted here.
export default function SessionShell({ path, unavailable = false, children }) {
  const [stillChecking, setStillChecking] = useState(false);
  const status = useRef(null);
  useEffect(() => { if (unavailable) status.current?.focus(); }, [unavailable]);
  useEffect(() => {
    const timer = setTimeout(() => setStillChecking(true), 1000);
    return () => clearTimeout(timer);
  }, []);
  const section = path.split('/')[2] || '';
  return <div className="auth-dashboard-shell" aria-busy={!unavailable}>
    <header className="auth-shell-header"><BrandLogo /><div aria-hidden="true"><Skeleton /><Skeleton className="zp-loading-short" /></div></header>
    <div className="auth-shell-body">
      <aside className="auth-shell-sidebar" aria-label="Account placeholders"><SectionSkeleton kind="membership" label="Loading member information and membership" count={1} /><div className="auth-shell-nav" aria-hidden="true">{Array.from({ length: 8 }, (_, i) => <Skeleton key={i} />)}</div></aside>
      <main className="auth-shell-main">
        <div ref={status} tabIndex={-1} className="auth-shell-status" role="status">{unavailable ? 'We’re having trouble connecting. Please check your connection and try again.' : stillChecking ? 'Securely verifying your account. This may take a moment…' : 'Opening your dashboard…'}</div>
        {children}
        {section === 'earnings' ? <div className="auth-shell-earnings"><div className="auth-shell-earnings-heading" aria-hidden="true"><Skeleton className="zp-loading-title" /><Skeleton className="zp-loading-short" /></div><SectionSkeleton kind="summary" label="Loading earnings and Coupon Coins" count={2} /><SectionSkeleton kind="metrics" label="Loading earnings summary" count={4} /><SectionSkeleton kind="notifications" label="Loading earnings history" count={3} /></div>
          : section === 'account' ? <SectionSkeleton kind="membership" label="Loading account details" count={2} />
          : section === 'notifications' ? <SectionSkeleton kind="notifications" label="Loading notifications" count={5} />
          : section === 'learning' ? <SectionSkeleton kind="learning" label="Loading Learning Centre" count={4} />
          : section === 'member-rewards' ? <SectionSkeleton label="Loading member rewards" count={4} />
          : section && section !== 'dashboard' ? <SectionSkeleton label="Loading product catalog" count={6} />
          : <><div className="auth-shell-banner" aria-hidden="true"><div className="auth-shell-promotion-track"><Skeleton /><Skeleton /><Skeleton /><Skeleton /></div><Skeleton className="auth-shell-carousel-controls" /></div><SectionSkeleton kind="learning" label="Loading Learning Centre" /><SectionSkeleton label="Loading trending Zaylo products" /><SectionSkeleton label="Loading flash deals" /></>}
      </main>
    </div>
    <div className="auth-shell-bottom" aria-hidden="true">{Array.from({ length: 4 }, (_, i) => <Skeleton key={i} />)}</div>
  </div>;
}
