import type { Hono } from "hono";
import { beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../dev/app.js";
import { buildEvent } from "../dev/event.js";
import { logic as createCharacter } from "../src/handlers/createCharacter.js";
import { logic as deleteCharacter } from "../src/handlers/deleteCharacter.js";
import { logic as getMe } from "../src/handlers/getMe.js";
import { logic as listCharacters } from "../src/handlers/listCharacters.js";
import { logic as updateCharacter } from "../src/handlers/updateCharacter.js";
import { logic as updateMe } from "../src/handlers/updateMe.js";
import { wrap } from "../src/lib/http.js";
import { routes } from "../src/routes.js";
import { fakeDeps } from "./helpers.js";

const logics = { getMe, updateMe, listCharacters, createCharacter, updateCharacter, deleteCharacter };

const users: Record<string, Record<string, unknown>> = {
  "token-ada": { sub: "user-ada", name: "Ada Lovelace", email: "ada@example.com", exp: 1893456000 },
  "token-bob": { sub: "user-bob", name: "Bob" },
};

let app: Hono;

beforeEach(async () => {
  const deps = fakeDeps();
  app = await createApp({
    routes,
    loadHandler: async (name) => wrap(() => deps, logics[name as keyof typeof logics]),
    verifyToken: async (token) => {
      const claims = users[token];
      if (!claims) throw new Error("bad token");
      return claims;
    },
  });
});

interface CreatedBody {
  character: { id: string; name: string };
  upload: { fields: { key: string } };
}
interface ListBody {
  characters: unknown[];
}
const read = async <T,>(res: Response) => (await res.json()) as T;

const call = (path: string, init: { method?: string; token?: string; body?: unknown } = {}) =>
  app.request(path, {
    method: init.method ?? "GET",
    headers: {
      ...(init.token ? { authorization: `Bearer ${init.token}` } : {}),
      ...(init.body === undefined ? {} : { "content-type": "application/json" }),
    },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
  });

describe("authentication", () => {
  it("rejects requests without a token, like the API Gateway authorizer", async () => {
    const res = await call("/api/me");

    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ message: "Unauthorized" });
    expect(res.headers.get("www-authenticate")).toBe("Bearer");
  });

  it("rejects an invalid token and a non-bearer header", async () => {
    expect((await call("/api/me", { token: "garbage" })).status).toBe(401);
    expect((await app.request("/api/me", { headers: { authorization: "Basic abc" } })).status).toBe(401);
  });

  it("runs no handler for an unauthenticated write", async () => {
    expect((await call("/api/characters", { method: "POST", body: { name: "Sneaky" } })).status).toBe(401);
    expect(await (await call("/api/characters", { token: "token-ada" })).json()).toEqual({ characters: [] });
  });
});

describe("routing", () => {
  it("serves every route in the shared route table", async () => {
    for (const route of routes) {
      const path = route.path.replace("{id}", "11111111-1111-4111-8111-111111111111");
      const res = await call(path, { method: route.method, token: "token-ada", body: route.method === "GET" || route.method === "DELETE" ? undefined : {} });
      // Anything but the "no such route" 404 body means the route is mounted.
      expect(await res.text(), route.name).not.toBe(JSON.stringify({ message: "Not Found" }));
    }
  });

  it("returns API Gateway's 404 for unknown paths", async () => {
    const res = await call("/api/nope", { token: "token-ada" });

    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ message: "Not Found" });
  });
});

describe("handlers behind the dev server", () => {
  it("names the profile from the verified token's claims", async () => {
    const res = await call("/api/me", { token: "token-ada" });

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ name: "Ada Lovelace", darkModeOn: false });
  });

  it("runs the full character flow, with a 204 delete that has no body", async () => {
    const created = await call("/api/characters", { method: "POST", token: "token-ada", body: { name: "Gandalf" } });
    expect(created.status).toBe(201);
    const { character, upload } = await read<CreatedBody>(created);
    expect(upload.fields.key).toContain(character.id);

    const renamed = await call(`/api/characters/${character.id}`, { method: "PATCH", token: "token-ada", body: { name: "Gandalf the White" } });
    expect((await read<CreatedBody>(renamed)).character.name).toBe("Gandalf the White");

    const deleted = await call(`/api/characters/${character.id}`, { method: "DELETE", token: "token-ada" });
    expect(deleted.status).toBe(204);
    expect(await deleted.text()).toBe("");

    expect(await (await call("/api/characters", { token: "token-ada" })).json()).toEqual({ characters: [] });
  });

  it("keeps users apart using the identity in the token", async () => {
    const { character } = await read<CreatedBody>(
      await call("/api/characters", { method: "POST", token: "token-ada", body: { name: "Mine" } }),
    );

    expect((await call(`/api/characters/${character.id}`, { method: "DELETE", token: "token-bob" })).status).toBe(404);
    expect((await read<ListBody>(await call("/api/characters", { token: "token-bob" }))).characters).toEqual([]);
  });

  it("maps handler validation errors to their status", async () => {
    expect((await call("/api/characters", { method: "POST", token: "token-ada", body: {} })).status).toBe(400);
    expect((await call("/api/me", { method: "PATCH", token: "token-ada", body: { email: "x@y.z" } })).status).toBe(400);
  });
});

describe("buildEvent", () => {
  const input = {
    method: "PATCH",
    routePath: "/api/characters/{id}",
    rawPath: "/api/characters/abc",
    rawQueryString: "a=1",
    headers: { "user-agent": "vitest" },
    pathParameters: { id: "abc" },
    body: "{}",
    claims: { sub: "u1", exp: 1893456000, "cognito:groups": ["admins"] },
  };

  it("matches the shape API Gateway delivers", () => {
    const event = buildEvent(input);

    expect(event.version).toBe("2.0");
    expect(event.routeKey).toBe("PATCH /api/characters/{id}");
    expect(event.pathParameters).toEqual({ id: "abc" });
    expect(event.isBase64Encoded).toBe(false);
    expect(event.requestContext.http).toMatchObject({ method: "PATCH", path: "/api/characters/abc" });
  });

  it("delivers every claim as a string and omits empty path parameters", () => {
    const event = buildEvent({ ...input, pathParameters: {} });

    expect(event.requestContext.authorizer.jwt.claims).toEqual({ sub: "u1", exp: "1893456000", "cognito:groups": '["admins"]' });
    expect(event.pathParameters).toBeUndefined();
  });
});
