import { randomUUID } from "node:crypto";
import type { APIGatewayProxyEventV2WithJWTAuthorizer } from "aws-lambda";
import type { AudioStore } from "../src/lib/audio.js";
import type { Deps } from "../src/lib/deps.js";
import type { Repo } from "../src/lib/repo.js";
import type { Character, Profile } from "../src/lib/types.js";

export interface FakeDeps extends Deps {
  audio: AudioStore & { deleted: string[]; failDelete: boolean };
}

/** An in-memory stand-in for the repo and audio store, scoped per user like the real ones. */
export function fakeDeps(): FakeDeps {
  const profiles = new Map<string, Profile>();
  const characters = new Map<string, Character>(); // keyed by `${sub}/${id}`

  const repo: Repo = {
    async getProfile(sub) {
      return profiles.get(sub);
    },
    async getOrCreateProfile(sub, name) {
      const existing = profiles.get(sub);
      if (existing) return existing;
      const profile = { darkModeOn: false, name, createdAt: "2026-01-01T00:00:00.000Z" };
      profiles.set(sub, profile);
      return profile;
    },
    async updateProfile(sub, patch) {
      const existing = profiles.get(sub);
      if (!existing) return undefined;
      const updated = { ...existing, ...Object.fromEntries(Object.entries(patch).filter(([, v]) => v !== undefined)) };
      profiles.set(sub, updated);
      return updated;
    },
    async listCharacters(sub) {
      return [...characters.entries()]
        .filter(([key]) => key.startsWith(`${sub}/`))
        .map(([, character]) => character)
        .sort((a, b) => a.name.localeCompare(b.name));
    },
    async getCharacter(sub, id) {
      return characters.get(`${sub}/${id}`);
    },
    async createCharacter(sub, input) {
      const id = randomUUID();
      const character: Character = {
        id,
        ...input,
        audioKey: `audio/${sub}/${id}.mp3`,
        createdAt: "2026-01-01T00:00:00.000Z",
        updatedAt: "2026-01-01T00:00:00.000Z",
      };
      characters.set(`${sub}/${id}`, character);
      return character;
    },
    async updateCharacter(sub, id, patch) {
      const existing = characters.get(`${sub}/${id}`);
      if (!existing) return undefined;
      const updated = {
        ...existing,
        ...Object.fromEntries(Object.entries(patch).filter(([, v]) => v !== undefined)),
        updatedAt: "2026-02-02T00:00:00.000Z",
      };
      characters.set(`${sub}/${id}`, updated);
      return updated;
    },
    async deleteCharacter(sub, id) {
      const existing = characters.get(`${sub}/${id}`);
      characters.delete(`${sub}/${id}`);
      return existing;
    },
  };

  const audio: FakeDeps["audio"] = {
    deleted: [],
    failDelete: false,
    async createUploadPost(key) {
      return { url: "https://audio.example.com/", fields: { key } };
    },
    async createPlaybackUrl(key) {
      return `https://audio.example.com/${key}?signed`;
    },
    async deleteObject(key) {
      if (audio.failDelete) throw new Error("S3 is down");
      audio.deleted.push(key);
    },
  };

  return { repo, audio };
}

interface EventOptions {
  sub?: string | null;
  claims?: Record<string, string>;
  body?: unknown;
  rawBody?: string;
  pathParameters?: Record<string, string>;
}

export function makeEvent(options: EventOptions = {}): APIGatewayProxyEventV2WithJWTAuthorizer {
  const sub = options.sub === undefined ? "user-1" : options.sub;
  const claims = { ...(sub ? { sub } : {}), ...options.claims };
  return {
    version: "2.0",
    routeKey: "ANY /",
    rawPath: "/",
    rawQueryString: "",
    headers: {},
    isBase64Encoded: false,
    body: options.rawBody ?? (options.body === undefined ? undefined : JSON.stringify(options.body)),
    pathParameters: options.pathParameters,
    requestContext: {
      authorizer: { principalId: "", integrationLatency: 0, jwt: { claims, scopes: [] } },
    },
  } as unknown as APIGatewayProxyEventV2WithJWTAuthorizer;
}

export const parse = (result: { body?: string }) => (result.body ? JSON.parse(result.body) : undefined);
