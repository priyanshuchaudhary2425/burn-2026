/**
 * Procedural DSP sound synthesizer for BURN 2026.
 * Synthesizes realistic stereo fire rumble, paper ignition, dry crackles, wind ash,
 * and a warm 2027 harmonic swell — used for both live AudioContext playback and
 * AAC audio muxing inside exported MP4 videos.
 */

export interface StereoPcmAudio {
  sampleRate: number;
  numberOfChannels: 2;
  length: number;
  left: Float32Array<ArrayBuffer>;
  right: Float32Array<ArrayBuffer>;
}

function createRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state += 0x6d2b79f5;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Generates deterministic 48kHz stereo PCM audio aligned to a burn timeline.
 * @param durationMs Total audio duration in ms (e.g. 10600 for MP4 or 10900 for live).
 * @param burnOffsetMs Time in ms when the paper ignition starts (0 for live, 1150 for MP4).
 */
export function synthesizeBurnSoundtrack(
  durationMs: number,
  burnOffsetMs = 0,
  sampleRate = 48000
): StereoPcmAudio {
  const length = Math.max(1, Math.round((durationMs / 1000) * sampleRate));
  const left = new Float32Array(new ArrayBuffer(length * 4));
  const right = new Float32Array(new ArrayBuffer(length * 4));
  const rand = createRng(20262027);

  // Pink-noise state (Paul Kellet's refined filter) for left & right channels
  let b0L = 0, b1L = 0, b2L = 0, b3L = 0, b4L = 0, b5L = 0, b6L = 0;
  let b0R = 0, b1R = 0, b2R = 0, b3R = 0, b4R = 0, b5R = 0, b6R = 0;

  // Lowpass & bandpass filter states
  let rumbleL = 0, rumbleR = 0;
  let midLpL = 0, midLpR = 0;
  let midHpPrevInL = 0, midHpPrevOutL = 0;
  let midHpPrevInR = 0, midHpPrevOutR = 0;
  let flutterState = 0;

  // Pre-schedule dry paper crackle & pop events during active burning
  interface CrackleEvent {
    startSample: number;
    durationSamples: number;
    freq: number;
    amp: number;
    pan: number; // -1 .. +1
  }

  const crackles: CrackleEvent[] = [];
  const burnStartSec = burnOffsetMs / 1000;
  const activeStart = burnStartSec + 0.45;
  const activeEnd = burnStartSec + 6.35;

  let cursor = activeStart;
  while (cursor < activeEnd) {
    const progress = (cursor - activeStart) / Math.max(0.1, activeEnd - activeStart);
    const density = 0.04 + (1 - Math.sin(progress * Math.PI) * 0.65) * 0.14;
    cursor += density * (0.4 + rand() * 1.3);
    if (cursor >= activeEnd) break;

    const isBigSnap = rand() < 0.24;
    crackles.push({
      startSample: Math.floor(cursor * sampleRate),
      durationSamples: Math.floor((isBigSnap ? 0.022 : 0.009) * sampleRate),
      freq: isBigSnap ? 1400 + rand() * 1800 : 2800 + rand() * 3400,
      amp: (isBigSnap ? 0.42 : 0.18 + rand() * 0.16) * (0.4 + 0.6 * Math.sin(progress * Math.PI)),
      pan: (rand() - 0.5) * 1.3,
    });
  }

  // Add subtle ignition match strike + flare right when flame touches bottom edge
  const strikeStartSample = Math.floor((burnStartSec + 0.34) * sampleRate);
  const strikeDurationSamples = Math.floor(0.28 * sampleRate);

  // One-pole filter coefficients
  const rumbleCoeff = 1 - Math.exp((-2 * Math.PI * 195) / sampleRate);
  const midLpCoeff = 1 - Math.exp((-2 * Math.PI * 1150) / sampleRate);
  const midHpCoeff = Math.exp((-2 * Math.PI * 260) / sampleRate);
  const flutterCoeff = 1 - Math.exp((-2 * Math.PI * 11) / sampleRate);

  // 2027 Warm Dawn Chord frequencies (D major 9th open voicing: D3, A3, E4, F#4)
  const chordStartSec = burnStartSec + 6.45;
  const chordFreqs = [146.83, 220.0, 329.63, 369.99];
  const chordGains = [0.24, 0.2, 0.13, 0.11];

  for (let i = 0; i < length; i++) {
    const tSec = i / sampleRate;
    const burnT = tSec - burnStartSec;

    // Independent stereo white noise
    const wL = rand() * 2 - 1;
    const wR = rand() * 2 - 1;

    // Pink noise shaping
    b0L = 0.99886 * b0L + wL * 0.0555179;
    b1L = 0.99332 * b1L + wL * 0.0750759;
    b2L = 0.96900 * b2L + wL * 0.1538520;
    b3L = 0.86650 * b3L + wL * 0.3104856;
    b4L = 0.55000 * b4L + wL * 0.5329522;
    b5L = -0.7616 * b5L - wL * 0.0168980;
    const pinkL = (b0L + b1L + b2L + b3L + b4L + b5L + b6L + wL * 0.5362) * 0.11;
    b6L = wL * 0.115926;

    b0R = 0.99886 * b0R + wR * 0.0555179;
    b1R = 0.99332 * b1R + wR * 0.0750759;
    b2R = 0.96900 * b2R + wR * 0.1538520;
    b3R = 0.86650 * b3R + wR * 0.3104856;
    b4R = 0.55000 * b4R + wR * 0.5329522;
    b5R = -0.7616 * b5R - wR * 0.0168980;
    const pinkR = (b0R + b1R + b2R + b3R + b4R + b5R + b6R + wR * 0.5362) * 0.11;
    b6R = wR * 0.115926;

    // Slow organic flame flutter envelope
    flutterState += (wL - flutterState) * flutterCoeff;
    const flameTurbulence =
      0.74 +
      0.26 * Math.sin(tSec * 7.2 + flutterState * 4.5) +
      0.14 * Math.cos(tSec * 13.7);

    // Fire envelope across burn timeline
    const fireAttack = smoothstep(0.28, 1.35, burnT);
    const fireDecay = 1 - smoothstep(5.45, 6.95, burnT);
    const fireEnv = Math.max(0, fireAttack * fireDecay);

    // Deep hearth rumble
    rumbleL += (pinkL - rumbleL) * rumbleCoeff;
    rumbleR += (pinkR - rumbleR) * rumbleCoeff;

    // Mid flame rush (bandpass)
    midLpL += (pinkL - midLpL) * midLpCoeff;
    const midHpL = midHpCoeff * (midHpPrevOutL + midLpL - midHpPrevInL);
    midHpPrevInL = midLpL;
    midHpPrevOutL = midHpL;

    midLpR += (pinkR - midLpR) * midLpCoeff;
    const midHpR = midHpCoeff * (midHpPrevOutR + midLpR - midHpPrevInR);
    midHpPrevInR = midLpR;
    midHpPrevOutR = midHpR;

    let sampleL = (rumbleL * 0.92 + midHpL * 0.62) * fireEnv * flameTurbulence;
    let sampleR = (rumbleR * 0.92 + midHpR * 0.62) * fireEnv * flameTurbulence;

    // Match strike & initial bloom whoosh
    if (i >= strikeStartSample && i < strikeStartSample + strikeDurationSamples) {
      const sp = (i - strikeStartSample) / strikeDurationSamples;
      const strikeEnv = Math.sin(sp * Math.PI) * Math.exp(-sp * 2.4);
      const whoosh = Math.sin(2 * Math.PI * (110 + sp * 95) * tSec) * 0.16;
      const sfx = (wL * 0.25 + whoosh) * strikeEnv;
      sampleL += sfx;
      sampleR += (wR * 0.25 + whoosh) * strikeEnv;
    }

    // Subtle rising ash wind swell as paper finishes burning
    const ashWindEnv = smoothstep(4.2, 5.8, burnT) * (1 - smoothstep(6.2, 7.8, burnT));
    if (ashWindEnv > 0.001) {
      const windTone = Math.sin(2 * Math.PI * (340 + Math.sin(tSec * 2.1) * 40) * tSec) * 0.025;
      sampleL += (midHpL * 0.35 + windTone) * ashWindEnv;
      sampleR += (midHpR * 0.35 - windTone) * ashWindEnv;
    }

    // Act 3: Warm 2027 dawn harmonic swell
    if (tSec >= chordStartSec) {
      const ct = tSec - chordStartSec;
      const padAttack = smoothstep(0, 1.45, ct);
      const tailRemain = Math.max(0.05, (durationMs / 1000) - tSec);
      const padTail = smoothstep(0, 0.7, tailRemain);
      const padEnv = padAttack * padTail * 0.52;

      let padL = 0;
      let padR = 0;
      for (let h = 0; h < chordFreqs.length; h++) {
        const f = chordFreqs[h];
        const detune = h % 2 === 0 ? 1.0016 : 0.9984;
        const osc1 = Math.sin(2 * Math.PI * f * tSec);
        const osc2 = Math.sin(2 * Math.PI * f * detune * tSec);
        const harmonic2 = Math.sin(4 * Math.PI * f * tSec) * 0.12;
        const g = chordGains[h];
        padL += (osc1 * 0.65 + osc2 * 0.35 + harmonic2) * g;
        padR += (osc2 * 0.65 + osc1 * 0.35 + harmonic2) * g;
      }
      sampleL += padL * padEnv;
      sampleR += padR * padEnv;
    }

    // Gentle opening ambient sub-breath for MP4 intro
    if (burnOffsetMs > 0 && tSec < burnStartSec + 0.5) {
      const introEnv = smoothstep(0, 0.5, tSec) * (1 - smoothstep(burnStartSec, burnStartSec + 0.5, tSec));
      const drone = Math.sin(2 * Math.PI * 110 * tSec) * 0.045 * introEnv;
      sampleL += drone + rumbleL * 0.15 * introEnv;
      sampleR += drone + rumbleR * 0.15 * introEnv;
    }

    left[i] = sampleL;
    right[i] = sampleR;
  }

  // Mix crisp paper crackles into pre-allocated buffers
  for (const cr of crackles) {
    const end = Math.min(length, cr.startSample + cr.durationSamples);
    const panL = Math.sqrt(Math.max(0, Math.min(1, 0.5 - cr.pan * 0.45)));
    const panR = Math.sqrt(Math.max(0, Math.min(1, 0.5 + cr.pan * 0.45)));

    for (let j = cr.startSample; j < end; j++) {
      const localT = (j - cr.startSample) / sampleRate;
      const p = (j - cr.startSample) / Math.max(1, cr.durationSamples);
      const env = Math.exp(-p * 6.5);
      const transient =
        (Math.sin(2 * Math.PI * cr.freq * localT) * 0.55 + (rand() * 2 - 1) * 0.45) *
        cr.amp *
        env;
      left[j] += transient * panL;
      right[j] += transient * panR;
    }
  }

  // Soft-clip saturation limiter so audio is warm and never clips
  for (let i = 0; i < length; i++) {
    left[i] = Math.tanh(left[i] * 1.15) * 0.88;
    right[i] = Math.tanh(right[i] * 1.15) * 0.88;
  }

  return {
    sampleRate,
    numberOfChannels: 2,
    length,
    left,
    right,
  };
}

