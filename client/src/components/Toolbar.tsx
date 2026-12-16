import { useState } from "react";
import { useCharacter } from "../contexts/CharacterContext";
import type { CharacterResponse } from "voice-tracker-api/wire";
import CircularProgress from "@mui/material/CircularProgress";
import IconButton from "@mui/material/IconButton";
import Tooltip from "@mui/material/Tooltip";
import Zoom from "@mui/material/Zoom";
import Dialog from "@mui/material/Dialog";
import DialogTitle from "@mui/material/DialogTitle";
import DialogActions from "@mui/material/DialogActions";
import Button from "@mui/material/Button";
import DeleteIcon from "@mui/icons-material/Delete";
import EditIcon from "@mui/icons-material/Edit";
import { api } from "../api";

interface ToolbarProps {
    characterItem: CharacterResponse;
    getCharacters: () => void;
    setFormOpen: (open: boolean) => void;
}

function Toolbar({ characterItem, getCharacters, setFormOpen }: ToolbarProps) {
    const [, setCharacter] = useCharacter();
    const [isOpen, setOpen] = useState(false);
    const [isDeleting, setDeleting] = useState(false);

    const editCharacter = () => {
        setFormOpen(true);
        setCharacter({
            id: characterItem.id,
            name: characterItem.name,
            description: characterItem.description,
            audioUrl: characterItem.audioUrl,
            blobUrl: "",
            audioBlob: null
        });
    };

    const deleteCharacter = () => {
        setDeleting(true);
        api.delete(`/characters/${characterItem.id}`).then(() => {
            setOpen(false);
            setTimeout(() => setDeleting(false), 250);
            getCharacters();
        }).catch(err => {
            setDeleting(false);
            console.error(err);
        });
    };

    return (
        <>
            <Tooltip slots={{ transition: Zoom }} title="Edit character" placement="top" enterDelay={500}>
                <IconButton aria-label="edit" sx={{ margin: "-12px 0 -12px auto" }} onClick={editCharacter}>
                    <EditIcon />
                </IconButton>
            </Tooltip>

            <Tooltip slots={{ transition: Zoom }} title="Delete character" placement="top" enterDelay={500}>
                <IconButton aria-label="delete" sx={{ margin: "-12px 5px -12px 0" }} onClick={() => setOpen(true)}>
                    <DeleteIcon />
                </IconButton>
            </Tooltip>

            <Dialog
                open={isOpen}
                onClose={() => setOpen(false)}
                aria-labelledby="alert-dialog-title"
            >
                <DialogTitle id="alert-dialog-title">{`Delete ${characterItem.name}?`}</DialogTitle>
                <DialogActions>
                    <Button onClick={() => setOpen(false)}>Cancel</Button>
                    {isDeleting
                        ? <CircularProgress size={36} sx={{ mr: 2, ml: 3 }} />
                        : <Button onClick={deleteCharacter} autoFocus color="error">Delete</Button>}
                </DialogActions>
            </Dialog>
        </>
    );
};

export default Toolbar;
