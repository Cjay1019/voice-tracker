import { randomUUID } from "node:crypto";
import {
  DeleteCommand,
  type DynamoDBDocumentClient,
  GetCommand,
  PutCommand,
  QueryCommand,
  UpdateCommand,
} from "@aws-sdk/lib-dynamodb";
import type { Character, CharacterInput, CharacterPatch, Profile, ProfilePatch } from "./types.js";

export interface RepoOptions {
  now?: () => Date;
  newId?: () => string;
}

const userKey = (sub: string) => `USER#${sub}`;
const profileKey = (sub: string) => ({ PK: userKey(sub), SK: "PROFILE" });
const characterKey = (sub: string, id: string) => ({ PK: userKey(sub), SK: `CHAR#${id}` });
const CHARACTER_PREFIX = "CHAR#";

const isConditionalFailure = (err: unknown) => err instanceof Error && err.name === "ConditionalCheckFailedException";

/** Builds a `SET` update from the defined entries of `fields`. */
function buildUpdate(fields: Record<string, unknown>) {
  const entries = Object.entries(fields).filter(([, value]) => value !== undefined);
  return {
    UpdateExpression: `SET ${entries.map((_, i) => `#f${i} = :v${i}`).join(", ")}`,
    ExpressionAttributeNames: Object.fromEntries(entries.map(([key], i) => [`#f${i}`, key])),
    ExpressionAttributeValues: Object.fromEntries(entries.map(([, value], i) => [`:v${i}`, value])),
  };
}

const toProfile = (item: Record<string, unknown>): Profile => ({
  darkModeOn: item.darkModeOn as boolean,
  name: item.name as string,
  createdAt: item.createdAt as string,
});

const toCharacter = (item: Record<string, unknown>): Character => ({
  id: item.id as string,
  name: item.name as string,
  description: item.description as string,
  audioKey: item.audioKey as string,
  createdAt: item.createdAt as string,
  updatedAt: item.updatedAt as string,
});

/**
 * Data access for profiles and characters. Every operation is keyed by the
 * caller's `sub`, so one user can never read or modify another user's items.
 */
export function createRepo(db: DynamoDBDocumentClient, tableName: string, options: RepoOptions = {}) {
  const now = options.now ?? (() => new Date());
  const newId = options.newId ?? randomUUID;

  async function getProfile(sub: string): Promise<Profile | undefined> {
    const { Item } = await db.send(new GetCommand({ TableName: tableName, Key: profileKey(sub) }));
    return Item ? toProfile(Item) : undefined;
  }

  /** Returns the profile, creating it with defaults on first access. */
  async function getOrCreateProfile(sub: string, name: string): Promise<Profile> {
    const existing = await getProfile(sub);
    if (existing) return existing;

    const profile: Profile = { darkModeOn: false, name, createdAt: now().toISOString() };
    try {
      await db.send(
        new PutCommand({
          TableName: tableName,
          Item: { ...profileKey(sub), ...profile },
          ConditionExpression: "attribute_not_exists(PK)",
        }),
      );
      return profile;
    } catch (err) {
      if (!isConditionalFailure(err)) throw err;
      // Another request created it first.
      return (await getProfile(sub)) as Profile;
    }
  }

  /** Returns the updated profile, or `undefined` if it doesn't exist. */
  async function updateProfile(sub: string, patch: ProfilePatch): Promise<Profile | undefined> {
    if (Object.values(patch).every((value) => value === undefined)) return getProfile(sub);

    try {
      const { Attributes } = await db.send(
        new UpdateCommand({
          TableName: tableName,
          Key: profileKey(sub),
          ...buildUpdate(patch),
          ConditionExpression: "attribute_exists(PK)",
          ReturnValues: "ALL_NEW",
        }),
      );
      return toProfile(Attributes as Record<string, unknown>);
    } catch (err) {
      if (isConditionalFailure(err)) return undefined;
      throw err;
    }
  }

  /** Returns the user's characters sorted by name. */
  async function listCharacters(sub: string): Promise<Character[]> {
    const characters: Character[] = [];
    let startKey: Record<string, unknown> | undefined;

    do {
      const page = await db.send(
        new QueryCommand({
          TableName: tableName,
          KeyConditionExpression: "PK = :pk AND begins_with(SK, :sk)",
          ExpressionAttributeValues: { ":pk": userKey(sub), ":sk": CHARACTER_PREFIX },
          ExclusiveStartKey: startKey,
        }),
      );
      characters.push(...(page.Items ?? []).map(toCharacter));
      startKey = page.LastEvaluatedKey;
    } while (startKey);

    return characters.sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" }));
  }

  async function getCharacter(sub: string, id: string): Promise<Character | undefined> {
    const { Item } = await db.send(new GetCommand({ TableName: tableName, Key: characterKey(sub, id) }));
    return Item ? toCharacter(Item) : undefined;
  }

  async function createCharacter(sub: string, input: CharacterInput): Promise<Character> {
    const id = newId();
    const timestamp = now().toISOString();
    const character: Character = {
      id,
      name: input.name,
      description: input.description,
      audioKey: `audio/${sub}/${id}.mp3`,
      createdAt: timestamp,
      updatedAt: timestamp,
    };

    await db.send(
      new PutCommand({
        TableName: tableName,
        Item: { ...characterKey(sub, id), ...character },
        ConditionExpression: "attribute_not_exists(PK)",
      }),
    );
    return character;
  }

  /** Returns the updated character, or `undefined` if it doesn't exist. */
  async function updateCharacter(sub: string, id: string, patch: CharacterPatch): Promise<Character | undefined> {
    try {
      const { Attributes } = await db.send(
        new UpdateCommand({
          TableName: tableName,
          Key: characterKey(sub, id),
          ...buildUpdate({ ...patch, updatedAt: now().toISOString() }),
          ConditionExpression: "attribute_exists(PK)",
          ReturnValues: "ALL_NEW",
        }),
      );
      return toCharacter(Attributes as Record<string, unknown>);
    } catch (err) {
      if (isConditionalFailure(err)) return undefined;
      throw err;
    }
  }

  /** Returns the deleted character, or `undefined` if it doesn't exist. */
  async function deleteCharacter(sub: string, id: string): Promise<Character | undefined> {
    try {
      const { Attributes } = await db.send(
        new DeleteCommand({
          TableName: tableName,
          Key: characterKey(sub, id),
          ConditionExpression: "attribute_exists(PK)",
          ReturnValues: "ALL_OLD",
        }),
      );
      return toCharacter(Attributes as Record<string, unknown>);
    } catch (err) {
      if (isConditionalFailure(err)) return undefined;
      throw err;
    }
  }

  return {
    getProfile,
    getOrCreateProfile,
    updateProfile,
    listCharacters,
    getCharacter,
    createCharacter,
    updateCharacter,
    deleteCharacter,
  };
}

export type Repo = ReturnType<typeof createRepo>;
