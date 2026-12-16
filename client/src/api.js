import axios from "axios";
import { userManager } from "./auth/config";

/** The voice-tracker API. Sends the signed-in user's ID token with every request. */
export const api = axios.create({ baseURL: "/api" });

api.interceptors.request.use(async config => {
    const user = await userManager.getUser();
    if (user && !user.expired) config.headers.Authorization = `Bearer ${user.id_token}`;
    return config;
});

api.interceptors.response.use(
    response => response,
    error => {
        if (error.response && error.response.status === 401) {
            userManager.removeUser().then(() => window.location.assign("/"));
        }
        return Promise.reject(error);
    }
);
