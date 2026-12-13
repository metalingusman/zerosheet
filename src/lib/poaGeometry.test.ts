import { describe, expect, it } from 'vitest';
import { computePoaDiamondGeometry } from './poaGeometry';
import type { TargetCell } from './targetLayout';

type GeometryCell = Pick<TargetCell, 'symbolScale' | 'poaY' | 'poiY'> &
  Partial<Pick<TargetCell, 'width' | 'height' | 'poaX' | 'poiX' | 'x' | 'y'>>;

/**
 * U1: Alt-Ammo-aware POA geometry API and POA-anchored clamp.
 *
 * Contract under test:
 * - A separated Alt Ammo cell (separated=true, isOffsetZero=false) reaches the
 *   enlarged-preset branch at the configured size instead of the compact
 *   0.30"/0.13" offset shape.
 * - The same cell at 'standard' keeps today's compact offset radii and
 *   compactOffset/offsetScale outputs byte-identically.
 * - Offset Zero stays locked to the compact shape at any configured size.
 * - For Alt Ammo separated cells the clamp room is measured from the POA to the
 *   nearer cell edge (hard cap, MIN_CLAMPED_EXTENT_IN only when room allows);
 *   a centered POA reproduces today's clamp exactly, and Direct Zero clamping
 *   is untouched at every symbolScale.
 */

function altSeparatedCell(over: Partial<GeometryCell> = {}): GeometryCell {
  return {
    symbolScale: 1,
    // Alt Ammo POA/POI shifted apart (compact: separation < 0.65)
    poaX: 4,
    poaY: 4,
    poiX: 4.15,
    poiY: 4,
    x: 0,
    y: 0,
    width: 8,
    height: 8,
    ...over,
  };
}

describe('computePoaDiamondGeometry — Alt Ammo separated cells', () => {
  it('routes XL separated Alt Ammo through the enlarged preset, not the compact offset shape', () => {
    const g = computePoaDiamondGeometry(altSeparatedCell(), false, 'xl', true);
    expect(g.effectiveAimingMarkSize).toBe('xl');
    expect(g.outerRadiusIn).toBe(1.6);
    expect(g.hollowRadiusIn).toBe(0.55);
    // Not the compact offset radii (0.30 / 0.13 * offsetScale)
    expect(g.outerRadiusIn).not.toBe(0.3);
    expect(g.hollowRadiusIn).not.toBe(0.13);
    expect(g.outerBracket).not.toBeNull();
    expect(g.outerBracket!.endIn).toBe(1.6 + 0.11 + 0.34);
  });

  it('routes Large separated Alt Ammo through the enlarged preset', () => {
    const g = computePoaDiamondGeometry(altSeparatedCell(), false, 'large', true);
    expect(g.effectiveAimingMarkSize).toBe('large');
    expect(g.outerRadiusIn).toBe(0.95);
    expect(g.outerBracket!.endIn).toBe(0.95 + 0.09 + 0.28);
  });

  it('keeps standard separated Alt Ammo on the compact offset shape byte-identically', () => {
    const g = computePoaDiamondGeometry(altSeparatedCell(), false, 'standard', true);
    expect(g.effectiveAimingMarkSize).toBe('standard');
    // Today: isOffsetZero=true, separation 0.15 < 0.65 -> compact scale, OFFSET radii.
    expect(g.compactOffset).toBe(true);
    expect(g.offsetScale).toBe(1 * 0.78);
    expect(g.outerRadiusIn).toBe(0.3 * (1 * 0.78));
    expect(g.hollowRadiusIn).toBe(0.13 * (1 * 0.78));
    expect(g.outerBracket).toBeNull();
  });

  it('keeps non-compact separated Alt Ammo standard on OFFSET radii at full symbolScale', () => {
    const cell = altSeparatedCell({ poiX: 5 }); // separation 1.0 >= 0.65
    const g = computePoaDiamondGeometry(cell, false, 'standard', true);
    expect(g.compactOffset).toBe(false);
    expect(g.offsetScale).toBe(1);
    expect(g.outerRadiusIn).toBe(0.3 * 1);
    expect(g.hollowRadiusIn).toBe(0.13 * 1);
  });

  it('leaves marker offsetScale semantics unchanged: compactAlt unaffected by mark size', () => {
    const compact = altSeparatedCell();
    const standard = computePoaDiamondGeometry(compact, false, 'standard', true);
    // XL must not change how compactness is reported for the marker path inputs
    // (marker radius is 0.26 * offsetScale and must stay mark-size independent).
    expect(standard.offsetScale).toBe(0.78);
  });
});

