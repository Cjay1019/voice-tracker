import { describe, expect, it, vi } from "vitest";
import { logic as createCharacter } from "../src/handlers/createCharacter.js";
import { logic as deleteCharacter } from "../src/handlers/deleteCharacter.js";
import { logic as getMe } from "../src/handlers/getMe.js";
import { logic as listCharacters } from "../src/handlers/listCharacters.js";
import { logic as updateCharacter } from "../src/handlers/updateCharacter.js";
import { logic as updateMe } from "../src/handlers/updateMe.js";
import { wrap } from "../src/lib/http.js";
import { fakeDeps, makeEvent, parse } from "./helpers.js";

/** Runs handler logic through `wrap`, as the Lambda entry points do. */
const run = (deps: ReturnType<typeof fakeDeps>, logic: Parameters<typeof wrap<typeof deps>>[1], event = makeEvent()) =>
  wrap(() => deps, logic)(event);

const ID = "11111111-1111-4111-8111-111111111111";

describe("getMe", () => {
  it("creates the profile on first call, named from the ID token", async () => {
    const deps = fakeDeps();
    const result = await run(deps, getMe, makeEvent({ claims: { name: "Ada Lovelace", email: "ada@example.com" } }));

    expect(result.statusCode).toBe(200);
    expect(parse(result)).toEqual({ name: "Ada Lovelace", darkModeOn: false });
  });

  it("falls back to the email when the token has no name", async () => {
    const result = await run(fakeDeps(), getMe, makeEvent({ claims: { email: "ada@example.com" } }));
    expect(parse(result).name).toBe("ada@example.com");
  });

  it("returns 401 without a verified subject", async () => {
    const result = await run(fakeDeps(), getMe, makeEvent({ sub: null }));
    expect(result.statusCode).toBe(401);
  });
});

describe("updateMe", () => {
  it("updates preferences, creating the profile if needed", async () => {
    const result = await run(fakeDeps(), updateMe, makeEvent({ claims: { name: "Ada" }, body: { darkModeOn: true } }));

    expect(result.statusCode).toBe(200);
    expect(parse(result)).toEqual({ name: "Ada", darkModeOn: true });
  });

  it("rejects fields it doesn't own", async () => {
    const result = await run(fakeDeps(), updateMe, makeEvent({ body: { email: "evil@example.com" } }));
    expect(result.statusCode).toBe(400);
  });

  it("rejects an empty name and malformed JSON", async () => {
    expect((await run(fakeDeps(), updateMe, makeEvent({ body: { name: "  " } }))).statusCode).toBe(400);
    expect((await run(fakeDeps(), updateMe, makeEvent({ rawBody: "{not json" }))).statusCode).toBe(400);
  });
});

