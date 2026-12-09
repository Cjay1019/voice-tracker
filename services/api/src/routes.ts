/**
 * The API's route table. Shared by the CDK API stack (to create routes, functions
 * and permissions) and the local dev server (to mount handlers), so the two can't drift.
 */

export type TableAction = "GetItem" | "PutItem" | "UpdateItem" | "DeleteItem" | "Query";

export interface RouteSpec {
  method: "GET" | "POST" | "PATCH" | "DELETE";
  /** API Gateway path, e.g. `/api/characters/{id}`. */
  path: string;
  /** Handler module name in `src/handlers/` and the Lambda function name. */
  name: string;
  /**
   * The exact DynamoDB actions the handler's repo calls need. The function is granted
   * only these, so a handler that starts using another operation must list it here.
   */
  table: readonly TableAction[];
  /** Access the handler needs on the audio bucket, if any. */
  audio?: { read?: boolean; write?: boolean; delete?: boolean };
}

export const routes: readonly RouteSpec[] = [
  { method: "GET", path: "/api/me", name: "getMe", table: ["GetItem", "PutItem"] },
  { method: "PATCH", path: "/api/me", name: "updateMe", table: ["GetItem", "PutItem", "UpdateItem"] },
  { method: "GET", path: "/api/characters", name: "listCharacters", table: ["Query"], audio: { read: true } },
  { method: "POST", path: "/api/characters", name: "createCharacter", table: ["PutItem"], audio: { write: true } },
  {
    method: "PATCH",
    path: "/api/characters/{id}",
    name: "updateCharacter",
    table: ["UpdateItem"],
    audio: { write: true },
  },
  {
    method: "DELETE",
    path: "/api/characters/{id}",
    name: "deleteCharacter",
    table: ["DeleteItem"],
    audio: { delete: true },
  },
];
