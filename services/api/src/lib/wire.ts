/**
 * What the API sends and accepts over HTTP. The handlers and the client both use these types, so this file
 * must stay free of imports: the client's build includes it and shouldn't need AWS or Lambda types.
 */

/** A presigned S3 form POST. Send `fields` first, then the file. */
export interface UploadPost {
  url: string;
  fields: Record<string, string>;
}

export interface ProfileResponse {
  name: string;
  darkModeOn: boolean;
}

export interface UpdateProfileRequest {
  darkModeOn?: boolean;
  name?: string;
}

export interface CharacterResponse {
  id: string;
  name: string;
  description: string;
  /** Short-lived URL to stream the character's audio. */
  audioUrl: string;
  createdAt: string;
  updatedAt: string;
}

export interface ListCharactersResponse {
  characters: CharacterResponse[];
}

export interface CreateCharacterRequest {
  name: string;
  description?: string;
}

export interface UpdateCharacterRequest {
  name?: string;
  description?: string;
  /** Ask for a presigned form POST to replace the character's audio. */
  newAudio?: boolean;
}

/** A new character always needs its audio uploaded. */
export interface CreateCharacterResponse {
  character: CharacterResponse;
  upload: UploadPost;
}

/** `upload` is only present when the request asked to replace the audio. */
export interface UpdateCharacterResponse {
  character: CharacterResponse;
  upload?: UploadPost;
}
