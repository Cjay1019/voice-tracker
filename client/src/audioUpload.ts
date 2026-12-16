import type { UploadPost } from "voice-tracker-api/wire";

/**
 * Uploads a recording to S3
 */
export async function uploadAudio({ url, fields }: UploadPost, blob: Blob, fetchImpl: typeof fetch = (...args) => fetch(...args)) {
    const form = new FormData();
    Object.entries(fields).forEach(([name, value]) => form.append(name, value));
    form.append("file", blob, "audio.mp3");

    const response = await fetchImpl(url, { method: "POST", body: form });
    if (!response.ok) throw new Error(`Audio upload failed (${response.status})`);
}
