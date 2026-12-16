
import axios from "axios";

const DEFAULT_ECOMMERCE_API_ORIGIN = "https://ecommerce-final-1-lemn.onrender.com";

export const ECOMMERCE_API_ORIGIN = (
    import.meta.env?.VITE_ECOMMERCE_API_URL || DEFAULT_ECOMMERCE_API_ORIGIN
)
    .trim()
    .replace(/\/+$/, "")
    .replace(/\/api$/i, "");

const productAPI = axios.create({
    baseURL: `${ECOMMERCE_API_ORIGIN}/api/`,
    timeout: 15000,
    withCredentials: false,
    headers: {
        "Content-Type": "application/json",
    },
});

export default productAPI;
