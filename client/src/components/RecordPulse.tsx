import Box from "@mui/material/Box";
import { keyframes } from "@mui/material/styles";

const pulse = keyframes`
    0% {
        transform: scale(0.95);
        box-shadow: 0 0 0 0 rgba(255, 82, 82, 0.7);
    }
    70% {
        transform: scale(1);
        box-shadow: 0 0 0 10px rgba(255, 82, 82, 0);
    }
    100% {
        transform: scale(0.95);
        box-shadow: 0 0 0 0 rgba(255, 82, 82, 0);
    }
`;

function RecordPulse() {
    return (
        <Box
            sx={{
                background: theme => theme.palette.error.main,
                borderRadius: "50%",
                margin: "10px",
                height: "20px",
                width: "20px",
                transform: "scale(1)",
                animation: `${pulse} 2s infinite`
            }}
        />
    );
};

export default RecordPulse;
