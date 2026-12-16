import Accordion from "@mui/material/Accordion";
import AccordionSummary from "@mui/material/AccordionSummary";
import AccordionDetails from "@mui/material/AccordionDetails";
import FormControlLabel from "@mui/material/FormControlLabel";
import Typography from "@mui/material/Typography";
import Box from "@mui/material/Box";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import AudioControl from "./AudioControl";
import Toolbar from "./Toolbar";
import type { CharacterResponse } from "voice-tracker-api/wire";

interface ListProps {
    characters: CharacterResponse[];
    getCharacters: () => void;
    setFormOpen: (open: boolean) => void;
}

function List({ characters, getCharacters, setFormOpen }: ListProps) {
    return (
        <Box sx={{ width: "100%", marginBottom: "86px" }}>
            {characters.map(characterItem => (
                <Accordion key={characterItem.id}>
                    <AccordionSummary
                        component="div"
                        expandIcon={<ExpandMoreIcon />}
                        aria-label="Expand"
                        aria-controls="additional-actions1-content"
                        id="additional-actions1-header"
                    >
                        <FormControlLabel
                            aria-label="Acknowledge"
                            onClick={event => event.stopPropagation()}
                            onFocus={event => event.stopPropagation()}
                            control={<AudioControl fileUrl={characterItem.audioUrl} />}
                            label={characterItem.name}
                        />
                    </AccordionSummary>
                    <AccordionDetails sx={{ paddingRight: 0 }}>
                        <Typography color="textSecondary">{characterItem.description}</Typography>
                        <Toolbar characterItem={characterItem} getCharacters={getCharacters} setFormOpen={setFormOpen} />
                    </AccordionDetails>
                </Accordion>
            ))}
        </Box>
    );
}

export default List;
