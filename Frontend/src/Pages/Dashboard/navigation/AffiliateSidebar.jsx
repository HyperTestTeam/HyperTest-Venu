import { useEffect, useRef } from 'react';
import BrandLogo from '../../../Components/BrandLogo/BrandLogo';
import { NavLink } from 'react-router-dom';
import { BadgeCheck } from 'lucide-react';
import { affiliatePath } from '../DashboardCompat';
import { navigation } from '../routes/affiliateNavigation';
import UserAvatar from '../../../Components/UserAvatar/UserAvatar';

export default function AffiliateSidebar({
  name,
  isActiveMember = false,
  onNavigate,
  showBrand = false,
  isDrawer = false,
  titleId = null,
}) {
  const navRef = useRef(null);

  useEffect(() => {
    if (!isDrawer) return undefined;
    const scrollActive = () => {
      const activeLink = navRef.current?.querySelector('a.active, a[aria-current="page"]');
      activeLink?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    };
    const frameId = requestAnimationFrame(scrollActive);
    return () => cancelAnimationFrame(frameId);
  }, [isDrawer]);

  return (
    <>
      {showBrand && (
        <header className="af-drawer-header">
          {titleId && <h2 id={titleId} className="af-sr">Explore ZayloPe</h2>}
          <BrandLogo onClick={onNavigate} />
        </header>
      )}
      <div className="af-welcome">
        <div className="af-avatar" aria-hidden="true" style={{ overflow: 'hidden', padding: 0 }}>
          <UserAvatar />
        </div>
        <div className="af-welcome-copy">
          <span>Welcome back</span>
          <strong title={name}>{name}</strong>
          {isActiveMember && (
            <small>
              <BadgeCheck size={14} aria-hidden="true" /> Active Member
            </small>
          )}
        </div>
      </div>

      <nav ref={navRef} aria-label="Affiliate navigation">
        {navigation.map(([path, label, Icon]) => (
          <NavLink key={path} to={affiliatePath(path)} end onClick={onNavigate}>
            <Icon size={20} aria-hidden="true" />
            <span>{label}</span>
          </NavLink>
        ))}
      </nav>

      <div className="af-sidebar-note">
        A little inspiration.
        <br />
        <strong>A world of possibilities.</strong>
      </div>
    </>
  );
}
