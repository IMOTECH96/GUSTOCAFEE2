import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeMobileHeroTitleLayout,
  computePouchZ,
  computeTitleFontSize,
} from './packGeometry';

// Realistic Archivo Black 100px width approximation matching heavy uppercase glyph metrics
function approxArchivoWidthAt100(text: string): number {
  let width = 0;
  for (const ch of text) {
    if (ch === ' ') width += 30;
    else if (ch === 'I' || ch === '1') width += 42;
    else if (ch === '–' || ch === '-') width += 52;
    else if (ch === 'W' || ch === 'M') width += 92;
    else width += 72;
  }
  return width;
}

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

test('computeMobileHeroTitleLayout prevents overlap across 320/375/390px and varied heights for multi-line blends', () => {
  const names = [
    'TEST – CREMA SUPERIORE 1 KG',
    'TEST – BORBONE BLU 1 KG',
    'TEST – KAFFEEMASCHINE FARBAUSWAHL',
    'ROSSA FORTE',
  ];

  const viewports: Array<[number, number]> = [
    [320, 568],
    [320, 667],
    [375, 667],
    [375, 812],
    [390, 640],
    [390, 844],
    [375, 480],
  ];

  for (const [vw, vh] of viewports) {
    for (const name of names) {
      const res = computeMobileHeroTitleLayout({
        name,
        viewportWidth: vw,
        viewportHeight: vh,
        hasNextButton: true,
        measureWidthAt100Px: approxArchivoWidthAt100,
      });

      assert.equal(
        res.fitsWithoutOverlap,
        true,
        `Expected ${name} at ${vw}x${vh} to fit cleanly (est=${res.estimatedTitleHeightPx.toFixed(1)}, avail=${res.availableTitleHeightPx.toFixed(1)})`
      );

      // Total bottom-up stack top edge stays strictly below the coffee pouch bottom edge
      const stackTopY =
        vh - res.bottomReservePx - res.estimatedTitleHeightPx - res.stackGapPx - res.playSizePx;
      assert.ok(
        stackTopY >= res.packBottomPx + 6,
        `Stack top (${stackTopY.toFixed(1)}) overlaps pouch bottom (${res.packBottomPx.toFixed(1)}) for ${name} at ${vw}x${vh}`
      );

      // No word clipped/overflowed horizontally
      const maxWidthPx = vw - (vw < 360 ? 24 : 32);
      for (const word of name.split(' ')) {
        const w = approxArchivoWidthAt100(word) * (res.fontSizePx / 100);
        assert.ok(
          w <= maxWidthPx + 0.5,
          `Word "${word}" (${w.toFixed(1)}px) exceeds width ${maxWidthPx}px at ${vw}x${vh}`
        );
      }

      // All words preserved without truncation
      assert.equal(res.lines.join(' '), name);
    }
  }

  // Short title must stay large & prominent rather than shrinking unnecessarily
  const shortRes = computeMobileHeroTitleLayout({
    name: 'ROSSA FORTE',
    viewportWidth: 390,
    viewportHeight: 844,
    hasNextButton: true,
    measureWidthAt100Px: approxArchivoWidthAt100,
  });
  assert.ok(shortRes.fontSizePx >= 44, `Expected short title >= 44px, got ${shortRes.fontSizePx}`);

  // Single-product mode (no next button) still reserves clean band without overlap
  const singleRes = computeMobileHeroTitleLayout({
    name: 'TEST – CREMA SUPERIORE 1 KG',
    viewportWidth: 375,
    viewportHeight: 667,
    hasNextButton: false,
    measureWidthAt100Px: approxArchivoWidthAt100,
  });
  assert.equal(singleRes.playSizePx, 0);
  assert.equal(singleRes.fitsWithoutOverlap, true);
});
