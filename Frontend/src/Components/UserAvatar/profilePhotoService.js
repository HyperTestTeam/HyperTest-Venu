
import { useEffect, useSyncExternalStore } from 'react';
import API from '../../Services/api.js';
import {
  authVersion,
  readStoredAuthSession,
  subscribeAuthSession,
} from '../../Services/authSession.js';
import {
  accountSessionStore,
  PROFILE_ENDPOINT,
  readAuthSession,
} from '../../Pages/MyAccount/accountSessionStore.js';

const LOCAL_PHOTO_PREFIX = 'zaylope:profile_photo:v1:';
const LOCAL_PHOTO_VERSION = 1;

const LEGACY_KEYS = [
  'zaylopeAvatarJson:',
  'zaylopeAvatar:',
  'zaylopeGender:',
];

const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
const MAX_LOCAL_DATA_URL_CHARS = 350_000;

// Must match Django's accepted image formats.
const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
]);

const flights = new Map();
const localListeners = new Set();

let storageBound = false;

function normalizeEmail(email) {
  return String(email || '').trim().toLowerCase();
}

export function normalizeApplicantId(value) {
  if (typeof value === 'number' && Number.isInteger(value) && value > 0) {
    return String(value);
  }

  if (typeof value === 'string') {
    const trimmed = value.trim();

    if (/^[A-Za-z0-9_-]{1,64}$/.test(trimmed)) {
      return trimmed;
    }
  }

  return '';
}

function resolveAccountKey({ applicantId, email } = {}) {
  const id = normalizeApplicantId(applicantId);

  if (id) {
    return {
      scope: 'id',
      id,
      email: normalizeEmail(email),
      key: `${LOCAL_PHOTO_PREFIX}id:${id}`,
    };
  }

  const normalized = normalizeEmail(email);

  if (normalized) {
    return {
      scope: 'email',
      id: '',
      email: normalized,
      key: `${LOCAL_PHOTO_PREFIX}${normalized}`,
    };
  }

  return {
    scope: '',
    id: '',
    email: '',
    key: '',
  };
}

function legacyEmailKey(email) {
  const normalized = normalizeEmail(email);

  return normalized
    ? `${LOCAL_PHOTO_PREFIX}${normalized}`
    : '';
}

function isSafeDataImageUrl(value) {
  return typeof value === 'string'
    && /^data:image\/(?:jpeg|png);base64,[A-Za-z0-9+/=]+$/.test(value)
    && value.length <= MAX_LOCAL_DATA_URL_CHARS;
}

// Accept HTTPS URLs in production and HTTP URLs on localhost during development.
// Also resolve server-relative media paths (e.g. "/media/...") against the API origin.
export function photoUrl(value) {
  if (typeof value !== 'string' || !value.trim()) {
    return '';
  }

  const trimmed = value.trim();

  try {
    let url;
    if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
      const apiBase = typeof API?.defaults?.baseURL === 'string' && API.defaults.baseURL.trim()
        ? API.defaults.baseURL.trim()
        : '';
      if (!apiBase) return '';
      const origin = new URL(apiBase).origin;
      url = new URL(trimmed, origin);
    } else {
      url = new URL(trimmed);
    }

    const secure = url.protocol === 'https:';

    const localDevelopment = (
      url.protocol === 'http:'
      && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
    );

    if (
      (!secure && !localDevelopment)
      || url.username
      || url.password
    ) {
      return '';
    }

    return url.href;
  } catch {
    return '';
  }
}

export function validatePhotoFile(file) {
  if (!file || file.size === 0) {
    return 'Choose a photo first.';
  }

  if (file.size > MAX_UPLOAD_BYTES) {
    return 'Choose an image no larger than 5 MB.';
  }

  if (!ALLOWED_MIME_TYPES.has(file.type)) {
    return 'Choose a JPG or PNG image.';
  }

  return '';
}

