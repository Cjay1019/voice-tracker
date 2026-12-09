import { DeleteObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { mockClient } from "aws-sdk-client-mock";
import { beforeEach, describe, expect, it } from "vitest";
import { AUDIO_CONTENT_TYPE, createAudioStore, MAX_AUDIO_BYTES } from "../src/lib/audio.js";

const s3 = new S3Client({ region: "us-east-2", credentials: { accessKeyId: "AKIATEST", secretAccessKey: "secret" } });
const store = createAudioStore(s3, "audio-bucket");
const s3Mock = mockClient(S3Client);

beforeEach(() => s3Mock.reset());

describe("createUploadPost", () => {
  it("restricts the upload to one key, MP3 content, and a size limit", async () => {
    const { url, fields } = await store.createUploadPost("audio/user-1/char-1.mp3");
    const policy = JSON.parse(Buffer.from(fields.Policy, "base64").toString());

    expect(url).toContain("audio-bucket");
    expect(fields.key).toBe("audio/user-1/char-1.mp3");
    expect(fields["Content-Type"]).toBe(AUDIO_CONTENT_TYPE);
    expect(policy.conditions).toContainEqual(["content-length-range", 1, MAX_AUDIO_BYTES]);
    expect(policy.conditions).toContainEqual(["eq", "$Content-Type", AUDIO_CONTENT_TYPE]);
    expect(policy.conditions).toContainEqual({ bucket: "audio-bucket" });
  });

  it("expires quickly", async () => {
    const { fields } = await store.createUploadPost("audio/user-1/char-1.mp3");
    const policy = JSON.parse(Buffer.from(fields.Policy, "base64").toString());
    const lifetimeMs = new Date(policy.expiration).getTime() - Date.now();

    expect(lifetimeMs).toBeGreaterThan(0);
    expect(lifetimeMs).toBeLessThanOrEqual(5 * 60 * 1000);
  });
});

describe("createPlaybackUrl", () => {
  it("signs a one-hour GET for the object", async () => {
    const url = new URL(await store.createPlaybackUrl("audio/user-1/char-1.mp3"));

    expect(url.pathname).toBe("/audio/user-1/char-1.mp3");
    expect(url.searchParams.get("X-Amz-Expires")).toBe("3600");
    expect(url.searchParams.get("X-Amz-Signature")).toBeTruthy();
  });
});

describe("deleteObject", () => {
  it("deletes the object from the audio bucket", async () => {
    s3Mock.on(DeleteObjectCommand).resolves({});

    await store.deleteObject("audio/user-1/char-1.mp3");

    expect(s3Mock.commandCalls(DeleteObjectCommand)[0].args[0].input).toEqual({
      Bucket: "audio-bucket",
      Key: "audio/user-1/char-1.mp3",
    });
  });
});
