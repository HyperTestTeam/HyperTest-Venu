import { useState } from 'react';
import { useProfilePhotoState } from './profilePhotoService';
import defaultAvatar from '../../assets/profile/default-avatar.svg';
import './profile-photo.css';

export default function UserAvatar({ alt = 'Profile avatar' }) {
  const { mode, url } = useProfilePhotoState();
  const [failedUrl, setFailedUrl] = useState('');

  if (mode === 'loading') {
    return (
      <span
        className="zp-avatar-skeleton"
        role="status"
        aria-label="Loading profile photo"
      />
    );
  }

  const activeSrc = url && failedUrl !== url ? url : defaultAvatar;
  return (
    <img
      src={activeSrc}
      alt={alt}
      onError={() => { if (url) setFailedUrl(url); }}
      decoding="async"
      style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: '50%', display: 'block' }}
    />
  );
}
