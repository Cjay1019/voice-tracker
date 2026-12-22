import { useEffect, useMemo, useState } from "react";
import { useAuth } from "react-oidc-context";
import { profileApi, type Profile } from "./profileApi";
import Navbar from "./components/Navbar";
import Home from "./pages/Home";
import Landing from "./pages/Landing";
import { useUser } from "./contexts/UserContext";
import { readStoredDarkMode, storeDarkMode, syncDocumentTheme } from "./theme";
import { createTheme, ThemeProvider } from "@mui/material/styles";
import CssBaseline from "@mui/material/CssBaseline";

function App() {
  const auth = useAuth();
  const [user, setUser] = useUser();
  const [profileLoaded, setProfileLoaded] = useState(false);

  // Load profile after sign-in
  useEffect(() => {
    if (!auth.isAuthenticated) {
      setProfileLoaded(false);
      return;
    }
    // The device's theme seeds a new profile; an existing profile ignores it.
    profileApi.get<Profile>("/me", { params: { darkModeOn: readStoredDarkMode() === true } })
      .then(res => setUser(current => ({ ...current, name: res.data.name, darkModeOn: res.data.darkModeOn })))
      .catch(err => console.error(err))
      .finally(() => setProfileLoaded(true));
  }, [auth.isAuthenticated, setUser]);

  // A failed sign-in leaves the one-time callback URL in the address bar; a successful one clears it itself.
  useEffect(() => {
    if (!auth.isLoading && window.location.pathname === "/callback") {
      window.history.replaceState({}, document.title, "/");
    }
  }, [auth.isLoading]);

  const theme = useMemo(() => createTheme({
    palette: {
      mode: user.darkModeOn ? "dark" : "light"
    }
  }), [user.darkModeOn]);

  // Remember the choice on this device, so it survives a refresh when signed out and so the next
  // page load can use the right colors before the profile arrives.
  useEffect(() => {
    if (user.darkModeOn === null) return;
    storeDarkMode(user.darkModeOn);
    syncDocumentTheme(user.darkModeOn);
  }, [user.darkModeOn]);

  // Wait for the sign-in
  const ready = !auth.isLoading && (!auth.isAuthenticated || profileLoaded);

  // While waiting, still render the themed background so a dark page doesn't flash white.
  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      {ready && (
        <>
          <Navbar />
          {auth.isAuthenticated ? <Home /> : <Landing />}
        </>
      )}
    </ThemeProvider>
  );
}

export default App;
