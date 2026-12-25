import { ArrayBufferTarget, Muxer } from 'mp4-muxer';
import { SITE_CONFIG, getDisplayDomain } from '../config/site';
import { createBurnRenderer } from './burnEngine';
import { synthesizeBurnSoundtrack } from './soundEngine';

export interface VideoGenerationOptions {
  items: string[];
  includeList: boolean;
  onProgress?: (progress: number) => void;
}

export interface GeneratedVideo {
  blob: Blob;
  objectUrl: string;
  filename: string;
  mimeType: string;
  extension: 'mp4' | 'webm';
  width: number;
  height: number;
  hasAudio: boolean;
}

interface EncoderCandidate {
  width: number;
  height: number;
  codec: string;
  bitrate: number;
}

const WEBCODECS_CANDIDATES: EncoderCandidate[] = [
  { width: 1080, height: 1920, codec: 'avc1.4d002a', bitrate: 5_600_000 },
  { width: 720, height: 1280, codec: 'avc1.4d001f', bitrate: 3_400_000 },
  { width: 720, height: 1280, codec: 'avc1.42001f', bitrate: 3_400_000 },
  { width: 720, height: 1280, codec: 'avc1.42E01E', bitrate: 3_000_000 },
];

const FPS = 30;
const DURATION_MS = 10600;
const TOTAL_FRAMES = Math.round((DURATION_MS / 1000) * FPS);
const AUDIO_SAMPLE_RATE = 48000;

function smoothClamp01(v: number): number {
  const c = Math.max(0, Math.min(1, v));
  return c * c * (3 - 2 * c);
}

