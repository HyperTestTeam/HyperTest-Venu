
import axios from "axios";

const DEFAULT_PRODUCT_API_ORIGIN = "https://ecommerce-final-1-lemn.onrender.com";
const configuredProductApiOrigin = import.meta.env?.VITE_PRODUCT_API_ORIGIN?.trim();
export const PRODUCT_API_ORIGIN = (configuredProductApiOrigin || DEFAULT_PRODUCT_API_ORIGIN).replace(/\/+$/, "");

const productAPI = axios.create({
    baseURL: `${PRODUCT_API_ORIGIN}/api/`,
    timeout: 15000,
    withCredentials: false,
    headers: {
        "Content-Type": "application/json",
    },
});

export default productAPI;
