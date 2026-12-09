import { z } from "zod";
import { getCaller } from "../lib/auth.js";
import { type Deps, getDeps } from "../lib/deps.js";
import { type ApiEvent, json, parseBody, wrap } from "../lib/http.js";

const bodySchema = z.strictObject({
  darkModeOn: z.boolean().optional(),
  name: z.string().trim().min(1).max(100).optional(),
});

/** Updates the caller's display name and preferences. */
export async function logic(event: ApiEvent, { repo }: Deps) {
  const { sub, name } = getCaller(event);
  const patch = parseBody(event, bodySchema);

  await repo.getOrCreateProfile(sub, name);
  const profile = await repo.updateProfile(sub, patch);
  return json(200, { name: profile?.name, darkModeOn: profile?.darkModeOn });
}

export const handler = wrap(getDeps, logic);
