import { useState } from 'react';
import { useProfilePhoto } from './profilePhotoService';
import defaultAvatar from '../../assets/profile/default-avatar.svg';
export default function UserAvatar({ alt = 'Profile avatar' }) {
  const url = useProfilePhoto();
  const [failed, setFailed] = useState('');
  return <img src={url && failed !== url ? url : defaultAvatar} alt={alt} onError={() => setFailed(url)} decoding="async"
    style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: '50%', display: 'block' }} />;
}
