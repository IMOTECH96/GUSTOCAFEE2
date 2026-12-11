import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clamp,
  cubicBezier,
  glideEase,
  sineEaseInOut,
  mixHex,
  computeArcPackState,
  computeSection2Progress,
  computePinY,
  computeTravellerState,
  createStormSeeds,
  computeStormPiece,
  getHeroArcPoolSlots,
  formatEuro,
  PACK_HS,
} from './math';

test('clamp and easing boundaries hold', () => {
  assert.equal(clamp(-2, 0, 1), 0);
  assert.equal(clamp(3, 0, 1), 1);
  assert.equal(clamp(0.4, 0, 1), 0.4);

  assert.equal(sineEaseInOut(0), 0);
  assert.ok(Math.abs(sineEaseInOut(0.5) - 0.5) < 1e-6);
  assert.ok(Math.abs(sineEaseInOut(1) - 1) < 1e-6);

  assert.equal(cubicBezier(0.25, 0.75, 0.2, 1, 0), 0);
  assert.equal(cubicBezier(0.25, 0.75, 0.2, 1, 1), 1);
  // Fast start: at x = 0.2 (approx 130ms/650ms), glideEase should already pass ~0.5
  assert.ok(glideEase(0.2) > 0.48);
});

test('mixHex interpolates toward target ink color', () => {
  assert.equal(mixHex('#ffffff', '#000000', 0), '#ffffff');
  assert.equal(mixHex('#ffffff', '#000000', 1), '#000000');
  const mixed = mixHex('#9fb0e3', '#1d1a22', 0.78);
  assert.ok(mixed.startsWith('#') && mixed.length === 7);
});

test('computeArcPackState produces symmetric slots and proper fade bounds', () => {
  const center = computeArcPackState(0, 720, 372, 1, 1, 0, 1, true);
  assert.equal(center.x, 720);
  assert.equal(center.y, 372);
  assert.ok(Math.abs(center.h - 430 * PACK_HS) < 1e-4);
  assert.equal(center.op, 1);

  const left1 = computeArcPackState(-1, 720, 372, 1, 1, 0, 0, true);
  const right1 = computeArcPackState(1, 720, 372, 1, 1, 0, 2, true);
  assert.equal(left1.x, 720 - 245);
  assert.equal(right1.x, 720 + 245);
  assert.equal(left1.ry, -16);
  assert.equal(right1.ry, 16);

  const hiddenFar = computeArcPackState(4, 720, 372, 1, 1, 0, 5, true);
  assert.equal(hiddenFar.op, 0);
});

test('computeSection2Progress maps scroll p to 4 steps and storm q', () => {
  const s0 = computeSection2Progress(0, 4500, 900);
  assert.equal(s0.p, 0);
  assert.equal(s0.step, 0);
  assert.equal(s0.q, 0);

  const s1 = computeSection2Progress(-720, 4500, 900); // p = 0.20
  assert.equal(s1.step, 1);
  assert.equal(s1.q, 0);

  const s3 = computeSection2Progress(-2520, 4500, 900); // p = 0.70
  assert.equal(s3.step, 3);
  assert.equal(s3.q, 0);

  const stormMid = computeSection2Progress(-3168, 4500, 900); // p = 0.88 -> q = 0.5
  assert.ok(Math.abs(stormMid.q - 0.5) < 1e-4);
});

test('computePinY simulates sticky behavior accurately', () => {
  assert.equal(computePinY(120, 4620, 900), 120);
  assert.equal(computePinY(-500, 4000, 900), 0);
  assert.equal(computePinY(-3800, 700, 900), -200);
});

