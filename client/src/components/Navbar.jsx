import { useContext } from "react";
import { useAuth } from "react-oidc-context";
import { UserContext } from "../contexts/UserContext";
import AppBar from "@mui/material/AppBar";
import Toolbar from "@mui/material/Toolbar";
import Typography from "@mui/material/Typography";
import Button from "@mui/material/Button";
import Tooltip from "@mui/material/Tooltip";
import Zoom from "@mui/material/Zoom";
import Brightness4Icon from "@mui/icons-material/Brightness4";
import Brightness7Icon from "@mui/icons-material/Brightness7";
import { api } from "../api";
import { signOut } from "../auth/logout";

function Navbar() {
    const auth = useAuth();
    const [user, setUser] = useContext(UserContext);

    const toggleDarkMode = () => {
        const darkModeOn = !user.darkModeOn;
        if (auth.isAuthenticated) api.patch("/me", { darkModeOn }).catch(err => console.error(err));
        setUser({ ...user, darkModeOn });
    };

    return (
        <AppBar position="static">
            <Toolbar>
                <Typography variant="h6" sx={{ flexGrow: 1 }}>Voice Tracker</Typography>
                <Tooltip slots={{ transition: Zoom }} title="Toggle light/dark mode" enterDelay={500}>
                    <Button onClick={toggleDarkMode} color="inherit" aria-label="Toggle light/dark mode">
                        {user.darkModeOn ? <Brightness7Icon /> : <Brightness4Icon />}
                    </Button>
                </Tooltip>
                {auth.isAuthenticated ? <Button color="inherit" onClick={signOut}>Logout</Button> : null}
            </Toolbar>
        </AppBar>
    );
};

export default Navbar;
