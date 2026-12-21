import { useEffect, useRef, useState } from 'react';
import { Check, Copy } from 'lucide-react';
import BrandLogo from '../../Components/BrandLogo/BrandLogo';
import UserAvatar from '../../Components/UserAvatar/UserAvatar';
import ProfilePhotoControl, { ProfileArtwork } from '../../Components/UserAvatar/ProfilePhotoControl';
import { formatProfilePhone } from './profileDisplay';

export default function MembershipCard({ profile, loading, loadError, onRetry }) {
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState('');

  const timer = useRef();
  const mounted = useRef(false);



  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      clearTimeout(timer.current);
    };
  }, []);

  async function copy() {
    try {
      await navigator.clipboard.writeText(profile.membershipId);
      if (!mounted.current) return;
      setCopied(true); setCopyError('');
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setCopied(false), 2000);
    } catch {
      if (mounted.current) setCopyError('Copy unavailable. Select and copy your Membership ID manually.');
    }
  }

  return (
    <section className="account-member-card" aria-label="Affiliate membership card">
      <header className="account-card-header">
        <BrandLogo linked={false} tone="on-dark" className="account-card-logo" />
        <span className="account-card-eyebrow">Affiliate Member</span>
      </header>
      <div className="account-card-identity">
        <div className="account-card-details">
          <dl>
            <div className="account-card-id">
              <dt>Membership ID</dt>
              <dd>
                <span className="account-card-id-text">
                  {profile.membershipId || (loading
                    ? <span className="account-skeleton" role="status" aria-label="Loading Membership ID" />
                    : <span className="account-card-unavailable">{loadError ? 'Unable to load' : 'Not provided'}</span>)}
                </span>
                {profile.membershipId && (
                  <button type="button" onClick={copy} aria-label="Copy Membership ID" className="account-copy">
                    {copied ? <Check size={17} aria-hidden="true" /> : <Copy size={17} aria-hidden="true" />}
                  </button>
                )}
              </dd>
            </div>
            <div className="account-card-name">
              <dt>Full name</dt>
              <dd>{profile.name || 'Not provided'}</dd>
            </div>
          </dl>
        </div>
        <div className="account-card-avatar-wrap">
          <div className="account-card-avatar" role="img" aria-label="Profile avatar">
            {loading && !profile.membershipId ? <ProfileArtwork name="profile-loading" size={96} /> : <UserAvatar alt="" />}
          </div>
          <ProfilePhotoControl disabled={loading || Boolean(loadError)} />
        </div>
      </div>
      <dl className="account-card-contact">
        <div>
          <dt>Phone number</dt>
          <dd>{formatProfilePhone(profile.phone) || (loading ? <span className="account-skeleton" aria-label="Loading phone number" /> : 'Not provided')}</dd>
        </div>
        <div>
          <dt>Email address</dt>
          <dd>{profile.email || 'Not provided'}</dd>
        </div>
      </dl>
      {(profile.membershipStatus || profile.membershipType) && (
        <footer className="account-card-footer">
          {profile.membershipStatus && <span><span className="account-status-dot" aria-hidden="true" />{profile.membershipStatus}</span>}
          {profile.membershipType && <span>{profile.membershipType}</span>}
        </footer>
      )}
      <span className="account-copy-status" role="status">{copied ? 'Copied!' : copyError}</span>
      {loadError && <div className="account-card-error" role="alert">{loadError}<button type="button" onClick={onRetry}>Retry account details</button></div>}
      {!profile.membershipId && !loading && !loadError && <div className="account-card-error">Your profile response does not include a Membership ID.<button type="button" onClick={onRetry}>Refresh membership details</button></div>}
    </section>
  );
}