test('computeTravellerState smoothly transitions A -> B -> C', () => {
  const A = { x: 720, y: 372, h: 361, rz: 0, ry: 0, rx: 0, z: 0, op: 1, sx: 1, sy: 1, shadow: 1 };
  const B = { x: 830, y: 457, h: 490, rz: 14, ry: 180, rx: 0, z: 0, op: 1, sx: 1, sy: 1, shadow: 1 };
  const C = { x: 400, y: 500, h: 180, rz: 0, ry: 360, rx: 4, z: 30, op: 1, sx: 1, sy: 1, shadow: 0.7 };

  const atHero = computeTravellerState(A, B, C, 900, 5400, 900);
  assert.equal(atHero.p1, 0);
  assert.equal(atHero.state.x, 720);

  const atInside = computeTravellerState(A, B, C, -500, 4000, 900);
  assert.equal(atInside.p1, 1);
  assert.equal(atInside.p3, 0);
  assert.equal(atInside.state.x, 830);
  assert.equal(atInside.state.rz, 14);

  const atShop = computeTravellerState(A, B, C, -4500, 0, 900);
  assert.equal(atShop.p3, 1);
  assert.equal(atShop.state.x, 400);
  assert.equal(atShop.state.z, 30);
});

test('storm seeds and piece transforms emit single outward wave', () => {
  const seeds = createStormSeeds(1, 20);
  assert.equal(seeds.length, 20);
  const active70 = seeds.filter((s) => s.bitIndex === 1).length;
  assert.ok(active70 >= 10); // ~70% active ingredient

  const before = computeStormPiece(seeds[0], 0, 1440, 900);
  assert.equal(before.visible, false);

  const mid = computeStormPiece(seeds[0], 0.5, 1440, 900);
  assert.equal(mid.visible, true);
  assert.ok(mid.opacity > 0);
  assert.ok(mid.scale > 0.2);

  const after = computeStormPiece(seeds[19], 1, 1440, 900);
  assert.equal(after.visible, false);
});

test('getHeroArcPoolSlots handles 0, 1, 2, 3, 5, and 10 products without duplication', () => {
  assert.deepEqual(getHeroArcPoolSlots(0, 0, 0), []);
  assert.deepEqual(getHeroArcPoolSlots(0, 0, 1), []);
  assert.deepEqual(getHeroArcPoolSlots(-2.6, 0, 1, { isEntrance: true }), []);

  const two = getHeroArcPoolSlots(0, 0, 2);
  assert.equal(two.length, 1);
  assert.equal(two[0].recipeIndex, 1);

  const three = getHeroArcPoolSlots(0, 0, 3);
  assert.equal(three.length, 2);
  const threeIds = new Set(three.map((s) => s.recipeIndex));
  assert.equal(threeIds.size, 2);
  assert.equal(threeIds.has(0), false);

  const five = getHeroArcPoolSlots(1, 1, 5);
  assert.equal(five.length, 4);
  const fiveIds = new Set(five.map((s) => s.recipeIndex));
  assert.equal(fiveIds.size, 4);
  assert.equal(fiveIds.has(1), false);

  const ten = getHeroArcPoolSlots(0, 0, 10);
  const tenIds = new Set(ten.map((s) => s.recipeIndex));
  assert.equal(tenIds.size, ten.length);
  assert.equal(tenIds.has(0), false);
  assert.ok(ten.length >= 7 && ten.length <= 9);

  // Entrance keeps distinct slots even with negative initial offset
  const threeEntrance = getHeroArcPoolSlots(-2.6, 0, 3, { isEntrance: true });
  assert.equal(threeEntrance.length, 2);
  assert.equal(new Set(threeEntrance.map((s) => s.recipeIndex)).size, 2);
});

test('createStormSeeds respects arbitrary bitCount', () => {
  const seeds = createStormSeeds(4, 20, 3);
  assert.equal(seeds.length, 20);
  assert.ok(seeds.every((s) => s.bitIndex >= 0 && s.bitIndex < 3));
});

test('formatEuro formats German Euro prices', () => {
  assert.equal(formatEuro(18.9), '€18,90');
  assert.equal(formatEuro(54.9), '€54,90');
});
