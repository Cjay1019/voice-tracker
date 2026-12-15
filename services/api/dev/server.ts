import { serve } from "@hono/node-server";
import { CognitoJwtVerifier } from "aws-jwt-verify";
import { routes } from "../src/routes.js";
import { createApp, type LambdaHandler } from "./app.js";
import { loadRootEnv, resolveDevConfig } from "./config.js";

async function main(): Promise<void> {
  loadRootEnv();
  const config = await resolveDevConfig();

  // The handlers read these from their environment, exactly as the deployed functions do.
  process.env.AWS_REGION = config.region;
  process.env.TABLE_NAME = config.tableName;
  process.env.AUDIO_BUCKET = config.audioBucket;

  // The client sends the ID token; API Gateway's JWT authorizer checks the same issuer and audience.
  const verifier = CognitoJwtVerifier.create({ userPoolId: config.userPoolId, tokenUse: "id", clientId: config.clientId });

  const app = await createApp({
    routes,
    verifyToken: async (token) => ({ ...(await verifier.verify(token)) }),
    loadHandler: async (name) => ((await import(`../src/handlers/${name}.js`)) as { handler: LambdaHandler }).handler,
  });

  const port = Number(process.env.PORT) || 3001;
  serve({ fetch: app.fetch, port }, () => {
    console.log(`API listening on http://localhost:${port}`);
    console.log(`  table:  ${config.tableName}`);
    console.log(`  audio:  ${config.audioBucket}`);
    console.log(`  client: ${config.clientId}`);
  });
}

main().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
