// mic-recorder-to-mp3 ships no types. This covers only what the app uses.
declare module "mic-recorder-to-mp3" {
    interface MicRecorderConfig {
        bitRate?: number;
        startRecordingAt?: number;
        deviceId?: string;
    }

    export default class MicRecorder {
        constructor(config?: MicRecorderConfig);
        start(): Promise<MediaStream>;
        stop(): { getMp3(): Promise<[buffer: BlobPart[], blob: Blob]> };
    }
}
