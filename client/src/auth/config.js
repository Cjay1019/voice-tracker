import { UserManager, WebStorageStateStore } from "oidc-client-ts";

export const authority = process.env.REACT_APP_OIDC_AUTHORITY;
export const clientId = process.env.REACT_APP_OIDC_CLIENT_ID;
export const authDomain = process.env.REACT_APP_AUTH_DOMAIN;

if (!authority || !clientId || !authDomain) {
    throw new Error("Missing REACT_APP_OIDC_AUTHORITY, REACT_APP_OIDC_CLIENT_ID or REACT_APP_AUTH_DOMAIN. See client/.env.example.");
}

/**
 * Signs in through the shared Cognito pool's hosted page.
 * Tokens live in localStorage so a refresh token keeps you signed in across visits for 30 days.
 */
export const userManager = new UserManager({
    authority,
    client_id: clientId,
    redirect_uri: `${window.location.origin}/callback`,
    response_type: "code",
    scope: "openid email profile",
    userStore: new WebStorageStateStore({ store: window.localStorage }),
    automaticSilentRenew: true
});
