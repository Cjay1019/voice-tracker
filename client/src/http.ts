import axios from "axios";
import { userManager } from "./auth/config";

/** An axios client that sends the signed-in user's ID token and signs out on a 401. */
export function createApiClient(baseURL: string) {
    const client = axios.create({ baseURL });

    client.interceptors.request.use(async config => {
        const user = await userManager.getUser();
        if (user && !user.expired) config.headers.Authorization = `Bearer ${user.id_token}`;
        return config;
    });

    client.interceptors.response.use(
        response => response,
        error => {
            if (error.response && error.response.status === 401) {
                userManager.removeUser().then(() => window.location.assign("/"));
            }
            return Promise.reject(error);
        }
    );

    return client;
}
