import React, { useState, useContext } from "react";
import AudioControl from "./AudioControl";
import { CharacterContext, emptyCharacter } from "../contexts/CharacterContext";
import MicRecorder from "mic-recorder-to-mp3";
import { api } from "../api";
import { uploadAudio } from "../audioUpload";
import { TextField, CircularProgress, Dialog, DialogTitle, DialogContent, DialogActions, Button, Typography, makeStyles } from '@material-ui/core';

const useStyles = makeStyles({
    audioContainer: {
        width: "24px",
        display: "inline-block"
    },
    recordButton: {
        width: "64px"
    },
    spinner: {
        width: "36px !important",
        height: "36px !important",
        marginRight: "16px !important",
        marginLeft: "24px !important"
    }
});

const Mp3Recorder = new MicRecorder({ bitRate: 320 });

function CharacterForm({ formIsOpen, setFormOpen, getCharacters }) {
    const classes = useStyles();
    const [character, setCharacter] = useContext(CharacterContext);
    const [isRecording, setRecording] = useState(false);
    const [isCreating, setCreating] = useState(false);
    const [error, setError] = useState("");

    const isUpdating = () => character.id ? true : false;

    const handleClose = () => {
        setFormOpen(false);
        setError("");
        if (isUpdating()) setTimeout(() => resetForm(), 250);
    };

    const handleChange = e => setCharacter({ ...character, [e.target.name]: e.target.value });

    const audioRecorded = () => character.audioUrl || (!isRecording && character.audioBlob);

    const readyToCreate = () => audioRecorded() && character.name;

    const resetForm = () => setCharacter(emptyCharacter);

    const startRecording = () => {
        navigator.mediaDevices.getUserMedia({audio:true}).then((stream) => {
            Mp3Recorder.start().then(() => setRecording(true)).catch(e => console.error(e));
        }).catch((err) => console.error(err));
    };

    const stopRecording = () => {
        Mp3Recorder.stop().getMp3().then(([, blob]) => {
            setCharacter({ ...character, blobUrl: URL.createObjectURL(blob), audioBlob: blob, audioUrl: "" });
            setRecording(false);
        }).catch(e => console.error(e))
    };

    // The API stores the character and returns a  form, then the audio goes to S3.
    const saveCharacter = async () => {
        const { id, name, description, audioBlob } = character;

        if (isUpdating()) {
            const res = await api.patch(`/characters/${id}`, { name, description, newAudio: Boolean(audioBlob) });
            if (res.data.upload) await uploadAudio(res.data.upload, audioBlob);
            return;
        }

        const res = await api.post("/characters", { name, description });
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
                    inputProps={{ maxLength: 100 }}
                    onChange={handleChange}
                />
                <TextField
                    autoComplete="off"
                    name="description"
                    value={character.description}
                    multiline
                    rows={4}
                    rowsMax={8}
                    margin="dense"
                    variant="outlined"
                    id="description"
                    label="Description"
                    type="text"
                    fullWidth
                    inputProps={{ maxLength: 2000 }}
                    onChange={handleChange}
                />
                <Button onClick={isRecording ? stopRecording : startRecording} className={classes.recordButton}>
                    {isRecording ? "Stop" : "Record"}
                </Button>
                <div className={classes.audioContainer}>
                    {audioRecorded() && <AudioControl fileUrl={character.blobUrl || character.audioUrl} />}
                </div>
                {error && <Typography color="error" variant="body2">{error}</Typography>}
            </DialogContent>
            <DialogActions>
                <Button onClick={handleClose} color="primary">
                    Cancel
                </Button>
                {isCreating
                    ? <CircularProgress className={classes.spinner} />
                    : <Button onClick={handleSave} color="primary" disabled={!readyToCreate()}>
                        {isUpdating() ? "Update" : "Create"}
                    </Button>}
            </DialogActions>
        </Dialog>
    )
};

export default CharacterForm;