export interface LiveSoundController {
  setMuted: (muted: boolean) => void;
  stop: () => void;
}

/**
 * Starts synchronized live Web Audio playback for the burn stage.
 * Call from a user interaction or active burn mount after user gesture.
 */
export function startLiveBurnAudio(durationMs = 10900): LiveSoundController {
  const noop: LiveSoundController = {
    setMuted: () => {},
    stop: () => {},
  };

  if (typeof window === 'undefined') return noop;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return noop;

  try {
    const ctx = new AudioCtx();
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }

    const pcm = synthesizeBurnSoundtrack(durationMs, 0, ctx.sampleRate);
    const audioBuffer = ctx.createBuffer(2, pcm.length, pcm.sampleRate);
    audioBuffer.copyToChannel(pcm.left, 0);
    audioBuffer.copyToChannel(pcm.right, 1);

    const source = ctx.createBufferSource();
    source.buffer = audioBuffer;

    const gain = ctx.createGain();
    gain.gain.value = 0.85;

    source.connect(gain);
    gain.connect(ctx.destination);
    source.start(0);

    let stopped = false;
    return {
      setMuted(muted: boolean) {
        if (stopped) return;
        gain.gain.setTargetAtTime(muted ? 0 : 0.85, ctx.currentTime, 0.04);
      },
      stop() {
        if (stopped) return;
        stopped = true;
        try {
          gain.gain.setTargetAtTime(0, ctx.currentTime, 0.04);
          window.setTimeout(() => {
            try {
              source.stop();
              void ctx.close();
            } catch {
              // Ignore teardown errors
            }
          }, 90);
        } catch {
          // Ignore teardown errors
        }
      },
    };
  } catch {
    return noop;
  }
}
