import { z } from "zod";
import { getCaller } from "../lib/auth.js";
import { presentCharacter } from "../lib/characters.js";
import { type Deps, getDeps } from "../lib/deps.js";
import { type ApiEvent, json, parseBody, wrap } from "../lib/http.js";
import type { CreateCharacterResponse } from "../lib/wire.js";

const bodySchema = z.strictObject({
  name: z.string().trim().min(1).max(100),
  description: z.string().trim().max(2000).default(""),
});

/** Creates a character and returns a presigned form POST for uploading its audio. */
export async function logic(event: ApiEvent, { repo, audio }: Deps) {
  const { sub } = getCaller(event);
  const input = parseBody(event, bodySchema);

  const character = await repo.createCharacter(sub, input);
  const [presented, upload] = await Promise.all([
    presentCharacter(character, audio),
    audio.createUploadPost(character.audioKey),
  ]);
  return json(201, { character: presented, upload } satisfies CreateCharacterResponse);
}

export const handler = wrap(getDeps, logic);