// Django ApplicantProfileSerializer uses profile_image.
const DEFAULT_BACKEND_CONTRACT = Object.freeze({
  endpoint: PROFILE_ENDPOINT,

  field: 'profile_image',

  isSupported(profile) {
    return Boolean(
      profile
      && typeof profile === 'object'
      && Object.hasOwn(profile, 'profile_image')
    );
  },

  getServerPhotoUrl(profile) {
    return photoUrl(profile?.profile_image);
  },

  buildUploadPayload(file) {
    const data = new FormData();

    data.append('profile_image', file);

    return {
      data,
      headers: {
        'Content-Type': undefined,
      },
    };
  },

  buildRemovePayload() {
    return {
      data: {
        profile_image: null,
      },
      headers: undefined,
    };
  },

  extractProfile(responseData) {
    const profile = responseData?.profile;

    return profile && typeof profile === 'object'
      ? profile
      : null;
  },

  isRemoveConfirmed(profile) {
    return profile?.profile_image === null
      || profile?.profile_image === '';
  },
});

let backendContract = DEFAULT_BACKEND_CONTRACT;

export function configureProfilePhotoBackend(contract) {
  backendContract = contract
    ? { ...DEFAULT_BACKEND_CONTRACT, ...contract }
    : DEFAULT_BACKEND_CONTRACT;

  notifyLocalListeners();
}

export function resetProfilePhotoBackend() {
  backendContract = DEFAULT_BACKEND_CONTRACT;
  notifyLocalListeners();
}

function getLocalStorage() {
  try {
    return typeof localStorage !== 'undefined'
      ? localStorage
      : null;
  } catch {
    return null;
  }
}

function notifyLocalListeners() {
  for (const listener of localListeners) {
    try {
      listener();
    } catch {
      // Isolate subscriber errors.
    }
  }
}

function handleCrossTabStorage(event) {
  if (!event.key || event.key.startsWith(LOCAL_PHOTO_PREFIX)) {
    notifyLocalListeners();
  }
}

function subscribeLocal(listener) {
  localListeners.add(listener);

  if (!storageBound && typeof window !== 'undefined') {
    window.addEventListener('storage', handleCrossTabStorage);
    storageBound = true;
  }

  return () => {
    localListeners.delete(listener);

    if (
      localListeners.size === 0
      && storageBound
      && typeof window !== 'undefined'
    ) {
      window.removeEventListener('storage', handleCrossTabStorage);
      storageBound = false;
    }
  };
}

// Local storage provider.
export function readLocalProfilePhoto(account, storage = getLocalStorage()) {
  const ref = typeof account === 'string'
    ? resolveAccountKey({ email: account })
    : resolveAccountKey(account);

  if (!ref.key || !storage) {
    return '';
  }

  const readEntry = (storageKey, expectedScope, expectedValue) => {
    try {
      const raw = storage.getItem(storageKey);

      if (!raw) return '';

      const parsed = JSON.parse(raw);

      const match = expectedScope === 'id'
        ? parsed?.applicantId === expectedValue
        : normalizeEmail(parsed?.email) === expectedValue;

      if (
        !parsed
        || parsed.version !== LOCAL_PHOTO_VERSION
        || !match
        || !isSafeDataImageUrl(parsed.dataUrl)
      ) {
        storage.removeItem(storageKey);
        return '';
      }

      return parsed.dataUrl;
    } catch {
      return '';
    }
  };

  const current = readEntry(
    ref.key,
    ref.scope,
    ref.scope === 'id' ? ref.id : ref.email,
  );

  if (current) return current;

  // Upgrade older email-keyed photos to applicant-ID storage.
  if (ref.scope === 'id' && ref.email) {
    const oldKey = legacyEmailKey(ref.email);

    const oldData = oldKey
      ? readEntry(oldKey, 'email', ref.email)
      : '';

    if (oldData) {
      try {
        storage.setItem(
          ref.key,
          JSON.stringify({
            version: LOCAL_PHOTO_VERSION,
            applicantId: ref.id,
            email: ref.email,
            dataUrl: oldData,
            updatedAt: new Date().toISOString(),
          }),
        );

        storage.removeItem(oldKey);
      } catch {
        // Keep readable from the old key if storage is full.
      }

      return oldData;
    }
  }

  return '';
}

