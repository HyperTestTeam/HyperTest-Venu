export const AUTH_TOKEN_KEY = "zaylopeToken";
export const AUTH_REFRESH_TOKEN_KEY = "zaylopeRefreshToken";
export const AUTH_EXPIRES_AT_KEY = "zaylopeExpiresAt";
export const AUTH_REFRESH_EXPIRES_AT_KEY = "zaylopeRefreshExpiresAt";
export const AUTH_SESSION_ID_KEY = "zaylopeSessionId";
export const AUTH_EMAIL_KEY = "zaylopeEmail";
export const AUTH_USER_NAME_KEY = "zaylopeUserName";
export const AUTH_RECORD_KEY = 'zaylope:session:v2';
export const AUTH_FENCE_KEY = 'zaylope:session-generation:v2';
const fieldKeys = {
    token: AUTH_TOKEN_KEY, refreshToken: AUTH_REFRESH_TOKEN_KEY,
    expiresAt: AUTH_EXPIRES_AT_KEY, refreshExpiresAt: AUTH_REFRESH_EXPIRES_AT_KEY,
    sessionId: AUTH_SESSION_ID_KEY, email: AUTH_EMAIL_KEY, name: AUTH_USER_NAME_KEY,
};
function record(storage = getBrowserLocalStorage()) {
    const raw = safeGet(storage, AUTH_RECORD_KEY);
    const fence = safeGet(storage, AUTH_FENCE_KEY);
    if (!raw) return fence ? { version: fence } : null;
    try {
        const parsed = JSON.parse(raw);
        // A late write can never cross an account/logout boundary, even between tabs.
        return fence && parsed?.version !== fence ? { version: fence } : parsed;
    } catch { return { version: fence || 'invalid' }; }
}
export const authVersion = () => record()?.version || '';
function commitRecord(storage, session, version) {
    if (!storage) throw new Error('Persistent browser storage is unavailable.');
    // One atomic authoritative record. Individual keys are compatibility mirrors only.
    storage.setItem(AUTH_RECORD_KEY, JSON.stringify({ ...session, version }));
}
export function syncAuthSessionMirror() {
    const current = record();
    if (!current) return;
    const tab = getBrowserSessionStorage();
    for (const [field, key] of Object.entries(fieldKeys)) {
        if (current[field]) safeSet(tab, key, current[field]);
        else safeRemove(tab, key);
    }
}

export const AUTH_CLEARED_KEYS = [
    AUTH_TOKEN_KEY,
    AUTH_REFRESH_TOKEN_KEY,
    AUTH_EXPIRES_AT_KEY,
    AUTH_REFRESH_EXPIRES_AT_KEY,
    AUTH_SESSION_ID_KEY,
    AUTH_EMAIL_KEY,
    AUTH_USER_NAME_KEY,
    "zaylope:account_profile_display:v1",
    "zaylopeEarningsCache",
];

const authListeners = new Set();

function notifyAuthListeners(eventType) {
    for (const listener of authListeners) {
        try {
            listener(eventType);
        } catch {
            /* Isolate subscriber errors. */
        }
    }
}

export function subscribeAuthSession(listener) {
    if (typeof listener !== "function") return () => {};
    authListeners.add(listener);
    return () => {
        authListeners.delete(listener);
    };
}

function getBrowserLocalStorage() {
    try {
        return typeof globalThis !== "undefined" && globalThis.localStorage
            ? globalThis.localStorage
            : null;
    } catch {
        return null;
    }
}

function getBrowserSessionStorage() {
    try {
        return typeof globalThis !== "undefined" && globalThis.sessionStorage
            ? globalThis.sessionStorage
            : null;
    } catch {
        return null;
    }
}

function safeGet(storage, key) {
    if (!storage || typeof storage.getItem !== "function") return "";
    try {
        return storage.getItem(key) || "";
    } catch {
        return "";
    }
}

function safeSet(storage, key, value) {
    if (!storage || typeof storage.setItem !== "function") return;
    try {
        storage.setItem(key, String(value));
    } catch {
        /* Ignore storage quota or restricted-mode errors. */
    }
}

function safeRemove(storage, key) {
    if (!storage || typeof storage.removeItem !== "function") return;
    try {
        storage.removeItem(key);
    } catch {
        /* Ignore storage access errors. */
    }
}

export function getDefaultAuthStorage() {
    return getBrowserLocalStorage() || getBrowserSessionStorage();
}

