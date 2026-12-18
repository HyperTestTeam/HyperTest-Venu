import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { NavLink } from 'react-router-dom';
import { affiliatePath } from '../DashboardCompat';
import { navigationGroups } from '../routes/affiliateNavigation';
import UserAvatar from '../../../Components/UserAvatar/UserAvatar';

export default function AffiliateSidebar({ name = 'Member', onNavigate, isDrawer = false, titleId = null, compact = false }) {
  const navRef = useRef(null);
  const id = useId();
  const [tooltip, setTooltip] = useState(null);
  const showTooltip = (event, label) => {
    if (isDrawer || !compact) return;
    const rect = event.currentTarget.getBoundingClientRect();
    setTooltip({ label, left: rect.right + 8, top: rect.top + rect.height / 2 });
  };
  useEffect(() => {
    if (!isDrawer) return undefined;
    const frame = requestAnimationFrame(() => navRef.current?.querySelector('[aria-current="page"]')?.scrollIntoView({ block: 'nearest' }));
    return () => cancelAnimationFrame(frame);
  }, [isDrawer]);
  useEffect(() => {
    const clear = () => setTooltip(null);
    window.addEventListener('scroll', clear, true);
    window.addEventListener('resize', clear);
    return () => { window.removeEventListener('scroll', clear, true); window.removeEventListener('resize', clear); };
  }, []);
  return <>
    {isDrawer && <div className="af-drawer-header"><h2 id={titleId}>Navigation</h2></div>}
    <div className="af-sidebar-account">
      <span className="af-sidebar-avatar" aria-hidden="true"><UserAvatar /></span>
      <div className="af-sidebar-account-copy"><span className="af-sidebar-greeting">Welcome back</span><strong title={name}>{name}</strong></div>
    </div>
    <nav ref={navRef} id={`${id}-navigation`} className="af-sidebar-navigation" aria-label="Affiliate navigation" onKeyDown={event => { if (event.key === 'Escape') setTooltip(null); }}>
      {navigationGroups.map(group => <section className="af-nav-group" key={group.label} aria-labelledby={`${id}-${group.paths[0]}`}>
        <h3 id={`${id}-${group.paths[0]}`}>{group.label}</h3>
        {group.items.map(([path, label, Icon]) => <NavLink key={path} to={affiliatePath(path)} end={path === 'dashboard'} aria-label={label} aria-describedby={tooltip?.label === label ? `${id}-tooltip` : undefined} onClick={() => { setTooltip(null); onNavigate?.(); }} onMouseEnter={event => showTooltip(event, label)} onMouseLeave={() => setTooltip(null)} onFocus={event => showTooltip(event, label)} onBlur={() => setTooltip(null)}>
          <Icon size={20} strokeWidth={1.75} aria-hidden="true" /><span className="af-nav-label">{label}</span>
        </NavLink>)}
      </section>)}
    </nav>
    {tooltip && compact && !isDrawer && createPortal(<span role="tooltip" id={`${id}-tooltip`} className="af-sidebar-tooltip" style={{ left: tooltip.left, top: tooltip.top }}>{tooltip.label}</span>, document.body)}
  </>;
}
