import type { AimingMarkSize } from '../types/target';
import type { TargetCell } from './targetLayout';

const DIRECT_POA_OUTER_RADIUS_IN = 0.38;
const DIRECT_POA_HOLLOW_RADIUS_IN = 0.16;
const OFFSET_POA_OUTER_RADIUS_IN = 0.3;
const OFFSET_POA_HOLLOW_RADIUS_IN = 0.13;
const COMPACT_OFFSET_SEPARATION_IN = 0.65;
const COMPACT_OFFSET_SCALE_FACTOR = 0.78;
const CELL_LABEL_CLEARANCE_IN = 0.32;
const MIN_CLAMPED_EXTENT_IN = 0.45;
const PT_TO_IN = 1 / 72;

interface EnlargedPresetSpec {
  readonly outerRadiusIn: number;
  readonly hollowRadiusIn: number;
  readonly bracketGapIn: number;
  readonly bracketLengthIn: number;
  readonly bracketStrokePt: number;
}

const ENLARGED_PRESETS: Record<Exclude<AimingMarkSize, 'standard'>, EnlargedPresetSpec> = {
  large: {
    outerRadiusIn: 0.95,
    hollowRadiusIn: 0.4,
    bracketGapIn: 0.09,
    bracketLengthIn: 0.28,
    bracketStrokePt: 2.4,
  },
  xl: {
    outerRadiusIn: 1.6,
    hollowRadiusIn: 0.55,
    bracketGapIn: 0.11,
    bracketLengthIn: 0.34,
    bracketStrokePt: 3.0,
  },
};

export interface PoaOuterBracketGeometry {
  readonly startIn: number;
  readonly endIn: number;
  readonly strokeWidthIn: number;
}

export interface PoaDiamondGeometry {
  readonly effectiveAimingMarkSize: AimingMarkSize;
  readonly outerRadiusIn: number;
  readonly hollowRadiusIn: number;
  readonly offsetScale: number;
  readonly compactOffset: boolean;
  readonly poaOuterTipIn: number;
  readonly poaHollowTipIn: number;
  readonly poaInscribedOuterIn: number;
  readonly poaInscribedHollowIn: number;
  readonly outerBracket: PoaOuterBracketGeometry | null;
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
 * Compute POA diamond radii, tip-to-tip widths, inscribed flat-to-flat widths
 * (`tipWidth / sqrt(2)`), and optional enlarged outer-bracket geometry for
 * Direct Zero and Offset Zero target cells.
 */
export function computePoaDiamondGeometry(
  cell: Pick<TargetCell, 'symbolScale' | 'poaY' | 'poiY'> &
    Partial<Pick<TargetCell, 'width' | 'height' | 'poaX' | 'poiX'>>,
  isOffsetZero: boolean,
  aimingMarkSize: AimingMarkSize = 'standard',
): PoaDiamondGeometry {
  const s = cell.symbolScale;
  const separation = Math.hypot((cell.poiX ?? 0) - (cell.poaX ?? 0), cell.poiY - cell.poaY);
  const compactOffset = isOffsetZero && separation < COMPACT_OFFSET_SEPARATION_IN;
  const offsetScale = compactOffset ? s * COMPACT_OFFSET_SCALE_FACTOR : s;

  let effectiveAimingMarkSize: AimingMarkSize = 'standard';
  let outerRadiusIn: number;
  let hollowRadiusIn: number;
  let outerBracket: PoaOuterBracketGeometry | null = null;

  if (isOffsetZero || aimingMarkSize === 'standard') {
    outerRadiusIn = isOffsetZero
      ? OFFSET_POA_OUTER_RADIUS_IN * offsetScale
      : DIRECT_POA_OUTER_RADIUS_IN * s;
    hollowRadiusIn = isOffsetZero
      ? OFFSET_POA_HOLLOW_RADIUS_IN * offsetScale
      : DIRECT_POA_HOLLOW_RADIUS_IN * s;
  } else {
    effectiveAimingMarkSize = aimingMarkSize;
    const preset = ENLARGED_PRESETS[aimingMarkSize];
    const nominalOuter = preset.outerRadiusIn * s;
    const nominalHollow = preset.hollowRadiusIn * s;
    const nominalGap = preset.bracketGapIn * s;
    const nominalLen = preset.bracketLengthIn * s;
    const nominalTotal = nominalOuter + nominalGap + nominalLen;

    let clampScale = 1;
    if (cell.width !== undefined && cell.height !== undefined) {
      const maxExtent = Math.max(
        MIN_CLAMPED_EXTENT_IN,
        Math.min(cell.width, cell.height) / 2 - CELL_LABEL_CLEARANCE_IN,
      );
      if (nominalTotal > maxExtent) {
        clampScale = maxExtent / nominalTotal;
      }
    }

    outerRadiusIn = nominalOuter * clampScale;
    hollowRadiusIn = nominalHollow * clampScale;
    const gapIn = nominalGap * clampScale;
    const lenIn = nominalLen * clampScale;
    const strokePt = Math.max(1.6, preset.bracketStrokePt * Math.min(1, s * clampScale * 1.1));
    outerBracket = {
      startIn: outerRadiusIn + gapIn,
      endIn: outerRadiusIn + gapIn + lenIn,
      strokeWidthIn: strokePt * PT_TO_IN,
    };
  }

  const poaOuterTipIn = 2 * outerRadiusIn;
  const poaHollowTipIn = 2 * hollowRadiusIn;

  return {
    effectiveAimingMarkSize,
    outerRadiusIn,
    hollowRadiusIn,
    offsetScale,
    compactOffset,
    poaOuterTipIn,
    poaHollowTipIn,
    poaInscribedOuterIn: poaOuterTipIn / Math.SQRT2,
    poaInscribedHollowIn: poaHollowTipIn / Math.SQRT2,
    outerBracket,
  };
}

/**
 * Returns true when POA and POI are physically separated on a sheet cell (>= 0.02").
 */
export function isCellSeparated(
  cell: Pick<TargetCell, 'poaX' | 'poaY' | 'poiX' | 'poiY'>,
  layout: Pick<import('./targetLayout').TargetSheetLayout, 'isOffsetZero' | 'isAltAmmo'>,
): boolean {
  return (
    layout.isOffsetZero ||
    (layout.isAltAmmo && Math.hypot(cell.poiX - cell.poaX, cell.poiY - cell.poaY) >= 0.02)
  );
}
