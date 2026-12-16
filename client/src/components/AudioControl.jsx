import { useState, useEffect, useRef } from "react";
import Button from "@mui/material/Button";
import PlayCircleFilledIcon from "@mui/icons-material/PlayCircleFilled";
import PauseCircleFilledIcon from "@mui/icons-material/PauseCircleFilled";

function AudioControl({ fileUrl }) {
    const audio = useRef(null);
    const [isPlaying, setPlaying] = useState(false);

    useEffect(() => {
        if (isPlaying) {
            // play() rejects if the file can't be loaded or the browser blocks it; show the idle button again.
            audio.current.play().catch(() => setPlaying(false));
        } else {
            audio.current.pause();
        }
    }, [isPlaying]);

    const playPause = e => {
        e.preventDefault();
        setPlaying(playing => !playing);
    };

    return (
        <>
            <audio src={fileUrl || undefined} ref={audio} onEnded={() => setPlaying(false)} />
            <Button onClick={playPause}>
                {isPlaying ?
                    <PauseCircleFilledIcon sx={{ color: "primary.main" }} />
                    :
                    <PlayCircleFilledIcon sx={{ color: "primary.main" }} />}
            </Button>
        </>
    );
};

export default AudioControl;
