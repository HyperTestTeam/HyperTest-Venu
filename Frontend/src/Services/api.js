
import axios from "axios";

const API = axios.create({
    baseURL: "https://hypertest-venu.onrender.com/api/v1/",
    headers: {
        "Content-Type": "application/json",
    },
});

export default API;
