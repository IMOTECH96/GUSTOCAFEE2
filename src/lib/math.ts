export function clamp(v: number, min = 0, max = 1): number {
  return v < min ? min : v > max ? max : v;
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function sineEaseInOut(t: number): number {
  const c = clamp(t, 0, 1);
  return -(Math.cos(Math.PI * c) - 1) / 2 || 0;
}

export function easeInOutQuad(t: number): number {
  const c = clamp(t, 0, 1);
  return c < 0.5 ? 2 * c * c : 1 - Math.pow(-2 * c + 2, 2) / 2;
}

/**
 * Solve cubic-bezier(x1, y1, x2, y2) at parameter x in [0, 1].
 * Matches CSS cubic-bezier evaluation frame-by-frame.
 */
export function cubicBezier(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  x: number
): number {
  if (x <= 0) return 0;
  if (x >= 1) return 1;

  const sampleCurveX = (t: number) =>
    ((1 - 3 * x2 + 3 * x1) * t + (3 * x2 - 6 * x1)) * t * t + 3 * x1 * t;
  const sampleCurveY = (t: number) =>
    ((1 - 3 * y2 + 3 * y1) * t + (3 * y2 - 6 * y1)) * t * t + 3 * y1 * t;
  const sampleDerivX = (t: number) =>
    (3 * (1 - 3 * x2 + 3 * x1) * t + 2 * (3 * x2 - 6 * x1)) * t + 3 * x1;

  let t = x;
  for (let i = 0; i < 6; i++) {
    const err = sampleCurveX(t) - x;
    if (Math.abs(err) < 1e-6) break;
    const dx = sampleDerivX(t);
    if (Math.abs(dx) < 1e-6) break;
    t -= err / dx;
  }

  // Fallback bisection if needed
  let lo = 0;
  let hi = 1;
  t = clamp(t, 0, 1);
  for (let i = 0; i < 10; i++) {
    const err = sampleCurveX(t) - x;
    if (Math.abs(err) < 1e-5) break;
    if (err < 0) lo = t;
    else hi = t;
    t = 0.5 * (lo + hi);
  }
  return sampleCurveY(t);
}

export function glideEase(t: number): number {
  return cubicBezier(0.25, 0.75, 0.2, 1, t);
}

export function entranceEase(t: number): number {
  return cubicBezier(0.16, 1, 0.3, 1, t);
}

export function mixHex(hexA: string, hexB: string, weightB: number): string {
  const parse = (hex: string) => {
    const clean = hex.replace('#', '');
    return [
      parseInt(clean.slice(0, 2), 16),
      parseInt(clean.slice(2, 4), 16),
      parseInt(clean.slice(4, 6), 16),
    ];
  };
  const [r1, g1, b1] = parse(hexA);
  const [r2, g2, b2] = parse(hexB);
  const w = clamp(weightB, 0, 1);
  const r = Math.round(lerp(r1, r2, w));
  const g = Math.round(lerp(g1, g2, w));
  const b = Math.round(lerp(b1, b2, w));
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b
    .toString(16)
    .padStart(2, '0')}`;
}

export const PACK_HS = 0.84;

export interface ArcSlotAnchor {
  dx: number;
  dy: number;
  h: number;
  rz: number;
  ry: number;
}

export const ARC_SLOTS: ArcSlotAnchor[] = [
  { dx: 0, dy: 0, h: 430, rz: 0, ry: 0 },
  { dx: 245, dy: 24, h: 330, rz: 4, ry: 16 },
  { dx: 452, dy: 44, h: 312, rz: 8, ry: 26 },
  { dx: 660, dy: 80, h: 296, rz: 12, ry: 34 },
  { dx: 860, dy: 118, h: 280, rz: 15, ry: 40 },
];

export interface PackState {
  x: number;
  y: number;
  h: number;
  rz: number;
  ry: number;
  rx: number;
  z: number;
  op: number;
  sx: number;
  sy: number;
  shadow: number;
}

export function computeArcPackState(
  k: number,
  cx: number,
  cy: number,
  u: number,
  spreadX = 1,
  idlePhaseTimeMs = 0,
  packIndex = 0,
  reducedMotion = false
): PackState {
  const absK = Math.min(Math.abs(k), 4);
  const sign = k < 0 ? -1 : 1;
  const idx = Math.min(Math.floor(absK), 3);
  const frac = absK - idx;
  const a = ARC_SLOTS[idx];
  const b = ARC_SLOTS[idx + 1];

  const dx = lerp(a.dx, b.dx, frac) * sign * u * spreadX;
  const dy = lerp(a.dy, b.dy, frac) * u;
  const slotH = lerp(a.h, b.h, frac);
  let rz = lerp(a.rz, b.rz, frac) * sign;
  const ry = lerp(a.ry, b.ry, frac) * sign;

  let y = cy + dy;
  if (!reducedMotion) {
    const bob = Math.sin((idlePhaseTimeMs / 4600) * Math.PI * 2 + 1.37 * packIndex);
    y -= (0.5 * bob + 0.5) * 9 * u;
    rz += 0.4 * bob;
  }

  let op = 1;
  if (absK > 3.3) {
    op = 1 - clamp((absK - 3.3) / 0.6, 0, 1);
  }

  return {
    x: cx + dx,
    y,
    h: slotH * u * PACK_HS,
    rz,
    ry,
    rx: 0,
    z: -absK * 34 * u,
    op,
    sx: 1,
    sy: 1,
    shadow: 1,
  };
}

export function lerpPackState(a: PackState, b: PackState, t: number): PackState {
  return {
    x: lerp(a.x, b.x, t),
    y: lerp(a.y, b.y, t),
    h: lerp(a.h, b.h, t),
    rz: lerp(a.rz, b.rz, t),
    ry: lerp(a.ry, b.ry, t),
    rx: lerp(a.rx, b.rx, t),
    z: lerp(a.z, b.z, t),
    op: lerp(a.op, b.op, t),
    sx: lerp(a.sx, b.sx, t),
    sy: lerp(a.sy, b.sy, t),
    shadow: lerp(a.shadow, b.shadow, t),
  };
}

export function computeSection2Progress(
  sectionTop: number,
  sectionHeight: number,
  vh: number
): { p: number; step: number; q: number } {
  const denom = Math.max(1, sectionHeight - vh);
  const p = clamp(-sectionTop / denom, 0, 1) || 0;
  const step = Math.floor(Math.min(p, 0.759) / 0.19);
  const q = clamp((p - 0.76) / 0.24, 0, 1) || 0;
  return { p, step, q };
}

export function computePinY(sectionTop: number, sectionBottom: number, vh: number): number {
  if (sectionTop > 0) return sectionTop;
  if (sectionBottom < vh) return sectionBottom - vh;
  return 0;
}

export function computeTravellerState(
  stateA: PackState,
  stateB: PackState,
  stateC: PackState,
  insideTop: number,
  shopTop: number,
  vh: number
): { state: PackState; p1: number; p3: number } {
  const p1 = clamp(1 - insideTop / Math.max(1, vh), 0, 1);
  const p3 = clamp((vh - shopTop) / Math.max(1, 0.7 * vh), 0, 1);

  let state = stateA;
  if (p1 > 0) {
    state = lerpPackState(state, stateB, easeInOutQuad(p1));
  }
  if (p3 > 0) {
    state = lerpPackState(state, stateC, easeInOutQuad(p3));
  }
  return { state, p1, p3 };
}

export interface HeroArcSlotSpec {
  j: number;
  recipeIndex: number;
  deltaK: number;
  edgeOpacity: number;
}

/**
 * Computes hero carousel arc pool slots around `pos` / `target` without duplicating
 * products when `blendCount` is small (e.g. 0, 1, 2, 3, 5) and capping visible slots to the arc window when `blendCount` is large (e.g. 10+).
 */
export function getHeroArcPoolSlots(
  pos: number,
  target: number,
  blendCount: number,
  options: { isEntrance?: boolean } = {}
): HeroArcSlotSpec[] {
  if (blendCount <= 1) return [];

  const n = blendCount;
  const jT = Math.round(target);
  const activeRecipe = ((jT % n) + n) % n;
  const slots: HeroArcSlotSpec[] = [];

  if (options.isEntrance) {
    const used = new Set<number>([activeRecipe]);
    const halfSpan = Math.min(4, Math.floor(n / 2));
    const candidates: number[] = [];
    for (let offset = 1; offset <= halfSpan; offset++) {
      candidates.push(jT - offset, jT + offset);
    }
    for (const j of candidates) {
      const recipeIndex = ((j % n) + n) % n;
      if (used.has(recipeIndex)) continue;
      used.add(recipeIndex);
      slots.push({
        j,
        recipeIndex,
        deltaK: j - jT,
        edgeOpacity: 1,
      });
    }
    return slots;
  }

  for (let r = 0; r < n; r++) {
    if (r === activeRecipe) continue;
    // Shortest signed angular distance from current `pos` on the circular track
    let k = (((r - pos) % n) + n) % n;
    if (k > n / 2) {
      k -= n;
    }
    if (Math.abs(k) > 4.2) continue;

    // Fade gently near wrap seam for compact carousels (n >= 3) so packs don't pop across sides
    let edgeOpacity = 1;
    if (n >= 3 && n < 9) {
      const seam = n / 2;
      const fadeBand = 0.35;
      if (Math.abs(k) > seam - fadeBand) {
        edgeOpacity = clamp((seam - Math.abs(k)) / fadeBand, 0, 1);
      }
    }

    const j = Math.round(pos + k);
    slots.push({
      j,
      recipeIndex: r,
      deltaK: j - jT,
      edgeOpacity,
    });
  }

  slots.sort((a, b) => Math.abs(a.j - pos) - Math.abs(b.j - pos));
  return slots;
}

export interface StormPieceTransform {
  visible: boolean;
  x: number;
  y: number;
  sizePx: number;
  scale: number;
  rotDeg: number;
  opacity: number;
}

export interface StormSeed {
  angle: number;
  phase: number;
  spinDeg: number;
  sizeFactor: number;
  bitIndex: number;
}

export function createStormSeeds(
  activeBitIndex: number,
  count = 20,
  bitCount = 5
): StormSeed[] {
  const safeBitCount = Math.max(1, bitCount);
  const safeActive = ((activeBitIndex % safeBitCount) + safeBitCount) % safeBitCount;
  // Deterministic PRNG for stable, reproducible storm wave
  let s = 1337 + safeActive * 97;
  const rand = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
  const seeds: StormSeed[] = [];
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2 + (rand() - 0.5) * 0.45;
    const phase = i / count + rand() * 0.03;
    const spinDeg = (rand() > 0.5 ? 1 : -1) * (240 + rand() * 120);
    const sizeFactor = 0.7 + rand() * 0.7;
    const useActive = rand() < 0.7;
    const bitIndex = useActive ? safeActive : Math.floor(rand() * safeBitCount);
    seeds.push({ angle, phase, spinDeg, sizeFactor, bitIndex });
  }
  return seeds;
}

export function computeStormPiece(
  seed: StormSeed,
  q: number,
  vw: number,
  vh: number,
  centerX = vw / 2,
  centerY = vh / 2
): StormPieceTransform {
  if (q <= 0 || q >= 1) {
    return {
      visible: false,
      x: centerX,
      y: centerY,
      sizePx: 0,
      scale: 0,
      rotDeg: 0,
      opacity: 0,
    };
  }
  const s = clamp((q - 0.45 * seed.phase) / 0.55, 0, 1);
  if (s <= 0 || s >= 1) {
    return {
      visible: false,
      x: centerX,
      y: centerY,
      sizePx: 0,
      scale: 0,
      rotDeg: 0,
      opacity: 0,
    };
  }

  const R = 0.55 * Math.hypot(vw, vh);
  const baseSize = 0.085 * Math.min(vw, vh);
  const radius = (0.06 + Math.pow(s, 1.5) * 0.95) * R;
  const x = centerX + Math.cos(seed.angle) * radius;
  const y = centerY + Math.sin(seed.angle) * radius * 0.8;
  const scale = (0.2 + 1.7 * s) * seed.sizeFactor;
  const rotDeg = seed.spinDeg * s;
  const opacity = Math.sin(Math.PI * s) * clamp(5 * q, 0, 1) * clamp(6 * (1 - q), 0, 1);

  return {
    visible: opacity > 0.01,
    x,
    y,
    sizePx: baseSize,
    scale,
    rotDeg,
    opacity,
  };
}

export function formatEuro(amount: number): string {
  return `€${amount.toFixed(2).replace('.', ',')}`;
}
