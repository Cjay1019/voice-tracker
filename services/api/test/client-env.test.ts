import { describe, expect, it } from "vitest";
import { formatClientEnv } from "../dev/clientEnv.js";

const params = {
  issuer: "https://cognito-idp.us-east-2.amazonaws.com/us-east-2_EXAMPLE",
  domain: "https://auth.example.com",
  clientId: "clientid123",
  profileApiUrl: "https://profile.example.com",
};

describe("formatClientEnv", () => {
  it("writes the four variables the client reads", () => {
    const lines = formatClientEnv(params).split("\n");

    expect(lines).toContain("VITE_OIDC_AUTHORITY=https://cognito-idp.us-east-2.amazonaws.com/us-east-2_EXAMPLE");
    expect(lines).toContain("VITE_OIDC_CLIENT_ID=clientid123");
    expect(lines).toContain("VITE_AUTH_DOMAIN=auth.example.com");
    expect(lines).toContain("VITE_PROFILE_API_URL=https://profile.example.com");
  });

  it("reduces the domain URL to its host, ignoring any path or trailing slash", () => {
    expect(formatClientEnv({ ...params, domain: "https://auth.example.com/" })).toContain("VITE_AUTH_DOMAIN=auth.example.com\n");
  });

  it("rejects a domain that isn't a URL", () => {
    expect(() => formatClientEnv({ ...params, domain: "auth.example.com" })).toThrow();
  });
});
