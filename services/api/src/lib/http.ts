import type { APIGatewayProxyEventV2WithJWTAuthorizer, APIGatewayProxyStructuredResultV2 } from "aws-lambda";
import { ZodError, type ZodType } from "zod";

export type ApiEvent = APIGatewayProxyEventV2WithJWTAuthorizer;
export type ApiResult = APIGatewayProxyStructuredResultV2;

/** An error that maps directly to an HTTP status. */
export class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

export const json = (statusCode: number, body?: unknown): ApiResult => ({
  statusCode,
  headers: { "content-type": "application/json", "cache-control": "no-store" },
  body: body === undefined ? undefined : JSON.stringify(body),
});

/** Parses the JSON request body against `schema`, throwing a 400 on malformed or invalid input. */
export function parseBody<T>(event: ApiEvent, schema: ZodType<T>): T {
  let raw: unknown;
  try {
    raw = event.body ? JSON.parse(event.isBase64Encoded ? Buffer.from(event.body, "base64").toString() : event.body) : {};
  } catch {
    throw new HttpError(400, "Request body must be valid JSON.");
  }
  return schema.parse(raw);
}

/** Wraps handler logic so validation and HTTP errors become responses and anything else a generic 500. */
export function wrap<D>(
  getDeps: () => D,
  logic: (event: ApiEvent, deps: D) => Promise<ApiResult>,
): (event: ApiEvent) => Promise<ApiResult> {
  return async (event) => {
    try {
      return await logic(event, getDeps());
    } catch (err) {
      if (err instanceof HttpError) return json(err.status, { message: err.message });
      if (err instanceof ZodError) {
        return json(400, { message: "Invalid request.", issues: err.issues.map((i) => ({ path: i.path, message: i.message })) });
      }
      console.error("Unhandled error", err);
      return json(500, { message: "Internal server error." });
    }
  };
}
