import type { ReactNode } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import { ThemeProvider, createTheme } from "@mui/material/styles";

const auth = vi.hoisted(() => ({ isAuthenticated: false, isLoading: false, error: null as Error | null, signinRedirect: vi.fn() }));
const getCharacters = vi.hoisted(() => vi.fn());

vi.mock("react-oidc-context", () => ({ useAuth: () => auth }));
vi.mock("./auth/config", () => ({ userManager: {}, authDomain: "auth.example.com", clientId: "abc" }));
vi.mock("./api", () => ({ api: { get: getCharacters, patch: vi.fn(), post: vi.fn(), delete: vi.fn() } }));
const profileApi = vi.hoisted(() => ({ get: vi.fn(), patch: vi.fn() }));
vi.mock("./profileApi", () => ({ profileApi }));
vi.mock("mic-recorder-to-mp3", () => ({ default: class { start() {} stop() {} } }));

import { UserProvider } from "./contexts/UserContext";
import { CharacterProvider } from "./contexts/CharacterContext";
import App from "./App";
import Landing from "./pages/Landing";
import Home from "./pages/Home";
import Navbar from "./components/Navbar";
import List from "./components/List";
import CharacterForm from "./components/CharacterForm";
import AudioControl from "./components/AudioControl";
import RecordPulse from "./components/RecordPulse";
import Copyright from "./components/Copyright";

const createdAt = "2026-01-01T00:00:00.000Z";
const characters = [
    { id: "1", name: "Grumble the Gnome", description: "Loud and cheerful", audioUrl: "https://audio.example.com/1.mp3", createdAt, updatedAt: createdAt },
    { id: "2", name: "Lady Vex", description: "Cold and precise", audioUrl: "https://audio.example.com/2.mp3", createdAt, updatedAt: createdAt }
];

// A bad MUI prop or a React 19 misuse shows up as a console error, not a thrown exception.
let consoleErrors: string[];
beforeEach(() => {
    consoleErrors = [];
    vi.spyOn(console, "error").mockImplementation((...args) => consoleErrors.push(args.map(String).join(" ")));
    getCharacters.mockResolvedValue({ data: { characters } });
    window.HTMLMediaElement.prototype.pause = vi.fn();
    window.HTMLMediaElement.prototype.play = vi.fn().mockResolvedValue(undefined);
});
afterEach(() => {
    expect(consoleErrors).toEqual([]);
    vi.restoreAllMocks();
});

const renderWithProviders = (ui: ReactNode) => render(
    <ThemeProvider theme={createTheme({ palette: { mode: "dark" } })}>
        <UserProvider><CharacterProvider>{ui}</CharacterProvider></UserProvider>
    </ThemeProvider>
);

test("the landing page offers sign-in and starts the redirect", () => {
    renderWithProviders(<Landing />);

    fireEvent.click(screen.getByRole("button", { name: "Sign in or create an account" }));

    expect(auth.signinRedirect).toHaveBeenCalled();
    expect(screen.getByText(/Copyright/)).toBeTruthy();
});

test("the landing page shows a failed sign-in", () => {
    auth.error = new Error("access_denied");
    renderWithProviders(<Landing />);
    expect(screen.getByText("access_denied")).toBeTruthy();
    auth.error = null;
});

test("the navbar shows Logout only when signed in", () => {
    auth.isAuthenticated = false;
    const { unmount } = renderWithProviders(<Navbar />);
    expect(screen.queryByText("Logout")).toBeNull();
    expect(screen.getByRole("button", { name: "Toggle light/dark mode" })).toBeTruthy();
    unmount();

    auth.isAuthenticated = true;
    renderWithProviders(<Navbar />);
    expect(screen.getByText("Logout")).toBeTruthy();
    auth.isAuthenticated = false;
});

test("home loads the characters and filters them by name", async () => {
    renderWithProviders(<Home />);

    await screen.findByText("Grumble the Gnome");
    expect(screen.getByText("Lady Vex")).toBeTruthy();

    fireEvent.change(screen.getByLabelText("Search by name"), { target: { value: "vex" } });

    expect(screen.queryByText("Grumble the Gnome")).toBeNull();
    expect(screen.getByText("Lady Vex")).toBeTruthy();
});

