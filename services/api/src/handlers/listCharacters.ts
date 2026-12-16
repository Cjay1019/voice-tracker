import { getCaller } from "../lib/auth.js";
import { presentCharacter } from "../lib/characters.js";
import { type Deps, getDeps } from "../lib/deps.js";
import { type ApiEvent, json, wrap } from "../lib/http.js";
import type { ListCharactersResponse } from "../lib/wire.js";

/** Lists the caller's characters, each with a playback URL for its audio. */
export async function logic(event: ApiEvent, { repo, audio }: Deps) {
  const { sub } = getCaller(event);
  const characters = await repo.listCharacters(sub);
  return json(200, { characters: await Promise.all(characters.map((c) => presentCharacter(c, audio))) } satisfies ListCharactersResponse);
}

export const handler = wrap(getDeps, logic);
