const AVATAR_EVENT = 'zaylope-avatar-updated';

function avatarKey() {
  const email = (sessionStorage.getItem('zaylopeEmail') || 'guest').trim().toLowerCase();
  return `zaylopeAvatar:${email}`;
}

function genderKey() {
  const email = (sessionStorage.getItem('zaylopeEmail') || 'guest').trim().toLowerCase();
  return `zaylopeGender:${email}`;
}

export function getSavedAvatar() {
  try {
    return localStorage.getItem(avatarKey()) || '';
  } catch {
    return '';
  }
}

export function getSavedGender() {
  try {
    return localStorage.getItem(genderKey()) || 'Male';
  } catch {
    return 'Male';
  }
}

export function setSavedGender(gender) {
  try {
    localStorage.setItem(genderKey(), gender === 'Female' ? 'Female' : 'Male');
  } catch {
    // ignore storage errors
  }
  window.dispatchEvent(new Event(AVATAR_EVENT));
}

export function setSavedAvatar(dataUrl) {
  try {
    if (dataUrl) {
      localStorage.setItem(avatarKey(), dataUrl);
    } else {
      localStorage.removeItem(avatarKey());
    }
  } catch {
    // ignore storage errors
  }
  window.dispatchEvent(new Event(AVATAR_EVENT));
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
        const side = Math.min(img.width, img.height);
        const sx = Math.floor((img.width - side) / 2);
        const sy = Math.floor((img.height - side) / 2);
        const target = Math.min(maxSize, side);
        const canvas = document.createElement('canvas');
        canvas.width = target;
        canvas.height = target;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, sx, sy, side, side, 0, 0, target, target);
        resolve(canvas.toDataURL('image/jpeg', 0.88));
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}
