import { ConditionalCheckFailedException, DynamoDBClient } from "@aws-sdk/client-dynamodb";
import {
  DeleteCommand,
  DynamoDBDocumentClient,
  GetCommand,
  PutCommand,
  QueryCommand,
  UpdateCommand,
} from "@aws-sdk/lib-dynamodb";
import { mockClient } from "aws-sdk-client-mock";
import { beforeEach, describe, expect, it } from "vitest";
import { createRepo } from "../src/lib/repo.js";

const TABLE = "test-table";
const SUB = "user-1";
const NOW = new Date("2026-01-02T03:04:05.000Z");

const ddb = mockClient(DynamoDBDocumentClient);
const repo = createRepo(DynamoDBDocumentClient.from(new DynamoDBClient({})), TABLE, {
  now: () => NOW,
  newId: () => "char-1",
});

const conditionalFailure = () =>
  new ConditionalCheckFailedException({ message: "The conditional request failed", $metadata: {} });

const characterItem = (overrides: Record<string, unknown> = {}) => ({
  PK: `USER#${SUB}`,
  SK: "CHAR#char-1",
  id: "char-1",
  name: "Gandalf",
  description: "Wizard",
  audioKey: `audio/${SUB}/char-1.mp3`,
  createdAt: NOW.toISOString(),
  updatedAt: NOW.toISOString(),
  ...overrides,
});

const lastInput = <T>(command: new (input: never) => T, index = 0) =>
  ddb.commandCalls(command as never)[index].args[0].input as Record<string, unknown>;

beforeEach(() => ddb.reset());

describe("profiles", () => {
  it("gets a profile by the user's key and strips the key attributes", async () => {
    ddb.on(GetCommand).resolves({
      Item: { PK: `USER#${SUB}`, SK: "PROFILE", darkModeOn: true, name: "Ada", createdAt: "t" },
    });

    expect(await repo.getProfile(SUB)).toEqual({ darkModeOn: true, name: "Ada", createdAt: "t" });
    expect(lastInput(GetCommand)).toMatchObject({ TableName: TABLE, Key: { PK: `USER#${SUB}`, SK: "PROFILE" } });
  });

  it("returns undefined when there is no profile", async () => {
    ddb.on(GetCommand).resolves({});
    expect(await repo.getProfile(SUB)).toBeUndefined();
  });

  it("creates a default profile on first access", async () => {
    ddb.on(GetCommand).resolves({});
    ddb.on(PutCommand).resolves({});

    expect(await repo.getOrCreateProfile(SUB, "Ada")).toEqual({
      darkModeOn: false,
      name: "Ada",
      createdAt: NOW.toISOString(),
    });
    expect(lastInput(PutCommand)).toMatchObject({
      Item: { PK: `USER#${SUB}`, SK: "PROFILE", darkModeOn: false, name: "Ada" },
      ConditionExpression: "attribute_not_exists(PK)",
    });
  });

  it("does not overwrite an existing profile", async () => {
    ddb.on(GetCommand).resolves({ Item: { darkModeOn: true, name: "Ada", createdAt: "t" } });

    expect((await repo.getOrCreateProfile(SUB, "Other")).name).toBe("Ada");
    expect(ddb.commandCalls(PutCommand)).toHaveLength(0);
  });

  it("returns the winner when a concurrent request creates the profile first", async () => {
    ddb
      .on(GetCommand)
      .resolvesOnce({})
      .resolvesOnce({ Item: { darkModeOn: false, name: "Winner", createdAt: "t" } });
    ddb.on(PutCommand).rejects(conditionalFailure());

    expect((await repo.getOrCreateProfile(SUB, "Loser")).name).toBe("Winner");
  });

  it("updates only the provided fields and requires the profile to exist", async () => {
    ddb.on(UpdateCommand).resolves({ Attributes: { darkModeOn: true, name: "Ada", createdAt: "t" } });

    expect(await repo.updateProfile(SUB, { darkModeOn: true })).toMatchObject({ darkModeOn: true });
    expect(lastInput(UpdateCommand)).toMatchObject({
      Key: { PK: `USER#${SUB}`, SK: "PROFILE" },
      UpdateExpression: "SET #f0 = :v0",
      ExpressionAttributeNames: { "#f0": "darkModeOn" },
      ExpressionAttributeValues: { ":v0": true },
      ConditionExpression: "attribute_exists(PK)",
    });
  });

  it("returns undefined when updating a missing profile", async () => {
    ddb.on(UpdateCommand).rejects(conditionalFailure());
    expect(await repo.updateProfile(SUB, { name: "Ada" })).toBeUndefined();
  });

  it("reads instead of writing when the patch is empty", async () => {
    ddb.on(GetCommand).resolves({ Item: { darkModeOn: false, name: "Ada", createdAt: "t" } });

    expect(await repo.updateProfile(SUB, {})).toBeDefined();
    expect(ddb.commandCalls(UpdateCommand)).toHaveLength(0);
  });

  it("rethrows unexpected errors", async () => {
    ddb.on(UpdateCommand).rejects(new Error("boom"));
    await expect(repo.updateProfile(SUB, { name: "Ada" })).rejects.toThrow("boom");
  });
});

