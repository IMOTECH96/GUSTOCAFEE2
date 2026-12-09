import { mixHex } from './math';

export interface BlendAnalysisRow {
  label: string;
  value: string;
  bold?: boolean;
}

export interface BlendAssetInput {
  id: string;
  index: number;
  name: string;
  color: string;
  weightGrams?: number;
  weightLabel?: string;
  ingredientsText: string;
  imageUrl: string;
  backImageUrl?: string;
  cutoutBackground?: boolean;
  roastProfileHeading?: string;
  roastProfileSubheading?: string;
  ingredientsHeading?: string;
  footerStamp?: string;
  barcodeText?: string;
  analysis: BlendAnalysisRow[];
}

export interface ProcessedBlendAsset {
  frontCanvas: HTMLCanvasElement;
  backCanvas: HTMLCanvasElement;
  frontUrl: string;
}

export interface ProcessedAssets {
  blends: ProcessedBlendAsset[];
  bitUrls: string[];
}

export const POUCH_ASPECT = 762 / 494; // ~1.5425 (BH in 3D world units)

function loadHtmlImage(src: string, withCors: boolean): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    if (withCors) {
      img.crossOrigin = 'anonymous';
    }
    img.onload = () => resolve(img);
    img.onerror = (err) => reject(err);
    img.src = src;
  });
}

async function loadImageForCanvas(src: string): Promise<HTMLImageElement> {
  if (!src) throw new Error('Empty image URL');
  const isDataOrSameOrigin =
    src.startsWith('data:') ||
    src.startsWith('blob:') ||
    src.startsWith('/') ||
    (typeof window !== 'undefined' && src.startsWith(window.location.origin));

  if (isDataOrSameOrigin) {
    return loadHtmlImage(src, false);
  }

  // External CDN (e.g. cdn.shopify.com): try CORS image first, then fetch->blob fallback to bypass tainted cache
  try {
    return await loadHtmlImage(src, true);
  } catch {
    const resp = await fetch(src, { mode: 'cors', credentials: 'omit' });
    if (!resp.ok) throw new Error(`HTTP ${resp.status} loading ${src}`);
    const blob = await resp.blob();
    const objectUrl = URL.createObjectURL(blob);
    try {
      const img = await loadHtmlImage(objectUrl, false);
      return img;
    } finally {
      // Allow browser to finish decoding before revoking
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
    }
  }
}

function hasOuterTransparency(
  data: Uint8ClampedArray,
  w: number,
  h: number
): boolean {
  let transparentBorder = 0;
  let totalBorder = 0;
  for (let x = 0; x < w; x += Math.max(1, Math.floor(w / 40))) {
    totalBorder += 2;
    if (data[(x) * 4 + 3] < 24) transparentBorder++;
    if (data[((h - 1) * w + x) * 4 + 3] < 24) transparentBorder++;
  }
  return totalBorder > 0 && transparentBorder / totalBorder > 0.45;
}

function computeOpaqueBounds(
  data: Uint8ClampedArray,
  w: number,
  h: number
): { minX: number; minY: number; maxX: number; maxY: number } {
  let minX = w;
  let minY = h;
  let maxX = 0;
  let maxY = 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (data[(y * w + x) * 4 + 3] > 20) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX <= minX || maxY <= minY) {
    return { minX: 0, minY: 0, maxX: w - 1, maxY: h - 1 };
  }
  return { minX, minY, maxX, maxY };
}

/**
 * Flood-fills connected near-white / neutral background pixels from all 4 outer edges
 * so the pouch silhouette becomes cleanly transparent while keeping interior white/cream artwork intact.
 */
