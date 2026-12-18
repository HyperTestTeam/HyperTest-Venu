import { useEffect, useRef, useState } from 'react';
import { Camera, Check, Copy, Trash2, Upload, X } from 'lucide-react';
import BrandLogo from '../../Components/BrandLogo/BrandLogo';
import UserAvatar from '../../Components/UserAvatar/UserAvatar';
import { formatProfilePhone } from './profileDisplay';

export default function MembershipCard({ profile, loading, loadError, onRetry, onChangePhoto, photoBusy, hasCustomAvatar, onRemovePhoto }) {
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState('');
  const [photoMenuOpen, setPhotoMenuOpen] = useState(false);
  const timer = useRef();
  const mounted = useRef(false);
  const photoWrapRef = useRef(null);
  const photoTriggerRef = useRef(null);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      clearTimeout(timer.current);
    };
  }, []);

  useEffect(() => {
    if (!photoMenuOpen) return undefined;
    const onPointerDown = (event) => {
      if (photoWrapRef.current && !photoWrapRef.current.contains(event.target)) {
        setPhotoMenuOpen(false);
      }
    };
    const onKeyDown = (event) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        setPhotoMenuOpen(false);
        photoTriggerRef.current?.focus();
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [photoMenuOpen]);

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
        <div className="account-card-avatar-wrap" ref={photoWrapRef}>
          <div className="account-card-avatar" role="img" aria-label="Profile avatar">
            <UserAvatar genderOverride={profile.gender} alt="" />
          </div>
          <button
            ref={photoTriggerRef}
            type="button"
            className="account-photo-trigger"
            aria-label="Change profile photo"
            aria-expanded={photoMenuOpen}
            aria-haspopup="dialog"
            disabled={photoBusy}
            onClick={() => setPhotoMenuOpen(open => !open)}
          >
            <span className="account-photo-trigger-badge" aria-hidden="true">
              <Camera size={15} />
            </span>
          </button>

          {photoMenuOpen && (
            <div className="account-photo-popover" role="dialog" aria-label="Profile photo options">
              <div className="account-photo-popover-head">
                <strong>Profile Photo</strong>
                <button
                  type="button"
                  className="account-photo-close"
                  aria-label="Close photo options"
                  onClick={() => {
                    setPhotoMenuOpen(false);
                    photoTriggerRef.current?.focus();
                  }}
                >
                  <X size={16} aria-hidden="true" />
                </button>
              </div>
              <p className="account-photo-popover-note">
                {photoBusy
                  ? 'Updating photo…'
                  : 'Saved on this device only. Not synced to the server or other devices.'}
              </p>
              <div className="account-photo-popover-actions">
                <button
                  type="button"
                  className="account-photo-action-btn is-primary"
                  disabled={photoBusy}
                  onClick={onChangePhoto}
                >
                  <Upload size={15} aria-hidden="true" />
                  <span>{hasCustomAvatar ? 'Upload new photo' : 'Upload photo'}</span>
                </button>
                {hasCustomAvatar && (
                  <button
                    type="button"
                    className="account-photo-action-btn is-secondary"
                    disabled={photoBusy}
                    onClick={() => {
                      onRemovePhoto();
                      setPhotoMenuOpen(false);
                    }}
                  >
                    <Trash2 size={15} aria-hidden="true" />
                    <span>Remove photo</span>
                  </button>
                )}
              </div>
            </div>
          )}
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
