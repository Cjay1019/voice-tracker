import { useAuth } from "react-oidc-context";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Grid from "@mui/material/Grid";
import Paper from "@mui/material/Paper";
import Avatar from "@mui/material/Avatar";
import Typography from "@mui/material/Typography";
import LockOutlinedIcon from "@mui/icons-material/LockOutlined";
import Copyright from "../components/Copyright";

function Landing() {
    const auth = useAuth();

    return (
        <Grid container component="main" sx={{ height: "100vh" }}>
            <Grid
                size={{ xs: 0, sm: 4, md: 7 }}
                sx={theme => ({
                    display: { xs: "none", sm: "block" },
                    backgroundImage: "url(https://s3.amazonaws.com/files.d20.io/images/88678395/3x2hzJidAn9egM4u5wED5A/max.jpg?1565327959)",
                    backgroundRepeat: "no-repeat",
                    backgroundColor: theme.palette.mode === "light" ? theme.palette.grey[50] : theme.palette.grey[900],
                    backgroundSize: "cover",
                    backgroundPosition: "center"
                })}
            />
            <Grid
                size={{ xs: 12, sm: 8, md: 5 }}
                component={Paper}
                elevation={6}
                square
                sx={{ transition: "background-color 0.5s ease" }}
            >
                <Box sx={{ mx: 4, my: 8, display: "flex", flexDirection: "column", alignItems: "center" }}>
                    <Avatar sx={{ m: 1, bgcolor: "secondary.main" }}>
                        <LockOutlinedIcon />
                    </Avatar>
                    <Typography component="h1" variant="h5">Sign in</Typography>
                    {auth.error && <Typography color="error" variant="body2">{auth.error.message}</Typography>}
                    <Button
                        fullWidth
                        variant="contained"
                        color="primary"
                        sx={{ mt: 3, mb: 2 }}
                        onClick={() => auth.signinRedirect()}
                    >
                        Sign in or create an account
                    </Button>
                    <Box sx={{ mt: 5 }}>
                        <Copyright />
                    </Box>
                </Box>
            </Grid>
        </Grid>
    );
};

export default Landing;
