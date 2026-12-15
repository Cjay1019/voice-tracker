import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { CloudFormationClient, DescribeStacksCommand } from "@aws-sdk/client-cloudformation";
import { GetParameterCommand, SSMClient } from "@aws-sdk/client-ssm";

export interface DevConfig {
  region: string;
  tableName: string;
  audioBucket: string;
  userPoolId: string;
  clientId: string;
}

const DATA_STACK = "VoiceTracker-Dev-Data";
const USER_POOL_PARAM = "/platform/auth/userPoolId";
const CLIENT_PARAM = "/platform/auth/clients/voice-tracker-dev";

/** Loads the repo-root `.env` (shared with the CDK app) if it exists. Real environment variables win. */
export function loadRootEnv(): void {
  const file = resolve(__dirname, "../../../.env");
  if (existsSync(file)) process.loadEnvFile(file);
}

async function stackOutputs(region: string): Promise<Record<string, string>> {
  try {
    const { Stacks } = await new CloudFormationClient({ region }).send(new DescribeStacksCommand({ StackName: DATA_STACK }));
    return Object.fromEntries((Stacks?.[0]?.Outputs ?? []).map((o) => [o.OutputKey, o.OutputValue ?? ""]));
  } catch (err) {
    if (err instanceof Error && /does not exist/i.test(err.message)) {
      throw new Error(`The ${DATA_STACK} stack doesn't exist in ${region}. Run \`npm run deploy:dev\` first.`);
    }
    throw err;
  }
}

async function parameter(region: string, name: string): Promise<string> {
  const { Parameter } = await new SSMClient({ region }).send(new GetParameterCommand({ Name: name }));
  if (!Parameter?.Value) throw new Error(`SSM parameter ${name} is empty or missing in ${region}.`);
  return Parameter.Value;
}

/**
 * Works out which dev resources to use. Environment variables take priority; anything not set is
 * looked up from the deployed dev stack and the shared auth parameters, using your AWS credentials.
 */
export async function resolveDevConfig(env: NodeJS.ProcessEnv = process.env): Promise<DevConfig> {
  const region = env.AWS_REGION || env.AWS_DEFAULT_REGION;
  if (!region) throw new Error("AWS_REGION isn't set. Add it to .env or your shell.");

  const outputs = env.TABLE_NAME && env.AUDIO_BUCKET ? {} : await stackOutputs(region);

  return {
    region,
    tableName: env.TABLE_NAME || outputs.TableName,
    audioBucket: env.AUDIO_BUCKET || outputs.AudioBucketName,
    userPoolId: env.COGNITO_USER_POOL_ID || (await parameter(region, USER_POOL_PARAM)),
    clientId: env.COGNITO_CLIENT_ID || (await parameter(region, CLIENT_PARAM)),
  };
}
