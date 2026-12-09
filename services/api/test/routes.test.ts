import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { routes } from "../src/routes.js";

describe("routes", () => {
  it("has a handler module for every route", () => {
    for (const route of routes) {
      expect(existsSync(resolve(__dirname, `../src/handlers/${route.name}.ts`)), route.name).toBe(true);
    }
  });

  it("uses each method and path once, and each name once", () => {
    expect(new Set(routes.map((r) => `${r.method} ${r.path}`)).size).toBe(routes.length);
    expect(new Set(routes.map((r) => r.name)).size).toBe(routes.length);
  });

  it("serves everything under /api", () => {
    expect(routes.every((r) => r.path.startsWith("/api/"))).toBe(true);
  });

  it("grants every handler at least one table action", () => {
    expect(routes.every((r) => r.table.length > 0)).toBe(true);
  });

  it("only grants audio access to handlers that touch audio", () => {
    const withAudio = routes.filter((r) => r.audio).map((r) => r.name);
    expect(withAudio).toEqual(["listCharacters", "createCharacter", "updateCharacter", "deleteCharacter"]);
  });
});
