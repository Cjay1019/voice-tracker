import { useState, useEffect, type ChangeEvent } from "react";
import List from "../components/List";
import CharacterForm from "../components/CharacterForm";
import TextField from "@mui/material/TextField";
import Container from "@mui/material/Container";
import CircularProgress from "@mui/material/CircularProgress";
import Fab from "@mui/material/Fab";
import Tooltip from "@mui/material/Tooltip";
import Zoom from "@mui/material/Zoom";
import AddIcon from "@mui/icons-material/Add";
import { api } from "../api";
import type { CharacterResponse, ListCharactersResponse } from "voice-tracker-api/wire";

function Home() {
    const [searchTerm, setSearch] = useState("");
    const [characters, setCharacters] = useState<CharacterResponse[] | null>(null);
    const [formIsOpen, setFormOpen] = useState(false);

    const getCharacters = () => {
        api.get<ListCharactersResponse>("/characters").then(res => {
            setCharacters(res.data.characters);
        }).catch(err => console.error(err));
    };

    const handleChange = (e: ChangeEvent<HTMLInputElement>) => setSearch(e.target.value);

    const openForm = () => setFormOpen(true);

    useEffect(() => {
        getCharacters();
    }, []);

    return (
        <Container maxWidth="md">
            {characters ?
                <>
                    <TextField
                        onChange={handleChange}
                        value={searchTerm}
                        sx={{ mt: 2, mb: 1 }}
                        id="outlined-search"
                        label="Search by name"
                        variant="outlined"
                    />
                    <List
                        characters={searchTerm ? characters.filter(character => character.name.toLowerCase().includes(searchTerm.toLowerCase())) : characters}
                        getCharacters={getCharacters} setFormOpen={setFormOpen} />
                    <Tooltip slots={{ transition: Zoom }} title="Add character" placement="left">
                        <Fab
                            color="primary"
                            aria-label="add"
                            sx={{ position: "fixed", bottom: 16, right: 16 }}
                            onClick={openForm}
                        >
                            <AddIcon />
                        </Fab>
                    </Tooltip>
                    <CharacterForm formIsOpen={formIsOpen} setFormOpen={setFormOpen} getCharacters={getCharacters} />
                </>
                :
                <CircularProgress
                    size={80}
                    sx={{ position: "absolute", top: "50%", left: "50%" }}
                />}
        </Container>
    );
};

export default Home;
