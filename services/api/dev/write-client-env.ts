import { writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { GetParametersCommand, SSMClient } from "@aws-sdk/client-ssm";
import { formatClientEnv } from "./clientEnv.js";
import { loadRootEnv } from "./config.js";

const ISSUER = "/platform/auth/issuer";
const DOMAIN = "/platform/auth/domain";
const CLIENT = "/platform/auth/clients/voice-tracker-dev";
const PROFILE_API = "/platform/profile/apiUrl";

/** Writes client/.env.development.local so the React app signs in against the dev Cognito client. */
async function main(): Promise<void> {
  loadRootEnv();
  const region = process.env.AWS_REGION || process.env.AWS_DEFAULT_REGION;
  if (!region) throw new Error("AWS_REGION isn't set. Add it to .env or your shell.");

  const { Parameters = [], InvalidParameters = [] } = await new SSMClient({ region }).send(
    new GetParametersCommand({ Names: [ISSUER, DOMAIN, CLIENT, PROFILE_API] }),
  );
  if (InvalidParameters.length > 0) throw new Error(`Missing SSM parameters in ${region}: ${InvalidParameters.join(", ")}`);

  const value = (name: string) => Parameters.find((p) => p.Name === name)?.Value ?? "";
  const file = resolve(__dirname, "../../../client/.env.development.local");
  writeFileSync(
    file,
    formatClientEnv({ issuer: value(ISSUER), domain: value(DOMAIN), clientId: value(CLIENT), profileApiUrl: value(PROFILE_API) }),
  );
  console.log("Wrote client/.env.development.local");
}

main().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
