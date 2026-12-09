import { S3Client } from "@aws-sdk/client-s3";
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient } from "@aws-sdk/lib-dynamodb";
import { type AudioStore, createAudioStore } from "./audio.js";
import { createRepo, type Repo } from "./repo.js";

export interface Deps {
  repo: Repo;
  audio: AudioStore;
}

let cached: Deps | undefined;

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing required environment variable ${name}`);
  return value;
}

/** Builds the real AWS-backed dependencies once per container from the function's environment. */
export function getDeps(): Deps {
  cached ??= {
    repo: createRepo(DynamoDBDocumentClient.from(new DynamoDBClient({})), requireEnv("TABLE_NAME")),
    audio: createAudioStore(new S3Client({}), requireEnv("AUDIO_BUCKET")),
  };
  return cached;
}
