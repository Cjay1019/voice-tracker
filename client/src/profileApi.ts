import { createApiClient } from "./http";

/** The user's profile, shared by all apps. */
export interface Profile {
    name: string;
    darkModeOn: boolean;
}

/** The shared profile API from aws-platform. */
export const profileApi = createApiClient(import.meta.env.VITE_PROFILE_API_URL);
