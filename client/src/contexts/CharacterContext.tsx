import { useState, createContext, useContext, type Dispatch, type ReactNode, type SetStateAction } from "react";

/** The character being created or edited in the form. */
export interface CharacterDraft {
    id: string;
    name: string;
    description: string;
    audioUrl: string;
    blobUrl: string;
    audioBlob: Blob | null;
}

type CharacterState = [CharacterDraft, Dispatch<SetStateAction<CharacterDraft>>];

export const CharacterContext = createContext<CharacterState | undefined>(undefined);

export function useCharacter(): CharacterState {
    const value = useContext(CharacterContext);
    if (!value) throw new Error("useCharacter must be used inside a CharacterProvider");
    return value;
}

export const emptyCharacter: CharacterDraft = {
    id: "",
    name: "",
    description: "",
    audioUrl: "",
    blobUrl: "",
    audioBlob: null
};

export const CharacterProvider = (props: { children: ReactNode }) => {
    const [character, setCharacter] = useState(emptyCharacter);
    return (
        <CharacterContext.Provider value={[character, setCharacter]}>
            {props.children}
        </CharacterContext.Provider>
    );
}
