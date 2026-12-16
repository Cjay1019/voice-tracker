import React from 'react';
import ReactDOM from 'react-dom';
import { AuthProvider } from "react-oidc-context";
import './index.css';
import App from './App';
import { userManager } from "./auth/config";
import { UserProvider } from "./contexts/UserContext";
import * as serviceWorker from './serviceWorker';
import { CharacterProvider } from './contexts/CharacterContext';

// After Cognito redirects back to /callback, drop the one-time code from the address bar.
const onSigninCallback = () => window.history.replaceState({}, document.title, "/");

ReactDOM.render(
  <React.StrictMode>
    <AuthProvider userManager={userManager} onSigninCallback={onSigninCallback}>
      <UserProvider>
        <CharacterProvider>
          <App />
        </CharacterProvider>
      </UserProvider>
    </AuthProvider>
  </React.StrictMode>,
  document.getElementById('root')
);

// If you want your app to work offline and load faster, you can change
// unregister() to register() below. Note this comes with some pitfalls.
// Learn more about service workers: https://bit.ly/CRA-PWA
serviceWorker.unregister();