export function getStoredAuthValue(key, explicitStorage = null) {
    const authoritative = record(explicitStorage && explicitStorage !== getBrowserSessionStorage() ? explicitStorage : getBrowserLocalStorage());
    if (authoritative && Object.values(fieldKeys).includes(key)) {
        const field = Object.keys(fieldKeys).find(field => fieldKeys[field] === key);
        return authoritative[field] || '';
    }
    if (explicitStorage) {
        const direct = safeGet(explicitStorage, key);
        if (direct) return direct;
        // If caller passed browser sessionStorage directly, allow persistent localStorage fallback.
        if (explicitStorage === getBrowserSessionStorage()) {
            return safeGet(getBrowserLocalStorage(), key);
        }
        return "";
    }

    return (
        safeGet(getBrowserLocalStorage(), key) ||
        safeGet(getBrowserSessionStorage(), key)
    );
}

export function getStoredAuthToken(explicitStorage = null) {
    return getStoredAuthValue(AUTH_TOKEN_KEY, explicitStorage);
}

export function getStoredRefreshToken(explicitStorage = null) {
    return getStoredAuthValue(AUTH_REFRESH_TOKEN_KEY, explicitStorage);
}

export function readStoredAuthSession(explicitStorage = null) {
    return {
        token: getStoredAuthValue(AUTH_TOKEN_KEY, explicitStorage),
        refreshToken: getStoredAuthValue(AUTH_REFRESH_TOKEN_KEY, explicitStorage),
        expiresAt: getStoredAuthValue(AUTH_EXPIRES_AT_KEY, explicitStorage),
        refreshExpiresAt: getStoredAuthValue(AUTH_REFRESH_EXPIRES_AT_KEY, explicitStorage),
        sessionId: getStoredAuthValue(AUTH_SESSION_ID_KEY, explicitStorage),
        email: getStoredAuthValue(AUTH_EMAIL_KEY, explicitStorage),
        name: getStoredAuthValue(AUTH_USER_NAME_KEY, explicitStorage),
    };
}

export function saveAuthSession(
    data = {},
    {
        email = "",
        name = "",
        persistentStorage = getBrowserLocalStorage(),
        sessionStorage = getBrowserSessionStorage(),
    } = {}
) {
    const accessToken = String(data.access_token || data.token || "").trim();
    const refreshToken = String(data.refresh_token || "").trim();
    const cleanEmail = String(email || data.email || data.user?.email || "")
        .trim()
        .toLowerCase();
    const preferredName = String(
        name ||
            data.user?.full_name ||
            data.user?.name ||
            data.user?.first_name ||
            cleanEmail.split("@")[0] ||
            ""
    ).trim();

    const targets = [persistentStorage, sessionStorage].filter(Boolean);
    const version = `${Date.now()}:${Math.random()}`;
    if (!persistentStorage) throw new Error('Persistent browser storage is unavailable.');
    persistentStorage.setItem(AUTH_FENCE_KEY, version);
    commitRecord(persistentStorage, {
        token: accessToken, refreshToken, expiresAt: data.expires_at || '',
        refreshExpiresAt: data.refresh_expires_at || '', sessionId: data.session_id || '',
        email: cleanEmail, name: preferredName,
    }, version);
    for (const storage of targets) {
        for (const key of Object.values(fieldKeys)) safeRemove(storage, key);
        if (accessToken) safeSet(storage, AUTH_TOKEN_KEY, accessToken);
        if (refreshToken) safeSet(storage, AUTH_REFRESH_TOKEN_KEY, refreshToken);
        if (data.expires_at) safeSet(storage, AUTH_EXPIRES_AT_KEY, data.expires_at);
        if (data.refresh_expires_at) {
            safeSet(storage, AUTH_REFRESH_EXPIRES_AT_KEY, data.refresh_expires_at);
        }
        if (data.session_id) safeSet(storage, AUTH_SESSION_ID_KEY, data.session_id);
        if (cleanEmail) safeSet(storage, AUTH_EMAIL_KEY, cleanEmail);
        if (preferredName) safeSet(storage, AUTH_USER_NAME_KEY, preferredName);
    }

    notifyAuthListeners("login");
}

