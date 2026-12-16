import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { AuthProvider } from "react-oidc-context";
import "./index.css";
import App from "./App";
import { userManager } from "./auth/config";
import { UserProvider } from "./contexts/UserContext";
import { CharacterProvider } from "./contexts/CharacterContext";

// After Cognito redirects back to /callback, drop the one-time code from the address bar.
const onSigninCallback = () => window.history.replaceState({}, document.title, "/");

const container = document.getElementById("root");
if (!container) throw new Error("Missing #root element in index.html");

createRoot(container).render(
  <StrictMode>
    <AuthProvider userManager={userManager} onSigninCallback={onSigninCallback}>
      <UserProvider>
        <CharacterProvider>
          <App />
        </CharacterProvider>
      </UserProvider>
    </AuthProvider>
  </StrictMode>
);
