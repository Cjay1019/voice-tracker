/** Cognito's logout endpoint takes the client and one of the client's registered logout URLs. */
export const buildLogoutUrl = ({ authDomain, clientId, origin }) =>
    `https://${authDomain}/logout?client_id=${encodeURIComponent(clientId)}&logout_uri=${encodeURIComponent(`${origin}/`)}`;