function createTypedPhotoError(message, kind, cause) {
  const error = new Error(
    message,
    cause ? { cause } : undefined,
  );

  error.photoErrorKind = kind;

  return error;
}

function writeLocalProfilePhoto(
  account,
  dataUrl,
  storage = getLocalStorage(),
) {
  const ref = typeof account === 'string'
    ? resolveAccountKey({ email: account })
    : resolveAccountKey(account);

  if (!ref.key || !storage) {
    throw createTypedPhotoError(
      'Browser storage is unavailable on this device.',
      'storage',
    );
  }

  if (!isSafeDataImageUrl(dataUrl)) {
    throw createTypedPhotoError(
      'Processed image is too large to save on this browser. Choose a smaller photo.',
      'invalid',
    );
  }

  try {
    storage.setItem(
      ref.key,
      JSON.stringify({
        version: LOCAL_PHOTO_VERSION,
        ...(ref.id ? { applicantId: ref.id } : {}),
        ...(ref.email ? { email: ref.email } : {}),
        dataUrl,
        updatedAt: new Date().toISOString(),
      }),
    );

    if (ref.scope === 'id' && ref.email) {
      const oldKey = legacyEmailKey(ref.email);

      if (oldKey && oldKey !== ref.key) {
        storage.removeItem(oldKey);
      }
    }
  } catch (error) {
    const isQuota = (
      error?.name === 'QuotaExceededError'
      || error?.code === 22
      || error?.code === 1014
    );

    throw createTypedPhotoError(
      isQuota
        ? 'Browser storage is full. Remove old site data or choose a smaller photo.'
        : 'Unable to save photo in browser storage.',
      'storage',
      error,
    );
  }

  notifyLocalListeners();

  return dataUrl;
}

export function deleteLocalProfilePhoto(
  account,
  storage = getLocalStorage(),
) {
  const ref = typeof account === 'string'
    ? resolveAccountKey({ email: account })
    : resolveAccountKey(account);

  if (!ref.key || !storage) return;

  try {
    storage.removeItem(ref.key);

    if (ref.scope === 'id' && ref.email) {
      const oldKey = legacyEmailKey(ref.email);

      if (oldKey && oldKey !== ref.key) {
        storage.removeItem(oldKey);
      }
    }
  } catch {
    // Ignore restricted storage errors.
  }

  notifyLocalListeners();
}

function clearLegacyAvatarKeys(email, storage = getLocalStorage()) {
  const normalized = normalizeEmail(email);

  if (!normalized || !storage) return;

  try {
    for (const prefix of LEGACY_KEYS) {
      storage.removeItem(prefix + normalized);
    }
  } catch {
    // Restricted storage.
  }
}

export function classifyPhotoError(error) {
  if (error?.photoErrorKind) {
    return error.message;
  }

  const status = error?.response?.status;
  const data = error?.response?.data;
  const fields = data?.[backendContract.field];

  if (Array.isArray(fields) && fields.length) {
    return fields.join(' ');
  }

  if (status === 401) {
    return 'Your session expired. Please sign in again.';
  }

  if (status === 400) {
    return data?.error
      || data?.detail
      || 'Please choose a valid JPG or PNG image (maximum 5 MB).';
  }

  if (status === 413) {
    return 'Choose an image no larger than 5 MB.';
  }

  if (status === 503) {
    return data?.error
      || 'Profile photo storage is currently unavailable. Please try again later.';
  }

  if (status >= 500) {
    return 'The server encountered an error while updating your photo. Please try again.';
  }

  if (error?.isAxiosError && !error?.response) {
    return 'Network error. Check your connection and try again.';
  }

  return data?.error
    || error?.message
    || 'Unable to update your photo. Please try again.';
}

