import type {
  BallisticSolution,
  OpticColor,
  OpticFlavor,
  SheetScheme,
  TargetConfig,
} from '../types/target';
import { emitClickCalibratedGridOps } from './clickCalibratedGrid';
import {
  computePoaDiamondGeometry,
  diamondPoints,
  effectiveMarkSize,
  isCellSeparated,
  type PoaDiamondGeometry,
} from './poaGeometry';
import type { TargetCell, TargetSheetLayout } from './targetLayout';
import { formatAbsOffset } from './units';
import { measureHelveticaBoldWidthIn, sanitizePdfText } from './winAnsi';

export const PT_PER_IN = 72;

const PT_TO_IN = 1 / PT_PER_IN;
/**
 * Convert PDF points to layout inches via `points * (1 / 72)` rather than
 * `points / 72`. At 150 DPI, `7.5 pt` sits on an exact FreeType 26.6
 * fixed-point boundary (`15.625 px = 1000/64`), where a 1-ULP difference
 * (`7.499999999999999` vs `7.5`) flips hinted glyph rounding on `'Y'`.
 */
const pt = (points: number): number => points * PT_TO_IN;

/** Color as PDF float triplets — the single color currency. */
export type RgbTriplet = readonly [number, number, number];

const previewHexCache = new WeakMap<RgbTriplet, string>();

/** Convert a PDF float triplet into a CSS/SVG lowercase `#rrggbb` hex string. */
export function tripletToPreviewHex(triplet: RgbTriplet): string {
  const cached = previewHexCache.get(triplet);
  if (cached !== undefined) return cached;
  const hex = (channel: number) =>
    Math.round(channel * 255)
      .toString(16)
      .padStart(2, '0');
  const resolved = `#${hex(triplet[0])}${hex(triplet[1])}${hex(triplet[2])}`;
  previewHexCache.set(triplet, resolved);
  return resolved;
}

/** Named font roles; each interpreter maps them to its own font stack. */
export type FontRole = 'sans' | 'sansBold' | 'mono' | 'monoBold';

/** Horizontal text placement around the op's x. */
export type TextAnchor = 'start' | 'middle' | 'end';

export interface LineOp {
  kind: 'line';
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  stroke: RgbTriplet;
  /** Stroke weight in physical inches. */
  width: number;
  /** Dash pattern in physical inches. */
  dash?: readonly number[];
  opacity?: number;
}

export interface RectOp {
  kind: 'rect';
  x: number;
  y: number;
  width: number;
  height: number;
  fill?: RgbTriplet;
  stroke?: RgbTriplet;
  /** Stroke weight in physical inches. */
  strokeWidth?: number;
  /** Dash pattern in physical inches. */
  dash?: readonly number[];
  opacity?: number;
}

export interface CircleOp {
  kind: 'circle';
  cx: number;
  cy: number;
  /** Radius in physical inches. */
  r: number;
  fill?: RgbTriplet;
  stroke?: RgbTriplet;
  /** Stroke weight in physical inches. */
  strokeWidth?: number;
  /** Dash pattern in physical inches. */
  dash?: readonly number[];
  opacity?: number;
}

export interface PathOp {
  kind: 'path';
  /** Vertices in inches, relative to `origin`. */
  points: ReadonlyArray<readonly [number, number]>;
  /** Path anchor in inches (top-left origin). */
  origin: readonly [number, number];
  fill?: RgbTriplet;
  stroke?: RgbTriplet;
  /** Stroke weight in physical inches. */
  strokeWidth?: number;
  opacity?: number;
}

export interface TextOp {
  kind: 'text';
  /** WinAnsi-sanitized display text shared verbatim by preview and PDF. */
  text: string;
  /** Anchor x in inches. */
  x: number;
  /** Text baseline y in inches (top-left origin). */
  baselineY: number;
  anchor: TextAnchor;
  /** Font size in physical inches. */
  size: number;
  font: FontRole;
  fill: RgbTriplet;
  opacity?: number;
}

export type DrawOp = LineOp | RectOp | CircleOp | PathOp | TextOp;

/**
 * One merged palette per sheet scheme. `sheetBg` is the paper color painted
 * by `emitBackgroundOps`; knockouts and mask fills match it. `white` stays
 * reserved for the hollow diamond center, the scale-box interior, and
 * header-row text. `weightScale` multiplies grid and mark stroke widths
 * (Heavy Line Art); scale-box geometry never sees it.
 */
export interface SheetPalette {
  ink: RgbTriplet;
  muted: RgbTriplet;
  gridLine: RgbTriplet;
  gridAxis: RgbTriplet;
  gridBorder: RgbTriplet;
  poaStroke: RgbTriplet;
  poaFill: RgbTriplet;
  poiStroke: RgbTriplet;
  bannerBg: RgbTriplet;
  bannerBorder: RgbTriplet;
  tableHeaderBg: RgbTriplet;
  tableZeroBg: RgbTriplet;
  white: RgbTriplet;
  sheetBg: RgbTriplet;
  weightScale: number;
}

