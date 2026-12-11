import axios from "axios";

const API = axios.create({
    baseURL:
        (typeof import.meta !== "undefined" && import.meta.env?.VITE_API_URL) ||
        "https://hypertest-venu.onrender.com/api/v1/",
    timeout: 75000,
    headers: {
        "Content-Type": "application/json",
    },
});

API.interceptors.request.use(
    (config) => {
        const token = sessionStorage.getItem("zaylopeToken");

        if (token) {
            config.headers.Authorization = `Token ${token}`;
        }

        return config;
    },
    (error) => Promise.reject(error)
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
