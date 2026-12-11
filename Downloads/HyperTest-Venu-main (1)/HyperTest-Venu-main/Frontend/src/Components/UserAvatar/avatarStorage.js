import { getStoredAuthValue } from '../../Services/authSession';

const AVATAR_EVENT = 'zaylope-avatar-updated';

function profileEmail() {
  return (getStoredAuthValue('zaylopeEmail') || 'guest').trim().toLowerCase();
}

function avatarJsonKey() {
  return `zaylopeAvatarJson:${profileEmail()}`;
}

function legacyAvatarKey() {
  return `zaylopeAvatar:${profileEmail()}`;
}

function legacyGenderKey() {
  return `zaylopeGender:${profileEmail()}`;
}

function readAvatarJson() {
  try {
    const raw = localStorage.getItem(avatarJsonKey());
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') return parsed;
    }
  } catch {
    // fallback to legacy keys
  }
  try {
    return {
      avatar: localStorage.getItem(legacyAvatarKey()) || '',
      gender: localStorage.getItem(legacyGenderKey()) || 'Male',
    };
  } catch {
    return { avatar: '', gender: 'Male' };
  }
}

function writeAvatarJson(updates) {
  const current = readAvatarJson();
  const next = {
    ...current,
    ...updates,
    updatedAt: new Date().toISOString(),
  };
  try {
    localStorage.setItem(avatarJsonKey(), JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
  window.dispatchEvent(new Event(AVATAR_EVENT));
}

export function getSavedAvatar() {
  return readAvatarJson().avatar || '';
}

export function getSavedGender() {
  return readAvatarJson().gender === 'Female' ? 'Female' : 'Male';
}

export function setSavedGender(gender) {
  writeAvatarJson({ gender: gender === 'Female' ? 'Female' : 'Male' });
}

export function setSavedAvatar(dataUrl) {
  writeAvatarJson({ avatar: dataUrl || '' });
}

export function subscribeAvatarChange(callback) {
  window.addEventListener(AVATAR_EVENT, callback);
  window.addEventListener('storage', callback);
  return () => {
    window.removeEventListener(AVATAR_EVENT, callback);
    window.removeEventListener('storage', callback);
  };
}

export function resizeImageFile(file, maxSize = 256) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read the selected image.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file.'));
      img.onload = () => {
        const scale = Math.min(maxSize / img.width, maxSize / img.height, 1);
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', 0.85));
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}