export const SHEET_COLORS: Record<SheetScheme, SheetPalette> = {
  bw: {
    ink: [0.05, 0.05, 0.05],
    muted: [0.35, 0.35, 0.35],
    gridLine: [0.78, 0.78, 0.78],
    gridAxis: [0.42, 0.42, 0.42],
    gridBorder: [0.12, 0.12, 0.12],
    poaStroke: [0.06, 0.06, 0.06],
    poaFill: [0.08, 0.08, 0.08],
    poiStroke: [0.18, 0.18, 0.18],
    bannerBg: [0.95, 0.95, 0.95],
    bannerBorder: [0.72, 0.72, 0.72],
    tableHeaderBg: [0.12, 0.12, 0.12],
    tableZeroBg: [0.9, 0.9, 0.9],
    white: [1, 1, 1],
    sheetBg: [1, 1, 1],
    weightScale: 1,
  },
  color: {
    ink: [0.08, 0.1, 0.14],
    muted: [0.35, 0.39, 0.46],
    gridLine: [0.76, 0.8, 0.86],
    gridAxis: [0.45, 0.5, 0.58],
    gridBorder: [0.18, 0.22, 0.28],
    poaStroke: [0.03, 0.48, 0.62],
    poaFill: [0.05, 0.58, 0.72],
    poiStroke: [0.82, 0.42, 0.04],
    bannerBg: [0.95, 0.97, 0.99],
    bannerBorder: [0.75, 0.81, 0.88],
    tableHeaderBg: [0.11, 0.15, 0.22],
    tableZeroBg: [0.89, 0.96, 0.98],
    white: [1, 1, 1],
    sheetBg: [1, 1, 1],
    weightScale: 1,
  },
  blackout: {
    ink: [0.92, 0.93, 0.95],
    muted: [0.7, 0.72, 0.76],
    gridLine: [0.36, 0.38, 0.42],
    gridAxis: [0.64, 0.67, 0.72],
    gridBorder: [0.88, 0.9, 0.92],
    poaStroke: [0.88, 0.9, 0.92],
    poaFill: [0.92, 0.93, 0.95],
    poiStroke: [0.88, 0.9, 0.92],
    bannerBg: [0.18, 0.2, 0.23],
    bannerBorder: [0.3, 0.33, 0.38],
    tableHeaderBg: [0.06, 0.07, 0.09],
    tableZeroBg: [0.22, 0.24, 0.28],
    white: [1, 1, 1],
    sheetBg: [0.13, 0.14, 0.16],
    weightScale: 1,
  },
  heavy: {
    ink: [0.05, 0.05, 0.05],
    muted: [0.35, 0.35, 0.35],
    gridLine: [0.5, 0.5, 0.5],
    // KTD5 starts this darker still (0.22), but that leaves the near-black
    // marks under R3's 0.20 separation; 0.30 keeps the heavier, darker axis
    // intent while staying separated from the marks.
    gridAxis: [0.3, 0.3, 0.3],
    gridBorder: [0.12, 0.12, 0.12],
    // Marks sit darker than inherited B&W (R3 separation against the darker grid).
    poaStroke: [0.05, 0.05, 0.05],
    poaFill: [0.06, 0.06, 0.06],
    poiStroke: [0.08, 0.08, 0.08],
    bannerBg: [0.95, 0.95, 0.95],
    bannerBorder: [0.72, 0.72, 0.72],
    tableHeaderBg: [0.12, 0.12, 0.12],
    tableZeroBg: [0.9, 0.9, 0.9],
    white: [1, 1, 1],
    sheetBg: [1, 1, 1],
    weightScale: 1.6,
  },
  midtone: {
    ink: [0.03, 0.03, 0.04],
    muted: [0.35, 0.35, 0.35],
    gridLine: [0.6, 0.61, 0.65],
    gridAxis: [0.28, 0.29, 0.33],
    gridBorder: [0.12, 0.12, 0.12],
    poaStroke: [0.06, 0.06, 0.06],
    poaFill: [0.08, 0.08, 0.08],
    // Sits darker than inherited B&W (0.18) for R3 separation vs the mid-gray axis rules.
    poiStroke: [0.08, 0.08, 0.08],
    bannerBg: [0.94, 0.95, 0.97],
    bannerBorder: [0.72, 0.72, 0.72],
    tableHeaderBg: [0.12, 0.12, 0.12],
    tableZeroBg: [0.9, 0.9, 0.9],
    white: [1, 1, 1],
    sheetBg: [0.85, 0.86, 0.88],
    weightScale: 1,
  },
};

/** Fixed dark stroke for the scale-check box on non-white sheets. */
const SCALE_BOX_DARK_STROKE: RgbTriplet = [0.05, 0.05, 0.06];

/** Relative-luminance threshold below which a sheet is "dark" for KTD4. */
const DARK_SHEET_LUMINANCE = 0.5;

export function isDarkSheet(palette: SheetPalette): boolean {
  const [r, g, b] = palette.sheetBg;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b < DARK_SHEET_LUMINANCE;
}

function isWhiteSheetBg(palette: SheetPalette): boolean {
  const [r, g, b] = palette.sheetBg;
  return r === 1 && g === 1 && b === 1;
}

/** KTD4 optic hue table: stroke/fill pair per optic × flavor × sheet class. */
const OPTIC_HUES: Record<
  Exclude<OpticColor, 'none'>,
  Record<OpticFlavor, { light: { stroke: RgbTriplet; fill: RgbTriplet }; dark: { stroke: RgbTriplet; fill: RgbTriplet } }>
> = {
  red: {
    match: {
      light: { stroke: [0.83, 0.07, 0.1], fill: [0.83, 0.07, 0.1] },
      dark: { stroke: [0.9, 0.2, 0.22], fill: [0.9, 0.2, 0.22] },
    },
    contrast: {
      light: { stroke: [0.03, 0.48, 0.62], fill: [0.05, 0.58, 0.72] },
      dark: { stroke: [0.4, 0.86, 1], fill: [0.4, 0.86, 1] },
    },
  },
  green: {
    match: {
      light: { stroke: [0.08, 0.62, 0.22], fill: [0.08, 0.62, 0.22] },
      dark: { stroke: [0.25, 0.82, 0.4], fill: [0.25, 0.82, 0.4] },
    },
    contrast: {
      light: { stroke: [0.75, 0.16, 0.5], fill: [0.75, 0.16, 0.5] },
      dark: { stroke: [0.97, 0.5, 0.82], fill: [0.97, 0.5, 0.82] },
    },
  },
  gold: {
    match: {
      light: { stroke: [0.86, 0.62, 0.04], fill: [0.86, 0.62, 0.04] },
      dark: { stroke: [0.95, 0.75, 0.25], fill: [0.95, 0.75, 0.25] },
    },
    contrast: {
      light: { stroke: [0.1, 0.3, 0.72], fill: [0.1, 0.3, 0.72] },
      dark: { stroke: [0.5, 0.68, 1], fill: [0.5, 0.68, 1] },
    },
  },
};

/**
 * Single resolution point (KTD2): scheme base palette with optic-declaration
 * overrides applied to the aiming/POI mark colors. Ops downstream still carry
 * resolved triplets, so the SVG preview and PDF interpreters stay value-free.
 */
export function resolveSheetColors(config: TargetConfig): SheetPalette {
  const scheme: SheetScheme | undefined =
    config.sheetScheme ?? (config.colorMode === 'color' ? 'color' : config.colorMode === 'bw' ? 'bw' : undefined);
  const base = (scheme !== undefined ? SHEET_COLORS[scheme] : undefined) ?? SHEET_COLORS.bw;
  const optic = config.opticColor ?? 'none';
  if (optic === 'none') return base;
  const flavor: OpticFlavor = config.opticFlavor ?? 'contrast';
  const hue = OPTIC_HUES[optic][flavor][isDarkSheet(base) ? 'dark' : 'light'];
  return { ...base, poaStroke: hue.stroke, poaFill: hue.fill, poiStroke: hue.stroke };
}

export interface EmitInput {
  config: TargetConfig;
  solution: BallisticSolution;
  layout: TargetSheetLayout;
}

/** Explicit Z-pass buckets for sheet bands (header, banner, footer, notes). */
interface SheetBandLayers {
  readonly background: DrawOp[];
  readonly strokes: DrawOp[];
  readonly labels: DrawOp[];
}

function createSheetBandLayers(): SheetBandLayers {
  return { background: [], strokes: [], labels: [] };
}

function flattenBandLayers(layers: SheetBandLayers): DrawOp[] {
  return [...layers.background, ...layers.strokes, ...layers.labels];
}

