import { useEffect, useState } from 'react';
import {
  getSavedAvatar,
  getSavedGender,
  subscribeAvatarChange,
} from './avatarStorage';

function MaleAvatarSvg() {
  return (
    <svg viewBox="0 0 80 80" fill="none" xmlns="http://www.w3.org/2000/svg" style={{ width: '100%', height: '100%', display: 'block' }}>
      <circle cx="40" cy="40" r="40" fill="#e8f6ee" />
      <path d="M26 26C26 17.5 32.5 13 40 13C47.5 13 54 17.5 54 26V29H26V26Z" fill="#064e3b" />
      <circle cx="40" cy="31" r="12" fill="#007c59" />
      <path d="M27 27C29 20 35 17 41 17C47 17 51 20 53 26C49 22.5 44 21.5 39 22C34 22.5 30 24.5 27 27Z" fill="#064e3b" />
      <path d="M17 66C20.5 53 29.5 47 40 47C50.5 47 59.5 53 63 66C56.8 72.5 48.8 76 40 76C31.2 76 23.2 72.5 17 66Z" fill="#007c59" />
    </svg>
  );
}

function FemaleAvatarSvg() {
  return (
    <svg viewBox="0 0 80 80" fill="none" xmlns="http://www.w3.org/2000/svg" style={{ width: '100%', height: '100%', display: 'block' }}>
      <circle cx="40" cy="40" r="40" fill="#e8f6ee" />
      <path d="M22 36C22 21 29.5 13 40 13C50.5 13 58 21 58 36V48C58 50.5 55.5 52 53 52H27C24.5 52 22 50.5 22 48V36Z" fill="#064e3b" />
      <circle cx="40" cy="32" r="11.5" fill="#007c59" />
      <path d="M27 29C29.5 21 35 18 40 18C45 18 50.5 21 53 29C49.5 25 45 23.5 40 23.5C35 23.5 30.5 25 27 29Z" fill="#064e3b" />
      <path d="M17 66C20.8 53.5 29.5 48 40 48C50.5 48 59.2 53.5 63 66C56.8 72.5 48.8 76 40 76C31.2 76 23.2 72.5 17 66Z" fill="#007c59" />
    </svg>
  );
}

export default function UserAvatar({ genderOverride, alt = 'Profile avatar' }) {
  const [customUrl, setCustomUrl] = useState(getSavedAvatar);
  const [savedGender, setSavedGender] = useState(getSavedGender);

  useEffect(() => {
    return subscribeAvatarChange(() => {
      setCustomUrl(getSavedAvatar());
      setSavedGender(getSavedGender());
    });
  }, []);

  if (customUrl) {
    return (
      <img
        src={customUrl}
        alt={alt}
        style={{
          width: '100%',
          height: '100%',
          minWidth: '100%',
          minHeight: '100%',
          aspectRatio: '1 / 1',
          objectFit: 'cover',
          borderRadius: '50%',
          display: 'block',
        }}
      />
    );
  }

  const effectiveGender = genderOverride || savedGender;
  return effectiveGender === 'Female' ? <FemaleAvatarSvg /> : <MaleAvatarSvg />;
}
