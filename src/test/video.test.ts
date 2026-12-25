import { afterEach, describe, expect, it, vi } from 'vitest';
import { synthesizeBurnSoundtrack } from '../lib/soundEngine';
import { generateBurnVideo } from '../lib/videoGenerator';

describe('Sound engine & MP4 video generator', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('synthesizes bounded 48kHz stereo PCM fire and 2027 dawn soundtrack', () => {
    const pcm = synthesizeBurnSoundtrack(10600, 1150, 48000);
    expect(pcm.sampleRate).toBe(48000);
    expect(pcm.numberOfChannels).toBe(2);
    expect(pcm.length).toBe(Math.round(10.6 * 48000));

    let peak = 0;
    for (let i = 0; i < pcm.length; i += 40) {
      const l = pcm.left[i];
      const r = pcm.right[i];
      expect(Number.isFinite(l)).toBe(true);
      expect(Number.isFinite(r)).toBe(true);
      expect(Math.abs(l)).toBeLessThanOrEqual(1);
      expect(Math.abs(r)).toBeLessThanOrEqual(1);
      peak = Math.max(peak, Math.abs(l), Math.abs(r));
    }
    expect(peak).toBeGreaterThan(0.05);
  });

  it('produces a valid video/mp4 Blob with H.264 video + AAC audio via mp4-muxer', async () => {
    const mockCtx = {
      fillStyle: '',
      strokeStyle: '',
      globalAlpha: 1,
      globalCompositeOperation: 'source-over',
      shadowColor: '',
      shadowBlur: 0,
      shadowOffsetY: 0,
      lineWidth: 1,
      lineCap: 'butt',
      lineJoin: 'miter',
      font: '',
      textAlign: 'left',
      textBaseline: 'alphabetic',
      imageSmoothingEnabled: true,
      fillRect: vi.fn(),
      clearRect: vi.fn(),
      strokeRect: vi.fn(),
      drawImage: vi.fn(),
      fillText: vi.fn(),
      measureText: (t: string) => ({ width: t.length * 8 }),
      createImageData: (w: number, h: number) => ({
        data: new Uint8ClampedArray(w * h * 4),
        width: w,
        height: h,
      }),
      getImageData: (_x: number, _y: number, w: number, h: number) => ({
        data: new Uint8ClampedArray(w * h * 4),
        width: w,
        height: h,
      }),
      putImageData: vi.fn(),
      createRadialGradient: () => ({ addColorStop: vi.fn() }),
      createLinearGradient: () => ({ addColorStop: vi.fn() }),
      beginPath: vi.fn(),
      closePath: vi.fn(),
      moveTo: vi.fn(),
      lineTo: vi.fn(),
      quadraticCurveTo: vi.fn(),
      bezierCurveTo: vi.fn(),
      arc: vi.fn(),
      ellipse: vi.fn(),
      fill: vi.fn(),
      stroke: vi.fn(),
      save: vi.fn(),
      restore: vi.fn(),
      translate: vi.fn(),
      rotate: vi.fn(),
      scale: vi.fn(),
      setTransform: vi.fn(),
    } as unknown as CanvasRenderingContext2D;

    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(mockCtx as never);
    vi.stubGlobal('URL', {
      ...URL,
      createObjectURL: vi.fn(() => 'blob:mock-mp4'),
      revokeObjectURL: vi.fn(),
    });

    class MockVideoFrame {
      timestamp: number;
      duration: number;
      constructor(_src: unknown, init: { timestamp: number; duration: number }) {
        this.timestamp = init.timestamp;
        this.duration = init.duration;
      }
      close() {}
    }

    class MockEncodedVideoChunk {
      type: 'key' | 'delta';
      timestamp: number;
      duration: number;
      byteLength: number;
      private bytes: Uint8Array;

      constructor(init: { type: 'key' | 'delta'; timestamp: number; duration: number; bytes: Uint8Array }) {
        this.type = init.type;
        this.timestamp = init.timestamp;
        this.duration = init.duration;
        this.bytes = init.bytes;
        this.byteLength = init.bytes.byteLength;
      }

      copyTo(dest: ArrayBuffer | ArrayBufferView) {
        const view =
          dest instanceof ArrayBuffer
            ? new Uint8Array(dest)
            : new Uint8Array(dest.buffer, dest.byteOffset, dest.byteLength);
        view.set(this.bytes);
      }
    }

    class MockVideoEncoder {
      private onOutput: (chunk: EncodedVideoChunk, meta?: EncodedVideoChunkMetadata) => void;
      encodeQueueSize = 0;

      constructor(init: { output: (chunk: EncodedVideoChunk, meta?: EncodedVideoChunkMetadata) => void }) {
        this.onOutput = init.output;
      }

      static async isConfigSupported() {
        return { supported: true };
      }

      configure() {}

      encode(frame: MockVideoFrame, options?: { keyFrame?: boolean }) {
        const bytes = new Uint8Array([0x00, 0x00, 0x00, 0x02, 0x65, 0x88]);
        const chunk = new MockEncodedVideoChunk({
          type: options?.keyFrame ? 'key' : 'delta',
          timestamp: frame.timestamp,
          duration: frame.duration,
          bytes,
        }) as unknown as EncodedVideoChunk;

        this.onOutput(chunk, {
          decoderConfig: {
            codec: 'avc1.4d002a',
            description: new Uint8Array([1, 77, 0, 42, 255, 225, 0, 4, 103, 77, 0, 42, 1, 238, 0, 2, 104, 238]),
          },
        });
      }

      async flush() {}
      close() {}
    }

    class MockAudioData {
      timestamp: number;
      numberOfFrames: number;
      constructor(init: { timestamp: number; numberOfFrames: number }) {
        this.timestamp = init.timestamp;
        this.numberOfFrames = init.numberOfFrames;
      }
      close() {}
    }

    class MockEncodedAudioChunk {
      type = 'key' as const;
      timestamp: number;
      duration = 21333;
      byteLength = 4;
      private bytes = new Uint8Array([0x21, 0x10, 0x04, 0x60]);

      constructor(timestamp: number) {
        this.timestamp = timestamp;
      }

      copyTo(dest: ArrayBuffer | ArrayBufferView) {
        const view =
          dest instanceof ArrayBuffer
            ? new Uint8Array(dest)
            : new Uint8Array(dest.buffer, dest.byteOffset, dest.byteLength);
        view.set(this.bytes);
      }
    }

    class MockAudioEncoder {
      private onOutput: (chunk: EncodedAudioChunk, meta?: EncodedAudioChunkMetadata) => void;
      private configured = false;

      constructor(init: { output: (chunk: EncodedAudioChunk, meta?: EncodedAudioChunkMetadata) => void }) {
        this.onOutput = init.output;
      }

      static async isConfigSupported() {
        return { supported: true };
      }

      configure() {}

      encode(data: MockAudioData) {
        const chunk = new MockEncodedAudioChunk(data.timestamp) as unknown as EncodedAudioChunk;
        const meta = this.configured
          ? undefined
          : {
              decoderConfig: {
                codec: 'mp4a.40.2',
                sampleRate: 48000,
                numberOfChannels: 2,
                description: new Uint8Array([0x11, 0x90]),
              },
            };
        this.configured = true;
        this.onOutput(chunk, meta);
      }

      async flush() {}
      close() {}
    }

    vi.stubGlobal('EncodedVideoChunk', MockEncodedVideoChunk);
    vi.stubGlobal('VideoFrame', MockVideoFrame);
    vi.stubGlobal('VideoEncoder', MockVideoEncoder);
    vi.stubGlobal('EncodedAudioChunk', MockEncodedAudioChunk);
    vi.stubGlobal('AudioData', MockAudioData);
    vi.stubGlobal('AudioEncoder', MockAudioEncoder);

    const progressMarks: number[] = [];
    const video = await generateBurnVideo({
      items: ['My overthinking', 'Fear of failure', 'Bad habits'],
      includeList: true,
      onProgress: (p) => progressMarks.push(p),
    });

    expect(video.extension).toBe('mp4');
    expect(video.mimeType).toBe('video/mp4');
    expect(video.filename).toBe('burn-2026-moment.mp4');
    expect(video.width).toBe(1080);
    expect(video.height).toBe(1920);
    expect(video.hasAudio).toBe(true);
    expect(progressMarks[progressMarks.length - 1]).toBe(1);

    const buffer = await new Promise<ArrayBuffer>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as ArrayBuffer);
      reader.onerror = () => reject(reader.error);
      reader.readAsArrayBuffer(video.blob);
    });
    const header = new Uint8Array(buffer, 0, 12);
    const boxType = String.fromCharCode(header[4], header[5], header[6], header[7]);
    expect(boxType).toBe('ftyp');
  });
});
