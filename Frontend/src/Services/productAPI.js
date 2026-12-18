
import axios from "axios";

const productAPI = axios.create({
    baseURL: "https://ecommerce-final-1-lemn.onrender.com/api",
    timeout: 15000,
    withCredentials: false,
    headers: {
        "Content-Type": "application/json",
    },
});

export default productAPI;
