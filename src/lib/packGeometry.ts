import { PACK_HS, clamp } from './math';

export interface PouchProfileShape {
  prof: 'bag';
  crTop: number;
  crBot: number;
  puff: number;
}

export const DEFAULT_POUCH_SHAPE: PouchProfileShape = {
  prof: 'bag',
  crTop: 0.07,
  crBot: 0,
  puff: 0.1,
};

/**
 * Computes front surface +z displacement for a stand-up doypack pouch
 * at normalized plane UV (u, v) in [0, 1].
 */
export function computePouchZ(
  u: number,
  v: number,
  shape: PouchProfileShape = DEFAULT_POUCH_SHAPE
): number {
  const top = 1 - v;
  const bottom = v;
  const ex = Math.abs(2 * u - 1);

  if (top < shape.crTop || bottom < shape.crBot) {
    return 0.006 + 0.006 * Math.abs(Math.sin(u * Math.PI * 34));
  }

  const ev = Math.min(top - shape.crTop, bottom - shape.crBot);
  const across = Math.pow(Math.max(0, 1 - Math.pow(ex, 2.6)), 0.62);
  const along = Math.pow(clamp(ev / 0.11, 0, 1), 0.7);
  return 0.012 + shape.puff * across * along + 0.004 * Math.sin(23 * u + 31 * v) * across;
}

export function computeTitleFontSize(
  baseSizePx: number,
  maxWidthPx: number,
  measuredWidthAt100Px: number
): number {
  if (measuredWidthAt100Px <= 0) return baseSizePx;
  return Math.min(baseSizePx, (maxWidthPx * 100) / measuredWidthAt100Px);
}

export interface MobileHeroTitleLayoutInput {
  name: string;
  viewportWidth: number;
  viewportHeight: number;
  hasNextButton: boolean;
  navBottomReservePx?: number;
  measureWidthAt100Px: (text: string) => number;
}

export interface MobileHeroTitleLayoutResult {
  fontSizePx: number;
  lineHeight: number;
  lineCount: number;
  lines: string[];
  playSizePx: number;
  stackGapPx: number;
  bottomReservePx: number;
  packBottomPx: number;
  availableTitleHeightPx: number;
  estimatedTitleHeightPx: number;
  fitsWithoutOverlap: boolean;
}

export function wrapTitleWords(
  words: string[],
  fontSizePx: number,
  maxWidthPx: number,
  measureWidthAt100Px: (text: string) => number
): string[] {
  if (words.length === 0) return [];
  const scale = fontSizePx / 100;
  const rawSpace = measureWidthAt100Px(' ');
  const spaceW = (rawSpace > 0 ? rawSpace : 28) * scale;
  const safeMaxW = maxWidthPx * 0.99;

  const lines: string[] = [];
  let currentLine = words[0];
  let currentWidth = measureWidthAt100Px(words[0]) * scale;

  for (let i = 1; i < words.length; i++) {
    const word = words[i];
    const wordW = measureWidthAt100Px(word) * scale;
    if (currentWidth + spaceW + wordW <= safeMaxW) {
      currentLine += ` ${word}`;
      currentWidth += spaceW + wordW;
    } else {
      lines.push(currentLine);
      currentLine = word;
      currentWidth = wordW;
    }
  }
  lines.push(currentLine);
  return lines;
}

/**
 * Computes mobile hero title font-size & line-height considering both:
 * 1) Available horizontal width (preventing single-word clipping)
 * 2) Available vertical band between the hero pouch bottom and the linked #play button + bottom nav pill
 */
export function computeMobileHeroTitleLayout(
  input: MobileHeroTitleLayoutInput
): MobileHeroTitleLayoutResult {
  const vw = Math.max(240, input.viewportWidth);
  const vh = Math.max(320, input.viewportHeight);
  const uHero = Math.min(vw / 560, vh / 980);

  // Active center pack bottom edge in mobile hero (cy = 40% of heroHeight, slot 0 height = 430 * PACK_HS * uHero)
  const packCenterY = vh * 0.4;
  const packHeight = 430 * PACK_HS * uHero;
  const packBottomPx = packCenterY + packHeight / 2;

  const playSizePx = !input.hasNextButton
    ? 0
    : vh <= 480
      ? 40
      : vw <= 360 || vh < 680
        ? 44
        : 48;
  const stackGapPx = !input.hasNextButton ? 0 : vh <= 480 ? 6 : vh < 680 ? 8 : 10;
  const packClearancePx = vh <= 480 ? 8 : vh < 680 ? 10 : 14;
  const bottomReservePx = input.navBottomReservePx ?? (vh <= 480 ? 68 : 76);

  const stackTopMin = packBottomPx + packClearancePx;
  const stackBottom = vh - bottomReservePx;
  const availableStackHeight = Math.max(56, stackBottom - stackTopMin);
  const availableTitleHeightPx = Math.max(
    36,
    availableStackHeight - playSizePx - (input.hasNextButton ? stackGapPx : 0)
  );

  const horizontalMargin = vw < 360 ? 24 : 32;
  const maxWidthPx = Math.max(180, vw - horizontalMargin);

  const words = input.name.trim().split(/\s+/).filter(Boolean);
  const preferredBasePx = clamp(vw * 0.125, 38, 54);

  if (words.length === 0) {
    return {
      fontSizePx: preferredBasePx,
      lineHeight: 0.95,
      lineCount: 0,
      lines: [],
      playSizePx,
      stackGapPx,
      bottomReservePx,
      packBottomPx,
      availableTitleHeightPx,
      estimatedTitleHeightPx: 0,
      fitsWithoutOverlap: true,
    };
  }

  const longestWord100 = words.reduce(
    (maxW, word) => Math.max(maxW, input.measureWidthAt100Px(word)),
    0
  );
  const maxByWidth = computeTitleFontSize(preferredBasePx, maxWidthPx * 0.98, longestWord100);
  const startPx = Math.max(16, Math.floor(maxByWidth * 2) / 2);
  const minFloorPx = 15;

  let chosenPx = minFloorPx;
  let chosenLineHeight = 0.96;
  let chosenLines = wrapTitleWords(words, minFloorPx, maxWidthPx, input.measureWidthAt100Px);

  for (let px = startPx; px >= minFloorPx; px -= 0.5) {
    const lines = wrapTitleWords(words, px, maxWidthPx, input.measureWidthAt100Px);
    const lineCount = Math.max(1, lines.length);
    const lineHeight = lineCount === 1 ? 0.94 : lineCount === 2 ? 0.95 : 0.96;
    const estHeight = lineCount * px * lineHeight;

    chosenPx = px;
    chosenLineHeight = lineHeight;
    chosenLines = lines;

    if (estHeight + 2 <= availableTitleHeightPx) {
      break;
    }
  }

  const lineCount = Math.max(1, chosenLines.length);
  const estimatedTitleHeightPx = lineCount * chosenPx * chosenLineHeight;

  return {
    fontSizePx: chosenPx,
    lineHeight: chosenLineHeight,
    lineCount,
    lines: chosenLines,
    playSizePx,
    stackGapPx,
    bottomReservePx,
    packBottomPx,
    availableTitleHeightPx,
    estimatedTitleHeightPx,
    fitsWithoutOverlap: estimatedTitleHeightPx <= availableTitleHeightPx + 0.5,
  };
}
