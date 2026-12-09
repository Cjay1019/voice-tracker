import { DeleteObjectCommand, GetObjectCommand, type S3Client } from "@aws-sdk/client-s3";
import { createPresignedPost } from "@aws-sdk/s3-presigned-post";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

export const MAX_AUDIO_BYTES = 20 * 1024 * 1024;
export const AUDIO_CONTENT_TYPE = "audio/mpeg";
const UPLOAD_URL_TTL_SECONDS = 300;
const PLAYBACK_URL_TTL_SECONDS = 3600;

export interface UploadPost {
  url: string;
  fields: Record<string, string>;
}

/** Access to character audio in S3. Clients upload and play audio directly through presigned URLs. */
export interface AudioStore {
  /** A short-lived form POST that only accepts an MP3 up to {@link MAX_AUDIO_BYTES} at exactly `key`. */
  createUploadPost(key: string): Promise<UploadPost>;
  createPlaybackUrl(key: string): Promise<string>;
  deleteObject(key: string): Promise<void>;
}

export function createAudioStore(s3: S3Client, bucket: string): AudioStore {
  return {
    async createUploadPost(key) {
      const { url, fields } = await createPresignedPost(s3, {
        Bucket: bucket,
        Key: key,
        Conditions: [["content-length-range", 1, MAX_AUDIO_BYTES], ["eq", "$Content-Type", AUDIO_CONTENT_TYPE]],
        Fields: { "Content-Type": AUDIO_CONTENT_TYPE },
        Expires: UPLOAD_URL_TTL_SECONDS,
      });
      return { url, fields };
    },

    createPlaybackUrl(key) {
      return getSignedUrl(s3, new GetObjectCommand({ Bucket: bucket, Key: key }), { expiresIn: PLAYBACK_URL_TTL_SECONDS });
    },

    async deleteObject(key) {
      await s3.send(new DeleteObjectCommand({ Bucket: bucket, Key: key }));
    },
  };
}
