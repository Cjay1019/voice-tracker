import type { AudioStore } from "./audio.js";
import { type ApiEvent, HttpError } from "./http.js";
import type { Character } from "./types.js";

export interface CharacterResponse {
  id: string;
  name: string;
  description: string;
  /** Short-lived URL to stream the character's audio. */
  audioUrl: string;
  createdAt: string;
  updatedAt: string;
}

export async function presentCharacter(character: Character, audio: AudioStore): Promise<CharacterResponse> {
  return {
    id: character.id,
    name: character.name,
    description: character.description,
    audioUrl: await audio.createPlaybackUrl(character.audioKey),
    createdAt: character.createdAt,
    updatedAt: character.updatedAt,
  };
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Reads the `{id}` path parameter. A malformed id can't match any character, so it's a 404. */
export function characterId(event: ApiEvent): string {
  const id = event.pathParameters?.id;
  if (!id || !UUID.test(id)) throw new HttpError(404, "Character not found.");
  return id;
}
