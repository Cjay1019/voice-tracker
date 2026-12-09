export interface Profile {
  darkModeOn: boolean;
  name: string;
  createdAt: string;
}

export type ProfilePatch = Partial<Pick<Profile, "darkModeOn" | "name">>;

export interface Character {
  id: string;
  name: string;
  description: string;
  /** S3 key of the character's audio in the audio bucket. */
  audioKey: string;
  createdAt: string;
  updatedAt: string;
}

export type CharacterInput = Pick<Character, "name" | "description">;

export type CharacterPatch = Partial<CharacterInput>;
