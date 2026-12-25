import { SITE_CONFIG, getDisplayDomain } from '../config/site';
import { wrapLinesForCanvas } from './burnEngine';

export interface ShareArtworkOptions {
  items: string[];
  revealNote: boolean;
}

export interface GeneratedArtwork {
  blob: Blob;
  dataUrl: string;
  width: number;
  height: number;
}

function drawFilmGrain(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const tileSize = 180;
  const tile = document.createElement('canvas');
  tile.width = tileSize;
  tile.height = tileSize;
  const tCtx = tile.getContext('2d');
  if (!tCtx) return;

  const img = tCtx.createImageData(tileSize, tileSize);
  const d = img.data;
  let state = 48271;
  for (let i = 0; i < d.length; i += 4) {
    state = (state * 16807) % 2147483647;
    const v = ((state & 0xff) - 128) * 0.14;
    const val = Math.max(0, Math.min(255, 128 + v));
    d[i] = val;
    d[i + 1] = val;
    d[i + 2] = val;
    d[i + 3] = 16;
  }
  tCtx.putImageData(img, 0, 0);

  const pattern = ctx.createPattern(tile, 'repeat');
  if (!pattern) return;
  ctx.save();
  ctx.fillStyle = pattern;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();
}

function drawCharredEmberVisual(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  scale: number
): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);

  // Deep dark-room warm fire glow behind fragment
  const aura = ctx.createRadialGradient(0, 18, 12, 0, 18, 420);
  aura.addColorStop(0, 'rgba(255, 106, 0, 0.3)');
  aura.addColorStop(0.32, 'rgba(255, 45, 0, 0.13)');
  aura.addColorStop(0.7, 'rgba(130, 20, 0, 0.035)');
  aura.addColorStop(1, 'rgba(8, 8, 8, 0)');
  ctx.fillStyle = aura;
  ctx.beginPath();
  ctx.arc(0, 18, 420, 0, Math.PI * 2);
  ctx.fill();

  // Build organic multi-harmonic paper contour + deeply scalloped burned bottom edge
  const halfW = 166;
  const topY = -102;
  const topPts: Array<[number, number]> = [];
  const rightPts: Array<[number, number]> = [];
  const burnPts: Array<[number, number]> = [];
  const leftPts: Array<[number, number]> = [];

  for (let i = 0; i <= 36; i++) {
    const t = i / 36;
    const x = -halfW + t * halfW * 2;
    const y = topY + Math.sin(t * 7.2 + 0.5) * 6 + Math.cos(t * 15.0 - 0.8) * 3;
    topPts.push([x, y]);
  }
  for (let i = 1; i <= 18; i++) {
    const t = i / 18;
    const y = topY + t * 140;
    const x = halfW + Math.sin(t * 6.5 + 1.1) * 5 + Math.cos(t * 13.0) * 2.5;
    rightPts.push([x, y]);
  }
  for (let i = 0; i <= 64; i++) {
    const t = i / 64;
    const x = halfW - t * halfW * 2;
    const wave =
      Math.sin(t * 9.5 + 0.4) * 22 +
      Math.cos(t * 21.0 - 1.1) * 11 +
      Math.sin(t * 39.0 + 1.8) * 4.5;
    const y = 52 + wave - t * 12;
    burnPts.push([x, y]);
  }
  for (let i = 1; i < 18; i++) {
    const t = 1 - i / 18;
    const y = topY + t * 140;
    const x = -halfW - Math.sin(t * 7.0 + 0.3) * 5 - Math.cos(t * 14.0) * 2.5;
    leftPts.push([x, y]);
  }

  const allPts = [...topPts, ...rightPts, ...burnPts, ...leftPts];
  const defineFragmentPath = () => {
    ctx.beginPath();
    ctx.moveTo(allPts[0][0], allPts[0][1]);
    for (let i = 1; i < allPts.length; i++) {
      ctx.lineTo(allPts[i][0], allPts[i][1]);
    }
    ctx.closePath();
  };

  // Paper remnant shading
  ctx.save();
  defineFragmentPath();
  ctx.clip();

  const paperGrad = ctx.createLinearGradient(-40, -110, 30, 96);
  paperGrad.addColorStop(0, '#78624B');
  paperGrad.addColorStop(0.42, '#4A3A2C');
  paperGrad.addColorStop(0.75, '#1F1711');
  paperGrad.addColorStop(1, '#0A0807');
  ctx.fillStyle = paperGrad;
  ctx.fillRect(-210, -140, 420, 290);

  // Faint scorched paper lines
  ctx.strokeStyle = 'rgba(235, 215, 188, 0.08)';
  ctx.lineWidth = 1.4;
  for (let ly = -72; ly <= 44; ly += 26) {
    ctx.beginPath();
    ctx.moveTo(-164, ly);
    ctx.lineTo(164, ly + 4);
    ctx.stroke();
  }

  // Heavy blackened heat-scorch rim along the lower burned border
  ctx.strokeStyle = 'rgba(9, 7, 6, 0.94)';
  ctx.lineWidth = 22;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(burnPts[0][0], burnPts[0][1]);
  for (let i = 1; i < burnPts.length; i++) {
    ctx.lineTo(burnPts[i][0], burnPts[i][1]);
  }
  ctx.stroke();
  ctx.restore();

  // Glowing ember edge along the organic burned border
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';

  const drawBurnContour = () => {
    ctx.beginPath();
    ctx.moveTo(burnPts[0][0], burnPts[0][1]);
    for (let i = 1; i < burnPts.length; i++) {
      ctx.lineTo(burnPts[i][0], burnPts[i][1]);
    }
  };

  const emberRim = (blur: number, color: string, width: number) => {
    ctx.shadowColor = color;
    ctx.shadowBlur = blur;
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    drawBurnContour();
    ctx.stroke();
  };

  emberRim(28, 'rgba(255, 45, 0, 0.78)', 7.5);
  emberRim(11, 'rgba(255, 106, 0, 0.96)', 3.6);
  emberRim(3, 'rgba(255, 202, 118, 0.95)', 1.4);

  // Rising glowing ember sparks & drifting ash specks
  const sparkCoords = [
    [-110, -135, 2.2, 0.85],
    [-65, -180, 1.8, 0.65],
    [-18, -148, 2.8, 0.92],
    [22, -214, 1.7, 0.55],
    [54, -158, 2.4, 0.82],
    [98, -194, 1.6, 0.6],
    [-142, -102, 2.0, 0.72],
    [136, -122, 2.1, 0.78],
    [-38, -248, 1.5, 0.45],
    [76, -262, 1.4, 0.4],
    [-88, -222, 1.3, 0.5],
    [12, 46, 2.4, 0.88],
    [-58, 56, 2.1, 0.82],
    [88, 32, 2.2, 0.85],
  ];

  for (const [sx, sy, sr, alpha] of sparkCoords) {
    const sg = ctx.createRadialGradient(sx, sy, 0, sx, sy, sr * 4.2);
    sg.addColorStop(0, `rgba(255, 210, 130, ${alpha})`);
    sg.addColorStop(0.35, `rgba(255, 106, 0, ${alpha * 0.7})`);
    sg.addColorStop(1, 'rgba(255, 45, 0, 0)');
    ctx.fillStyle = sg;
    ctx.beginPath();
    ctx.arc(sx, sy, sr * 4.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Floating charcoal ash motes
  ctx.save();
  const ashCoords = [
    [-130, -162, 7, 4, 0.4],
    [-40, -188, 9, 5, -0.5],
    [40, -235, 6, 3.5, 0.8],
    [118, -160, 8, 4.5, -0.3],
    [-8, -278, 5, 3, 0.2],
  ];
  for (const [ax, ay, aw, ah, rot] of ashCoords) {
    ctx.save();
    ctx.translate(ax, ay);
    ctx.rotate(rot);
    ctx.fillStyle = 'rgba(72, 63, 56, 0.58)';
    ctx.fillRect(-aw / 2, -ah / 2, aw, ah);
    ctx.restore();
  }
  ctx.restore();

  ctx.restore();
}

function drawRoundedRect(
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

export async function generateShareArtwork(
  options: ShareArtworkOptions
): Promise<GeneratedArtwork> {
  const width = 1080;
  const height = 1920;

  if (typeof document !== 'undefined' && document.fonts?.ready) {
    try {
      await document.fonts.ready;
    } catch {
      // Proceed with fallback system fonts if FontFaceSet check rejects
    }
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context is not available on this device.');
  }

  // 1. Deep black background (#080808) + subtle atmospheric vignette
  ctx.fillStyle = '#080808';
  ctx.fillRect(0, 0, width, height);

  const bgVignette = ctx.createRadialGradient(
    width / 2,
    height * 0.42,
    80,
    width / 2,
    height * 0.5,
    height * 0.72
  );
  bgVignette.addColorStop(0, 'rgba(28, 16, 11, 0.45)');
  bgVignette.addColorStop(0.6, 'rgba(12, 10, 9, 0.15)');
  bgVignette.addColorStop(1, 'rgba(4, 4, 4, 0.85)');
  ctx.fillStyle = bgVignette;
  ctx.fillRect(0, 0, width, height);

  drawFilmGrain(ctx, width, height);

  // 2. Top Story-safe editorial marker (y=215)
  ctx.save();
  ctx.fillStyle = '#999999';
  ctx.font = "600 22px 'Inter', -apple-system, sans-serif";
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('B U R N   2 0 2 6', width / 2, 220);

  ctx.strokeStyle = 'rgba(255, 106, 0, 0.35)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(width / 2 - 42, 258);
  ctx.lineTo(width / 2 + 42, 258);
  ctx.stroke();
  ctx.restore();

  const cleanItems = options.items.map((s) => s.trim()).filter(Boolean).slice(0, SITE_CONFIG.maxItems);
  const hasRevealedText = options.revealNote && cleanItems.length > 0;

  if (!hasRevealedText) {
    // Anonymous / Private Variant — Centered Quiet Monumental Composition
    drawCharredEmberVisual(ctx, width / 2, 665, 1.24);

    // Headline: I LEFT SOMETHING IN 2026.
    ctx.save();
    ctx.fillStyle = '#F5F5F5';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = "700 94px 'Cormorant Garamond', Georgia, serif";
    ctx.fillText('I LEFT SOMETHING', width / 2, 1025);
    ctx.fillText('IN 2026.', width / 2, 1126);

    // Supporting text
    ctx.fillStyle = '#999999';
    ctx.font = "400 38px 'Inter', -apple-system, sans-serif";
    ctx.fillText("I'm not carrying everything into 2027.", width / 2, 1244);
    ctx.restore();
  } else {
    // Revealed Variant — Tasteful Editorial Note Card (supports 1 to 10 items)
    drawCharredEmberVisual(ctx, width / 2, 405, 0.78);

    ctx.save();
    ctx.fillStyle = '#F5F5F5';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = "700 76px 'Cormorant Garamond', Georgia, serif";
    ctx.fillText('I LEFT SOMETHING', width / 2, 635);
    ctx.fillText('IN 2026.', width / 2, 718);

    ctx.fillStyle = '#999999';
    ctx.font = "400 32px 'Inter', -apple-system, sans-serif";
    ctx.fillText("I'm not carrying everything into 2027.", width / 2, 792);

    // Dark warm quote container for user's burned list
    const cardX = 78;
    const cardY = 852;
    const cardW = width - cardX * 2;
    const cardH = 626;

    drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 22);
    ctx.fillStyle = 'rgba(18, 18, 18, 0.94)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 106, 0, 0.34)';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    // Subtle top label inside card
    ctx.fillStyle = '#FFB347';
    ctx.font = "600 22px 'Inter', -apple-system, sans-serif";
    ctx.fillText('L E F T   B E H I N D', width / 2, cardY + 46);

    const formattedEntries =
      cleanItems.length === 1
        ? [cleanItems[0]]
        : cleanItems.map((entry, idx) => `${idx + 1}. ${entry}`);

    const maxNoteWidth = cardW - 92;
    const maxNoteHeight = cardH - 116;

    let fontSize =
      cleanItems.length === 1
        ? 68
        : cleanItems.length <= 4
          ? 52
          : cleanItems.length <= 7
            ? 44
            : 38;
    let wrappedEntries: string[][] = [];
    let lineH = fontSize * 1.18;
    let itemGap = cleanItems.length === 1 ? 0 : fontSize * 0.22;

    while (fontSize >= 26) {
      ctx.font = `600 ${fontSize}px 'Caveat', 'Cormorant Garamond', cursive, serif`;
      lineH = fontSize * 1.18;
      itemGap = cleanItems.length === 1 ? 0 : Math.max(6, fontSize * 0.2);
      wrappedEntries = formattedEntries.map((entry) =>
        wrapLinesForCanvas(ctx, entry, maxNoteWidth)
      );
      const totalLines = wrappedEntries.reduce((sum, arr) => sum + arr.length, 0);
      const totalH =
        totalLines * lineH + Math.max(0, wrappedEntries.length - 1) * itemGap;
      if (totalH <= maxNoteHeight) {
        break;
      }
      fontSize -= 2;
    }

    const totalLines = wrappedEntries.reduce((sum, arr) => sum + arr.length, 0);
    const blockH =
      totalLines * lineH + Math.max(0, wrappedEntries.length - 1) * itemGap;

    ctx.fillStyle = '#F5F5F5';
    ctx.textAlign = cleanItems.length === 1 ? 'center' : 'left';
    let cursorY = cardY + 78 + (maxNoteHeight - blockH) / 2 + lineH * 0.5;
    const textX = cleanItems.length === 1 ? width / 2 : cardX + 46;

    for (const lines of wrappedEntries) {
      for (const line of lines) {
        ctx.fillText(line, textX, cursorY);
        cursorY += lineH;
      }
      cursorY += itemGap;
    }
    ctx.restore();
  }

  // 3. Footer + Viral Watermark Pill (Story & WhatsApp Status bottom-safe zone: y=1530..1735)
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const domain = getDisplayDomain();
  const pillText = domain
    ? `BURN YOURS AT ${domain.toUpperCase()}`
    : `${SITE_CONFIG.name}  ·  LEAVE IT IN 2026`;

  ctx.font = "600 24px 'Inter', -apple-system, sans-serif";
  const pillW = Math.min(860, ctx.measureText(pillText).width + 64);
  const pillH = 54;
  const pillX = (width - pillW) / 2;
  const pillY = 1528;

  drawRoundedRect(ctx, pillX, pillY, pillW, pillH, 27);
  ctx.fillStyle = 'rgba(255, 106, 0, 0.14)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 179, 71, 0.45)';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = '#FFB347';
  ctx.fillText(pillText, width / 2, pillY + pillH / 2 + 1);

  ctx.fillStyle = '#F5F5F5';
  ctx.font = "600 28px 'Inter', -apple-system, sans-serif";
  ctx.fillText(`${SITE_CONFIG.name}  ·  Leave it in 2026.`, width / 2, 1630);

  ctx.fillStyle = '#999999';
  ctx.font = "400 25px 'Inter', -apple-system, sans-serif";
  ctx.fillText(`Created by ${SITE_CONFIG.creatorHandle}`, width / 2, 1676);

  if (domain) {
    ctx.fillStyle = 'rgba(255, 179, 71, 0.85)';
    ctx.font = "500 23px 'Inter', -apple-system, sans-serif";
    ctx.fillText(domain, width / 2, 1718);
  }
  ctx.restore();

  const dataUrl = canvas.toDataURL('image/png');
  const blob = await new Promise<Blob>((resolve, reject) => {
    try {
      canvas.toBlob((result) => {
        if (result) {
          resolve(result);
          return;
        }
        // Safe fallback: decode dataUrl to Blob if toBlob returned null
        try {
          const byteString = atob(dataUrl.split(',')[1] || '');
          const bytes = new Uint8Array(byteString.length);
          for (let i = 0; i < byteString.length; i++) {
            bytes[i] = byteString.charCodeAt(i);
          }
          resolve(new Blob([bytes], { type: 'image/png' }));
        } catch (err) {
          reject(err);
        }
      }, 'image/png');
    } catch (err) {
      reject(err);
    }
  });

  return {
    blob,
    dataUrl,
    width,
    height,
  };
}