async function decodeImageSource(file) {
  if (typeof createImageBitmap === 'function') {
    const bitmap = await createImageBitmap(file);

    return {
      source: bitmap,
      width: bitmap.width,
      height: bitmap.height,
      cleanup: () => bitmap.close?.(),
    };
  }

  const objectUrl = URL.createObjectURL(file);

  try {
    const image = await new Promise((resolve, reject) => {
      const img = new Image();

      img.onload = () => resolve(img);

      img.onerror = () => reject(
        createTypedPhotoError(
          'Choose a valid JPG or PNG image.',
          'invalid',
        ),
      );

      img.src = objectUrl;
    });

    return {
      source: image,
      width: image.naturalWidth || image.width,
      height: image.naturalHeight || image.height,
      cleanup: () => URL.revokeObjectURL(objectUrl),
    };
  } catch (error) {
    URL.revokeObjectURL(objectUrl);
    throw error;
  }
}

export async function compressPhotoToDataUrl(file) {
  const invalid = validatePhotoFile(file);

  if (invalid) {
    throw createTypedPhotoError(invalid, 'invalid');
  }

  if (typeof document === 'undefined') {
    throw createTypedPhotoError(
      'Image processing is unavailable in this environment.',
      'storage',
    );
  }

  let decoded;

  try {
    decoded = await decodeImageSource(file);
  } catch (error) {
    throw error?.photoErrorKind
      ? error
      : createTypedPhotoError(
        'Could not read the selected image. Choose a valid JPG or PNG file.',
        'invalid',
        error,
      );
  }

  try {
    const attempts = [
      { maxDim: 256, mime: 'image/jpeg', quality: 0.82 },
      { maxDim: 192, mime: 'image/jpeg', quality: 0.72 },
      { maxDim: 128, mime: 'image/jpeg', quality: 0.65 },
      { maxDim: 256, mime: 'image/png' },
    ];

    for (const { maxDim, mime, quality } of attempts) {
      const scale = Math.min(
        maxDim / decoded.width,
        maxDim / decoded.height,
        1,
      );

      const width = Math.max(1, Math.round(decoded.width * scale));
      const height = Math.max(1, Math.round(decoded.height * scale));

      const canvas = document.createElement('canvas');

      canvas.width = width;
      canvas.height = height;

      const ctx = canvas.getContext('2d');

      if (!ctx) {
        throw createTypedPhotoError(
          'Image processing is unavailable in this browser.',
          'storage',
        );
      }

      if (mime === 'image/jpeg') {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, width, height);
      }

      ctx.drawImage(decoded.source, 0, 0, width, height);

      const dataUrl = quality === undefined
        ? canvas.toDataURL(mime)
        : canvas.toDataURL(mime, quality);

      if (isSafeDataImageUrl(dataUrl)) {
        return dataUrl;
      }
    }

    throw createTypedPhotoError(
      'Processed image is too large to save on this browser. Choose a smaller photo.',
      'invalid',
    );
  } finally {
    decoded.cleanup();
  }
}

export function dataUrlToFile(
  dataUrl,
  filename = 'profile-photo.jpg',
) {
  if (!isSafeDataImageUrl(dataUrl)) {
    throw createTypedPhotoError(
      'Saved browser photo is invalid.',
      'invalid',
    );
  }

  const [header, base64] = dataUrl.split(',');

  const mimeMatch = header.match(
    /^data:(image\/(?:jpeg|png));base64$/,
  );

  const mime = mimeMatch?.[1] || 'image/jpeg';

  const ext = mime === 'image/png' ? 'png' : 'jpg';

  const binary = atob(base64);

  const bytes = new Uint8Array(binary.length);

  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }

  const baseName = filename.replace(/\.[^.]+$/, '')
    || 'profile-photo';

  return new File(
    [bytes],
    `${baseName}.${ext}`,
    { type: mime },
  );
}

function getPhotoStateSnapshot(credentials) {
  const email = normalizeEmail(credentials.email);

  const profile = credentials.token && email
    ? accountSessionStore.peekProfile(credentials)
    : undefined;

  if (!credentials.token || !email || profile === undefined) {
    return JSON.stringify({
      mode: 'loading',
      applicantId: '',
      serverUrl: '',
      localUrl: '',
      serverFlag: false,
    });
  }

  const applicantId = normalizeApplicantId(profile?.id);

  const supported = backendContract.isSupported(profile);

  const localUrl = readLocalProfilePhoto({
    applicantId,
    email,
  });

  if (supported) {
    const serverUrl = backendContract.getServerPhotoUrl(profile);

    return JSON.stringify({
      mode: 'backend',
      applicantId,
      serverUrl,
      localUrl,
      serverFlag: Boolean(serverUrl),
    });
  }

  return JSON.stringify({
    mode: 'local',
    applicantId,
    serverUrl: '',
    localUrl,
    serverFlag: false,
  });
}

