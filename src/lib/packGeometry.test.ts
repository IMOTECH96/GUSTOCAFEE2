import test from 'node:test';
import assert from 'node:assert/strict';
import { computePouchZ, computeTitleFontSize } from './packGeometry';

test('computePouchZ produces flat crimped top seal and puffed center pillow', () => {
  const sealPeak = computePouchZ(0.5 / 34, 0.96); // inside top seal band (v > 0.93)
  const sealTrough = computePouchZ(0, 0.96);
  assert.ok(sealPeak >= sealTrough);
  assert.ok(sealPeak <= 0.013);

  const centerPuff = computePouchZ(0.5, 0.5);
  const sideEdge = computePouchZ(0, 0.5);
  assert.ok(centerPuff > 0.1);
  assert.ok(sideEdge < 0.02);
});

test('computeTitleFontSize caps long names within max width', () => {
  assert.equal(computeTitleFontSize(96, 760, 500), 96);
  const shrunk = computeTitleFontSize(96, 760, 1000);
  assert.equal(shrunk, 76);
});
