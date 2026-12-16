import { afterEach, expect, test, vi } from "vitest";
import { readStoredDarkMode, storeDarkMode } from "./theme";

afterEach(() => vi.restoreAllMocks());

test("there is no saved choice until one is stored", () => {
    expect(readStoredDarkMode()).toBeNull();
});

test("a stored choice round-trips, both ways", () => {
    storeDarkMode(true);
    expect(readStoredDarkMode()).toBe(true);

    storeDarkMode(false);
    expect(readStoredDarkMode()).toBe(false);
});

test("an unrecognised stored value is ignored", () => {
    window.localStorage.setItem("voiceTracker.darkMode", "maybe");

    expect(readStoredDarkMode()).toBeNull();
});

test("blocked storage neither throws nor stores anything", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => { throw new Error("blocked"); });
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("blocked"); });

    expect(readStoredDarkMode()).toBeNull();
    expect(() => storeDarkMode(true)).not.toThrow();
});
