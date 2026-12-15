import { resolve } from "node:path";
import * as cdk from "aws-cdk-lib";
import { ApiStack } from "../lib/api-stack.js";
import { CertStack } from "../lib/cert-stack.js";
import { resolveDomain } from "../lib/config.js";
import { DataStack } from "../lib/data-stack.js";
import { resolveEnv } from "../lib/env.js";
import { WebStack } from "../lib/web-stack.js";

const STAGES = ["dev", "prod"] as const;
type Stage = (typeof STAGES)[number];

// CloudFront only accepts certificates from us-east-1.
const CERT_REGION = "us-east-1";

const app = new cdk.App();

const stage = (app.node.tryGetContext("stage") ?? "prod") as Stage;
if (!STAGES.includes(stage)) {
  throw new Error(`Invalid stage "${stage}". Expected one of: ${STAGES.join(", ")}`);
}

const env = resolveEnv(resolve(__dirname, "../../.env"));
const stageName = stage.charAt(0).toUpperCase() + stage.slice(1);

cdk.Tags.of(app).add("app", "voice-tracker");
cdk.Tags.of(app).add("stage", stage);

// Only prod is served from the custom domain; dev uses the CloudFront domain.
const domain = stage === "prod" ? resolveDomain() : undefined;
const certStack = domain
  ? new CertStack(app, `VoiceTracker-${stageName}-Cert`, {
      env: { account: env.account, region: CERT_REGION },
      crossRegionReferences: true,
      domain,
    })
  : undefined;

const data = new DataStack(app, `VoiceTracker-${stageName}-Data`, { env, stage, domain });

const api = new ApiStack(app, `VoiceTracker-${stageName}-Api`, {
  env,
  stage,
  table: data.table,
  audioBucket: data.audioBucket,
});

// The dev stage has no hosted site: the client runs locally (`npm run dev`) against the dev API.
// Skipping it also means dev deploys don't need a built client.
if (stage === "prod") {
  new WebStack(app, `VoiceTracker-${stageName}-Web`, {
    env,
    crossRegionReferences: true,
    webAssetPath: resolve(__dirname, "../../client/build"),
    apiEndpoint: api.api.apiEndpoint,
    domain,
    certificate: certStack?.certificate,
  });
}
