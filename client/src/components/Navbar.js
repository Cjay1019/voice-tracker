import React, { useContext } from "react";
import { useAuth } from "react-oidc-context";
import { UserContext } from "../contexts/UserContext";
import { AppBar, Toolbar, Typography, Button, Tooltip, Zoom } from "@material-ui/core";
import { makeStyles } from "@material-ui/core/styles";
import Brightness4Icon from '@material-ui/icons/Brightness4';
import Brightness7Icon from '@material-ui/icons/Brightness7';
import { api } from "../api";
import { signOut } from "../auth/logout";

const useStyles = makeStyles(theme => ({
    root: {
        flexGrow: 1,
    },
    menuButton: {
        marginRight: theme.spacing(2),
    },
    title: {
        flexGrow: 1,
    },
}));

function Navbar() {
    const classes = useStyles();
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
                <Typography variant="h6" className={classes.title}>Voice Tracker</Typography>
                <Tooltip TransitionComponent={Zoom} title="Toggle light/dark mode" enterDelay={500}>
                    <Button onClick={toggleDarkMode} color="inherit">
                        {user.darkModeOn ? <Brightness7Icon /> : <Brightness4Icon />}
                    </Button>
                </Tooltip>
                {auth.isAuthenticated ? <Button color="inherit" onClick={signOut}>Logout</Button> : null}
            </Toolbar>
        </AppBar>
    );
};

export default Navbar;
