
import axios from "axios";

const normalizeApiBaseUrl = (value) => {
    const baseUrl = value?.trim().replace(/\/+$/, "");
    if (!baseUrl) {
        return undefined;
    }

    return `${baseUrl.replace(/(?:\/api\/v1)+$/i, "/api/v1")}/`;
};

const apiBaseUrl = normalizeApiBaseUrl(
    import.meta.env.VITE_API_BASE_URL ||
    (import.meta.env.DEV
        ? "https://hypertest-venu.onrender.com/api/v1/"
        : undefined)
);

const API = axios.create({
    baseURL: apiBaseUrl,
    timeout: 15000,
    headers: {
        "Content-Type": "application/json",
    },
});

API.interceptors.request.use((config) => {
    if (!apiBaseUrl) {
        const error = new Error("VITE_API_BASE_URL must be configured for this build.");
        error.code = "API_BASE_URL_MISSING";
        return Promise.reject(error);
    }

    const token = sessionStorage.getItem("zaylopeToken");
    if (token) {
        config.headers.Authorization = `Token ${token}`;
    }
    return config;
});

export default API;
