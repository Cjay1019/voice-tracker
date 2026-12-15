import type { ApiEvent } from "../src/lib/http.js";

export interface EventInput {
  method: string;
  /** The route as API Gateway declares it, e.g. `/api/characters/{id}`. */
  routePath: string;
  rawPath: string;
  rawQueryString: string;
  /** Header names must already be lowercase, as API Gateway delivers them. */
  headers: Record<string, string>;
  pathParameters: Record<string, string>;
  body: string | undefined;
  /** Verified token claims. */
  claims: Record<string, unknown>;
}

/** Claims reach Lambda as strings, whatever their type in the token. */
const stringifyClaims = (claims: Record<string, unknown>): Record<string, string> =>
  Object.fromEntries(Object.entries(claims).map(([key, value]) => [key, typeof value === "string" ? value : JSON.stringify(value)]));

/** Builds the event API Gateway would send a handler for this request, after its JWT authorizer has passed. */
export function buildEvent(input: EventInput): ApiEvent {
  const { method, routePath, rawPath, rawQueryString, headers, pathParameters, body, claims } = input;

  return {
    version: "2.0",
    routeKey: `${method} ${routePath}`,
    rawPath,
    rawQueryString,
    headers,
    pathParameters: Object.keys(pathParameters).length > 0 ? pathParameters : undefined,
    body,
    isBase64Encoded: false,
    requestContext: {
      http: { method, path: rawPath, protocol: "HTTP/1.1", sourceIp: "127.0.0.1", userAgent: headers["user-agent"] ?? "" },
      routeKey: `${method} ${routePath}`,
      stage: "$default",
      authorizer: { principalId: "", integrationLatency: 0, jwt: { claims: stringifyClaims(claims), scopes: [] } },
    },
  } as unknown as ApiEvent;
}