/** Explicit Z-pass buckets for one target cell, flattened back-to-front. */
export interface CellOpLayers {
  readonly cellLabel: DrawOp[];
  readonly gridLines: DrawOp[];
  readonly gridMasks: DrawOp[];
  readonly gridLabels: DrawOp[];
  readonly border: DrawOp[];
  readonly aiming: DrawOp[];
  readonly calloutMasks: DrawOp[];
  readonly calloutLabels: DrawOp[];
}

function createCellOpLayers(): CellOpLayers {
  return {
    cellLabel: [],
    gridLines: [],
    gridMasks: [],
    gridLabels: [],
    border: [],
    aiming: [],
    calloutMasks: [],
    calloutLabels: [],
  };
}

function flattenCellLayers(layers: CellOpLayers): DrawOp[] {
  return [
    ...layers.cellLabel,
    ...layers.gridLines,
    ...layers.gridMasks,
    ...layers.gridLabels,
    ...layers.border,
    ...layers.aiming,
    ...layers.calloutMasks,
    ...layers.calloutLabels,
  ];
}

function emitEnlargedDirectAimingOps(opts: {
  layers: CellOpLayers;
  cell: TargetCell;
  poaGeom: PoaDiamondGeometry;
  majorStepSquares: number;
  colors: SheetPalette;
}): void {
  const { layers, cell, poaGeom, majorStepSquares, colors } = opts;
  const { outerRadiusIn, hollowRadiusIn, outerBracket } = poaGeom;
  const step = cell.gridStepIn;

  layers.aiming.push(...poaDiamondOps(cell, poaGeom, colors));

  const maxHollowIdx = Math.floor((hollowRadiusIn - 0.01) / step);
  const pushHollowGridLine = (axis: 'vertical' | 'horizontal', idx: number) => {
    const offset = idx * step;
    const halfSpan = hollowRadiusIn - Math.abs(offset);
    if (halfSpan <= 0.01) return;
    const isAxis = idx === 0;
    const isMajor = isAxis || idx % majorStepSquares === 0;
    const stroke = isMajor ? colors.gridAxis : colors.gridLine;
    const width = (isAxis ? pt(0.75) : isMajor ? pt(0.55) : pt(0.35)) * colors.weightScale;
    if (axis === 'vertical') {
      const gx = cell.poaX + offset;
      // Bottom-to-top vertical direction preserves 150 DPI Poppler AA parity.
      layers.aiming.push({
        kind: 'line',
        x1: gx,
        y1: cell.poaY + halfSpan,
        x2: gx,
        y2: cell.poaY - halfSpan,
        stroke,
        width,
      });
      return;
    }
    const gy = cell.poaY - offset;
    layers.aiming.push({
      kind: 'line',
      x1: cell.poaX - halfSpan,
      y1: gy,
      x2: cell.poaX + halfSpan,
      y2: gy,
      stroke,
      width,
    });
  };

  for (let i = -maxHollowIdx; i <= maxHollowIdx; i += 1) {
    pushHollowGridLine('vertical', i);
  }
  for (let j = -maxHollowIdx; j <= maxHollowIdx; j += 1) {
    pushHollowGridLine('horizontal', j);
  }

  const maxBandStep = Math.floor((outerRadiusIn - 0.04) / step);
  const tickMargin = 0.04;
  const maxTickLen = 0.14;
  const minBandSpan = 0.12;
  const tickWidth = pt(0.8) * colors.weightScale;

  const pushBandTick = (
    axis: 'vertical' | 'horizontal',
    fixedCoord: number,
    segStart: number,
    segEnd: number,
  ) => {
    const span = segEnd - segStart;
    if (span < minBandSpan) return;
    const len = Math.min(maxTickLen, span - 2 * tickMargin);
    const mid = (segStart + segEnd) / 2;
    layers.aiming.push(
      axis === 'vertical'
        ? {
            kind: 'line',
            x1: fixedCoord,
            y1: mid + len / 2,
            x2: fixedCoord,
            y2: mid - len / 2,
            stroke: colors.sheetBg,
            width: tickWidth,
          }
        : {
            kind: 'line',
            x1: mid - len / 2,
            y1: fixedCoord,
            x2: mid + len / 2,
            y2: fixedCoord,
            stroke: colors.sheetBg,
            width: tickWidth,
          },
    );
  };

  const emitBandTicksForLine = (
    axis: 'vertical' | 'horizontal',
    fixedCoord: number,
    centerCoord: number,
    outerReach: number,
    hollowReach: number,
  ) => {
    if (hollowReach > 0.01) {
      pushBandTick(axis, fixedCoord, centerCoord - outerReach, centerCoord - hollowReach);
      pushBandTick(axis, fixedCoord, centerCoord + hollowReach, centerCoord + outerReach);
    } else {
      pushBandTick(axis, fixedCoord, centerCoord - outerReach, centerCoord + outerReach);
    }
  };

  for (let k = -maxBandStep; k <= maxBandStep; k += 1) {
    if (k % majorStepSquares !== 0) continue;
    const offset = k * step;
    const absOff = Math.abs(offset);
    const outerReach = outerRadiusIn - absOff;
    const hollowReach = hollowRadiusIn - absOff;
    emitBandTicksForLine('vertical', cell.poaX + offset, cell.poaY, outerReach, hollowReach);
    emitBandTicksForLine('horizontal', cell.poaY - offset, cell.poaX, outerReach, hollowReach);
  }

  if (outerBracket) {
    layers.aiming.push(
      {
        kind: 'line',
        x1: cell.poaX - outerBracket.endIn,
        y1: cell.poaY,
        x2: cell.poaX - outerBracket.startIn,
        y2: cell.poaY,
        stroke: colors.poaStroke,
        width: outerBracket.strokeWidthIn,
      },
      {
        kind: 'line',
        x1: cell.poaX + outerBracket.startIn,
        y1: cell.poaY,
        x2: cell.poaX + outerBracket.endIn,
        y2: cell.poaY,
        stroke: colors.poaStroke,
        width: outerBracket.strokeWidthIn,
      },
      {
        kind: 'line',
        x1: cell.poaX,
        y1: cell.poaY - outerBracket.startIn,
        x2: cell.poaX,
        y2: cell.poaY - outerBracket.endIn,
        stroke: colors.poaStroke,
        width: outerBracket.strokeWidthIn,
      },
      {
        kind: 'line',
        x1: cell.poaX,
        y1: cell.poaY + outerBracket.endIn,
        x2: cell.poaX,
        y2: cell.poaY + outerBracket.startIn,
        stroke: colors.poaStroke,
        width: outerBracket.strokeWidthIn,
      },
    );
  }
}

function poaDiamondOps(
  cell: TargetCell,
  poaGeom: PoaDiamondGeometry,
  colors: SheetPalette,
): [PathOp, PathOp] {
  return [
    {
      kind: 'path',
      points: diamondPoints(poaGeom.outerRadiusIn),
      origin: [cell.poaX, cell.poaY],
      fill: colors.poaFill,
      stroke: colors.poaStroke,
      strokeWidth: pt(1.0) * colors.weightScale,
    },
    {
      kind: 'path',
      points: diamondPoints(poaGeom.hollowRadiusIn),
      origin: [cell.poaX, cell.poaY],
      fill: colors.white,
    },
  ];
}