function parseSnapshot(snapshot) {
  const {
    mode = 'loading',
    applicantId = '',
    serverUrl = '',
    localUrl = '',
    serverFlag = false,
  } = JSON.parse(snapshot);

  const hasServerPhoto = Boolean(serverFlag && serverUrl);
  const hasLocalPhoto = Boolean(localUrl);

  const url = mode === 'backend'
    ? serverUrl
    : mode === 'local'
      ? localUrl
      : '';

  const needsMigration = (
    mode === 'backend'
    && !hasServerPhoto
    && hasLocalPhoto
  );

  return {
    mode,
    applicantId,
    url,
    serverUrl,
    localPhotoUrl: localUrl,
    hasServerPhoto,
    hasLocalPhoto,
    needsMigration,
    canEdit: mode === 'local' || mode === 'backend',
  };
}

function subscribeAll(listener) {
  const unsubAccount = accountSessionStore.subscribe(listener);
  const unsubLocal = subscribeLocal(listener);

  return () => {
    unsubAccount();
    unsubLocal();
  };
}

export function useProfilePhotoState() {
  useSyncExternalStore(
    subscribeAuthSession,
    authVersion,
    () => '',
  );

  const credentials = readAuthSession();

  const snapshot = useSyncExternalStore(
    subscribeAll,
    () => getPhotoStateSnapshot(credentials),
    () => JSON.stringify({
      mode: 'loading',
      applicantId: '',
      serverUrl: '',
      localUrl: '',
      serverFlag: false,
    }),
  );

  const state = parseSnapshot(snapshot);

  useEffect(() => {
    if (state.mode !== 'backend' || !credentials.email) {
      return;
    }

    if (state.hasServerPhoto) {
      if (state.hasLocalPhoto) {
        deleteLocalProfilePhoto({
          applicantId: state.applicantId,
          email: credentials.email,
        });
      }

      clearLegacyAvatarKeys(credentials.email);
    }
  }, [
    state.mode,
    state.applicantId,
    state.hasServerPhoto,
    state.hasLocalPhoto,
    credentials.email,
  ]);

  return state;
}

export function useProfilePhoto() {
  return useProfilePhotoState().url;
}

export function useProfilePhotoSupport() {
  const { mode } = useProfilePhotoState();

  return mode === 'backend'
    ? 'supported'
    : mode === 'local'
      ? 'local'
      : 'loading';
}

function executeBackendMutation(
  session,
  file,
  { remove = false, cleanupLocalOnSuccess = false } = {},
) {
  const key = session.identity;

  if (flights.has(key)) {
    return flights.get(key);
  }

  const { data, headers } = remove
    ? backendContract.buildRemovePayload()
    : backendContract.buildUploadPayload(file);

  const task = API.patch(
    backendContract.endpoint,
    data,
    {
      timeout: 25000,
      ...(headers ? { headers } : {}),
    },
  )
    .then(response => {
      const current = readStoredAuthSession();

      if (
        current.token !== session.token
        || normalizeEmail(current.email) !== normalizeEmail(session.email)
      ) {
        throw createTypedPhotoError(
          'Your account changed. Please sign in again.',
          'auth',
        );
      }

      const profile = backendContract.extractProfile(response.data);

      if (!profile || !backendContract.isSupported(profile)) {
        throw createTypedPhotoError(
          'Profile photo support is not available on this server yet.',
          'unsupported',
        );
      }

      if (normalizeEmail(profile.email) !== normalizeEmail(session.email)) {
        throw createTypedPhotoError(
          'The account response did not match your session.',
          'auth',
        );
      }

      if (
        remove
          ? !backendContract.isRemoveConfirmed(profile)
          : !backendContract.getServerPhotoUrl(profile)
      ) {
        throw createTypedPhotoError(
          'The photo update could not be confirmed.',
          'server',
        );
      }

      accountSessionStore.updateProfileCache(session, profile);

      if (cleanupLocalOnSuccess) {
        deleteLocalProfilePhoto({
          applicantId: profile?.id,
          email: session.email,
        });

        clearLegacyAvatarKeys(session.email);
      }

      return {
        storage: 'backend',
        url: backendContract.getServerPhotoUrl(profile),
        profile,
      };
    })
    .finally(() => {
      if (flights.get(key) === task) {
        flights.delete(key);
      }
    });

  flights.set(key, task);

  return task;
}

