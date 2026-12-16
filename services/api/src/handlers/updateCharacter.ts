import { z } from "zod";
import { getCaller } from "../lib/auth.js";
import { characterId, presentCharacter } from "../lib/characters.js";
import { type Deps, getDeps } from "../lib/deps.js";
import { type ApiEvent, HttpError, json, parseBody, wrap } from "../lib/http.js";
import type { UpdateCharacterResponse } from "../lib/wire.js";

const bodySchema = z.strictObject({
  name: z.string().trim().min(1).max(100).optional(),
  description: z.string().trim().max(2000).optional(),
  /** Request a presigned form POST to replace the character's audio. */
  newAudio: z.boolean().optional(),
});

/** Updates a character's details and, on request, returns an upload for replacement audio. */
export async function logic(event: ApiEvent, { repo, audio }: Deps) {
  const { sub } = getCaller(event);
  const id = characterId(event);
  const { newAudio, ...patch } = parseBody(event, bodySchema);

  const character = await repo.updateCharacter(sub, id, patch);
  if (!character) throw new HttpError(404, "Character not found.");

  const [presented, upload] = await Promise.all([
    presentCharacter(character, audio),
    newAudio ? audio.createUploadPost(character.audioKey) : undefined,
  ]);
  return json(200, { character: presented, upload } satisfies UpdateCharacterResponse);
}

export const handler = wrap(getDeps, logic);