function stripStudioBackground(
  canvas: HTMLCanvasElement,
  isBottomShadowAware = true
): { minX: number; minY: number; maxX: number; maxY: number } {
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return { minX: 0, minY: 0, maxX: canvas.width - 1, maxY: canvas.height - 1 };

  const w = canvas.width;
  const h = canvas.height;
  const imgData = ctx.getImageData(0, 0, w, h);
  const data = imgData.data;

  // Already cutout PNG: just measure opaque bounds without eating light pouch edges
  if (hasOuterTransparency(data, w, h)) {
    return computeOpaqueBounds(data, w, h);
  }

  const visited = new Uint8Array(w * h);
  const bgMask = new Uint8Array(w * h);
  const queue = new Int32Array(w * h);
  let head = 0;
  let tail = 0;

  const isBgPixel = (idx: number, y: number): boolean => {
    const o = idx * 4;
    if (data[o + 3] < 20) return true;
    const r = data[o];
    const g = data[o + 1];
    const b = data[o + 2];
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const chroma = max - min;
    const luma = 0.299 * r + 0.587 * g + 0.114 * b;

    if (luma > 224 && chroma < 24) return true;
    if (isBottomShadowAware && y > h * 0.84 && luma > 185 && chroma < 16) return true;
    return false;
  };

  const pushIfBg = (x: number, y: number) => {
    const idx = y * w + x;
    if (visited[idx]) return;
    visited[idx] = 1;
    if (isBgPixel(idx, y)) {
      bgMask[idx] = 1;
      queue[tail++] = idx;
    }
  };

  for (let x = 0; x < w; x++) {
    pushIfBg(x, 0);
    pushIfBg(x, h - 1);
  }
  for (let y = 1; y < h - 1; y++) {
    pushIfBg(0, y);
    pushIfBg(w - 1, y);
  }

  while (head < tail) {
    const idx = queue[head++];
    const x = idx % w;
    const y = (idx / w) | 0;

    if (x > 0) pushIfBg(x - 1, y);
    if (x < w - 1) pushIfBg(x + 1, y);
    if (y > 0) pushIfBg(x, y - 1);
    if (y < h - 1) pushIfBg(x, y + 1);
  }

  let minX = w;
  let minY = h;
  let maxX = 0;
  let maxY = 0;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = y * w + x;
      const o = idx * 4;
      if (bgMask[idx]) {
        data[o + 3] = 0;
      } else {
        const adjBg =
          (x > 0 && bgMask[idx - 1]) ||
          (x < w - 1 && bgMask[idx + 1]) ||
          (y > 0 && bgMask[idx - w]) ||
          (y < h - 1 && bgMask[idx + w]);

        if (adjBg) {
          const luma = 0.299 * data[o] + 0.587 * data[o + 1] + 0.114 * data[o + 2];
          if (luma > 210) {
            data[o + 3] = Math.round(data[o + 3] * 0.45);
          } else {
            data[o + 3] = Math.round(data[o + 3] * 0.82);
          }
        }

        if (data[o + 3] > 20) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }
  }

  ctx.putImageData(imgData, 0, 0);
  if (maxX <= minX || maxY <= minY) {
    return { minX: 0, minY: 0, maxX: w - 1, maxY: h - 1 };
  }
  return { minX, minY, maxX, maxY };
}

function wrapLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    const test = current ? `${current} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && current) {
      lines.push(current);
      current = word;
    } else {
      current = test;
    }
  }
  if (current) lines.push(current);
  return lines;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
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

function createPlaceholderFrontCanvas(blend: BlendAssetInput): HTMLCanvasElement {
  const outW = 560;
  const outH = Math.round(outW * POUCH_ASPECT);
  const canvas = document.createElement('canvas');
  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext('2d')!;

  drawRoundedRect(ctx, outW * 0.06, outH * 0.03, outW * 0.88, outH * 0.94, 28);
  ctx.fillStyle = blend.color || '#9fb0e3';
  ctx.fill();

  const ink = mixHex(blend.color || '#9fb0e3', '#1d1a22', 0.82);
  ctx.fillStyle = ink;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `400 ${Math.round(outW * 0.08)}px "Archivo Black", sans-serif`;
  ctx.fillText('GUSTO CAFFÈ', outW / 2, outH * 0.36);

  ctx.font = `400 ${Math.round(outW * 0.07)}px "Archivo Black", sans-serif`;
  const lines = wrapLines(ctx, blend.name, outW * 0.72);
  lines.slice(0, 2).forEach((line, i) => {
    ctx.fillText(line, outW / 2, outH * (0.5 + i * 0.08));
  });

  return canvas;
}

async function createApprovedBackCanvas(
  frontCanvas: HTMLCanvasElement,
  backImageUrl: string
): Promise<HTMLCanvasElement> {
  const W = frontCanvas.width;
  const H = frontCanvas.height;
  const img = await loadImageForCanvas(backImageUrl);

  const workW = 540;
  const workH = Math.round((img.naturalHeight / img.naturalWidth) * workW);
  const work = document.createElement('canvas');
  work.width = workW;
  work.height = workH;
  const wctx = work.getContext('2d', { willReadFrequently: true })!;
  wctx.drawImage(img, 0, 0, workW, workH);
  const bounds = stripStudioBackground(work, true);
  const cropW = bounds.maxX - bounds.minX + 1;
  const cropH = bounds.maxY - bounds.minY + 1;

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  // Use mirrored front silhouette as alpha mask so front & back seams align on 3D PlaneGeometry
  ctx.save();
  ctx.translate(W, 0);
  ctx.scale(-1, 1);
  ctx.drawImage(frontCanvas, 0, 0, W, H);
  ctx.restore();

  ctx.save();
  ctx.globalCompositeOperation = 'source-atop';
  const pad = 0.015;
  const availW = W * (1 - pad * 2);
  const availH = H * (1 - pad * 2);
  const scale = Math.min(availW / cropW, availH / cropH);
  const drawW = cropW * scale;
  const drawH = cropH * scale;
  ctx.drawImage(
    work,
    bounds.minX,
    bounds.minY,
    cropW,
    cropH,
    (W - drawW) / 2,
    (H - drawH) / 2,
    drawW,
    drawH
  );
  ctx.restore();

  return canvas;
}

function createProceduralBackCanvas(
  frontCanvas: HTMLCanvasElement,
  blend: BlendAssetInput
): HTMLCanvasElement {
  const W = frontCanvas.width;
  const H = frontCanvas.height;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  ctx.save();
  ctx.translate(W, 0);
  ctx.scale(-1, 1);
  ctx.drawImage(frontCanvas, 0, 0, W, H);
  ctx.restore();

  ctx.save();
  ctx.globalCompositeOperation = 'source-atop';

  const sealH = H * 0.075;
  ctx.fillStyle = blend.color;
  ctx.globalAlpha = 0.92;
  ctx.fillRect(0, sealH, W, H - sealH * 2);

  ctx.globalAlpha = 0.42;
  ctx.fillRect(0, 0, W, sealH);
  ctx.fillRect(0, H - sealH, W, sealH);

  ctx.globalAlpha = 1;
  const sheen = ctx.createLinearGradient(0, 0, W, 0);
  sheen.addColorStop(0, 'rgba(0,0,0,0.10)');
  sheen.addColorStop(0.28, 'rgba(255,255,255,0.14)');
  sheen.addColorStop(0.5, 'rgba(255,255,255,0)');
  sheen.addColorStop(0.8, 'rgba(0,0,0,0.04)');
  sheen.addColorStop(1, 'rgba(0,0,0,0.14)');
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, W, H);
  ctx.restore();

  const ink = mixHex(blend.color, '#1d1a22', 0.78);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  ctx.fillStyle = ink;
  ctx.font = `400 ${Math.round(0.082 * W)}px "Archivo Black", sans-serif`;
  ctx.fillText('GUSTO CAFFÈ', W * 0.5, H * 0.145);

  const weightLabel =
    blend.weightLabel || `${blend.weightGrams || 1000} G`;
  ctx.font = `500 ${Math.round(0.04 * W)}px "DM Mono", monospace`;
  ctx.fillText(`${blend.name} · ${weightLabel}`, W * 0.5, H * 0.185);

  const px = W * 0.15;
  const py = H * 0.215;
  const pw = W * 0.7;
  const ph = H * 0.36;
  ctx.save();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
  drawRoundedRect(ctx, px, py, pw, ph, 0.03 * W);
  ctx.fill();
  ctx.restore();

  ctx.fillStyle = '#1d1a22';
  ctx.textAlign = 'left';
  const padX = px + pw * 0.08;
  const rightX = px + pw * 0.92;

  ctx.font = `400 ${Math.round(0.056 * W)}px "Archivo Black", sans-serif`;
  ctx.fillText(blend.roastProfileHeading || 'RÖSTPROFIL', padX, py + ph * 0.11);

  ctx.font = `400 ${Math.round(0.028 * W)}px "DM Mono", monospace`;
  ctx.fillStyle = 'rgba(29,26,34,0.82)';
  ctx.fillText(
    blend.roastProfileSubheading ||
      `Pro ${blend.weightGrams || 1000} g ganze Bohnen`,
    padX,
    py + ph * 0.19
  );

  ctx.fillStyle = '#1d1a22';
  ctx.fillRect(padX, py + ph * 0.235, rightX - padX, Math.max(1.5, H * 0.0022));

  const rows = blend.analysis.slice(0, 7);
  rows.forEach((row, idx) => {
    const ry = H * (0.312 + idx * 0.034);
    ctx.font = `${row.bold ? 500 : 400} ${Math.round(0.026 * W)}px "DM Mono", monospace`;
    ctx.fillStyle = '#1d1a22';
    ctx.textAlign = 'left';
    ctx.fillText(row.label, padX, ry);
    ctx.textAlign = 'right';
    ctx.fillText(row.value, rightX, ry);

    if (idx < rows.length - 1) {
      ctx.fillStyle = 'rgba(29,26,34,0.14)';
      ctx.fillRect(padX, ry + H * 0.017, rightX - padX, 1);
    }
  });

  ctx.textAlign = 'center';
  ctx.fillStyle = ink;
  ctx.font = `500 ${Math.round(0.036 * W)}px "DM Mono", monospace`;
  ctx.fillText(
    blend.ingredientsHeading || 'AROMANOTEN & HERKUNFT',
    W * 0.5,
    H * 0.618
  );

  ctx.font = `400 ${Math.round(0.033 * W)}px "DM Mono", monospace`;
  const lines = wrapLines(ctx, blend.ingredientsText || '', W * 0.7);
  lines.slice(0, 3).forEach((line, i) => {
    ctx.fillText(line, W * 0.5, H * (0.652 + i * 0.023));
  });

  const confirmedBarcode = blend.barcodeText?.trim() || '';
  if (confirmedBarcode) {
    const bw = W * 0.44;
    const bh = H * 0.088;
    const bx = (W - bw) / 2;
    const by = H * 0.74;
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    drawRoundedRect(ctx, bx, by, bw, bh, 0.02 * W);
    ctx.fill();

    let seed = 42 + blend.index * 19;
    const nextRand = () => {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      return seed / 0x7fffffff;
    };
    let curX = bx + bw * 0.1;
    const endX = bx + bw * 0.9;
    ctx.fillStyle = '#1d1a22';
    while (curX < endX - 2) {
      const barW = 1.5 + nextRand() * 3.5;
      const gap = 1.5 + nextRand() * 3.2;
      if (curX + barW < endX) {
        ctx.fillRect(curX, by + bh * 0.16, barW, bh * 0.52);
      }
      curX += barW + gap;
    }
    ctx.font = `400 ${Math.round(0.026 * W)}px "DM Mono", monospace`;
    ctx.fillText(confirmedBarcode, W * 0.5, by + bh * 0.83);
  }

  ctx.fillStyle = ink;
  ctx.font = `500 ${Math.round(0.036 * W)}px "DM Mono", monospace`;
  ctx.fillText(
    blend.footerStamp || 'TROMMELRÖSTUNG · ITALIEN',
    W * 0.5,
    confirmedBarcode ? H * 0.892 : H * 0.82
  );

  return canvas;
}

export async function ensureFontsReady(): Promise<void> {
  if (typeof document === 'undefined' || !('fonts' in document)) return;
  try {
    await Promise.all([
      document.fonts.load('400 24px "Archivo Black"'),
      document.fonts.load('400 18px "DM Mono"'),
      document.fonts.load('500 18px "DM Mono"'),
      document.fonts.load('700 18px "Inter"'),
    ]);
    await document.fonts.ready;
  } catch {
    // Proceed gracefully if browser rejects font load check
  }
}

async function processSinglePouch(blend: BlendAssetInput): Promise<ProcessedBlendAsset> {
  let frontCanvas: HTMLCanvasElement;

  try {
    const img = await loadImageForCanvas(blend.imageUrl);
    const workW = 540;
    const workH = Math.max(1, Math.round((img.naturalHeight / img.naturalWidth) * workW));
    const work = document.createElement('canvas');
    work.width = workW;
    work.height = workH;
    const wctx = work.getContext('2d', { willReadFrequently: true })!;
    wctx.drawImage(img, 0, 0, workW, workH);

    const bounds =
      blend.cutoutBackground === false
        ? computeOpaqueBounds(
            wctx.getImageData(0, 0, workW, workH).data,
            workW,
            workH
          )
        : stripStudioBackground(work, true);

    const cropW = bounds.maxX - bounds.minX + 1;
    const cropH = bounds.maxY - bounds.minY + 1;

    const outW = 560;
    const outH = Math.round(outW * POUCH_ASPECT);
    frontCanvas = document.createElement('canvas');
    frontCanvas.width = outW;
    frontCanvas.height = outH;
    const fctx = frontCanvas.getContext('2d')!;

    const pad = 0.015;
    const availW = outW * (1 - pad * 2);
    const availH = outH * (1 - pad * 2);
    const scale = Math.min(availW / cropW, availH / cropH);
    const drawW = cropW * scale;
    const drawH = cropH * scale;
    const dx = (outW - drawW) / 2;
    const dy = (outH - drawH) / 2;
    fctx.drawImage(work, bounds.minX, bounds.minY, cropW, cropH, dx, dy, drawW, drawH);
  } catch (err) {
    console.warn(`Pouch image fallback for "${blend.name}":`, err);
    frontCanvas = createPlaceholderFrontCanvas(blend);
  }

  let backCanvas: HTMLCanvasElement;
  if (blend.backImageUrl) {
    try {
      backCanvas = await createApprovedBackCanvas(frontCanvas, blend.backImageUrl);
    } catch (err) {
      console.warn(`Back image fallback for "${blend.name}":`, err);
      backCanvas = createProceduralBackCanvas(frontCanvas, blend);
    }
  } else {
    backCanvas = createProceduralBackCanvas(frontCanvas, blend);
  }

  const frontUrl = frontCanvas.toDataURL('image/png');
  return { frontCanvas, backCanvas, frontUrl };
}

async function processIngredientBits(ingredientsSheetUrl: string): Promise<string[]> {
  try {
    const sheet = await loadImageForCanvas(ingredientsSheetUrl);
    const sw = sheet.naturalWidth;
    const sh = sheet.naturalHeight;
    const colW = Math.floor(sw / 5);
    const insetX = Math.round(colW * 0.04);
    const sampleW = Math.max(1, colW - insetX * 2);
    const urls: string[] = [];

    for (let i = 0; i < 5; i++) {
      const slice = document.createElement('canvas');
      const targetSize = 260;
      const sH = Math.max(1, Math.round((sh / sampleW) * targetSize));
      slice.width = targetSize;
      slice.height = sH;
      const ctx = slice.getContext('2d', { willReadFrequently: true })!;
      ctx.drawImage(sheet, i * colW + insetX, 0, sampleW, sh, 0, 0, targetSize, sH);

      const bounds = stripStudioBackground(slice, false);
      const bw = bounds.maxX - bounds.minX + 1;
      const bh = bounds.maxY - bounds.minY + 1;

      const out = document.createElement('canvas');
      const outSize = 240;
      out.width = outSize;
      out.height = outSize;
      const octx = out.getContext('2d')!;
      const scale = Math.min((outSize * 0.92) / bw, (outSize * 0.92) / bh);
      const dw = bw * scale;
      const dh = bh * scale;
      octx.drawImage(
        slice,
        bounds.minX,
        bounds.minY,
        bw,
        bh,
        (outSize - dw) / 2,
        (outSize - dh) / 2,
        dw,
        dh
      );
      urls.push(out.toDataURL('image/png'));
    }

    return urls;
  } catch (err) {
    console.warn('Ingredient bits fallback:', err);
    return [];
  }
}

const assetCacheBySignature = new Map<string, Promise<ProcessedAssets>>();

export function clearProcessedAssetsCache(): void {
  assetCacheBySignature.clear();
}

export function loadProcessedAssets(
  blendsInput: BlendAssetInput[],
  ingredientsSheetUrl: string,
  options: { bypassCache?: boolean } = {}
): Promise<ProcessedAssets> {
  const signature = JSON.stringify({
    ingredientsSheetUrl,
    blends: blendsInput.map((b) => ({
      id: b.id,
      name: b.name,
      color: b.color,
      imageUrl: b.imageUrl,
      backImageUrl: b.backImageUrl || '',
      cutoutBackground: b.cutoutBackground !== false,
      ingredientsText: b.ingredientsText,
      weightGrams: b.weightGrams,
      weightLabel: b.weightLabel,
      barcodeText: b.barcodeText,
      analysis: b.analysis,
    })),
  });

  if (options.bypassCache) {
    assetCacheBySignature.delete(signature);
  }

  const cached = assetCacheBySignature.get(signature);
  if (cached) return cached;

  const promise = (async () => {
    await ensureFontsReady();
    const [blends, bitUrls] = await Promise.all([
      Promise.all(blendsInput.map((b) => processSinglePouch(b))),
      processIngredientBits(ingredientsSheetUrl),
    ]);
    return { blends, bitUrls };
  })();

  assetCacheBySignature.set(signature, promise);
  return promise;
}
