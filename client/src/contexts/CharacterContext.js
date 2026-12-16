import React, { useState, createContext } from "react";

export const CharacterContext = createContext();

/** The character being created or edited in the form. */
export const emptyCharacter = {
    id: "",
    name: "",
    description: "",
    audioUrl: "",
    blobUrl: "",
    audioBlob: null
};

export const CharacterProvider = props => {
    const [character, setCharacter] = useState(emptyCharacter);
    return (
        <CharacterContext.Provider value={[character, setCharacter]}>
            {props.children}
        </CharacterContext.Provider>
    );
}