describe("characters", () => {
  it("lists only the caller's characters, sorted by name, across pages", async () => {
    ddb
      .on(QueryCommand)
      .resolvesOnce({
        Items: [characterItem({ id: "b", name: "zed" }), characterItem({ id: "c", name: "Alice" })],
        LastEvaluatedKey: { PK: "k", SK: "k" },
      })
      .resolvesOnce({ Items: [characterItem({ id: "d", name: "bob" })] });

    const characters = await repo.listCharacters(SUB);

    expect(characters.map((c) => c.name)).toEqual(["Alice", "bob", "zed"]);
    expect(lastInput(QueryCommand, 0)).toMatchObject({
      KeyConditionExpression: "PK = :pk AND begins_with(SK, :sk)",
      ExpressionAttributeValues: { ":pk": `USER#${SUB}`, ":sk": "CHAR#" },
    });
    expect(lastInput(QueryCommand, 1)).toMatchObject({ ExclusiveStartKey: { PK: "k", SK: "k" } });
  });

  it("returns an empty list when the user has no characters", async () => {
    ddb.on(QueryCommand).resolves({});
    expect(await repo.listCharacters(SUB)).toEqual([]);
  });

  it("gets a character by the caller's key", async () => {
    ddb.on(GetCommand).resolves({ Item: characterItem() });

    expect(await repo.getCharacter(SUB, "char-1")).toEqual({
      id: "char-1",
      name: "Gandalf",
      description: "Wizard",
      audioKey: `audio/${SUB}/char-1.mp3`,
      createdAt: NOW.toISOString(),
      updatedAt: NOW.toISOString(),
    });
    expect(lastInput(GetCommand)).toMatchObject({ Key: { PK: `USER#${SUB}`, SK: "CHAR#char-1" } });
  });

  it("creates a character with a generated id and an id-based audio key", async () => {
    ddb.on(PutCommand).resolves({});

    const created = await repo.createCharacter(SUB, { name: "Gandalf", description: "Wizard" });

    expect(created).toMatchObject({ id: "char-1", audioKey: `audio/${SUB}/char-1.mp3`, createdAt: NOW.toISOString() });
    expect(lastInput(PutCommand)).toMatchObject({
      Item: { PK: `USER#${SUB}`, SK: "CHAR#char-1", name: "Gandalf" },
      ConditionExpression: "attribute_not_exists(PK)",
    });
  });

  it("updates a character, stamps updatedAt, and requires it to exist", async () => {
    ddb.on(UpdateCommand).resolves({ Attributes: characterItem({ name: "Gandalf the White" }) });

    const updated = await repo.updateCharacter(SUB, "char-1", { name: "Gandalf the White" });

    expect(updated?.name).toBe("Gandalf the White");
    expect(lastInput(UpdateCommand)).toMatchObject({
      Key: { PK: `USER#${SUB}`, SK: "CHAR#char-1" },
      UpdateExpression: "SET #f0 = :v0, #f1 = :v1",
      ExpressionAttributeNames: { "#f0": "name", "#f1": "updatedAt" },
      ExpressionAttributeValues: { ":v0": "Gandalf the White", ":v1": NOW.toISOString() },
      ConditionExpression: "attribute_exists(PK)",
    });
  });

  it("returns undefined when updating a character that doesn't exist or isn't the caller's", async () => {
    ddb.on(UpdateCommand).rejects(conditionalFailure());
    expect(await repo.updateCharacter(SUB, "missing", { name: "x" })).toBeUndefined();
  });

  it("deletes a character and returns it", async () => {
    ddb.on(DeleteCommand).resolves({ Attributes: characterItem() });

    expect((await repo.deleteCharacter(SUB, "char-1"))?.audioKey).toBe(`audio/${SUB}/char-1.mp3`);
    expect(lastInput(DeleteCommand)).toMatchObject({
      Key: { PK: `USER#${SUB}`, SK: "CHAR#char-1" },
      ConditionExpression: "attribute_exists(PK)",
      ReturnValues: "ALL_OLD",
    });
  });

  it("returns undefined when deleting a character that doesn't exist", async () => {
    ddb.on(DeleteCommand).rejects(conditionalFailure());
    expect(await repo.deleteCharacter(SUB, "missing")).toBeUndefined();
  });

  it("scopes every key to the caller's sub", async () => {
    ddb.on(GetCommand).resolves({});
    await repo.getCharacter("user-2", "char-1");
    expect(lastInput(GetCommand)).toMatchObject({ Key: { PK: "USER#user-2" } });
  });
});
