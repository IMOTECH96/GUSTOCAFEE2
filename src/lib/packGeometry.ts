import { clamp } from './math';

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
