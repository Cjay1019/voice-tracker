const KEY = "voiceTracker.darkMode";

/** The theme last chosen on this device, or null if none was saved (or storage is unavailable). */
export function readStoredDarkMode(): boolean | null {
    try {
        const value = window.localStorage.getItem(KEY);
        return value === "true" ? true : value === "false" ? false : null;
    } catch {
        return null;
    }
}

/** Replaces the page background painted by index.html, so CssBaseline's body color fills the page. */
export function syncDocumentTheme(darkModeOn: boolean): void {
    const { style } = document.documentElement;
    style.backgroundColor = "";
    style.colorScheme = darkModeOn ? "dark" : "light";
}

export function storeDarkMode(darkModeOn: boolean): void {
    try {
        window.localStorage.setItem(KEY, String(darkModeOn));
    } catch {
        // Storage can be blocked (private browsing, strict settings). The theme then just resets on refresh.
    }
}
