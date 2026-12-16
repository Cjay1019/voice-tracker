import React, { useContext, useEffect, useMemo, useState } from 'react';
import { BrowserRouter as Router, Switch, Route, Redirect } from "react-router-dom";
import { useAuth } from "react-oidc-context";
import { api } from "./api";
import Navbar from "./components/Navbar";
import Home from "./pages/Home";
import Landing from "./pages/Landing";
import { UserContext } from "./contexts/UserContext";
import { createMuiTheme, ThemeProvider, CssBaseline } from "@material-ui/core";

function App() {
  const auth = useAuth();
  const [user, setUser] = useContext(UserContext);
  const [profileLoaded, setProfileLoaded] = useState(false);

  // Load profile after sign-in
  useEffect(() => {
    if (!auth.isAuthenticated) {
      setProfileLoaded(false);
      return;
    }
    api.get("/me")
      .then(res => setUser(current => ({ ...current, name: res.data.name, darkModeOn: res.data.darkModeOn })))
      .catch(err => console.error(err))
      .finally(() => setProfileLoaded(true));
  }, [auth.isAuthenticated, setUser]);

  const theme = useMemo(() => createMuiTheme({
    palette: {
      type: user.darkModeOn ? "dark" : "light"
    }
  }), [user.darkModeOn]);

  // Wait for the sign-in
  const ready = !auth.isLoading && (!auth.isAuthenticated || profileLoaded);

  return (
    <>
      {ready ?
        <ThemeProvider theme={theme}>
          <CssBaseline />
          <Navbar />
          <Router>
            <Switch>
              <Route path="/callback">
                <Redirect to="/" />
              </Route>
              <Route path="/" render={() => auth.isAuthenticated ? <Home /> : <Landing />} />
            </Switch>
          </Router>
        </ThemeProvider >
        :
        null
      }
    </>
  );
}

export default App;
