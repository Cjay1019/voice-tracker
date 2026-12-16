import { test, expect, vi } from "vitest";
import { uploadAudio } from "./audioUpload";

const upload = {
    url: "https://audio-bucket.s3.us-east-2.amazonaws.com/",
    fields: { key: "audio/user-1/char-1.mp3", "Content-Type": "audio/mpeg", Policy: "policy", "X-Amz-Signature": "sig" }
};
const blob = new Blob(["mp3 bytes"], { type: "audio/mpeg" });

test("posts the presigned fields in order, with the file last", async () => {
    const fetchImpl = vi.fn().mockResolvedValue({ ok: true, status: 204 });

    await uploadAudio(upload, blob, fetchImpl);

    const [url, init] = fetchImpl.mock.calls[0];
    expect(url).toBe(upload.url);
    expect(init.method).toBe("POST");
    expect([...init.body.keys()]).toEqual(["key", "Content-Type", "Policy", "X-Amz-Signature", "file"]);
    expect(init.body.get("key")).toBe("audio/user-1/char-1.mp3");
    expect(init.body.get("file").name).toBe("audio.mp3");
});

test("sends no Authorization header, so the user's token never reaches S3", async () => {
    const fetchImpl = vi.fn().mockResolvedValue({ ok: true });

    await uploadAudio(upload, blob, fetchImpl);

    expect(fetchImpl.mock.calls[0][1].headers).toBeUndefined();
});

test("rejects when S3 refuses the upload", async () => {
    const fetchImpl = vi.fn().mockResolvedValue({ ok: false, status: 403 });

    await expect(uploadAudio(upload, blob, fetchImpl)).rejects.toThrow("Audio upload failed (403)");
});
