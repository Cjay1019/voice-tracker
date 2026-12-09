import { getCaller } from "../lib/auth.js";
import { characterId } from "../lib/characters.js";
import { type Deps, getDeps } from "../lib/deps.js";
import { type ApiEvent, HttpError, json, wrap } from "../lib/http.js";

/** Deletes a character and its audio. */
export async function logic(event: ApiEvent, { repo, audio }: Deps) {
  const { sub } = getCaller(event);
  const id = characterId(event);

  const deleted = await repo.deleteCharacter(sub, id);
  if (!deleted) throw new HttpError(404, "Character not found.");

  // The record is already gone, so a failed audio delete only leaves an orphaned object.
  try {
    await audio.deleteObject(deleted.audioKey);
  } catch (err) {
    console.error("Failed to delete audio", deleted.audioKey, err);
  }
  return json(204);
}

export const handler = wrap(getDeps, logic);
