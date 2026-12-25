import { SITE_CONFIG, getDisplayDomain } from '../config/site';

/**
 * Procedural 2D Canvas real-physics paper burn engine.
 * Features:
 * - Precomputed ink detection so handwritten words flare glowing ember-orange as fire touches them
 * - Two-stage porous carbonized ash crust trailing behind the incandescent combustion rim
 * - Column-based physical heat buckling & curled edge shadows
 * - Detaching curling burning paper scraps, underlit billowing smoke, and motion-streaked sparks
 * - Act 3 transition from 2026 embers into a calm 2027 horizon glow
 */

export interface BurnSequenceCallbacks {
  onEmberPhase: () => void;
  onComplete: () => void;
}

export interface BurnEngineOptions {
  canvas: HTMLCanvasElement;
  items: string[];
  reducedMotion: boolean;
  callbacks: BurnSequenceCallbacks;
}

export interface DeterministicBurnRendererOptions {
  width: number;
  height: number;
  items: string[];
  paperLogicalW: number;
  paperLogicalH: number;
  paperCenterX: number;
  paperCenterY: number;
  lowPower?: boolean;
  seed?: number;
}

interface EmberSpark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
  maxLife: number;
  phase: number;
}

interface AshFlake {
  x: number;
  y: number;
  vx: number;
  vy: number;
  w: number;
  h: number;
  angle: number;
  spin: number;
  life: number;
  maxLife: number;
  emberTint: number;
}

interface BurningScrap {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  angle: number;
  spin: number;
  curlPhase: number;
  life: number;
  maxLife: number;
  vertices: Array<[number, number]>;
}

interface SmokeWisp {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  alpha: number;
  life: number;
  maxLife: number;
}

interface FlameSeed {
  x: number;
  y: number;
  intensity: number;
}

function createMulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state += 0x6d2b79f5;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash2D(ix: number, iy: number, seed: number): number {
  let n =
    Math.imul(ix, 374761393) +
    Math.imul(iy, 668265263) +
    Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function smoothstep(t: number): number {
  return t * t * (3 - 2 * t);
}

function valueNoise2D(x: number, y: number, seed: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = smoothstep(x - ix);
  const fy = smoothstep(y - iy);

  const a = hash2D(ix, iy, seed);
  const b = hash2D(ix + 1, iy, seed);
  const c = hash2D(ix, iy + 1, seed);
  const d = hash2D(ix + 1, iy + 1, seed);

  const ab = a + (b - a) * fx;
  const cd = c + (d - c) * fx;
  return ab + (cd - ab) * fy;
}

function fbm2D(x: number, y: number, seed: number): number {
  let sum = 0;
  let amp = 0.55;
  let freq = 1;
  for (let i = 0; i < 4; i++) {
    sum += amp * valueNoise2D(x * freq, y * freq, seed + i * 97);
    freq *= 2.05;
    amp *= 0.48;
  }
  return sum;
}

export function wrapLinesForCanvas(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const paragraphs = text.replace(/\r\n/g, '\n').split('\n');
  const lines: string[] = [];

  for (const para of paragraphs) {
    if (para.trim() === '') {
      lines.push('');
      continue;
    }
    const words = para.split(/\s+/);
    let current = '';

    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (ctx.measureText(candidate).width <= maxWidth) {
        current = candidate;
      } else {
        if (current) {
          lines.push(current);
          current = '';
        }
        if (ctx.measureText(word).width > maxWidth) {
          let chunk = '';
          for (const ch of word) {
            if (ctx.measureText(chunk + ch).width <= maxWidth) {
              chunk += ch;
            } else {
              if (chunk) lines.push(chunk);
              chunk = ch;
            }
          }
          current = chunk;
        } else {
          current = word;
        }
      }
    }
    if (current) {
      lines.push(current);
    }
  }

  return lines.length > 0 ? lines : [''];
}

