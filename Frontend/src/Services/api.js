import axios from "axios";

const API_BASE_URL = (
    import.meta.env.VITE_API_BASE_URL ||
    "https://hypertest-venu.onrender.com/api/v1/"
).replace(/\/+$/, "") + "/";

const API = axios.create({
   baseURL: API_BASE_URL,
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

export default API;