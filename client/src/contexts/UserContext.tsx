import { useState, createContext, useContext, type Dispatch, type ReactNode, type SetStateAction } from "react";

export interface User {
    name: string;
    /** Null until the profile has loaded. */
    darkModeOn: boolean | null;
}

type UserState = [User, Dispatch<SetStateAction<User>>];

export const UserContext = createContext<UserState | undefined>(undefined);

export function useUser(): UserState {
    const value = useContext(UserContext);
    if (!value) throw new Error("useUser must be used inside a UserProvider");
    return value;
}

/** The signed-in user's profile. Comes from the OIDC auth context. */
export const UserProvider = (props: { children: ReactNode }) => {
    const [user, setUser] = useState<User>({
        name: "",
        darkModeOn: null
    });
    return (
        <UserContext.Provider value={[user, setUser]}>
            {props.children}
        </UserContext.Provider>
    );
}
