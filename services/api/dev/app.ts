import { Hono } from "hono";
import type { ApiEvent, ApiResult } from "../src/lib/http.js";
import type { RouteSpec } from "../src/routes.js";
import { buildEvent } from "./event.js";

export type LambdaHandler = (event: ApiEvent) => Promise<ApiResult>;

export interface AppOptions {
  routes: readonly RouteSpec[];
  loadHandler: (name: string) => Promise<LambdaHandler>;
  /** Verifies a bearer token and returns its claims, or throws. Stands in for the JWT authorizer. */
  verifyToken: (token: string) => Promise<Record<string, unknown>>;
}

const message = (status: number, text: string, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify({ message: text }), { status, headers: { "content-type": "application/json", ...headers } });

const toResponse = (result: ApiResult): Response =>
  new Response(result.body ?? null, {
    status: result.statusCode ?? 200,
    headers: Object.fromEntries(Object.entries(result.headers ?? {}).map(([k, v]) => [k, String(v)])),
  });

/**
 * Serves the same routes as the deployed API by calling the real handlers with API Gateway-shaped
 * events. Requests without a valid token are rejected before any handler runs, like the authorizer does.
 */
export async function createApp({ routes, loadHandler, verifyToken }: AppOptions): Promise<Hono> {
  const app = new Hono();

  app.use(async (c, next) => {
    const started = Date.now();
    await next();
    console.log(`${c.req.method} ${new URL(c.req.url).pathname} ${c.res.status} ${Date.now() - started}ms`);
  });

  for (const route of routes) {
    const handler = await loadHandler(route.name);

    app.on(route.method, route.path.replace(/\{(\w+)\}/g, ":$1"), async (c) => {
      const token = /^Bearer (.+)$/i.exec(c.req.header("authorization") ?? "")?.[1];
      if (!token) return message(401, "Unauthorized", { "www-authenticate": "Bearer" });

      let claims: Record<string, unknown>;
      try {
        claims = await verifyToken(token);
      } catch {
        return message(401, "Unauthorized", { "www-authenticate": "Bearer" });
      }

      const url = new URL(c.req.url);
      const body = c.req.method === "GET" ? undefined : (await c.req.text()) || undefined;

      return toResponse(
        await handler(
          buildEvent({
            method: route.method,
            routePath: route.path,
            rawPath: url.pathname,
            rawQueryString: url.search.slice(1),
            headers: c.req.header(),
            pathParameters: c.req.param(),
            body,
            claims,
          }),
        ),
      );
    });
  }

  app.notFound(() => message(404, "Not Found"));

  return app;
}