function drawPill(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function createVideoFrameDrawer(
  width: number,
  height: number,
  items: string[],
  includeList: boolean
) {
  const effectiveItems =
    includeList && items.length > 0
      ? items
      : ["Some things don't deserve to come with me into 2027."];

  // Larger paper scale so handwritten items and ink-burning physics fill the frame boldly
  const paperLogicalW = Math.round(width * 0.84);
  const paperLogicalH = Math.round(paperLogicalW * 1.24);
  const paperCenterX = width / 2;
  const paperCenterY = height * 0.485;

  const renderer = createBurnRenderer({
    width,
    height,
    items: effectiveItems,
    paperLogicalW,
    paperLogicalH,
    paperCenterX,
    paperCenterY,
    lowPower: width < 1000,
    seed: 202600 + effectiveItems.join('').length * 131,
  });

  const motes = Array.from({ length: 28 }, (_, idx) => ({
    x: ((idx + 0.35) / 28) * width,
    y: (idx * 173) % height,
    speedY: 30 + (idx % 5) * 12,
    r: 1.6 + (idx % 3) * 1.0,
    phase: idx * 0.9,
  }));

  const domain = getDisplayDomain();
  const s = width / 1080;

  return (ctx: CanvasRenderingContext2D, frameIndex: number) => {
    const tMs = (frameIndex / FPS) * 1000;
    const tSec = tMs / 1000;
    const dt = 1 / FPS;

    const burnStart = 1150;
    const burnElapsed = tMs - burnStart;

    if (burnElapsed < 0) {
      ctx.fillStyle = '#080808';
      ctx.fillRect(0, 0, width, height);

      const glow = ctx.createRadialGradient(
        width / 2,
        height * 0.5,
        10,
        width / 2,
        height * 0.5,
        width * 0.62
      );
      glow.addColorStop(0, 'rgba(255, 106, 0, 0.14)');
      glow.addColorStop(0.5, 'rgba(255, 45, 0, 0.045)');
      glow.addColorStop(1, 'rgba(8, 8, 8, 0)');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, width, height);

      const inAlpha = smoothClamp01(tMs / 340);
      const outAlpha = 1 - smoothClamp01((tMs - 820) / 330);
      const titleAlpha = inAlpha * outAlpha;

      if (titleAlpha > 0.01) {
        ctx.save();
        ctx.globalAlpha = titleAlpha;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';

        ctx.fillStyle = '#FFB347';
        ctx.font = `600 ${Math.round(28 * s)}px 'Inter', -apple-system, sans-serif`;
        ctx.fillText('L E A V I N G   I N   2 0 2 6', width / 2, height * 0.42);

        ctx.fillStyle = '#F5F5F5';
        ctx.font = `700 ${Math.round(92 * s)}px 'Cormorant Garamond', Georgia, serif`;
        ctx.fillText('LEAVE IT IN 2026.', width / 2, height * 0.495);

        ctx.fillStyle = '#999999';
        ctx.font = `400 ${Math.round(33 * s)}px 'Inter', -apple-system, sans-serif`;
        ctx.fillText(
          "Some things don't deserve to enter 2027.",
          width / 2,
          height * 0.562
        );
        ctx.restore();
      }

      if (tMs >= 840) {
        const paperFade = smoothClamp01((tMs - 840) / 310);
        ctx.save();
        ctx.globalAlpha = paperFade;
        renderer.renderFrame(ctx, 0, dt);
        ctx.restore();
      }
    } else {
      renderer.renderFrame(ctx, burnElapsed, dt);
    }

    if (tMs < 1300 || tMs > 7650) {
      ctx.save();
      for (const m of motes) {
        const y = ((m.y - tSec * m.speedY) % height + height) % height;
        const x = m.x + Math.sin(tSec * 1.4 + m.phase) * 18 * s;
        const a = 0.28 + 0.22 * Math.sin(tSec * 2.5 + m.phase);
        const mg = ctx.createRadialGradient(x, y, 0, x, y, m.r * 3.8 * s);
        mg.addColorStop(0, `rgba(255, 179, 71, ${a})`);
        mg.addColorStop(0.5, `rgba(255, 106, 0, ${a * 0.5})`);
        mg.addColorStop(1, 'rgba(255, 45, 0, 0)');
        ctx.fillStyle = mg;
        ctx.beginPath();
        ctx.arc(x, y, m.r * 3.8 * s, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // Act 3: Crossing from 2026 embers into 2027 light (7850ms .. 10600ms)
    if (tMs >= 7850) {
      const crossingMs = tMs - 7850;
      const fade2026Out = 1 - smoothClamp01((crossingMs - 150) / 850);
      const enter2027Alpha = smoothClamp01((crossingMs - 600) / 680);
      const subAlpha = smoothClamp01((crossingMs - 1050) / 620);

      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      if (fade2026Out > 0.01) {
        ctx.globalAlpha = fade2026Out;
        ctx.fillStyle = '#999999';
        ctx.font = `600 ${Math.round(34 * s)}px 'Inter', -apple-system, sans-serif`;
        ctx.fillText('LEFT IN 2026', width / 2, height * 0.44);
      }

      if (enter2027Alpha > 0.01) {
        ctx.globalAlpha = enter2027Alpha;
        ctx.fillStyle = '#FFB347';
        ctx.font = `600 ${Math.round(30 * s)}px 'Inter', -apple-system, sans-serif`;
        ctx.fillText('E N T E R I N G   2 0 2 7', width / 2, height * 0.385);

        ctx.fillStyle = '#F5F5F5';
        ctx.font = `700 ${Math.round(112 * s)}px 'Cormorant Garamond', Georgia, serif`;
        ctx.fillText("IT'S GONE.", width / 2, height * 0.47);
      }

      if (subAlpha > 0.01) {
        ctx.globalAlpha = subAlpha;
        ctx.fillStyle = '#F5F5F5';
        ctx.font = `600 ${Math.round(38 * s)}px 'Inter', -apple-system, sans-serif`;
        ctx.fillText('2026 CAN KEEP IT.', width / 2, height * 0.55);

        ctx.fillStyle = '#B5B5B5';
        ctx.font = `400 ${Math.round(32 * s)}px 'Inter', -apple-system, sans-serif`;
        ctx.fillText('You enter 2027 lighter.', width / 2, height * 0.598);
      }
      ctx.restore();
    }

    // Persistent Story & Reels Safe Watermark Chrome (top + bottom call-to-action pill)
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    // Top-safe editorial watermark
    ctx.fillStyle = 'rgba(245, 245, 245, 0.72)';
    ctx.font = `600 ${Math.round(24 * s)}px 'Inter', -apple-system, sans-serif`;
    ctx.fillText(`B U R N   2 0 2 6   ·   ${SITE_CONFIG.creatorHandle}`, width / 2, height * 0.088);

    // Bottom-safe prominent call-to-action pill so viewers can find & try the site
    const pillText = domain
      ? `TRY YOURS AT ${domain.toUpperCase()}`
      : `${SITE_CONFIG.name}  ·  BURN YOUR 2026 LIST`;

    ctx.font = `600 ${Math.round(25 * s)}px 'Inter', -apple-system, sans-serif`;
    const pillW = Math.min(width - 120 * s, ctx.measureText(pillText).width + 68 * s);
    const pillH = 56 * s;
    const pillX = (width - pillW) / 2;
    const pillY = height * 0.858;

    drawPill(ctx, pillX, pillY, pillW, pillH, 28 * s);
    ctx.fillStyle = 'rgba(18, 12, 8, 0.78)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 106, 0, 0.58)';
    ctx.lineWidth = Math.max(1.5, 2 * s);
    ctx.stroke();

    ctx.fillStyle = '#FFB347';
    ctx.fillText(pillText, width / 2, pillY + pillH / 2 + s);

    ctx.fillStyle = 'rgba(245, 245, 245, 0.65)';
    ctx.font = `400 ${Math.round(22 * s)}px 'Inter', -apple-system, sans-serif`;
    ctx.fillText(
      `Leave it in 2026  ·  Created by ${SITE_CONFIG.creatorHandle}`,
      width / 2,
      height * 0.916
    );
    ctx.restore();
  };
}

async function pickSupportedWebCodecsConfig(): Promise<EncoderCandidate | null> {
  if (typeof VideoEncoder !== 'function' || typeof VideoFrame !== 'function') {
    return null;
  }

  for (const cand of WEBCODECS_CANDIDATES) {
    try {
      const support = await VideoEncoder.isConfigSupported({
        codec: cand.codec,
        width: cand.width,
        height: cand.height,
        bitrate: cand.bitrate,
        framerate: FPS,
      });
      if (support.supported) {
        return cand;
      }
    } catch {
      // Try next candidate
    }
  }
  return null;
}

async function isAacAudioEncoderSupported(): Promise<boolean> {
  if (typeof AudioEncoder !== 'function' || typeof AudioData !== 'function') {
    return false;
  }
  try {
    const res = await AudioEncoder.isConfigSupported({
      codec: 'mp4a.40.2',
      sampleRate: AUDIO_SAMPLE_RATE,
      numberOfChannels: 2,
      bitrate: 128_000,
    });
    return Boolean(res.supported);
  } catch {
    return false;
  }
}

async function generateWithWebCodecs(
  candidate: EncoderCandidate,
  options: VideoGenerationOptions
): Promise<GeneratedVideo> {
  const { width, height, codec, bitrate } = candidate;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) {
    throw new Error('Canvas 2D context is not available.');
  }

  const includeAudio = await isAacAudioEncoderSupported();

  const target = new ArrayBufferTarget();
  const muxer = new Muxer({
    target,
    video: {
      codec: 'avc',
      width,
      height,
      frameRate: FPS,
    },
    ...(includeAudio
      ? {
          audio: {
            codec: 'aac',
            numberOfChannels: 2,
            sampleRate: AUDIO_SAMPLE_RATE,
          },
        }
      : {}),
    fastStart: 'in-memory',
  });

  let encoderError: Error | null = null;
  const videoEncoder = new VideoEncoder({
    output: (chunk, meta) => {
      muxer.addVideoChunk(chunk, meta);
    },
    error: (err) => {
      encoderError = err instanceof Error ? err : new Error(String(err));
    },
  });

  videoEncoder.configure({
    codec,
    width,
    height,
    bitrate,
    framerate: FPS,
  });

  let audioEncoder: AudioEncoder | null = null;
  if (includeAudio) {
    audioEncoder = new AudioEncoder({
      output: (chunk, meta) => {
        muxer.addAudioChunk(chunk, meta);
      },
      error: (err) => {
        encoderError = err instanceof Error ? err : new Error(String(err));
      },
    });
    audioEncoder.configure({
      codec: 'mp4a.40.2',
      sampleRate: AUDIO_SAMPLE_RATE,
      numberOfChannels: 2,
      bitrate: 128_000,
    });
  }

  const drawFrame = createVideoFrameDrawer(
    width,
    height,
    options.items,
    options.includeList
  );
  const frameDurationUs = Math.round(1_000_000 / FPS);

  for (let i = 0; i < TOTAL_FRAMES; i++) {
    if (encoderError) throw encoderError;

    drawFrame(ctx, i);

    const frame = new VideoFrame(canvas, {
      timestamp: i * frameDurationUs,
      duration: frameDurationUs,
    });
    videoEncoder.encode(frame, { keyFrame: i % (FPS * 2) === 0 });
    frame.close();

    if (videoEncoder.encodeQueueSize > 8 || i % 4 === 0) {
      options.onProgress?.(((i + 1) / TOTAL_FRAMES) * (includeAudio ? 0.88 : 0.98));
      await new Promise((resolve) => window.setTimeout(resolve, 0));
    }
  }

  // Encode synchronized stereo PCM audio track in 1024-sample AAC frames
  if (audioEncoder) {
    const pcm = synthesizeBurnSoundtrack(DURATION_MS, 1150, AUDIO_SAMPLE_RATE);
    const chunkSamples = 1024;
    for (let offset = 0; offset < pcm.length; offset += chunkSamples) {
      if (encoderError) throw encoderError;
      const count = Math.min(chunkSamples, pcm.length - offset);
      const planar = new Float32Array(count * 2);
      planar.set(pcm.left.subarray(offset, offset + count), 0);
      planar.set(pcm.right.subarray(offset, offset + count), count);

      const audioData = new AudioData({
        format: 'f32-planar',
        sampleRate: AUDIO_SAMPLE_RATE,
        numberOfFrames: count,
        numberOfChannels: 2,
        timestamp: Math.round((offset / AUDIO_SAMPLE_RATE) * 1_000_000),
        data: planar,
      });
      audioEncoder.encode(audioData);
      audioData.close();
    }
    await audioEncoder.flush();
    audioEncoder.close();
  }

  await videoEncoder.flush();
  if (encoderError) throw encoderError;
  videoEncoder.close();
  muxer.finalize();

  const blob = new Blob([target.buffer], { type: 'video/mp4' });
  const objectUrl = URL.createObjectURL(blob);
  options.onProgress?.(1);

  return {
    blob,
    objectUrl,
    filename: 'burn-2026-moment.mp4',
    mimeType: 'video/mp4',
    extension: 'mp4',
    width,
    height,
    hasAudio: includeAudio,
  };
}

function pickMediaRecorderMimeType(): { mimeType: string; extension: 'mp4' | 'webm' } | null {
  if (typeof MediaRecorder !== 'function' || typeof MediaRecorder.isTypeSupported !== 'function') {
    return null;
  }

  const candidates: Array<{ mimeType: string; extension: 'mp4' | 'webm' }> = [
    { mimeType: 'video/mp4;codecs=avc1.42E01E', extension: 'mp4' },
    { mimeType: 'video/mp4', extension: 'mp4' },
    { mimeType: 'video/webm;codecs=vp9', extension: 'webm' },
    { mimeType: 'video/webm;codecs=vp8', extension: 'webm' },
    { mimeType: 'video/webm', extension: 'webm' },
  ];

  for (const c of candidates) {
    if (MediaRecorder.isTypeSupported(c.mimeType)) {
      return c;
    }
  }
  return null;
}

async function generateWithMediaRecorder(
  options: VideoGenerationOptions
): Promise<GeneratedVideo> {
  const mime = pickMediaRecorderMimeType();
  if (!mime) {
    throw new Error('Video recording is not supported on this browser.');
  }

  const width = 720;
  const height = 1280;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx || typeof canvas.captureStream !== 'function') {
    throw new Error('Canvas stream capture is not supported on this browser.');
  }

  const drawFrame = createVideoFrameDrawer(
    width,
    height,
    options.items,
    options.includeList
  );
  drawFrame(ctx, 0);

  const stream = canvas.captureStream(FPS);
  const recorder = new MediaRecorder(stream, {
    mimeType: mime.mimeType,
    videoBitsPerSecond: 3_200_000,
  });

  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (e) => {
    if (e.data && e.data.size > 0) {
      chunks.push(e.data);
    }
  };

  const stopped = new Promise<void>((resolve, reject) => {
    recorder.onstop = () => resolve();
    recorder.onerror = () => reject(new Error('MediaRecorder encoding failed.'));
  });

  recorder.start(200);

  const start = performance.now();
  let lastFrame = -1;

  await new Promise<void>((resolve) => {
    const step = () => {
      const elapsed = performance.now() - start;
      const idx = Math.min(TOTAL_FRAMES - 1, Math.floor((elapsed / 1000) * FPS));
      if (idx > lastFrame) {
        for (let f = lastFrame + 1; f <= idx; f++) {
          drawFrame(ctx, f);
        }
        lastFrame = idx;
        options.onProgress?.((idx + 1) / TOTAL_FRAMES);
      }

      if (elapsed >= DURATION_MS) {
        resolve();
        return;
      }
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });

  recorder.stop();
  await stopped;
  stream.getTracks().forEach((t) => t.stop());

  const blob = new Blob(chunks, { type: mime.mimeType });
  const objectUrl = URL.createObjectURL(blob);
  options.onProgress?.(1);

  return {
    blob,
    objectUrl,
    filename: `burn-2026-moment.${mime.extension}`,
    mimeType: mime.mimeType,
    extension: mime.extension,
    width,
    height,
    hasAudio: false,
  };
}

export async function generateBurnVideo(
  options: VideoGenerationOptions
): Promise<GeneratedVideo> {
  if (typeof document !== 'undefined' && document.fonts?.ready) {
    try {
      await document.fonts.ready;
    } catch {
      // Proceed with fallback fonts
    }
  }

  const webCodecsCandidate = await pickSupportedWebCodecsConfig();
  let webCodecsFailure: unknown = null;
  if (webCodecsCandidate) {
    try {
      return await generateWithWebCodecs(webCodecsCandidate, options);
    } catch (err) {
      webCodecsFailure = err;
    }
  }

  if (pickMediaRecorderMimeType()) {
    return generateWithMediaRecorder(options);
  }

  if (webCodecsFailure instanceof Error) {
    throw webCodecsFailure;
  }
  throw new Error('Video recording is not supported on this browser.');
}