test("a character's edit and delete controls render", async () => {
    renderWithProviders(<List characters={characters} getCharacters={vi.fn()} setFormOpen={vi.fn()} />);

    // The name stops clicks so playing audio does not toggle the row; the header itself expands it.
    fireEvent.click(screen.getAllByRole("button", { name: "Expand" })[1]);

    await waitFor(() => expect(screen.getAllByRole("button", { name: "edit" }).length).toBeGreaterThan(0));
    // Collapsed rows are hidden from the accessibility tree, so only the expanded row's controls match.
    fireEvent.click(screen.getByRole("button", { name: "delete" }));
    expect(await screen.findByText("Delete Lady Vex?")).toBeTruthy();
});

test("the character form renders its fields and limits", async () => {
    renderWithProviders(<CharacterForm formIsOpen setFormOpen={vi.fn()} getCharacters={vi.fn()} />);

    const name = await screen.findByLabelText("Name");
    expect(name.getAttribute("maxlength")).toBe("100");
    expect(screen.getByLabelText("Description").getAttribute("maxlength")).toBe("2000");
    expect((screen.getByRole("button", { name: "Create" }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByRole("button", { name: "Record" })).toBeTruthy();
});

test("the audio button plays, then pauses", async () => {
    const { container } = renderWithProviders(<AudioControl fileUrl="https://audio.example.com/1.mp3" />);
    const button = screen.getByRole("button");

    fireEvent.click(button);
    await waitFor(() => expect(window.HTMLMediaElement.prototype.play).toHaveBeenCalledTimes(1));

    fireEvent.click(button);
    await waitFor(() => expect(window.HTMLMediaElement.prototype.pause).toHaveBeenCalled());
    expect(container.querySelector("audio")?.getAttribute("src")).toBe("https://audio.example.com/1.mp3");
});

test("the audio button recovers when playback is refused", async () => {
    window.HTMLMediaElement.prototype.play = vi.fn().mockRejectedValue(new Error("NotAllowedError"));
    renderWithProviders(<AudioControl fileUrl="https://audio.example.com/1.mp3" />);

    fireEvent.click(screen.getByRole("button"));

    await waitFor(() => expect(window.HTMLMediaElement.prototype.pause).toHaveBeenCalledTimes(2));
});

test("the small presentational components render", () => {
    renderWithProviders(<><RecordPulse /><Copyright /></>);
    expect(screen.getByText(/Conner Leigh/)).toBeTruthy();
});

const renderApp = () => render(<UserProvider><CharacterProvider><App /></CharacterProvider></UserProvider>);

test("a signed-out visitor's theme choice survives a refresh", () => {
    const first = renderApp();
    expect(window.localStorage.getItem("voiceTracker.darkMode")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Toggle light/dark mode" }));
    expect(window.localStorage.getItem("voiceTracker.darkMode")).toBe("true");
    first.unmount();

    renderApp();
    expect(getComputedStyle(document.body).backgroundColor).toBe("rgb(18, 18, 18)");
});

test("a saved dark theme is painted while sign-in is still pending", () => {
    window.localStorage.setItem("voiceTracker.darkMode", "true");
    auth.isLoading = true;

    try {
        renderApp();

        expect(getComputedStyle(document.body).backgroundColor).toBe("rgb(18, 18, 18)");
        expect(screen.queryByRole("button", { name: "Toggle light/dark mode" })).toBeNull();
    } finally {
        auth.isLoading = false;
    }
});

test("a signed-in user's theme loads from and saves to the shared profile", async () => {
    window.localStorage.setItem("voiceTracker.darkMode", "true");
    auth.isAuthenticated = true;
    profileApi.get.mockResolvedValue({ data: { name: "Sam", darkModeOn: false } });
    profileApi.patch.mockResolvedValue({});

    try {
        renderApp();
        await screen.findByText("Grumble the Gnome");

        expect(profileApi.get).toHaveBeenCalledWith("/me", { params: { darkModeOn: true } });
        expect(window.localStorage.getItem("voiceTracker.darkMode")).toBe("false");

        fireEvent.click(screen.getByRole("button", { name: "Toggle light/dark mode" }));
        expect(profileApi.patch).toHaveBeenCalledWith("/me", { darkModeOn: true });
    } finally {
        auth.isAuthenticated = false;
    }
});

test("switching to light mode clears the dark background painted before load", () => {
    window.localStorage.setItem("voiceTracker.darkMode", "true");
    document.documentElement.style.backgroundColor = "#121212";
    renderApp();

    fireEvent.click(screen.getByRole("button", { name: "Toggle light/dark mode" }));

    expect(document.documentElement.style.backgroundColor).toBe("");
    expect(document.documentElement.style.colorScheme).toBe("light");
});
