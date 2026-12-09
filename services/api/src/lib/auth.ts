import { type ApiEvent, HttpError } from "./http.js";

export interface Caller {
  sub: string;
  /** Display name from the ID token, falling back to the email. */
  name: string;
}

/** Reads the caller's identity from the claims API Gateway verified on the JWT. */
export function getCaller(event: ApiEvent): Caller {
  const claims = event.requestContext.authorizer?.jwt?.claims;
  const sub = claims?.sub;
  if (typeof sub !== "string" || !sub) throw new HttpError(401, "Unauthorized.");

  const name = [claims?.name, claims?.email].find((value): value is string => typeof value === "string" && value.length > 0);
  return { sub, name: name ?? "" };
}
