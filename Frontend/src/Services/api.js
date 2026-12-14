import axios from "axios";
import {
    clearAuthSessionStorage,
    getStoredAuthToken,
    getStoredRefreshToken,
    isAccessTokenExpiringSoon,
    isSessionRefreshExpired,
    updateRefreshedAuthTokens,
} from "./authSession.js";

const API_BASE_URL =
    (typeof import.meta !== "undefined" && import.meta.env?.VITE_API_URL) ||
    "https://hypertest-venu.onrender.com/api/v1/";

const API = axios.create({
    baseURL: API_BASE_URL,
    timeout: 75000,
    headers: {
        "Content-Type": "application/json",
    },
});

const AUTH_BYPASS_PATHS = [
    "applicants/login/",
    "applicants/auth/refresh/",
    "applicants/auth/logout/",
    "applicants/otp/",
];

function isAuthBypassPath(url = "") {
    const normalized = String(url || "").toLowerCase();
    return AUTH_BYPASS_PATHS.some((prefix) => normalized.includes(prefix));
}

let refreshPromise = null;

export async function refreshAuthSession() {
    if (refreshPromise) {
        return refreshPromise;
    }

    const refreshToken = getStoredRefreshToken();
    if (!refreshToken || isSessionRefreshExpired()) {
        clearAuthSessionStorage();
        return null;
    }

    refreshPromise = axios
        .post(
            `${API_BASE_URL}applicants/auth/refresh/`,
            { refresh_token: refreshToken },
            {
                timeout: 30000,
                headers: { "Content-Type": "application/json" },
            }
        )
        .then((response) => {
            const data = response?.data || {};
            const newToken = data.access_token || data.token;
            if (!newToken) {
                throw new Error("Refreshed token missing from response.");
            }
            updateRefreshedAuthTokens(data);
            return newToken;
        })
        .catch((error) => {
            const status = error?.response?.status;
            if (status === 400 || status === 401 || status === 403) {
                clearAuthSessionStorage();
            }
            throw error;
        })
        .finally(() => {
            refreshPromise = null;
        });

    return refreshPromise;
}

export async function logoutFromServer() {
    const token = getStoredAuthToken();
    const refreshToken = getStoredRefreshToken();

    try {
        if (token || refreshToken) {
            await API.post(
                "applicants/auth/logout/",
                refreshToken ? { refresh_token: refreshToken } : {},
                {
                    _skipAuthRefresh: true,
                    timeout: 8000,
                    headers: token ? { Authorization: `Token ${token}` } : {},
                }
            );
        }
    } catch {
        // Always clear local session state even if network or token revocation fails.
    } finally {
        clearAuthSessionStorage();
    }
}

API.interceptors.request.use(
    async (config) => {
        if (!config._skipAuthRefresh && !isAuthBypassPath(config.url)) {
            const refreshToken = getStoredRefreshToken();
            if (
                refreshToken &&
                isAccessTokenExpiringSoon() &&
                !isSessionRefreshExpired()
            ) {
                try {
                    await refreshAuthSession();
                } catch {
                    // Let the request or 401 interceptor handle invalid refresh failures.
                }
            }
        }

        const token = getStoredAuthToken();
        if (token) {
            config.headers = config.headers || {};
            config.headers.Authorization = `Token ${token}`;
        }

        return config;
    },
    (error) => Promise.reject(error)
);

API.interceptors.response.use(
    (response) => response,
    async (error) => {
        const originalConfig = error?.config;
        const status = error?.response?.status;

        if (
            status === 401 &&
            originalConfig &&
            !originalConfig._retry &&
            !originalConfig._skipAuthRefresh &&
            !isAuthBypassPath(originalConfig.url)
        ) {
            const refreshToken = getStoredRefreshToken();
            if (refreshToken && !isSessionRefreshExpired()) {
                originalConfig._retry = true;
                try {
                    const freshToken = await refreshAuthSession();
                    if (freshToken) {
                        originalConfig.headers = originalConfig.headers || {};
                        originalConfig.headers.Authorization = `Token ${freshToken}`;
                        return API(originalConfig);
                    }
                } catch (refreshError) {
                    return Promise.reject(refreshError);
                }
            } else if (getStoredAuthToken()) {
                clearAuthSessionStorage();
            }
        }

        return Promise.reject(error);
    }
);

let lastWarmUpAt = 0;
let warmUpPromise = null;

export function warmUpBackend() {
    const now = Date.now();
    if (warmUpPromise || now - lastWarmUpAt < 60_000) {
        return warmUpPromise || Promise.resolve();
    }
    lastWarmUpAt = now;
    warmUpPromise = API.get("health/", { timeout: 65000 })
        .catch(() => {})
        .finally(() => {
            warmUpPromise = null;
        });
    return warmUpPromise;
}

export function getApiErrorMessage(error, fallbackMessage = "Something went wrong. Please try again.") {
    const data = error?.response?.data;

    if (typeof data === "string") {
        const trimmed = data.trim();
        if (trimmed && !trimmed.startsWith("<")) {
            return trimmed;
        }
    }

    if (data && typeof data === "object") {
        if (typeof data.error === "string" && data.error.trim()) {
            return data.error.trim();
        }
        if (typeof data.message === "string" && data.message.trim()) {
            return data.message.trim();
        }
        if (typeof data.detail === "string" && data.detail.trim()) {
            return data.detail.trim();
        }
        const fieldMessages = Object.entries(data)
            .map(([field, messages]) => {
                const details = Array.isArray(messages)
                    ? messages.join(", ")
                    : String(messages);
                return `${field.replaceAll("_", " ")}: ${details}`;
            })
            .filter(Boolean);
        if (fieldMessages.length > 0) {
            return fieldMessages.join(" | ");
        }
    }

    if (error?.code === "ECONNABORTED" || /timeout/i.test(error?.message || "")) {
        return "The server is taking longer than expected to respond (it may be waking up). Please try again in a moment.";
    }

    if (!error?.response) {
        return "Unable to connect to the server. Please check your internet connection and try again.";
    }

    if (error.response.status >= 500) {
        return "The server encountered an error. Please try again in a moment.";
    }

    return error?.message || fallbackMessage;
}

export default API;