export function createPaperCanvas(
  items: string[],
  width: number,
  height: number,
  seed: number
): HTMLCanvasElement {
  const off = document.createElement('canvas');
  off.width = width;
  off.height = height;
  const ctx = off.getContext('2d');
  if (!ctx) return off;

  const rand = createMulberry32(seed);

  // Base warm aged parchment gradient
  const grad = ctx.createRadialGradient(
    width * 0.48,
    height * 0.4,
    width * 0.08,
    width * 0.5,
    height * 0.5,
    Math.max(width, height) * 0.74
  );
  grad.addColorStop(0, '#FBF4E7');
  grad.addColorStop(0.65, '#ECE0CA');
  grad.addColorStop(1, '#D2BF9E');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // Subtle organic paper grain & fibers
  const imgData = ctx.getImageData(0, 0, width, height);
  const data = imgData.data;
  for (let i = 0; i < data.length; i += 4) {
    const grain = (rand() - 0.5) * 14;
    data[i] = Math.max(0, Math.min(255, data[i] + grain));
    data[i + 1] = Math.max(0, Math.min(255, data[i + 1] + grain - 1));
    data[i + 2] = Math.max(0, Math.min(255, data[i + 2] + grain - 2));
  }
  ctx.putImageData(imgData, 0, 0);

  // Ruled faint paper lines
  ctx.save();
  ctx.strokeStyle = 'rgba(130, 96, 58, 0.095)';
  ctx.lineWidth = 1;
  const lineStep = Math.round(height * 0.072);
  for (let y = Math.round(height * 0.14); y < height * 0.91; y += lineStep) {
    ctx.beginPath();
    ctx.moveTo(width * 0.085, y);
    ctx.lineTo(width * 0.915, y);
    ctx.stroke();
  }

  // Subtle edge vignette
  ctx.strokeStyle = 'rgba(85, 58, 32, 0.24)';
  ctx.lineWidth = 3;
  ctx.strokeRect(1.5, 1.5, width - 3, height - 3);
  ctx.restore();

  // Top note header: LEAVE IN 2026
  ctx.save();
  ctx.fillStyle = 'rgba(104, 79, 52, 0.82)';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const headerFontSize = Math.max(13, Math.round(width * 0.034));
  ctx.font = `600 ${headerFontSize}px 'Inter', -apple-system, sans-serif`;
  ctx.fillText('L E A V E   I N   2 0 2 6', width / 2, height * 0.085);

  ctx.strokeStyle = 'rgba(130, 96, 58, 0.28)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(width * 0.25, height * 0.114);
  ctx.lineTo(width * 0.75, height * 0.114);
  ctx.stroke();
  ctx.restore();

  const cleanItems = items.map((s) => s.trim()).filter(Boolean).slice(0, 10);
  const displayEntries =
    cleanItems.length === 0
      ? ['Leaving it all behind.']
      : cleanItems.length === 1
        ? [cleanItems[0]]
        : cleanItems.map((item, idx) => `${idx + 1}. ${item}`);

  const padX = Math.round(width * 0.078);
  const maxTextWidth = width - padX * 2;
  const areaTop = height * 0.145;
  const areaBottom = height * 0.915;
  const maxTextHeight = areaBottom - areaTop;

  const isSingle = cleanItems.length <= 1;
  let fontSize = isSingle
    ? Math.round(width * 0.108)
    : cleanItems.length <= 4
      ? Math.round(width * 0.084)
      : cleanItems.length <= 7
        ? Math.round(width * 0.068)
        : Math.round(width * 0.058);
  fontSize = Math.max(20, Math.min(68, fontSize));

  let wrappedEntries: string[][] = [];
  let lineHeight = fontSize * 1.18;
  let itemGap = isSingle ? 0 : fontSize * 0.24;

  while (fontSize >= 16) {
    ctx.font = `600 ${fontSize}px 'Caveat', 'Cormorant Garamond', cursive, serif`;
    lineHeight = fontSize * 1.18;
    itemGap = isSingle ? 0 : Math.max(4, fontSize * 0.2);
    wrappedEntries = displayEntries.map((entry) =>
      wrapLinesForCanvas(ctx, entry, maxTextWidth)
    );
    const totalLines = wrappedEntries.reduce((sum, arr) => sum + arr.length, 0);
    const totalHeight =
      totalLines * lineHeight + Math.max(0, wrappedEntries.length - 1) * itemGap;
    if (totalHeight <= maxTextHeight) {
      break;
    }
    fontSize -= 2;
  }

  ctx.fillStyle = 'rgba(26, 20, 15, 0.92)';
  ctx.textAlign = isSingle ? 'center' : 'left';
  ctx.textBaseline = 'middle';

  const totalLines = wrappedEntries.reduce((sum, arr) => sum + arr.length, 0);
  const blockHeight =
    totalLines * lineHeight + Math.max(0, wrappedEntries.length - 1) * itemGap;
  let cursorY = areaTop + (maxTextHeight - blockHeight) / 2 + lineHeight * 0.45;
  const xPos = isSingle ? width / 2 : padX;

  for (const lines of wrappedEntries) {
    for (const line of lines) {
      const jitter = (rand() - 0.5) * 0.9;
      ctx.fillText(line, xPos + jitter, cursorY);
      cursorY += lineHeight;
    }
    cursorY += itemGap;
  }

  return off;
}

export interface BurnRenderer {
  renderFrame: (
    ctx: CanvasRenderingContext2D,
    elapsedMs: number,
    dtSec: number,
    options?: {
      viewW?: number;
      viewH?: number;
      paperCenterX?: number;
      paperCenterY?: number;
      paperLogicalW?: number;
      paperLogicalH?: number;
    }
  ) => { burnFront: number; remainingPaperRatio: number; isEmberPhase: boolean };
  setQualityDegraded: (degraded: boolean) => void;
}