function makeTextOp(op: Omit<TextOp, 'kind'>): TextOp {
  return {
    kind: 'text',
    ...op,
    text: sanitizePdfText(op.text),
  };
}

const OFFSET_LEADER_DASH: readonly number[] = [pt(3), pt(2)];
const POI_INNER_DASH: readonly number[] = [pt(2.5), pt(2)];
const NOTES_LEFT_TEXT =
  'DATE: ______________   AMMO / LOT: ____________________________   NOTES: ____________________________________';
const NOTES_RIGHT_TEXT = '* = Zero Distance  |  1:1 Scale Vector PDF';

/**
 * Header ops: title, mode badge pill + label, subtitle, scale check box,
 * quarter-inch ticks, SCALE CHECK label, PRINT-AT-100% caption, bottom divider.
 */
export function emitHeaderOps(input: EmitInput): DrawOp[] {
  const { layout } = input;
  const hdr = layout.header;
  const colors = resolveSheetColors(input.config);
  const layers = createSheetBandLayers();
  const sbLeftX = hdr.x + hdr.width - hdr.scaleBoxWidthIn;
  // The verification box keeps its reserved-white interior, so on non-white
  // sheets its border and ticks draw with a fixed dark stroke (KTD3) to stay
  // dark-on-white for the 100%-print check.
  const scaleInk = isWhiteSheetBg(colors) ? colors.ink : SCALE_BOX_DARK_STROKE;

  const badgeFontSize = pt(9.5);
  const badgeHeight = pt(16);
  const badgeTop = hdr.y + 0.54 - badgeHeight;
  const badgeWidth = measureHelveticaBoldWidthIn(hdr.modeBadge, badgeFontSize) + pt(14);

  layers.background.push(
    {
      kind: 'rect',
      x: hdr.x,
      y: badgeTop,
      width: badgeWidth,
      height: badgeHeight,
      fill: colors.tableHeaderBg,
    },
    {
      kind: 'rect',
      x: sbLeftX,
      y: hdr.y + 0.1,
      width: hdr.scaleBoxWidthIn,
      height: 0.32,
      fill: colors.white,
      stroke: scaleInk,
      strokeWidth: pt(1.2),
    },
  );

  const scaleTickBottom = hdr.y + 0.42;
  for (let i = 1; i <= 3; i += 1) {
    const tx = sbLeftX + (hdr.scaleBoxWidthIn * i) / 4;
    const tickH = i === 2 ? 0.32 * 0.55 : 0.32 * 0.35;
    layers.strokes.push({
      kind: 'line',
      x1: tx,
      x2: tx,
      y1: scaleTickBottom,
      y2: scaleTickBottom - tickH,
      stroke: scaleInk,
      width: pt(0.75),
    });
  }
  layers.strokes.push({
    kind: 'line',
    x1: hdr.x,
    y1: hdr.y + hdr.height,
    x2: hdr.x + hdr.width,
    y2: hdr.y + hdr.height,
    stroke: colors.ink,
    width: pt(1.2),
  });

  layers.labels.push(
    makeTextOp({
      text: hdr.title,
      x: hdr.x,
      baselineY: hdr.y + 0.24,
      anchor: 'start',
      size: pt(16),
      font: 'sansBold',
      fill: colors.ink,
    }),
    makeTextOp({
      text: hdr.modeBadge,
      x: hdr.x + pt(7),
      baselineY: badgeTop + pt(11.5),
      anchor: 'start',
      size: badgeFontSize,
      font: 'sansBold',
      fill: colors.white,
    }),
    ...(hdr.secondarySubtitle
      ? [
          makeTextOp({
            text: hdr.subtitle,
            x: hdr.x,
            baselineY: hdr.y + 0.74,
            anchor: 'start',
            size: pt(7.8),
            font: 'sans',
            fill: colors.muted,
          }),
          makeTextOp({
            text: hdr.secondarySubtitle,
            x: hdr.x,
            baselineY: hdr.y + 0.89,
            anchor: 'start',
            size: pt(7.8),
            font: 'sans',
            fill: colors.muted,
          }),
        ]
      : [
          makeTextOp({
            text: hdr.subtitle,
            x: hdr.x,
            baselineY: hdr.y + 0.76,
            anchor: 'start',
            size: pt(8),
            font: 'sans',
            fill: colors.muted,
          }),
        ]),
    makeTextOp({
      text: hdr.scaleBoxLabel,
      x: hdr.x + hdr.width,
      baselineY: hdr.y + 0.1 - pt(4),
      anchor: 'end',
      size: pt(7.5),
      font: 'sansBold',
      fill: colors.ink,
    }),
    makeTextOp({
      text: 'PRINT AT 100% / ACTUAL SIZE',
      x: hdr.x + hdr.width,
      baselineY: hdr.y + 0.42 + pt(10),
      anchor: 'end',
      size: pt(6.5),
      font: 'sansBold',
      fill: colors.muted,
    }),
  );

  return flattenBandLayers(layers);
}

/** The instruction banner: background box, primary bold line, secondary muted line. */
export function emitBannerOps(input: EmitInput): DrawOp[] {
  const ban = input.layout.instructionBanner;
  const colors = resolveSheetColors(input.config);
  const layers = createSheetBandLayers();
  const textX = ban.x + pt(8);

  layers.background.push({
    kind: 'rect',
    x: ban.x,
    y: ban.y,
    width: ban.width,
    height: ban.height,
    fill: colors.bannerBg,
    stroke: colors.bannerBorder,
    strokeWidth: pt(0.75),
  });
  layers.labels.push(
    makeTextOp({
      text: ban.primaryText,
      x: textX,
      baselineY: ban.y + 0.18,
      anchor: 'start',
      size: pt(8.2),
      font: 'sansBold',
      fill: colors.ink,
    }),
    makeTextOp({
      text: ban.secondaryText,
      x: textX,
      baselineY: ban.y + 0.35,
      anchor: 'start',
      size: pt(7.4),
      font: 'sans',
      fill: colors.muted,
    }),
    ...(ban.tertiaryText
      ? [
          makeTextOp({
            text: ban.tertiaryText,
            x: textX,
            baselineY: ban.y + 0.5,
            anchor: 'start',
            size: pt(7.4),
            font: 'sansBold',
            fill: colors.poiStroke,
          }),
        ]
      : []),
  );
  return flattenBandLayers(layers);
}

