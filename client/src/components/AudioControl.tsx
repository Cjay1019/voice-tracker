import { useState, useEffect, useRef, type MouseEvent } from "react";
import Button from "@mui/material/Button";
import PlayCircleFilledIcon from "@mui/icons-material/PlayCircleFilled";
import PauseCircleFilledIcon from "@mui/icons-material/PauseCircleFilled";

function AudioControl({ fileUrl }: { fileUrl: string }) {
    const audio = useRef<HTMLAudioElement>(null);
    const [isPlaying, setPlaying] = useState(false);

    useEffect(() => {
        const element = audio.current;
        if (!element) return;
        if (isPlaying) {
            // play() rejects if the file can't be loaded or the browser blocks it; show the idle button again.
            element.play().catch(() => setPlaying(false));
        } else {
            element.pause();
        }
    }, [isPlaying]);

    const playPause = (e: MouseEvent) => {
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