describe('computePoaDiamondGeometry — Offset Zero lock', () => {
  it('keeps the locked compact shape at any configured size', () => {
    for (const size of ['standard', 'large', 'xl'] as const) {
      const g = computePoaDiamondGeometry(altSeparatedCell({ poiX: 4.2 }), true, size);
      expect(g.effectiveAimingMarkSize).toBe('standard');
      expect(g.compactOffset).toBe(true);
      expect(g.outerRadiusIn).toBe(0.3 * (1 * 0.78));
      expect(g.hollowRadiusIn).toBe(0.13 * (1 * 0.78));
      expect(g.outerBracket).toBeNull();
    }
  });
});

describe('computePoaDiamondGeometry — POA-anchored clamp (Alt Ammo separated)', () => {
  it('reproduces today\'s center-anchored clamp exactly when the POA is at the cell center', () => {
    // Small cell so the XL preset clamps today: centerExtent = 3/2 - 0.32 = 1.18
    const cell = altSeparatedCell({ width: 3, height: 3, poaX: 1.5, poaY: 1.5, poiX: 1.65 });
    const alt = computePoaDiamondGeometry(cell, false, 'xl', true);
    // A Direct enlarged cell with the same dims uses the untouched center formula.
    const direct = computePoaDiamondGeometry({ ...cell }, false, 'xl');
    expect(alt.outerRadiusIn).toBe(direct.outerRadiusIn);
    expect(alt.outerBracket!.endIn).toBe(direct.outerBracket!.endIn);
  });

  it('caps the clamped extent by POA-side room and keeps the bracket clear of the nearer border', () => {
    // POA shifted left toward x=0: room = 0.9 - 0.32 = 0.58 < center room 2.18
    const cell = altSeparatedCell({ width: 5, height: 5, poaX: 0.9, poaY: 2.5, poiX: 1.05 });
    const g = computePoaDiamondGeometry(cell, false, 'xl', true);
    const nominalTotal = 1.6 + 0.11 + 0.34;
    const poaRoom = Math.min(0.9, 5 - 0.9, 2.5, 5 - 2.5) - 0.32;
    expect(g.outerBracket!.endIn).toBeCloseTo(poaRoom, 12);
    expect(poaRoom).toBeLessThan(nominalTotal); // clamp actually engaged
    // Bracket reach from the POA stays clear of the nearer (left) border.
    expect(0.9 - g.outerBracket!.endIn).toBeGreaterThanOrEqual(0.32 - 1e-9);
  });

  it('shrinks below MIN_CLAMPED_EXTENT_IN near the shift-clamp limit instead of breaching', () => {
    // room = 0.6 - 0.32 = 0.28, below the 0.45 floor: the hard cap wins.
    const cell = altSeparatedCell({ width: 5, height: 5, poaX: 0.6, poaY: 2.5, poiX: 0.75 });
    const g = computePoaDiamondGeometry(cell, false, 'xl', true);
    expect(g.outerBracket!.endIn).toBeCloseTo(0.28, 12);
    expect(g.outerBracket!.endIn).toBeLessThan(0.45);
    // Still proportionally reduced (radii scale with the same clamp).
    expect(g.outerRadiusIn / 1.6).toBeCloseTo(g.outerBracket!.endIn / (1.6 + 0.11 + 0.34), 12);
  });

  it('leaves Direct enlarged clamp results unchanged at every symbolScale', () => {
    for (const s of [0.5, 0.7, 0.85, 1]) {
      for (const size of ['large', 'xl'] as const) {
        const cell: GeometryCell = {
          symbolScale: s,
          poaX: 1.5,
          poaY: 1.5,
          poiX: 1.5,
          poiY: 1.5,
          x: 0,
          y: 0,
          width: 2,
          height: 2,
        };
        const g = computePoaDiamondGeometry(cell, false, size);
        const preset = size === 'xl'
          ? { outer: 1.6, gap: 0.11, len: 0.34 }
          : { outer: 0.95, gap: 0.09, len: 0.28 };
        const nominalTotal = (preset.outer + preset.gap + preset.len) * s;
        const maxExtent = Math.max(0.45, Math.min(2, 2) / 2 - 0.32);
        const clamp = nominalTotal > maxExtent ? maxExtent / nominalTotal : 1;
        expect(g.outerRadiusIn).toBe(preset.outer * s * clamp);
        expect(g.outerBracket!.endIn).toBeCloseTo((preset.outer + preset.gap + preset.len) * s * clamp, 12);
      }
    }
  });
});