/** The bottom fill-in notes line and bottom-right label. */
export function emitNotesOps(input: EmitInput): DrawOp[] {
  const nl = input.layout.notesLine;
  const colors = resolveSheetColors(input.config);
  const layers = createSheetBandLayers();

  layers.labels.push(
    makeTextOp({
      text: NOTES_LEFT_TEXT,
      x: nl.x,
      baselineY: nl.y + 0.14,
      anchor: 'start',
      size: pt(7.2),
      font: 'sans',
      fill: colors.muted,
    }),
    makeTextOp({
      text: NOTES_RIGHT_TEXT,
      x: nl.x + nl.width,
      baselineY: nl.y + 0.25,
      anchor: 'end',
      size: pt(6.2),
      font: 'sans',
      fill: colors.muted,
    }),
  );
  return flattenBandLayers(layers);
}

/**
 * Ops for one target cell collected into explicit Z-pass layers and flattened
 * back-to-front so grid lines never overwrite white masks or labels.
 */
export function emitCellOps(input: EmitInput, cell: TargetCell): DrawOp[] {
  const { config, layout, solution } = input;
  const colors = resolveSheetColors(config);
  const layers = createCellOpLayers();
  const s = cell.symbolScale;
  const top = cell.y;
  const bottom = cell.y + cell.height;
  const left = cell.x;
  const right = cell.x + cell.width;

  if (config.layoutMode !== 'single') {
    layers.cellLabel.push(
      makeTextOp({
        text: cell.label,
        x: cell.x,
        baselineY: cell.y - pt(3),
        anchor: 'start',
        size: pt(6.5),
        font: 'sansBold',
        fill: colors.muted,
      }),
    );
  }

  const hasClickGrid = layout.clickGrid !== null;

  const isSeparated = isCellSeparated(cell, layout);

  if (layout.clickGrid) {
    const anchorOnPoi = layout.isAltAmmo ? isSeparated && !layout.offsetExceedsGrid : layout.isOffsetZero;
    const originX = anchorOnPoi && layout.isAltAmmo ? cell.poiX : layout.isAltAmmo ? cell.poaX : cell.gridCenterX;
    const originY = anchorOnPoi ? cell.poiY : layout.isAltAmmo ? cell.poaY : cell.gridCenterY;
    emitClickCalibratedGridOps({
      layers,
      cell,
      originX,
      originY,
      labelZeroX: anchorOnPoi && layout.isAltAmmo && Math.abs(originX - cell.gridCenterX) >= 0.02,
      labelZeroY: anchorOnPoi,
      clickGrid: layout.clickGrid,
      colors,
    });
  } else {
    const gridLabel = (k: number) =>
      config.units === 'metric'
        ? `${k > 0 ? '+' : ''}${(k * 2.5).toFixed(1)}`
        : `${k > 0 ? '+' : ''}${k}"`;
    const gridLabelSize = pt(5.5);

    // Vertical grid lines and their bottom labels
    const maxColInt = Math.floor(cell.halfCols);
    for (let i = -maxColInt; i <= maxColInt; i += 1) {
      const gx = cell.gridCenterX + i * cell.gridStepIn;
      const isAxis = i === 0;
      const isOnBorder =
        Math.abs(i - cell.halfCols) < 0.01 || Math.abs(i + cell.halfCols) < 0.01;
      if (!isOnBorder) {
        layers.gridLines.push({
          kind: 'line',
          x1: gx,
          y1: bottom,
          x2: gx,
          y2: top,
          stroke: isAxis ? colors.gridAxis : colors.gridLine,
          width: (isAxis ? pt(0.9) : pt(0.45)) * colors.weightScale,
        });
        if (i !== 0) {
          layers.gridLabels.push(
            makeTextOp({
              text: gridLabel(i),
              x: gx,
              baselineY: bottom - pt(3.5),
              anchor: 'middle',
              size: gridLabelSize,
              font: 'mono',
              fill: colors.muted,
            }),
          );
        }
      }
    }

    // Horizontal grid lines and their left labels
    const maxRowInt = Math.floor(cell.halfRows);
    for (let j = -maxRowInt; j <= maxRowInt; j += 1) {
      const gy = cell.gridCenterY - j * cell.gridStepIn;
      const isAxis = j === 0;
      const isOnBorder =
        Math.abs(j - cell.halfRows) < 0.01 || Math.abs(j + cell.halfRows) < 0.01;
      if (!isOnBorder) {
        layers.gridLines.push({
          kind: 'line',
          x1: left,
          y1: gy,
          x2: right,
          y2: gy,
          stroke: isAxis ? colors.gridAxis : colors.gridLine,
          width: (isAxis ? pt(0.9) : pt(0.45)) * colors.weightScale,
        });
        if (j !== 0) {
          layers.gridLabels.push(
            makeTextOp({
              text: gridLabel(j),
              x: left + pt(3.5),
              baselineY: gy + pt(2),
              anchor: 'start',
              size: gridLabelSize,
              font: 'mono',
              fill: colors.muted,
            }),
          );
        }
      }
    }

    const tickHalf = pt(3.5);
    const halfTickWidth = pt(0.55) * colors.weightScale;
    for (let j = -maxRowInt; j <= maxRowInt; j += 1) {
      const midY = cell.gridCenterY - (j + 0.5) * cell.gridStepIn;
      if (midY > cell.y + 0.05 && midY < cell.y + cell.height - 0.05) {
        layers.gridLines.push({
          kind: 'line',
          x1: cell.gridCenterX - tickHalf,
          y1: midY,
          x2: cell.gridCenterX + tickHalf,
          y2: midY,
          stroke: colors.gridAxis,
          width: halfTickWidth,
        });
      }
    }
    for (let i = -maxColInt; i <= maxColInt; i += 1) {
      const midX = cell.gridCenterX + (i + 0.5) * cell.gridStepIn;
      if (midX > cell.x + 0.05 && midX < cell.x + cell.width - 0.05) {
        layers.gridLines.push({
          kind: 'line',
          x1: midX,
          y1: cell.gridCenterY + tickHalf,
          x2: midX,
          y2: cell.gridCenterY - tickHalf,
          stroke: colors.gridAxis,
          width: halfTickWidth,
        });
      }
    }
  }

  // Grid outer border
  layers.border.push({
    kind: 'rect',
    x: cell.x,
    y: cell.y,
    width: cell.width,
    height: cell.height,
    stroke: colors.gridBorder,
    strokeWidth: pt(1.1) * colors.weightScale,
  });

  if (!isSeparated) {
    const poaGeom = computePoaDiamondGeometry(cell, false, config.aimingMarkSize);
    if (poaGeom.effectiveAimingMarkSize === 'standard') {
      if (cell.halfCols >= 2 && cell.halfRows >= 2) {
        layers.aiming.push({
          kind: 'circle',
          cx: cell.poaX,
          cy: cell.poaY,
          r: 1.0,
          stroke: colors.gridAxis,
          strokeWidth: pt(0.75) * colors.weightScale,
        });
      }
      layers.aiming.push(
        {
          kind: 'circle',
          cx: cell.poaX,
          cy: cell.poaY,
          r: 0.5,
          stroke: colors.poaStroke,
          strokeWidth: pt(1.0) * colors.weightScale,
        },
        ...poaDiamondOps(cell, poaGeom, colors),
      );
      const micro = 0.06 * s;
      const microWidth = pt(0.65) * colors.weightScale;
      const alignmentTickWidth = pt(1.6) * colors.weightScale;
      layers.aiming.push(
        {
          kind: 'line',
          x1: cell.poaX - micro,
          y1: cell.poaY,
          x2: cell.poaX + micro,
          y2: cell.poaY,
          stroke: colors.poaStroke,
          width: microWidth,
        },
        {
          kind: 'line',
          x1: cell.poaX,
          y1: cell.poaY + micro,
          x2: cell.poaX,
          y2: cell.poaY - micro,
          stroke: colors.poaStroke,
          width: microWidth,
        },
        {
          kind: 'line',
          x1: cell.poaX - 0.75 * s,
          y1: cell.poaY,
          x2: cell.poaX - 0.45 * s,
          y2: cell.poaY,
          stroke: colors.poaStroke,
          width: alignmentTickWidth,
        },
        {
          kind: 'line',
          x1: cell.poaX + 0.45 * s,
          y1: cell.poaY,
          x2: cell.poaX + 0.75 * s,
          y2: cell.poaY,
          stroke: colors.poaStroke,
          width: alignmentTickWidth,
        },
        {
          kind: 'line',
          x1: cell.poaX,
          y1: cell.poaY - 0.45 * s,
          x2: cell.poaX,
          y2: cell.poaY - 0.75 * s,
          stroke: colors.poaStroke,
          width: alignmentTickWidth,
        },
        {
          kind: 'line',
          x1: cell.poaX,
          y1: cell.poaY + 0.75 * s,
          x2: cell.poaX,
          y2: cell.poaY + 0.45 * s,
          stroke: colors.poaStroke,
          width: alignmentTickWidth,
        },
      );
    } else {
      emitEnlargedDirectAimingOps({
        layers,
        cell,
        poaGeom,
        majorStepSquares: layout.clickGrid ? layout.clickGrid.majorStepSquares : 1,
        colors,
      });
    }
    if (layout.isAltAmmo) {
      const tagSizeFactor = Math.max(0.85, s);
      const tagSize = pt(7.0) * tagSizeFactor;
      const tagText = 'ALT POI = POA';
      const tagW = measureHelveticaBoldWidthIn(tagText, tagSize);
      const maxRight = cell.x + cell.width - 0.06;
      const reach = poaGeom.outerBracket ? poaGeom.outerBracket.endIn + 0.05 : 0.56 * s;
      const desiredX = cell.poaX + reach;
      const tagX = Math.min(desiredX, maxRight - tagW);
      const tagY = Math.max(cell.y + 0.16, cell.poaY - reach);
      layers.calloutMasks.push({
        kind: 'rect',
        x: tagX - 0.03,
        y: tagY - 0.06 * tagSizeFactor,
        width: tagW + 0.06,
        height: 0.12 * tagSizeFactor,
        fill: colors.sheetBg,
      });
      layers.calloutLabels.push(
        makeTextOp({
          text: tagText,
          x: tagX,
          baselineY: tagY + pt(2.5),
          anchor: 'start',
          size: tagSize,
          font: 'sansBold',
          fill: colors.poiStroke,
        }),
      );
    }
  } else {
    const poaGeom = computePoaDiamondGeometry(
      cell,
      layout.isOffsetZero,
      effectiveMarkSize(config, layout),
      true,
    );
    const offsetScale = poaGeom.offsetScale;
    const poiRadius = 0.26 * offsetScale;
    const wingGap = pt(3);
    const wingWidth = pt(1.5) * colors.weightScale;
    const crossHalf = 0.85 * poiRadius;
    const poiCrossWidth = pt(0.85) * colors.weightScale;
    const tagSizeFactor = Math.max(0.85, s);
    const tagSize = pt(7.2) * tagSizeFactor;
    const tagLeaderWidth = pt(0.6);
    const tagBaselineOffset = pt(2.5);

    const leaderOp: LineOp = {
      kind: 'line',
      x1: cell.poaX,
      y1: cell.poaY,
      x2: cell.poiX,
      y2: cell.poiY,
      stroke: colors.muted,
      width: pt(1.0),
      dash: OFFSET_LEADER_DASH,
    };
    const markerOps: DrawOp[] = [
      {
        kind: 'circle',
        cx: cell.poiX,
        cy: cell.poiY,
        r: poiRadius,
        fill: colors.sheetBg,
        stroke: colors.poiStroke,
        strokeWidth: pt(1.8) * colors.weightScale,
      },
      {
        kind: 'circle',
        cx: cell.poiX,
        cy: cell.poiY,
        r: 0.52 * poiRadius,
        stroke: colors.poiStroke,
        strokeWidth: pt(0.9) * colors.weightScale,
        dash: POI_INNER_DASH,
      },
      {
        kind: 'line',
        x1: cell.poiX - crossHalf,
        y1: cell.poiY,
        x2: cell.poiX + crossHalf,
        y2: cell.poiY,
        stroke: colors.poiStroke,
        width: poiCrossWidth,
      },
      {
        kind: 'line',
        x1: cell.poiX,
        y1: cell.poiY + crossHalf,
        x2: cell.poiX,
        y2: cell.poiY - crossHalf,
        stroke: colors.poiStroke,
        width: poiCrossWidth,
      },
    ];

    if (poaGeom.effectiveAimingMarkSize === 'standard') {
      layers.aiming.push(
        leaderOp,
        ...poaDiamondOps(cell, poaGeom, colors),
        {
          kind: 'line',
          x1: cell.poaX - 0.62 * s,
          y1: cell.poaY,
          x2: cell.poaX - poaGeom.outerRadiusIn - wingGap,
          y2: cell.poaY,
          stroke: colors.poaStroke,
          width: wingWidth,
        },
        {
          kind: 'line',
          x1: cell.poaX + poaGeom.outerRadiusIn + wingGap,
          y1: cell.poaY,
          x2: cell.poaX + 0.62 * s,
          y2: cell.poaY,
          stroke: colors.poaStroke,
          width: wingWidth,
        },
        ...markerOps,
      );
    } else {
      layers.aiming.push(leaderOp);
      emitEnlargedDirectAimingOps({
        layers,
        cell,
        poaGeom,
        majorStepSquares: layout.clickGrid ? layout.clickGrid.majorStepSquares : 1,
        colors,
      });
      layers.aiming.push(...markerOps);
    }

    if (layout.isAltAmmo && solution.altSolution) {
      const altSol = solution.altSolution;
      const poiParts: string[] = [];
      if (Math.abs(altSol.shootingPoiOffsetIn) >= 0.02) {
        poiParts.push(
          `${formatAbsOffset(altSol.shootingPoiOffsetIn, config.units)} ${
            altSol.shootingPoiOffsetIn < 0 ? 'LOW' : 'HIGH'
          }`,
        );
      }
      if (Math.abs(altSol.shootingWindageOffsetIn) >= 0.02) {
        poiParts.push(
          `${formatAbsOffset(altSol.shootingWindageOffsetIn, config.units)} ${
            altSol.shootingWindageOffsetIn > 0 ? 'R' : 'L'
          }`,
        );
      }
      const poiLabelText = `ALT POI (${poiParts.join(', ') || '0'})`;
      const poaLabelText = 'POA (AIM)';

      const dx = cell.poiX - cell.poaX;
      const dy = cell.poiY - cell.poaY;
      const minX = cell.x + 0.06;
      const maxX = cell.x + cell.width - 0.06;
      const minY = cell.y + 0.14;
      const maxY = cell.y + cell.height - 0.12;
      const clampY = (y: number) => Math.max(minY, Math.min(maxY, y));

      const poaW = measureHelveticaBoldWidthIn(poaLabelText, tagSize);
      const poiW = measureHelveticaBoldWidthIn(poiLabelText, tagSize);

      const resolveTagPlacement = (
        preferLeft: boolean,
        leftDesiredX: number,
        rightDesiredX: number,
        labelWidth: number,
      ): { anchor: 'start' | 'end'; tagX: number } => {
        const fitsLeft = leftDesiredX - labelWidth >= minX;
        const fitsRight = rightDesiredX + labelWidth <= maxX;
        if (preferLeft && fitsLeft) {
          return { anchor: 'end', tagX: Math.max(minX + labelWidth, leftDesiredX) };
        }
        if (fitsRight || !fitsLeft) {
          return { anchor: 'start', tagX: Math.min(maxX - labelWidth, rightDesiredX) };
        }
        return { anchor: 'end', tagX: Math.max(minX + labelWidth, leftDesiredX) };
      };

      const bracketEnd = poaGeom.outerBracket?.endIn;
      const poaTagHalf = bracketEnd !== undefined ? bracketEnd + 0.12 : 0.75 * s;
      const poaLeaderL = bracketEnd !== undefined ? bracketEnd + 0.03 : 0.65 * s;
      const poaLeaderR = bracketEnd !== undefined ? bracketEnd + 0.03 : 0.68 * s;
      const poaPlace = resolveTagPlacement(dx > 0.02, cell.poaX - poaTagHalf, cell.poaX + poaTagHalf, poaW);
      const poiPlace = resolveTagPlacement(
        dx < -0.02,
        cell.poiX - poiRadius - 0.18 * s,
        cell.poiX + poiRadius + 0.18 * s,
        poiW,
      );
      const poaAnchor = poaPlace.anchor;
      const poaTagX = poaPlace.tagX;
      const poiAnchor = poiPlace.anchor;
      const poiTagX = poiPlace.tagX;

      const sameHorizontalSide = poaAnchor === poiAnchor && Math.abs(dy) < 0.16;
      const poaTagY = clampY(
        sameHorizontalSide ? cell.poaY + (dy >= 0 ? -0.09 * s : 0.09 * s) : cell.poaY,
      );
      const poiTagY = clampY(
        sameHorizontalSide ? cell.poiY + (dy >= 0 ? 0.09 * s : -0.09 * s) : cell.poiY,
      );

      layers.aiming.push(
        {
          kind: 'line',
          x1: poaAnchor === 'end' ? cell.poaX - poaLeaderL : cell.poaX + poaLeaderR,
          y1: cell.poaY,
          x2: poaAnchor === 'end' ? poaTagX + pt(3) : poaTagX - pt(3),
          y2: poaTagY,
          stroke: colors.poaStroke,
          width: tagLeaderWidth,
        },
        {
          kind: 'line',
          x1: poiAnchor === 'end' ? cell.poiX - poiRadius - pt(2) : cell.poiX + poiRadius + pt(2),
          y1: cell.poiY,
          x2: poiAnchor === 'end' ? poiTagX + pt(3) : poiTagX - pt(3),
          y2: poiTagY,
          stroke: colors.poiStroke,
          width: tagLeaderWidth,
        },
      );

      const maskHeight = 0.12 * tagSizeFactor;
      const makeMaskRect = (anchor: 'start' | 'end', tagX: number, tagY: number, w: number): RectOp => ({
        kind: 'rect',
        x: anchor === 'end' ? tagX - w - 0.03 : tagX - 0.03,
        y: tagY - 0.06 * tagSizeFactor,
        width: w + 0.06,
        height: maskHeight,
        fill: colors.sheetBg,
      });
      layers.calloutMasks.push(
        makeMaskRect(poaAnchor, poaTagX, poaTagY, poaW),
        makeMaskRect(poiAnchor, poiTagX, poiTagY, poiW),
      );

      layers.calloutLabels.push(
        makeTextOp({
          text: poaLabelText,
          x: poaTagX,
          baselineY: poaTagY + tagBaselineOffset,
          anchor: poaAnchor,
          size: tagSize,
          font: 'sansBold',
          fill: colors.poaStroke,
        }),
        makeTextOp({
          text: poiLabelText,
          x: poiTagX,
          baselineY: poiTagY + tagBaselineOffset,
          anchor: poiAnchor,
          size: tagSize,
          font: 'monoBold',
          fill: colors.poiStroke,
        }),
      );
    } else {
      const tagX = cell.poaX + 0.75 * s;
      const poiLeaderEnd = tagX - pt(3);
      const poiLeaderStart = cell.poiX + poiRadius + pt(2);
      const poiLabelText = `POI (${formatAbsOffset(solution.targetOffsetIn, config.units)} ${
        solution.targetOffsetIn < 0 ? 'LOW' : 'HIGH'
      })`;

      layers.aiming.push(
        {
          kind: 'line',
          x1: cell.poaX + 0.68 * s,
          y1: cell.poaY,
          x2: poiLeaderEnd,
          y2: cell.poaY,
          stroke: colors.poaStroke,
          width: tagLeaderWidth,
        },
        {
          kind: 'line',
          x1: poiLeaderStart,
          y1: cell.poiY,
          x2: poiLeaderEnd,
          y2: cell.poiY,
          stroke: colors.poiStroke,
          width: tagLeaderWidth,
        },
      );

      if (hasClickGrid) {
        layers.calloutMasks.push({
          kind: 'rect',
          x: tagX - 0.03,
          y: cell.poiY - 0.06 * tagSizeFactor,
          width: poiLabelText.length * tagSize * 0.62 + 0.06,
          height: 0.12 * tagSizeFactor,
          fill: colors.sheetBg,
        });
      }

      layers.calloutLabels.push(
        makeTextOp({
          text: 'POA (AIM)',
          x: tagX,
          baselineY: cell.poaY + tagBaselineOffset,
          anchor: 'start',
          size: tagSize,
          font: 'sansBold',
          fill: colors.poaStroke,
        }),
        makeTextOp({
          text: poiLabelText,
          x: tagX,
          baselineY: cell.poiY + tagBaselineOffset,
          anchor: 'start',
          size: tagSize,
          font: 'monoBold',
          fill: colors.poiStroke,
        }),
      );
    }
  }

  return flattenCellLayers(layers);
}

