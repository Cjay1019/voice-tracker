import React, { useState, createContext } from "react";

export const UserContext = createContext();

/** The signed-in user's profile. Comes from the OIDC auth context. */
export const UserProvider = props => {
    const [user, setUser] = useState({
        name: "",
        darkModeOn: null
    });
    return (
        <UserContext.Provider value={[user, setUser]}>
            {props.children}
        </UserContext.Provider>
    );
}