export function createBurnRenderer(opts: DeterministicBurnRendererOptions): BurnRenderer {
  const seed = opts.seed ?? ((Date.now() & 0xffffff) ^ (opts.items.join('').length * 7919));
  const rand = createMulberry32(seed);
  let qualityDegraded = Boolean(opts.lowPower);

  const paperResScale = qualityDegraded ? 1.5 : 2;
  const paperCanvasW = Math.round(opts.paperLogicalW * paperResScale);
  const paperCanvasH = Math.round(opts.paperLogicalH * paperResScale);
  const paperCanvas = createPaperCanvas(opts.items, paperCanvasW, paperCanvasH, seed);

  const workCanvas = document.createElement('canvas');
  workCanvas.width = paperCanvasW;
  workCanvas.height = paperCanvasH;
  const workCtx = workCanvas.getContext('2d');

  const maskW = qualityDegraded ? 132 : 180;
  const maskH = Math.round(maskW * (opts.paperLogicalH / opts.paperLogicalW));
  const maskCanvas = document.createElement('canvas');
  maskCanvas.width = maskW;
  maskCanvas.height = maskH;
  const maskCtx = maskCanvas.getContext('2d');
  const maskImg = maskCtx ? maskCtx.createImageData(maskW, maskH) : null;
  const maskBytes = maskImg ? maskImg.data : null;

  const rimCanvas = document.createElement('canvas');
  rimCanvas.width = maskW;
  rimCanvas.height = maskH;
  const rimCtx = rimCanvas.getContext('2d');
  const rimImg = rimCtx ? rimCtx.createImageData(maskW, maskH) : null;
  const rimBytes = rimImg ? rimImg.data : null;

  // Sample ink map so handwritten text visibly glows orange-gold as the flame front passes over it
  const inkMask = new Uint8Array(maskW * maskH);
  const paperCtx = paperCanvas.getContext('2d');
  if (paperCtx) {
    const sample = paperCtx.getImageData(0, 0, paperCanvasW, paperCanvasH).data;
    for (let y = 0; y < maskH; y++) {
      const sy = Math.min(paperCanvasH - 1, Math.floor((y / maskH) * paperCanvasH));
      for (let x = 0; x < maskW; x++) {
        const sx = Math.min(paperCanvasW - 1, Math.floor((x / maskW) * paperCanvasW));
        const pIdx = (sy * paperCanvasW + sx) * 4;
        const lum = sample[pIdx] * 0.3 + sample[pIdx + 1] * 0.59 + sample[pIdx + 2] * 0.11;
        inkMask[y * maskW + x] = lum < 145 ? 1 : 0;
      }
    }
  }

  // Dual-pocket bottom-up ignition threshold map with fibrous tear noise
  const threshold = new Float32Array(maskW * maskH);
  const poreNoise = new Float32Array(maskW * maskH);
  const flickerMap = new Float32Array(maskW * maskH);
  let minT = Infinity;
  let maxT = -Infinity;

  for (let y = 0; y < maskH; y++) {
    const ny = y / Math.max(1, maskH - 1);
    for (let x = 0; x < maskW; x++) {
      const nx = x / Math.max(1, maskW - 1);
      const idx = y * maskW + x;

      const distUp = 1 - ny;
      const dPocket1 = Math.hypot((nx - 0.35) * 0.85, (1 - ny) * 1.15);
      const dPocket2 = Math.hypot((nx - 0.72) * 0.9, (1 - ny + 0.08) * 1.15);
      const pocketTerm = Math.min(dPocket1, dPocket2 + 0.06);

      const organic =
        fbm2D(nx * 4.8, ny * 5.2, seed + 17) * 0.25 +
        fbm2D(nx * 13.5, ny * 13.5, seed + 71) * 0.1 +
        valueNoise2D(nx * 30, ny * 12, seed + 131) * 0.05;

      const val = distUp * 0.55 + pocketTerm * 0.35 + organic;
      threshold[idx] = val;
      poreNoise[idx] = valueNoise2D(nx * 36, ny * 36, seed + 503);
      flickerMap[idx] = hash2D(x, y, seed + 313) * Math.PI * 2;
      if (val < minT) minT = val;
      if (val > maxT) maxT = val;
    }
  }

  const spanT = Math.max(0.001, maxT - minT);
  for (let i = 0; i < threshold.length; i++) {
    threshold[i] = (threshold[i] - minT) / spanT;
  }

  // Per-column lowest active burn line for real-physics edge curl & shadows
  const colBurnNormY = new Float32Array(maskW);

  const sparks: EmberSpark[] = [];
  const ashFlakes: AshFlake[] = [];
  const burningScraps: BurningScrap[] = [];
  const smokeWisps: SmokeWisp[] = [];
  const flameSeeds: FlameSeed[] = [];

  const T_DARKEN_END = 420;
  const T_IGNITE_START = 380;
  const T_IGNITE_END = 1050;
  const T_BURN_END = 5850;
  const T_VANISH_END = 6550;

  return {
    setQualityDegraded(degraded: boolean) {
      qualityDegraded = degraded;
    },
    renderFrame(ctx, elapsed, dt, override) {
      const viewW = override?.viewW ?? opts.width;
      const viewH = override?.viewH ?? opts.height;
      const paperLogicalW = override?.paperLogicalW ?? opts.paperLogicalW;
      const paperLogicalH = override?.paperLogicalH ?? opts.paperLogicalH;
      const paperCenterX = override?.paperCenterX ?? opts.paperCenterX;
      const paperCenterY = override?.paperCenterY ?? opts.paperCenterY;

      const tSec = elapsed / 1000;

      // 1. Dark room background
      const darkenFactor =
        elapsed < T_DARKEN_END
          ? elapsed / T_DARKEN_END
          : elapsed < T_VANISH_END
            ? 1
            : Math.max(0, 1 - (elapsed - T_VANISH_END) / 900);
      const bgVal = Math.round(8 - darkenFactor * 4);
      ctx.fillStyle = `rgb(${bgVal}, ${bgVal}, ${bgVal})`;
      ctx.fillRect(0, 0, viewW, viewH);

      // Compute organic burn front
      let burnFront = -0.04;
      if (elapsed >= T_IGNITE_START && elapsed < T_IGNITE_END) {
        const p = (elapsed - T_IGNITE_START) / (T_IGNITE_END - T_IGNITE_START);
        burnFront = p * p * 0.1;
      } else if (elapsed >= T_IGNITE_END && elapsed <= T_VANISH_END) {
        const p = (elapsed - T_IGNITE_END) / (T_BURN_END - T_IGNITE_END);
        const pivot = T_IGNITE_END + (T_BURN_END - T_IGNITE_END) * 0.84;
        const eased =
          p < 0.84
            ? (p / 0.84) * 0.82
            : 0.82 +
              Math.min(1, (elapsed - pivot) / (T_VANISH_END - pivot)) * 0.36;
        burnFront = 0.1 + eased * 1.1;
      } else if (elapsed > T_VANISH_END) {
        burnFront = 1.3;
      }

      const consumeProgress = Math.max(0, Math.min(1, burnFront));
      const breathZoom = 1 + Math.sin(consumeProgress * Math.PI) * 0.036;
      const scale = (1 - consumeProgress * 0.1) * breathZoom;
      const curlLiftY = -consumeProgress * 18;
      const tilt = Math.sin(tSec * 1.9) * 0.015 * Math.sin(consumeProgress * Math.PI);

      const drawW = paperLogicalW * scale;
      const drawH = paperLogicalH * scale;
      const drawX = paperCenterX - drawW / 2;
      const drawY = paperCenterY - drawH / 2 + curlLiftY;

      flameSeeds.length = 0;
      colBurnNormY.fill(1);

      // 2. Two-stage real-physics burn mask + glowing ink + porous skeletal ash crust
      let remainingPaperRatio = 1;
      if (
        burnFront < 1.18 &&
        maskBytes &&
        rimBytes &&
        maskCtx &&
        rimCtx &&
        maskImg &&
        rimImg &&
        workCtx
      ) {
        let unburnedCount = 0;
        const totalPixels = maskW * maskH;
        const sampleStride = qualityDegraded ? 6 : 3;

        for (let y = 0; y < maskH; y++) {
          const ny = y / maskH;
          const py = drawY + ny * drawH;
          for (let x = 0; x < maskW; x++) {
            const i = y * maskW + x;
            const bIdx = i * 4;
            const delta = burnFront - threshold[i];

            if (delta < 0) {
              // Untouched paper
              unburnedCount++;
              maskBytes[bIdx] = 255;
              maskBytes[bIdx + 1] = 255;
              maskBytes[bIdx + 2] = 255;
              maskBytes[bIdx + 3] = 255;

              rimBytes[bIdx] = 0;
              rimBytes[bIdx + 1] = 0;
              rimBytes[bIdx + 2] = 0;
              rimBytes[bIdx + 3] = 0;
            } else if (delta < 0.064) {
              // Heat scorch halo + ink igniting orange as flame approaches
              unburnedCount++;
              if (ny < colBurnNormY[x]) colBurnNormY[x] = ny;

              const heatP = delta / 0.064;
              const easedHeat = heatP * heatP;
              maskBytes[bIdx] = 255;
              maskBytes[bIdx + 1] = 255;
              maskBytes[bIdx + 2] = 255;
              maskBytes[bIdx + 3] = 255;

              if (inkMask[i] === 1 && heatP > 0.52) {
                const inkFlare = (heatP - 0.52) / 0.48;
                rimBytes[bIdx] = Math.round(180 + inkFlare * 75);
                rimBytes[bIdx + 1] = Math.round(70 + inkFlare * 95);
                rimBytes[bIdx + 2] = Math.round(10 + inkFlare * 30);
                rimBytes[bIdx + 3] = Math.round(170 + inkFlare * 80);
              } else {
                rimBytes[bIdx] = Math.round(115 - easedHeat * 84);
                rimBytes[bIdx + 1] = Math.round(54 - easedHeat * 42);
                rimBytes[bIdx + 2] = Math.round(18 - easedHeat * 14);
                rimBytes[bIdx + 3] = Math.round(easedHeat * 228);
              }
            } else if (delta < 0.104) {
              // Incandescent glowing ember rim (#FF2D00 -> #FF6A00 -> #FFE29A)
              if (ny < colBurnNormY[x]) colBurnNormY[x] = ny;

              const charP = (delta - 0.064) / 0.04;
              maskBytes[bIdx] = 255;
              maskBytes[bIdx + 1] = 255;
              maskBytes[bIdx + 2] = 255;
              maskBytes[bIdx + 3] = 255;

              const shimmer = 0.62 + 0.38 * Math.sin(tSec * 17 + flickerMap[i]);
              const hot = Math.sin(charP * Math.PI) * shimmer;
              rimBytes[bIdx] = Math.round(28 + hot * 227);
              rimBytes[bIdx + 1] = Math.round(10 + hot * hot * 175);
              rimBytes[bIdx + 2] = Math.round(6 + hot * hot * hot * 95);
              rimBytes[bIdx + 3] = 252;

              if ((x + y) % sampleStride === 0 && rand() < 0.44) {
                const px = drawX + (x / maskW) * drawW;
                flameSeeds.push({ x: px, y: py, intensity: hot });
              }
            } else if (delta < 0.148) {
              // Skeletal blackened carbonized ash paper trailing behind ember line with porous holes
              const ashP = (delta - 0.104) / 0.044;
              const holeCut = ashP * 0.68 + 0.18;
              if (poreNoise[i] > holeCut) {
                const fade = Math.max(0, 1 - ashP * 0.82);
                maskBytes[bIdx] = 255;
                maskBytes[bIdx + 1] = 255;
                maskBytes[bIdx + 2] = 255;
                maskBytes[bIdx + 3] = Math.round(fade * 245);

                // Faint glowing red carbon veins inside curled black ash
                const vein = ashP < 0.35 && poreNoise[i] < holeCut + 0.12 ? 1 - ashP / 0.35 : 0;
                rimBytes[bIdx] = Math.round(13 + vein * 165);
                rimBytes[bIdx + 1] = Math.round(10 + vein * 34);
                rimBytes[bIdx + 2] = 9;
                rimBytes[bIdx + 3] = 252;
              } else {
                maskBytes[bIdx] = 0;
                maskBytes[bIdx + 1] = 0;
                maskBytes[bIdx + 2] = 0;
                maskBytes[bIdx + 3] = 0;
                rimBytes[bIdx] = 0;
                rimBytes[bIdx + 1] = 0;
                rimBytes[bIdx + 2] = 0;
                rimBytes[bIdx + 3] = 0;
              }
            } else {
              // Completely consumed
              maskBytes[bIdx] = 0;
              maskBytes[bIdx + 1] = 0;
              maskBytes[bIdx + 2] = 0;
              maskBytes[bIdx + 3] = 0;
              rimBytes[bIdx] = 0;
              rimBytes[bIdx + 1] = 0;
              rimBytes[bIdx + 2] = 0;
              rimBytes[bIdx + 3] = 0;
            }
          }
        }

        remainingPaperRatio = unburnedCount / totalPixels;

        maskCtx.putImageData(maskImg, 0, 0);
        rimCtx.putImageData(rimImg, 0, 0);

        workCtx.globalCompositeOperation = 'source-over';
        workCtx.clearRect(0, 0, paperCanvasW, paperCanvasH);
        workCtx.drawImage(paperCanvas, 0, 0);

        workCtx.globalCompositeOperation = 'destination-in';
        workCtx.imageSmoothingEnabled = true;
        workCtx.drawImage(maskCanvas, 0, 0, paperCanvasW, paperCanvasH);

        workCtx.globalCompositeOperation = 'source-atop';
        workCtx.drawImage(rimCanvas, 0, 0, paperCanvasW, paperCanvasH);
        workCtx.globalCompositeOperation = 'source-over';
      } else {
        remainingPaperRatio = 0;
      }

      // 3. Dynamic ambient firelight illuminating the dark room
      let glowX = paperCenterX;
      let glowY = drawY + drawH * 0.85;
      let glowPower = 0;

      if (flameSeeds.length > 0) {
        let sx = 0;
        let sy = 0;
        for (let i = 0; i < flameSeeds.length; i++) {
          sx += flameSeeds[i].x;
          sy += flameSeeds[i].y;
        }
        glowX = sx / flameSeeds.length;
        glowY = sy / flameSeeds.length;
        const fireVolume = Math.min(1, flameSeeds.length / 40);
        glowPower = (0.48 + 0.52 * fireVolume) * (0.88 + 0.12 * Math.sin(tSec * 12));
      } else if (elapsed > T_VANISH_END) {
        const fadeAfter = Math.min(1, (elapsed - T_VANISH_END) / 900);
        const breathe = 0.72 + 0.22 * Math.sin(tSec * 2.1);
        glowX = paperCenterX;
        glowY = paperCenterY + paperLogicalH * 0.14;
        glowPower = 0.28 * fadeAfter * breathe;
      }

      if (glowPower > 0.005) {
        const radius = Math.max(viewW, viewH) * (flameSeeds.length > 0 ? 0.58 : 0.3);
        const roomGlow = ctx.createRadialGradient(glowX, glowY, 8, glowX, glowY, radius);
        roomGlow.addColorStop(0, `rgba(255, 138, 38, ${0.34 * glowPower})`);
        roomGlow.addColorStop(0.32, `rgba(255, 72, 0, ${0.16 * glowPower})`);
        roomGlow.addColorStop(0.72, `rgba(180, 28, 0, ${0.05 * glowPower})`);
        roomGlow.addColorStop(1, 'rgba(8, 8, 8, 0)');
        ctx.fillStyle = roomGlow;
        ctx.fillRect(0, 0, viewW, viewH);
      }

      // 4. Physical paper with real column-based heat curl & edge lifting
      if (remainingPaperRatio > 0.002 && workCtx) {
        ctx.save();
        ctx.translate(paperCenterX, paperCenterY + curlLiftY);
        ctx.rotate(tilt);

        ctx.shadowColor = 'rgba(0, 0, 0, 0.78)';
        ctx.shadowBlur = 36;
        ctx.shadowOffsetY = 16;

        const cols = qualityDegraded ? 1 : 16;
        if (cols === 1 || consumeProgress < 0.04) {
          ctx.drawImage(workCanvas, -drawW / 2, -drawH / 2, drawW, drawH);
        } else {
          const srcColW = paperCanvasW / cols;
          const dstColW = drawW / cols;
          for (let c = 0; c < cols; c++) {
            const maskColIdx = Math.min(
              maskW - 1,
              Math.floor(((c + 0.5) / cols) * maskW)
            );
            const burnY = colBurnNormY[maskColIdx]; // 1 unburned -> 0 top
            const edgeActivity = Math.sin(Math.min(1, 1 - burnY) * Math.PI);
            const curlUp = edgeActivity * 11;
            const pinchH = drawH * (1 - edgeActivity * 0.032);
            const flutterX = Math.sin(tSec * 3.4 + c * 0.75) * edgeActivity * 1.8;

            ctx.drawImage(
              workCanvas,
              c * srcColW,
              0,
              srcColW + 1,
              paperCanvasH,
              -drawW / 2 + c * dstColW + flutterX,
              -drawH / 2 - curlUp,
              dstColW + 0.9,
              pinchH
            );
          }
        }
        ctx.restore();
      }

      // 5. Spawn smoke, sparks, ash flakes, and curling burning paper scraps
      const MAX_SPARKS = qualityDegraded ? 80 : 165;
      const MAX_ASH = qualityDegraded ? 55 : 120;
      const MAX_SCRAPS = qualityDegraded ? 12 : 26;
      const MAX_SMOKE = qualityDegraded ? 22 : 44;

      if (flameSeeds.length > 0) {
        if (smokeWisps.length < MAX_SMOKE && rand() < (qualityDegraded ? 0.25 : 0.55)) {
          const s = flameSeeds[Math.floor(rand() * flameSeeds.length)];
          smokeWisps.push({
            x: s.x + (rand() - 0.5) * 18,
            y: s.y - 16,
            vx: (rand() - 0.5) * 24,
            vy: -42 - rand() * 48,
            radius: 18 + rand() * 30,
            alpha: 0.065 + rand() * 0.065,
            life: 0,
            maxLife: 1.7 + rand() * 1.6,
          });
        }

        const sparkBudget = qualityDegraded ? 2 : 5;
        for (let k = 0; k < sparkBudget; k++) {
          if (sparks.length < MAX_SPARKS && rand() < 0.8) {
            const s = flameSeeds[Math.floor(rand() * flameSeeds.length)];
            sparks.push({
              x: s.x + (rand() - 0.5) * 10,
              y: s.y + (rand() - 0.5) * 8,
              vx: (rand() - 0.5) * 62,
              vy: -78 - rand() * 145,
              size: 1.2 + rand() * 2.4,
              life: 0,
              maxLife: 0.7 + rand() * 1.35,
              phase: rand() * Math.PI * 2,
            });
          }
        }

        if (burningScraps.length < MAX_SCRAPS && rand() < (qualityDegraded ? 0.2 : 0.44)) {
          const s = flameSeeds[Math.floor(rand() * flameSeeds.length)];
          const sz = 6 + rand() * 11;
          const verts: Array<[number, number]> = [];
          const count = 6;
          for (let v = 0; v < count; v++) {
            const ang = (v / count) * Math.PI * 2;
            const rad = sz * (0.55 + rand() * 0.55);
            verts.push([Math.cos(ang) * rad, Math.sin(ang) * rad * 0.72]);
          }
          burningScraps.push({
            x: s.x + (rand() - 0.5) * 14,
            y: s.y,
            vx: (rand() - 0.5) * 42,
            vy: -42 - rand() * 72,
            size: sz,
            angle: rand() * Math.PI * 2,
            spin: (rand() - 0.5) * 5.8,
            curlPhase: rand() * Math.PI * 2,
            life: 0,
            maxLife: 0.9 + rand() * 1.25,
            vertices: verts,
          });
        }

        const ashBudget = qualityDegraded ? 1 : 3;
        for (let k = 0; k < ashBudget; k++) {
          if (ashFlakes.length < MAX_ASH && rand() < 0.65) {
            const s = flameSeeds[Math.floor(rand() * flameSeeds.length)];
            ashFlakes.push({
              x: s.x + (rand() - 0.5) * 16,
              y: s.y + (rand() - 0.5) * 6,
              vx: (rand() - 0.5) * 42,
              vy: -32 - rand() * 68,
              w: 2.8 + rand() * 6.4,
              h: 2.0 + rand() * 4.4,
              angle: rand() * Math.PI * 2,
              spin: (rand() - 0.5) * 5.5,
              life: 0,
              maxLife: 1.5 + rand() * 2.2,
              emberTint: rand() < 0.4 ? 0.9 : 0,
            });
          }
        }
      }

      // 6. Underlit billowing smoke plumes
      for (let i = smokeWisps.length - 1; i >= 0; i--) {
        const wisp = smokeWisps[i];
        wisp.life += dt;
        if (wisp.life >= wisp.maxLife) {
          smokeWisps.splice(i, 1);
          continue;
        }
        const p = wisp.life / wisp.maxLife;
        wisp.x += (wisp.vx + Math.sin(tSec * 2.2 + wisp.y * 0.022) * 18) * dt;
        wisp.y += wisp.vy * dt;
        wisp.radius += 20 * dt;

        const fade = Math.sin(p * Math.PI) * wisp.alpha;
        const sg = ctx.createRadialGradient(
          wisp.x,
          wisp.y + wisp.radius * 0.22,
          2,
          wisp.x,
          wisp.y,
          wisp.radius
        );
        const underLit = Math.max(0, 1 - p * 1.65) * (flameSeeds.length > 0 ? 1 : 0.15);
        sg.addColorStop(
          0,
          `rgba(${Math.round(62 + underLit * 130)}, ${Math.round(48 + underLit * 40)}, ${Math.round(40 - underLit * 10)}, ${fade * 1.15})`
        );
        sg.addColorStop(0.55, `rgba(48, 40, 36, ${fade * 0.72})`);
        sg.addColorStop(1, 'rgba(14, 12, 12, 0)');
        ctx.fillStyle = sg;
        ctx.beginPath();
        ctx.arc(wisp.x, wisp.y, wisp.radius, 0, Math.PI * 2);
        ctx.fill();
      }

      // 7. Detached curling burning paper scraps rising in the thermal draft
      for (let i = burningScraps.length - 1; i >= 0; i--) {
        const scrap = burningScraps[i];
        scrap.life += dt;
        if (scrap.life >= scrap.maxLife) {
          burningScraps.splice(i, 1);
          continue;
        }
        const p = scrap.life / scrap.maxLife;
        scrap.x += (scrap.vx + Math.sin(tSec * 3.8 + scrap.curlPhase) * 26) * dt;
        scrap.y += scrap.vy * dt;
        scrap.angle += scrap.spin * dt;

        const shrink = 1 - p * 0.72;
        const emberGlow = Math.max(0, 1 - p * 1.25);

        ctx.save();
        ctx.translate(scrap.x, scrap.y);
        ctx.rotate(scrap.angle);
        ctx.scale(shrink, shrink * (0.55 + 0.45 * Math.cos(tSec * 8 + scrap.curlPhase)));

        ctx.beginPath();
        ctx.moveTo(scrap.vertices[0][0], scrap.vertices[0][1]);
        for (let v = 1; v < scrap.vertices.length; v++) {
          ctx.lineTo(scrap.vertices[v][0], scrap.vertices[v][1]);
        }
        ctx.closePath();

        ctx.fillStyle = `rgba(16, 12, 10, ${0.9 * (1 - p)})`;
        ctx.fill();

        if (emberGlow > 0.05) {
          ctx.strokeStyle = `rgba(255, ${Math.round(80 + emberGlow * 100)}, 15, ${emberGlow})`;
          ctx.lineWidth = 1.8;
          ctx.stroke();
        }
        ctx.restore();
      }

      // 8. Volumetric 3-layer turbulent flame curtain
      if (flameSeeds.length > 0) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';

        const maxFlames = qualityDegraded ? 34 : 72;
        const step = Math.max(1, Math.floor(flameSeeds.length / maxFlames));

        for (let i = 0; i < flameSeeds.length; i += step) {
          const seedPt = flameSeeds[i];
          const waveA = Math.sin(tSec * 15.5 + seedPt.x * 0.13 + seedPt.y * 0.07);
          const waveB = Math.cos(tSec * 23.0 - seedPt.x * 0.08 + seedPt.y * 0.05);
          const flameH = (38 + seedPt.intensity * 82) * (0.76 + 0.34 * waveA);
          const flameW = 13 + seedPt.intensity * 17;
          const tipX = seedPt.x + waveA * 9 + waveB * 6;
          const midBend = waveB * 7.5;

          const fg = ctx.createLinearGradient(
            seedPt.x,
            seedPt.y + 6,
            tipX,
            seedPt.y - flameH
          );
          fg.addColorStop(0, 'rgba(255, 224, 140, 0.62)');
          fg.addColorStop(0.24, 'rgba(255, 118, 12, 0.48)');
          fg.addColorStop(0.62, 'rgba(255, 45, 0, 0.28)');
          fg.addColorStop(1, 'rgba(190, 20, 0, 0)');

          ctx.fillStyle = fg;
          ctx.beginPath();
          ctx.moveTo(seedPt.x - flameW * 0.62, seedPt.y + 4);
          ctx.bezierCurveTo(
            seedPt.x - flameW * 0.85,
            seedPt.y - flameH * 0.32,
            seedPt.x - flameW * 0.25 + midBend,
            seedPt.y - flameH * 0.7,
            tipX,
            seedPt.y - flameH
          );
          ctx.bezierCurveTo(
            seedPt.x + flameW * 0.32 + midBend,
            seedPt.y - flameH * 0.68,
            seedPt.x + flameW * 0.85,
            seedPt.y - flameH * 0.32,
            seedPt.x + flameW * 0.62,
            seedPt.y + 4
          );
          ctx.closePath();
          ctx.fill();

          if (seedPt.intensity > 0.34) {
            const coreH = flameH * 0.45;
            const cg = ctx.createRadialGradient(
              seedPt.x + midBend * 0.25,
              seedPt.y - coreH * 0.34,
              1,
              seedPt.x + midBend * 0.25,
              seedPt.y - coreH * 0.34,
              coreH * 0.78
            );
            cg.addColorStop(0, 'rgba(255, 246, 206, 0.68)');
            cg.addColorStop(0.45, 'rgba(255, 179, 71, 0.3)');
            cg.addColorStop(1, 'rgba(255, 106, 0, 0)');
            ctx.fillStyle = cg;
            ctx.beginPath();
            ctx.arc(
              seedPt.x + midBend * 0.25,
              seedPt.y - coreH * 0.34,
              coreH * 0.78,
              0,
              Math.PI * 2
            );
            ctx.fill();
          }
        }
        ctx.restore();
      }

      // 9. Tumbling ash flakes
      for (let i = ashFlakes.length - 1; i >= 0; i--) {
        const ash = ashFlakes[i];
        ash.life += dt;
        if (ash.life >= ash.maxLife) {
          ashFlakes.splice(i, 1);
          continue;
        }
        const p = ash.life / ash.maxLife;
        ash.x += (ash.vx + Math.sin(tSec * 2.8 + ash.angle) * 24) * dt;
        ash.y += ash.vy * dt;
        ash.angle += ash.spin * dt;

        const alpha = (1 - p * p) * 0.85;
        ctx.save();
        ctx.translate(ash.x, ash.y);
        ctx.rotate(ash.angle);
        const emberFade = Math.max(0, ash.emberTint * (1 - p * 2.1));
        if (emberFade > 0.08) {
          ctx.fillStyle = `rgba(215, 78, 18, ${alpha})`;
        } else {
          ctx.fillStyle = `rgba(54, 47, 42, ${alpha})`;
        }
        ctx.fillRect(-ash.w / 2, -ash.h / 2, ash.w, ash.h);
        ctx.restore();
      }

      // 10. Motion-streaked bright sparks
      if (sparks.length > 0) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.lineCap = 'round';
        for (let i = sparks.length - 1; i >= 0; i--) {
          const sp = sparks[i];
          sp.life += dt;
          if (sp.life >= sp.maxLife) {
            sparks.splice(i, 1);
            continue;
          }
          const p = sp.life / sp.maxLife;
          const swirl = Math.sin(tSec * 5 + sp.phase) * 28;
          sp.x += (sp.vx + swirl) * dt;
          sp.y += sp.vy * dt;
          sp.vy *= 0.992;

          const twinkle = 0.65 + 0.35 * Math.sin(tSec * 19 + sp.phase);
          const alpha = (1 - p) * twinkle;
          const r = sp.size * (1 - p * 0.35);

          const color =
            p < 0.35
              ? `rgba(255, 218, 130, ${alpha})`
              : p < 0.72
                ? `rgba(255, 106, 0, ${alpha})`
                : `rgba(255, 45, 0, ${alpha * 0.85})`;

          ctx.strokeStyle = color;
          ctx.lineWidth = Math.max(0.8, r);
          ctx.beginPath();
          ctx.moveTo(sp.x, sp.y);
          ctx.lineTo(sp.x - (sp.vx + swirl) * 0.032, sp.y - sp.vy * 0.032);
          ctx.stroke();
        }
        ctx.restore();
      }

      // 11. Quiet warm ember & luminous 2027 horizon dawn glow after 2026 paper vanishes
      const isEmberPhase = elapsed >= T_VANISH_END;
      if (elapsed > T_VANISH_END) {
        const afterMs = elapsed - T_VANISH_END;
        const emberFadeIn = Math.min(1, afterMs / 650);
        const breathe = 0.72 + 0.25 * Math.sin(tSec * 2.2);
        const ex = paperCenterX;
        const ey = paperCenterY + paperLogicalH * 0.16;

        // Subtle warm golden dawn arc emerging as 2027 opens
        const dawnFade = Math.min(1, Math.max(0, (afterMs - 300) / 1400));
        if (dawnFade > 0.01) {
          const dawnGrad = ctx.createRadialGradient(
            paperCenterX,
            paperCenterY - paperLogicalH * 0.08,
            10,
            paperCenterX,
            paperCenterY,
            Math.max(viewW, viewH) * 0.38
          );
          dawnGrad.addColorStop(0, `rgba(255, 195, 110, ${0.095 * dawnFade})`);
          dawnGrad.addColorStop(0.45, `rgba(255, 106, 0, ${0.04 * dawnFade})`);
          dawnGrad.addColorStop(1, 'rgba(8, 8, 8, 0)');
          ctx.fillStyle = dawnGrad;
          ctx.fillRect(0, 0, viewW, viewH);
        }

        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const eg = ctx.createRadialGradient(ex, ey, 0.5, ex, ey, 46);
        eg.addColorStop(0, `rgba(255, 215, 135, ${0.92 * emberFadeIn * breathe})`);
        eg.addColorStop(0.16, `rgba(255, 106, 0, ${0.58 * emberFadeIn * breathe})`);
        eg.addColorStop(0.48, `rgba(255, 45, 0, ${0.18 * emberFadeIn * breathe})`);
        eg.addColorStop(1, 'rgba(8, 8, 8, 0)');
        ctx.fillStyle = eg;
        ctx.beginPath();
        ctx.arc(ex, ey, 46, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = `rgba(255, 224, 160, ${0.95 * emberFadeIn * breathe})`;
        ctx.beginPath();
        ctx.ellipse(ex, ey, 3.4, 1.9, -0.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      return { burnFront, remainingPaperRatio, isEmberPhase };
    },
  };
}

export function startBurnSequence(options: BurnEngineOptions): () => void {
  const { canvas, items, reducedMotion, callbacks } = options;
  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) {
    callbacks.onEmberPhase();
    const timer = window.setTimeout(() => callbacks.onComplete(), 600);
    return () => window.clearTimeout(timer);
  }

  let disposed = false;
  let rafId = 0;
  let emberTriggered = false;
  let completedTriggered = false;

  const hardwareThreads =
    typeof navigator !== 'undefined' ? navigator.hardwareConcurrency || 4 : 4;
  const isLowPower = hardwareThreads <= 2;

  const dpr = Math.min(window.devicePixelRatio || 1, isLowPower ? 1.5 : 2);
  let viewW = canvas.clientWidth || window.innerWidth;
  let viewH = canvas.clientHeight || window.innerHeight;
  canvas.width = Math.max(1, Math.round(viewW * dpr));
  canvas.height = Math.max(1, Math.round(viewH * dpr));

  const paperLogicalW = Math.min(410, Math.max(285, viewW * 0.88));
  const paperLogicalH = Math.round(paperLogicalW * 1.28);
  const seed = (Date.now() & 0xffffff) ^ (items.join('').length * 7919);
  const domain = getDisplayDomain();
  const liveWatermark = domain
    ? `${SITE_CONFIG.name} · ${domain}`
    : `${SITE_CONFIG.name} · ${SITE_CONFIG.creatorHandle}`;

  const renderer = createBurnRenderer({
    width: viewW,
    height: viewH,
    items,
    paperLogicalW,
    paperLogicalH,
    paperCenterX: viewW / 2,
    paperCenterY: viewH / 2 - viewH * 0.03,
    lowPower: isLowPower,
    seed,
  });

  const reducedPaper = reducedMotion
    ? createPaperCanvas(
        items,
        Math.round(paperLogicalW * 1.5),
        Math.round(paperLogicalH * 1.5),
        seed
      )
    : null;

  const onResize = () => {
    if (disposed) return;
    viewW = canvas.clientWidth || window.innerWidth;
    viewH = canvas.clientHeight || window.innerHeight;
    canvas.width = Math.max(1, Math.round(viewW * dpr));
    canvas.height = Math.max(1, Math.round(viewH * dpr));
  };
  window.addEventListener('resize', onResize, { passive: true });

  const startTime = performance.now();
  let lastTime = startTime;
  let slowFrameStreak = 0;

  const T_EMBER_MESSAGE = 7050;
  const T_AUTO_COMPLETE = reducedMotion ? 2600 : 10900;

  const renderReducedMotionFrame = (now: number) => {
    if (disposed) return;
    const elapsed = now - startTime;
    lastTime = now;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#080808';
    ctx.fillRect(0, 0, viewW, viewH);

    const cx = viewW / 2;
    const cy = viewH / 2 - viewH * 0.04;

    if (elapsed < 1700 && reducedPaper) {
      const p = Math.min(1, elapsed / 1700);
      const paperAlpha = Math.max(0, 1 - p * 1.15);
      const emberAlpha = Math.sin(p * Math.PI) * 0.65;

      if (emberAlpha > 0.01) {
        const glow = ctx.createRadialGradient(
          cx,
          cy + paperLogicalH * 0.25,
          4,
          cx,
          cy,
          paperLogicalW * 0.9
        );
        glow.addColorStop(0, `rgba(255, 106, 0, ${emberAlpha * 0.45})`);
        glow.addColorStop(0.5, `rgba(255, 45, 0, ${emberAlpha * 0.16})`);
        glow.addColorStop(1, 'rgba(8, 8, 8, 0)');
        ctx.fillStyle = glow;
        ctx.fillRect(0, 0, viewW, viewH);
      }

      if (paperAlpha > 0.01) {
        ctx.save();
        ctx.globalAlpha = paperAlpha;
        const scale = 1 - p * 0.06;
        const w = paperLogicalW * scale;
        const h = paperLogicalH * scale;
        ctx.drawImage(reducedPaper, cx - w / 2, cy - h / 2, w, h);
        ctx.restore();
      }
    } else {
      if (!emberTriggered) {
        emberTriggered = true;
        callbacks.onEmberPhase();
      }
      const pulse = 0.72 + 0.22 * Math.sin(elapsed * 0.0022);
      const ey = cy + paperLogicalH * 0.16;
      const glow = ctx.createRadialGradient(cx, ey, 1, cx, ey, 90);
      glow.addColorStop(0, `rgba(255, 179, 71, ${0.85 * pulse})`);
      glow.addColorStop(0.16, `rgba(255, 106, 0, ${0.42 * pulse})`);
      glow.addColorStop(0.5, `rgba(255, 45, 0, ${0.12 * pulse})`);
      glow.addColorStop(1, 'rgba(8, 8, 8, 0)');
      ctx.fillStyle = glow;
      ctx.fillRect(cx - 100, ey - 100, 200, 200);
    }

    if (elapsed >= T_AUTO_COMPLETE && !completedTriggered) {
      completedTriggered = true;
      callbacks.onComplete();
      return;
    }

    rafId = requestAnimationFrame(renderReducedMotionFrame);
  };

  const renderLiveFrame = (now: number) => {
    if (disposed) return;

    const frameMs = now - lastTime;
    const dt = Math.min(0.05, Math.max(0.001, frameMs / 1000));
    lastTime = now;

    if (frameMs > 46) {
      slowFrameStreak++;
      if (slowFrameStreak > 12) renderer.setQualityDegraded(true);
    } else {
      slowFrameStreak = Math.max(0, slowFrameStreak - 1);
    }

    const elapsed = now - startTime;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    renderer.renderFrame(ctx, elapsed, dt, {
      viewW,
      viewH,
      paperLogicalW,
      paperLogicalH,
      paperCenterX: viewW / 2,
      paperCenterY: viewH / 2 - viewH * 0.03,
    });

    // Subtle persistent watermark on canvas for screen-recordings
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(245, 245, 245, 0.42)';
    ctx.font = "500 12px 'Inter', -apple-system, sans-serif";
    ctx.fillText(liveWatermark, viewW / 2, viewH - 26);
    ctx.restore();

    if (elapsed >= T_EMBER_MESSAGE && !emberTriggered) {
      emberTriggered = true;
      callbacks.onEmberPhase();
    }

    if (elapsed >= T_AUTO_COMPLETE && !completedTriggered) {
      completedTriggered = true;
      callbacks.onComplete();
      return;
    }

    rafId = requestAnimationFrame(renderLiveFrame);
  };

  rafId = requestAnimationFrame(reducedMotion ? renderReducedMotionFrame : renderLiveFrame);

  return () => {
    disposed = true;
    cancelAnimationFrame(rafId);
    window.removeEventListener('resize', onResize);
  };
}