/**
 * The footer holdover table: all cell backgrounds/borders in the background pass,
 * then the title and all cell text labels in the labels pass.
 */
export function emitFooterOps(input: EmitInput): DrawOp[] {
  const { config } = input;
  const ft = input.layout.footerTable;
  if (!ft.visible || ft.columns.length === 0) return [];
  const colors = resolveSheetColors(config);
  const layers = createSheetBandLayers();

  const topY = ft.y + 0.14;
  const rowCount = ft.hasClicks ? 4 : 3;
  const headerRowH = pt(16);
  const rtzLineH = ft.summaryLine ? 0.18 : 0;
  const dataRowH = (ft.height - pt(28) - rtzLineH) / (rowCount - 1);
  const labelColW = 0.88;
  const dataColW = (ft.width - labelColW) / ft.columns.length;
  const cellStroke = pt(0.6);
  const labelInset = pt(5);
  const labelBaselineDelta = pt(2.8);
  const isAlt = input.layout.isAltAmmo;
  const hasWindage = Boolean(ft.hasWindage);
  const rowHeaders = isAlt
    ? ['DISTANCE', hasWindage ? 'ALT POI (V/H)' : 'ALT POI', hasWindage ? 'HOLD (V/H)' : 'HOLD']
    : ['DISTANCE', 'POI OFFSET', 'HOLD'];
  if (ft.hasClicks) {
    rowHeaders.push(isAlt && hasWindage ? 'DIAL (V/H)' : 'DIAL (U/D)');
  }

  layers.labels.push(
    makeTextOp({
      text: ft.title ?? 'HOLDOVER & TRAJECTORY REFERENCE',
      x: ft.x,
      baselineY: topY - pt(4),
      anchor: 'start',
      size: pt(7.5),
      font: 'sansBold',
      fill: colors.ink,
    }),
  );

  for (let r = 0; r < rowCount; r += 1) {
    const rowH = r === 0 ? headerRowH : dataRowH;
    const rowTop = r === 0 ? topY : topY + headerRowH + (r - 1) * dataRowH;
    const rowCenter = rowTop + rowH / 2;

    // Label column cell
    layers.background.push({
      kind: 'rect',
      x: ft.x,
      y: rowTop,
      width: labelColW,
      height: rowH,
      fill: r === 0 ? colors.tableHeaderBg : colors.bannerBg,
      stroke: colors.gridBorder,
      strokeWidth: cellStroke,
    });
    layers.labels.push(
      makeTextOp({
        text: rowHeaders[r],
        x: ft.x + labelInset,
        baselineY: rowCenter + labelBaselineDelta,
        anchor: 'start',
        size: isAlt && hasWindage && r > 0 ? pt(6.2) : pt(6.8),
        font: 'sansBold',
        fill: r === 0 ? colors.white : colors.ink,
      }),
    );

    // Data columns
    for (let c = 0; c < ft.columns.length; c += 1) {
      const col = ft.columns[c];
      const cellX = ft.x + labelColW + c * dataColW;
      layers.background.push({
        kind: 'rect',
        x: cellX,
        y: rowTop,
        width: dataColW,
        height: rowH,
        fill: r === 0 ? colors.tableHeaderBg : col.isZero ? colors.tableZeroBg : colors.sheetBg,
        stroke: colors.gridBorder,
        strokeWidth: cellStroke,
      });

      const colCenterX = ft.x + (labelColW + (c + 0.5) * dataColW);
      let val = '';
      let subVal: string | undefined;
      if (r === 0) {
        val = col.isZero
          ? `${col.distanceLabel}*`
          : isAlt && col.isTarget
            ? `${col.distanceLabel} T`
            : col.distanceLabel;
      } else if (r === 1) {
        val = col.poiLabel;
        subVal = col.poiSubLabel;
      } else if (r === 2) {
        val = col.holdLabel;
        subVal = col.holdSubLabel;
      } else {
        val = col.clicksLabel ?? '-';
        subVal = col.clicksSubLabel;
      }

      const font = r === 0 || col.isZero ? 'monoBold' : 'mono';
      const fill = r === 0 ? colors.white : colors.ink;

      if (subVal) {
        const stackedSize = ft.columns.length > 7 ? pt(5.5) : pt(6.0);
        layers.labels.push(
          makeTextOp({
            text: val,
            x: colCenterX,
            baselineY: rowTop + rowH * 0.34 + stackedSize * 0.34,
            anchor: 'middle',
            size: stackedSize,
            font,
            fill,
          }),
          makeTextOp({
            text: subVal,
            x: colCenterX,
            baselineY: rowTop + rowH * 0.72 + stackedSize * 0.34,
            anchor: 'middle',
            size: stackedSize,
            font,
            fill,
          }),
        );
      } else {
        let size = pt(6.6);
        if (r === 2 && ft.columns.length > 7) {
          size = pt(5.8);
        } else if (r === 0) {
          size = isAlt && val.length > 6 ? pt(6.4) : pt(7.2);
        }

        layers.labels.push(
          makeTextOp({
            text: val,
            x: colCenterX,
            baselineY: rowCenter + size * 0.34,
            anchor: 'middle',
            size,
            font,
            fill,
          }),
        );
      }
    }
  }

  if (ft.summaryLine) {
    layers.labels.push(
      makeTextOp({
        text: ft.summaryLine,
        x: ft.x,
        baselineY: topY + headerRowH + (rowCount - 1) * dataRowH + pt(10),
        anchor: 'start',
        size: pt(7.0),
        font: 'sansBold',
        fill: colors.poiStroke,
      }),
    );
  }

  return flattenBandLayers(layers);
}

/**
 * Full-page sheet background rect, first in painter order, so the preview and
 * the PDF both paint the scheme's paper color (`sheetBg`). On B&W/High-Vis/
 * Heavy this is plain white, matching today's unpainted page.
 */
export function emitBackgroundOps(input: EmitInput): DrawOp[] {
  const colors = resolveSheetColors(input.config);
  return [
    {
      kind: 'rect',
      x: 0,
      y: 0,
      width: input.layout.pageWidthIn,
      height: input.layout.pageHeightIn,
      fill: colors.sheetBg,
    },
  ];
}

/**
 * Canonical whole-sheet op stream in exact painter order:
 * background -> header -> banner -> cells -> footer -> notes.
 */
export function emitTargetOps(input: EmitInput): DrawOp[] {
  return [
    ...emitBackgroundOps(input),
    ...emitHeaderOps(input),
    ...emitBannerOps(input),
    ...input.layout.cells.flatMap((cell) => emitCellOps(input, cell)),
    ...emitFooterOps(input),
    ...emitNotesOps(input),
  ];
}
