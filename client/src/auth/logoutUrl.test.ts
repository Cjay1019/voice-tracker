import { test, expect } from "vitest";
import { buildLogoutUrl } from "./logoutUrl";

test("builds the Cognito logout URL with the app's registered logout URL", () => {
    const url = new URL(buildLogoutUrl({ authDomain: "auth.example.com", clientId: "abc123", origin: "https://app.example.com" }));

    expect(url.origin).toBe("https://auth.example.com");
    expect(url.pathname).toBe("/logout");
    expect(url.searchParams.get("client_id")).toBe("abc123");
    expect(url.searchParams.get("logout_uri")).toBe("https://app.example.com/");
});

test("works for the local dev origin", () => {
    const url = new URL(buildLogoutUrl({ authDomain: "auth.example.com", clientId: "abc123", origin: "http://localhost:3000" }));

    expect(url.searchParams.get("logout_uri")).toBe("http://localhost:3000/");
});
