import { userManager, authDomain, clientId } from "./config";
import { buildLogoutUrl } from "./logoutUrl";

/** Clears the local session, then ends the Cognito session so the next sign-in asks for credentials. */
export async function signOut() {
    await userManager.removeUser();
    window.location.assign(buildLogoutUrl({ authDomain, clientId, origin: window.location.origin }));
}