export async function saveProfilePhoto(
  file,
  { remove = false, _storageOverride } = {},
) {
  const session = readAuthSession();

  if (!session.token || !normalizeEmail(session.email)) {
    throw createTypedPhotoError(
      'Sign in to update your photo.',
      'auth',
    );
  }

  const profile = accountSessionStore.peekProfile(session);

  if (profile === undefined && !_storageOverride) {
    throw createTypedPhotoError(
      'Your account is still loading. Please try again in a moment.',
      'loading',
    );
  }

  const mode = _storageOverride
    || (backendContract.isSupported(profile) ? 'backend' : 'local');

  const applicantAccount = {
    applicantId: profile?.id,
    email: session.email,
  };

  if (mode === 'local') {
    if (remove) {
      deleteLocalProfilePhoto(applicantAccount);
      clearLegacyAvatarKeys(session.email);

      return {
        storage: 'local',
        url: '',
      };
    }

    const invalid = validatePhotoFile(file);

    if (invalid) {
      throw createTypedPhotoError(invalid, 'invalid');
    }

    const dataUrl = await compressPhotoToDataUrl(file);

    const current = readStoredAuthSession();

    if (
      current.token !== session.token
      || normalizeEmail(current.email) !== normalizeEmail(session.email)
    ) {
      throw createTypedPhotoError(
        'Your account changed. Please sign in again.',
        'auth',
      );
    }

    writeLocalProfilePhoto(applicantAccount, dataUrl);

    return {
      storage: 'local',
      url: dataUrl,
    };
  }

  if (!remove) {
    const invalid = validatePhotoFile(file);

    if (invalid) {
      throw createTypedPhotoError(invalid, 'invalid');
    }
  }

  // Never silently fall back to browser storage if backend upload fails.
  return executeBackendMutation(session, file, { remove });
}

export function replaceProfilePhoto(file) {
  return saveProfilePhoto(file, { remove: false });
}

export function removeProfilePhoto() {
  return saveProfilePhoto(null, { remove: true });
}

export async function syncLocalPhotoToBackend() {
  const session = readAuthSession();

  if (!session.token || !normalizeEmail(session.email)) {
    throw createTypedPhotoError(
      'Sign in to sync your photo.',
      'auth',
    );
  }

  if (flights.has(session.identity)) {
    return flights.get(session.identity);
  }

  const profile = accountSessionStore.peekProfile(session);

  if (!profile || !backendContract.isSupported(profile)) {
    throw createTypedPhotoError(
      'Profile photo support is not available on this server yet.',
      'unsupported',
    );
  }

  const applicantAccount = {
    applicantId: profile?.id,
    email: session.email,
  };

  if (backendContract.getServerPhotoUrl(profile)) {
    deleteLocalProfilePhoto(applicantAccount);
    clearLegacyAvatarKeys(session.email);

    return {
      storage: 'backend',
      url: backendContract.getServerPhotoUrl(profile),
      skipped: true,
    };
  }

  const localUrl = readLocalProfilePhoto(applicantAccount);

  if (!localUrl) {
    throw createTypedPhotoError(
      'No browser-saved photo found to sync.',
      'invalid',
    );
  }

  const file = dataUrlToFile(localUrl);

  return executeBackendMutation(
    session,
    file,
    {
      remove: false,
      cleanupLocalOnSuccess: true,
    },
  );
}