describe("characters", () => {
  it("creates a character and returns an upload for its audio", async () => {
    const deps = fakeDeps();
    const result = await run(deps, createCharacter, makeEvent({ body: { name: "  Gandalf ", description: "Wizard" } }));
    const body = parse(result);

    expect(result.statusCode).toBe(201);
    expect(body.character).toMatchObject({ name: "Gandalf", description: "Wizard" });
    expect(body.character.audioUrl).toContain("audio/user-1/");
    expect(body.upload.fields.key).toMatch(/^audio\/user-1\/.+\.mp3$/);
    expect(body.character).not.toHaveProperty("audioKey");
  });

  it("defaults the description and requires a name", async () => {
    const ok = await run(fakeDeps(), createCharacter, makeEvent({ body: { name: "Bob" } }));
    expect(parse(ok).character.description).toBe("");
    expect((await run(fakeDeps(), createCharacter, makeEvent({ body: { description: "x" } }))).statusCode).toBe(400);
  });

  it("lists only the caller's characters, sorted, with playback URLs", async () => {
    const deps = fakeDeps();
    await run(deps, createCharacter, makeEvent({ body: { name: "Zed" } }));
    await run(deps, createCharacter, makeEvent({ body: { name: "Alice" } }));
    await run(deps, createCharacter, makeEvent({ sub: "user-2", body: { name: "Other" } }));

    const { characters } = parse(await run(deps, listCharacters));

    expect(characters.map((c: { name: string }) => c.name)).toEqual(["Alice", "Zed"]);
    expect(characters[0].audioUrl).toContain("?signed");
  });

  it("renames without an upload, and returns one when new audio is requested", async () => {
    const deps = fakeDeps();
    const { character } = parse(await run(deps, createCharacter, makeEvent({ body: { name: "Gandalf" } })));
    const event = (body: unknown) => makeEvent({ body, pathParameters: { id: character.id } });

    const renamed = parse(await run(deps, updateCharacter, event({ name: "Gandalf the White" })));
    expect(renamed.character.name).toBe("Gandalf the White");
    expect(renamed.upload).toBeUndefined();

    const rerecorded = parse(await run(deps, updateCharacter, event({ newAudio: true })));
    expect(rerecorded.upload.fields.key).toContain(character.id);
  });

  it("rejects unknown update fields and malformed ids", async () => {
    const deps = fakeDeps();
    const { character } = parse(await run(deps, createCharacter, makeEvent({ body: { name: "Gandalf" } })));

    const unknown = await run(deps, updateCharacter, makeEvent({ body: { audioKey: "x" }, pathParameters: { id: character.id } }));
    expect(unknown.statusCode).toBe(400);

    const malformed = await run(deps, updateCharacter, makeEvent({ body: {}, pathParameters: { id: "../etc" } }));
    expect(malformed.statusCode).toBe(404);
  });

  it("deletes a character and its audio", async () => {
    const deps = fakeDeps();
    const { character } = parse(await run(deps, createCharacter, makeEvent({ body: { name: "Gandalf" } })));

    const result = await run(deps, deleteCharacter, makeEvent({ pathParameters: { id: character.id } }));

    expect(result.statusCode).toBe(204);
    expect(deps.audio.deleted).toEqual([expect.stringMatching(/^audio\/user-1\/.+\.mp3$/)]);
    expect(parse(await run(deps, listCharacters)).characters).toEqual([]);
  });

  it("still succeeds when the audio object can't be deleted", async () => {
    const deps = fakeDeps();
    const { character } = parse(await run(deps, createCharacter, makeEvent({ body: { name: "Gandalf" } })));
    deps.audio.failDelete = true;
    vi.spyOn(console, "error").mockImplementation(() => {});

    const result = await run(deps, deleteCharacter, makeEvent({ pathParameters: { id: character.id } }));
    expect(result.statusCode).toBe(204);
  });

  it("returns 404 for a character that doesn't exist", async () => {
    const result = await run(fakeDeps(), deleteCharacter, makeEvent({ pathParameters: { id: ID } }));
    expect(result.statusCode).toBe(404);
  });
});

describe("user isolation", () => {
  it("never lets one user update or delete another user's character", async () => {
    const deps = fakeDeps();
    const { character } = parse(await run(deps, createCharacter, makeEvent({ body: { name: "Mine" } })));
    const attacker = (body?: unknown) => makeEvent({ sub: "attacker", body, pathParameters: { id: character.id } });

    expect((await run(deps, updateCharacter, attacker({ name: "Stolen" }))).statusCode).toBe(404);
    expect((await run(deps, deleteCharacter, attacker())).statusCode).toBe(404);
    expect(parse(await run(deps, listCharacters)).characters[0].name).toBe("Mine");
  });
});

describe("error handling", () => {
  it("hides unexpected errors behind a generic 500", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const handler = wrap(
      () => fakeDeps(),
      async () => {
        throw new Error("secret table name leaked");
      },
    );

    const result = await handler(makeEvent());

    expect(result.statusCode).toBe(500);
    expect(result.body).not.toContain("secret");
  });
});
