import { useState, type ChangeEvent } from "react";
import AudioControl from "./AudioControl";
import { useCharacter, emptyCharacter } from "../contexts/CharacterContext";
import "../lamejsGlobals";
import MicRecorder from "mic-recorder-to-mp3";
import { api } from "../api";
import { uploadAudio } from "../audioUpload";
import type { CreateCharacterResponse, UpdateCharacterResponse } from "voice-tracker-api/wire";
import TextField from "@mui/material/TextField";
import CircularProgress from "@mui/material/CircularProgress";
import Dialog from "@mui/material/Dialog";
import DialogTitle from "@mui/material/DialogTitle";
import DialogContent from "@mui/material/DialogContent";
import DialogActions from "@mui/material/DialogActions";
import Button from "@mui/material/Button";
import Typography from "@mui/material/Typography";
import Box from "@mui/material/Box";

const Mp3Recorder = new MicRecorder({ bitRate: 320 });

interface CharacterFormProps {
    formIsOpen: boolean;
    setFormOpen: (open: boolean) => void;
    getCharacters: () => void;
}

function CharacterForm({ formIsOpen, setFormOpen, getCharacters }: CharacterFormProps) {
    const [character, setCharacter] = useCharacter();
    const [isRecording, setRecording] = useState(false);
    const [isCreating, setCreating] = useState(false);
    const [error, setError] = useState("");

    const isUpdating = () => character.id ? true : false;

    const handleClose = () => {
        setFormOpen(false);
        setError("");
        if (isUpdating()) setTimeout(() => resetForm(), 250);
    };

    const handleChange = (e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setCharacter({ ...character, [e.target.name]: e.target.value });

    const audioRecorded = () => character.audioUrl || (!isRecording && character.audioBlob);

    const readyToCreate = () => audioRecorded() && character.name;

    const resetForm = () => setCharacter(emptyCharacter);

    const startRecording = () => {
        navigator.mediaDevices.getUserMedia({ audio: true }).then(() => {
            Mp3Recorder.start().then(() => setRecording(true)).catch(e => console.error(e));
        }).catch((err) => console.error(err));
    };

    const stopRecording = () => {
        Mp3Recorder.stop().getMp3().then(([, blob]) => {
            setCharacter({ ...character, blobUrl: URL.createObjectURL(blob), audioBlob: blob, audioUrl: "" });
            setRecording(false);
        }).catch(e => console.error(e));
    };

    // The API stores the character and returns a  form, then the audio goes to S3.
    const saveCharacter = async () => {
        const { id, name, description, audioBlob } = character;

        if (isUpdating()) {
            const res = await api.patch<UpdateCharacterResponse>(`/characters/${id}`, { name, description, newAudio: Boolean(audioBlob) });
            if (res.data.upload && audioBlob) await uploadAudio(res.data.upload, audioBlob);
            return;
        }

        if (!audioBlob) throw new Error("There is no recording to upload.");
        const res = await api.post<CreateCharacterResponse>("/characters", { name, description });
        try {
            await uploadAudio(res.data.upload, audioBlob);
        } catch (err) {
            // Don't leave a character with no audio behind.
            await api.delete(`/characters/${res.data.character.id}`).catch(() => {});
            throw err;
        }
    };

    const handleSave = () => {
        setCreating(true);
        setError("");
        saveCharacter().then(() => {
            handleClose();
            setTimeout(() => setCreating(false), 250);
            resetForm();
            getCharacters();
        }).catch(err => {
            setCreating(false);
            setError("Couldn't save the character. Please try again.");
            console.error(err);
        });
    };

    return (
        <Dialog open={formIsOpen} onClose={handleClose} aria-labelledby="form-dialog-title">
            <DialogTitle id="form-dialog-title">{isUpdating() ? `Update ${character.name}` : "Create new character"}</DialogTitle>
            <DialogContent>
                <TextField
                    autoComplete="off"
                    autoFocus
                    name="name"
                    value={character.name}
                    margin="dense"
                    variant="outlined"
                    id="name"
                    label="Name"
                    type="text"
                    fullWidth
                    slotProps={{ htmlInput: { maxLength: 100 } }}
                    onChange={handleChange}
                />
                <TextField
                    autoComplete="off"
                    name="description"
                    value={character.description}
                    multiline
                    minRows={4}
                    maxRows={8}
                    margin="dense"
                    variant="outlined"
                    id="description"
                    label="Description"
                    type="text"
                    fullWidth
                    slotProps={{ htmlInput: { maxLength: 2000 } }}
                    onChange={handleChange}
                />
                <Button onClick={isRecording ? stopRecording : startRecording} sx={{ width: 64 }}>
                    {isRecording ? "Stop" : "Record"}
                </Button>
                <Box sx={{ width: 24, display: "inline-block" }}>
                    {audioRecorded() && <AudioControl fileUrl={character.blobUrl || character.audioUrl} />}
                </Box>
                {error && <Typography color="error" variant="body2">{error}</Typography>}
            </DialogContent>
            <DialogActions>
                <Button onClick={handleClose} color="primary">
                    Cancel
                </Button>
                {isCreating
                    ? <CircularProgress size={36} sx={{ mr: 2, ml: 3 }} />
                    : <Button onClick={handleSave} color="primary" disabled={!readyToCreate()}>
                        {isUpdating() ? "Update" : "Create"}
                    </Button>}
            </DialogActions>
        </Dialog>
    );
};

export default CharacterForm;
