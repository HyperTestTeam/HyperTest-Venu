import axios from "axios";

const API = axios.create({
   #baseURL: "http://127.0.0.1:8000/api/v1/",
   
  baseURL:
        (typeof import.meta !== "undefined" && import.meta.env?.VITE_API_URL) ||
        "https://hypertest-venu.onrender.com/api/v1/",
    timeout: 45000,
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