import { getCaller } from "../lib/auth.js";
import { type Deps, getDeps } from "../lib/deps.js";
import { type ApiEvent, json, wrap } from "../lib/http.js";
import type { ProfileResponse } from "../lib/wire.js";

/** Returns the caller's profile, creating it with defaults on first sign-in. */
export async function logic(event: ApiEvent, { repo }: Deps) {
  const { sub, name } = getCaller(event);
  const profile = await repo.getOrCreateProfile(sub, name);
  return json(200, { name: profile.name, darkModeOn: profile.darkModeOn } satisfies ProfileResponse);
}

export const handler = wrap(getDeps, logic);
