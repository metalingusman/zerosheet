import type { TargetCell } from './targetLayout';

/**
 * Shared physical POA diamond geometry (inches) consumed by both the
 * draw-op emitter (`drawOps.ts`) and optical occlusion check (`reticleFitCheck.ts`).
 */

export const DIRECT_POA_OUTER_RADIUS_IN = 0.38;
export const DIRECT_POA_HOLLOW_RADIUS_IN = 0.16;
export const OFFSET_POA_OUTER_RADIUS_IN = 0.3;
export const OFFSET_POA_HOLLOW_RADIUS_IN = 0.13;
export const COMPACT_OFFSET_SEPARATION_IN = 0.65;
export const COMPACT_OFFSET_SCALE_FACTOR = 0.78;

export interface PoaDiamondGeometry {
  readonly outerRadiusIn: number;
  readonly hollowRadiusIn: number;
  readonly offsetScale: number;
  readonly compactOffset: boolean;
  readonly poaOuterTipIn: number;
  readonly poaHollowTipIn: number;
  readonly poaInscribedOuterIn: number;
  readonly poaInscribedHollowIn: number;
}

/** Diamond vertices relative to the op origin: top, right, bottom, left. */
export function diamondPoints(radiusIn: number): Array<[number, number]> {
  return [
    [0, -radiusIn],
    [radiusIn, 0],
    [0, radiusIn],
    [-radiusIn, 0],
  ];
}

/**
 * Compute POA diamond radii, tip-to-tip widths, and inscribed flat-to-flat widths
 * (`tipWidth / sqrt(2)`) for Direct Zero and Offset Zero target cells.
 */
export function computePoaDiamondGeometry(
  cell: Pick<TargetCell, 'symbolScale' | 'poaY' | 'poiY'>,
  isOffsetZero: boolean,
): PoaDiamondGeometry {
  const s = cell.symbolScale;
  const compactOffset = isOffsetZero && Math.abs(cell.poiY - cell.poaY) < COMPACT_OFFSET_SEPARATION_IN;
  const offsetScale = compactOffset ? s * COMPACT_OFFSET_SCALE_FACTOR : s;

  const outerRadiusIn = isOffsetZero
    ? OFFSET_POA_OUTER_RADIUS_IN * offsetScale
    : DIRECT_POA_OUTER_RADIUS_IN * s;
  const hollowRadiusIn = isOffsetZero
    ? OFFSET_POA_HOLLOW_RADIUS_IN * offsetScale
    : DIRECT_POA_HOLLOW_RADIUS_IN * s;

  const poaOuterTipIn = 2 * outerRadiusIn;
  const poaHollowTipIn = 2 * hollowRadiusIn;

  return {
    outerRadiusIn,
    hollowRadiusIn,
    offsetScale,
    compactOffset,
    poaOuterTipIn,
    poaHollowTipIn,
    poaInscribedOuterIn: poaOuterTipIn / Math.SQRT2,
    poaInscribedHollowIn: poaHollowTipIn / Math.SQRT2,
  };
}