export function updateRefreshedAuthTokens(
    data = {},
    {
        persistentStorage = getBrowserLocalStorage(),
        sessionStorage = getBrowserSessionStorage(),
    } = {}
) {
    const accessToken = String(data.access_token || data.token || "").trim();
    const refreshToken = String(data.refresh_token || "").trim();

    const targets = [persistentStorage, sessionStorage].filter(Boolean);
    const previous = record(persistentStorage) || readStoredAuthSession(persistentStorage);
    commitRecord(persistentStorage, { ...previous, token: accessToken, refreshToken,
        expiresAt: data.expires_at || '', refreshExpiresAt: data.refresh_expires_at || previous.refreshExpiresAt,
        sessionId: data.session_id || previous.sessionId,
    }, previous.version || `${Date.now()}:${Math.random()}`);
    for (const storage of targets) {
        if (accessToken) safeSet(storage, AUTH_TOKEN_KEY, accessToken);
        if (refreshToken) safeSet(storage, AUTH_REFRESH_TOKEN_KEY, refreshToken);
        if (data.expires_at) safeSet(storage, AUTH_EXPIRES_AT_KEY, data.expires_at);
        if (data.refresh_expires_at) {
            safeSet(storage, AUTH_REFRESH_EXPIRES_AT_KEY, data.refresh_expires_at);
        }
        if (data.session_id) safeSet(storage, AUTH_SESSION_ID_KEY, data.session_id);
    }

    notifyAuthListeners("refresh");
}

export function setStoredAuthUserName(
    fullName,
    explicitStorage = null
) {
    const cleanName = String(fullName || "").trim();
    if (!cleanName) return;
    const persistent = explicitStorage && explicitStorage !== getBrowserSessionStorage() ? explicitStorage : getBrowserLocalStorage();
    const current = record(persistent);
    if (current?.token) {
        try { commitRecord(persistent, { ...current, name: cleanName }, current.version); } catch { /* Display name changes do not alter credentials. */ }
    }

    if (explicitStorage) {
        safeSet(explicitStorage, AUTH_USER_NAME_KEY, cleanName);
        if (explicitStorage === getBrowserSessionStorage()) {
            safeSet(getBrowserLocalStorage(), AUTH_USER_NAME_KEY, cleanName);
        }
        return;
    }

    safeSet(getBrowserLocalStorage(), AUTH_USER_NAME_KEY, cleanName);
    safeSet(getBrowserSessionStorage(), AUTH_USER_NAME_KEY, cleanName);
}

export function clearAuthSessionStorage(explicitStorage = null) {
    const persistent = explicitStorage && explicitStorage !== getBrowserSessionStorage() ? explicitStorage : getBrowserLocalStorage();
    try {
        const version = `${Date.now()}:${Math.random()}`;
        persistent?.setItem(AUTH_FENCE_KEY, version);
        commitRecord(persistent, {}, version);
    } catch { /* Clear mirrors even if storage is blocked. */ }
    if (explicitStorage) {
        for (const key of AUTH_CLEARED_KEYS) {
            safeRemove(explicitStorage, key);
        }
        // If caller explicitly passed browser sessionStorage, also clear persistent localStorage.
        if (explicitStorage === getBrowserSessionStorage()) {
            const persistent = getBrowserLocalStorage();
            for (const key of AUTH_CLEARED_KEYS) {
                safeRemove(persistent, key);
            }
            notifyAuthListeners("logout");
        }
        return;
    }

    for (const storage of [getBrowserLocalStorage(), getBrowserSessionStorage()]) {
        for (const key of AUTH_CLEARED_KEYS) {
            safeRemove(storage, key);
        }
    }
    notifyAuthListeners("logout");
}

export function isIsoTimestampExpired(isoString, nowMs = Date.now(), bufferMs = 0) {
    if (!isoString) return false;
    const parsed = Date.parse(isoString);
    if (Number.isNaN(parsed)) return false;
    return nowMs + bufferMs >= parsed;
}

export function isSessionRefreshExpired(explicitStorage = null, nowMs = Date.now()) {
    const refreshExpiresAt = getStoredAuthValue(AUTH_REFRESH_EXPIRES_AT_KEY, explicitStorage);
    return isIsoTimestampExpired(refreshExpiresAt, nowMs, 0);
}

export function isAccessTokenExpiringSoon(
    explicitStorage = null,
    nowMs = Date.now(),
    bufferMs = 30_000
) {
    const expiresAt = getStoredAuthValue(AUTH_EXPIRES_AT_KEY, explicitStorage);
    return isIsoTimestampExpired(expiresAt, nowMs, bufferMs);
}
