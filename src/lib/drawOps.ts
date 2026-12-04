/**
 * The draw-op vocabulary of the one-drawing architecture.
 *
 * The `emit*Ops()` functions produce ordered lists of these operations per
 * sheet section; `TargetPreview.tsx` and `pdfGenerator.ts` are thin
 * interpreters that translate each op to their native calls and nothing else.
 *
 * Coordinate frame (R2/KTD5): all op numbers are physical inches in the
 * layout's top-left origin, y-down space — the same numbers the preview SVG
 * uses. The PDF interpreter converts exactly once, at emit time:
 * xPt = xIn * 72, yPt = pageHeightPt - yIn * 72. Arithmetic inside the emit
 * layer stays inch-first so both surfaces see bit-identical layout numbers.
 *
 * Two documented exceptions carry native units instead of inches:
 *  - dash patterns: the preview side is inches, the PDF side is PDF points,
 *    because dash arrays are pinned exactly in the golden comparison and
 *    must be reproduced bit-for-bit;
 *  - the badge PDF width rule's pad, which is added to a point-space font
 *    measurement.
 *
 * Per-surface divergent values (KD2) travel on the op as `PerSurface` pairs
 * built by the emit layer from `divergenceRegistry.ts`. Interpreters never
 * consult the registry and own no sheet-section values; the only
 * interpreter-resident rule left is the PDF's embedded-font width
 * measurement (KTD4/R14), which receives its coefficients on the op.
 */

import type { BallisticSolution, ClickGridSpec, ColorMode, TargetConfig } from '../types/target';
import { BADGE_WIDTH_COEFFICIENTS, DIVERGENCES } from './divergenceRegistry';
import type { DivergenceContext, DivergenceValue } from './divergenceRegistry';
import type { TargetCell, TargetSheetLayout } from './targetLayout';
import { formatAbsOffset } from './units';

export const PT_PER_IN = 72;

/** Color as PDF float triplets — the single color currency (R1). */
export type RgbTriplet = readonly [number, number, number];

/** Which interpreter is consuming the op. */
export type Surface = 'preview' | 'pdf';

/** A value that the two surfaces render differently (registry-sourced). */
export interface PerSurface<T> {
  readonly preview: T;
  readonly pdf: T;
}

export type Sided<T> = T | PerSurface<T>;

/** Resolve a shared or per-surface value for the consuming interpreter. */
export function pickSided<T>(value: Sided<T>, surface: Surface): T {
  if (typeof value === 'object' && value !== null && 'preview' in value && 'pdf' in value) {
    return (value as PerSurface<T>)[surface];
  }
  return value as T;
}

/**
 * The preview's color rule (R1): a PDF float triplet renders as the exact
 * hex string the pre-refactor preview used — round(t * 255) per channel,
 * lowercase, two digits.
 */
export function tripletToPreviewHex(triplet: RgbTriplet): string {
  const hex = (channel: number) =>
    Math.round(channel * 255)
      .toString(16)
      .padStart(2, '0');
  return `#${hex(triplet[0])}${hex(triplet[1])}${hex(triplet[2])}`;
}

/** Named font roles; each interpreter maps them to its own font stack. */
export type FontRole = 'sans' | 'sansBold' | 'mono' | 'monoBold';

/** Horizontal text placement around the op's x. */
export type TextAnchor = 'start' | 'middle' | 'end';

export interface LineOp {
  kind: 'line';
  /** Endpoints in inches (top-left origin). Positions the two surfaces place
   * differently (e.g. the scale-box ticks hang off box edges that sit at
   * different heights) carry a `PerSurface` pair. */
  x1: Sided<number>;
  y1: Sided<number>;
  x2: Sided<number>;
  y2: Sided<number>;
  stroke: RgbTriplet;
  /** Stroke weight: preview inches, PDF points. */
  width: Sided<number>;
  /** Dash pattern: preview inches, PDF points. */
  dash?: Sided<readonly number[]>;
  opacity?: number;
}

export interface RectOp {
  kind: 'rect';
  /** Top-left corner and size in inches; positions/sizes the two surfaces
   * place differently carry a `PerSurface` pair. */
  x: number;
  y: Sided<number>;
  width: number;
  height: Sided<number>;
  fill?: RgbTriplet;
  stroke?: RgbTriplet;
  /** Stroke weight: preview inches, PDF points. */
  strokeWidth?: Sided<number>;
  /** Dash pattern: preview inches, PDF points. */
  dash?: Sided<readonly number[]>;
  opacity?: number;
  /**
   * Escape hatch for sections whose pre-refactor PDF code computed geometry
   * directly in absolute points (the footer table did: `py(top) - 16 - r·dh`).
   * That float grouping is frozen in the PDF goldens and exceeds the 4-ULP
   * inch-first drift bound when recomputed inch-first, so the PDF interpreter
   * uses these verbatim (like BadgeOp's `padPt`) instead of converting.
   * The preview ignores them and uses `x`/`y`/`width`/`height` as usual.
   */
  pdfX?: number;
  pdfBottomPt?: number;
  pdfHeightPt?: number;
  pdfWidthPt?: number;
}

export interface CircleOp {
  kind: 'circle';
  cx: number;
  cy: number;
  /** Radius in inches (the PDF recipe maps it to drawCircle's `size`); the
   * two surfaces size a few rings differently (the POI inner ring), so `r`
   * may carry a `PerSurface` pair. */
  r: Sided<number>;
  fill?: RgbTriplet;
  stroke?: RgbTriplet;
  /** Stroke weight: preview inches, PDF points. */
  strokeWidth?: Sided<number>;
  /** Dash pattern: preview inches, PDF points (drawCircle's borderDashArray). */
  dash?: Sided<readonly number[]>;
  opacity?: number;
}

/**
 * A closed polygon. Vertices are inches RELATIVE to `origin` so both
 * interpreters reproduce the pre-refactor arithmetic bit-for-bit: the
 * preview renders `origin + vertex` (the legacy `cx, cy - r` template),
 * and the PDF translates by exactly `origin` (through px/py) and emits the
 * vertex values scaled by 72, the same operand stream as the legacy
 * diamond helper's center-anchored `M 0 -r L r 0 … Z` recipe.
 */
export interface PathOp {
  kind: 'path';
  /** Vertices in inches, relative to origin. */
  points: ReadonlyArray<readonly [number, number]>;
  /** Path anchor in inches (top-left origin). */
  origin: readonly [number, number];
  fill?: RgbTriplet;
  stroke?: RgbTriplet;
  /** Stroke weight: preview inches, PDF points. */
  strokeWidth?: Sided<number>;
  opacity?: number;
}

export interface TextOp {
  kind: 'text';
  /** Raw display text. The PDF interpreter sanitizes for WinAnsi (R6); the
   * preview renders the string as-is. Text the two surfaces print
   * differently (the notes lines) carries a `PerSurface` pair. */
  text: Sided<string>;
  /** Anchor x in inches; the horizontal grid labels sit at a surface-specific
   * inset from the cell edge, so `x` may carry a `PerSurface` pair. */
  x: Sided<number>;
  /** Text baseline y in inches (top-left origin); baselines the surfaces
   * place differently carry a `PerSurface` pair. */
  baselineY: Sided<number>;
  anchor: TextAnchor;
  /** Font size: preview inches, PDF inches-converted-to-points on the PDF
   * side is NOT done here — the PDF number is authored in inches too and
   * multiplied by 72 by the PDF interpreter (KTD5). */
  size: Sided<number>;
  font: FontRole;
  /** True when the pre-refactor markup wrote font-weight explicitly even
   * for a regular weight (the footer table did); the preview then emits
   * `font-weight=400` instead of omitting the SVG default. Ignored by the
   * PDF, which gets the weight from the font role. */
  explicitWeight?: boolean;
  fill: RgbTriplet;
  opacity?: number;
  /**
   * Point-space escape hatch for the footer table (see RectOp's fields):
   * absolute PDF-point anchor x / baseline y used verbatim by the PDF
   * interpreter; the preview ignores them and uses `x`/`baselineY`.
   */
  pdfX?: number;
  pdfBaselinePt?: number;
}

/**
 * The mode badge: a filled pill with text, whose WIDTH each surface derives
 * by its own measurement rule (R14). The op carries the rule parameters —
 * the preview's character-count estimate coefficients and clamps, and the
 * PDF's point pad added to the embedded font's measured width. The PDF
 * width measurement itself is the one interpreter-resident rule (KTD4).
 */
export interface BadgeOp {
  kind: 'badge';
  text: string;
  /** Pill top-left in inches; the surfaces sit the pill at slightly
   * different tops, so `top` may carry a `PerSurface` pair. */
  x: number;
  top: Sided<number>;
  height: Sided<number>;
  fontSize: Sided<number>;
  fill: RgbTriplet;
  textFill: RgbTriplet;
  /** Text x inset from the pill's left edge. */
  textInsetX: Sided<number>;
  /** Text baseline below the pill's top edge. */
  textBaseline: Sided<number>;
  /** Preview width rule: min(minWidth, ...) then clamp to maxWidth. */
  previewWidthRule: {
    charWidth: number;
    pad: number;
    minWidth: number;
    maxWidth: number;
  };
  /** PDF width rule: font width of the sanitized text at fontSize + pad. */
  pdfWidthRule: { padPt: number };
  opacity?: number;
}

export type DrawOp = LineOp | RectOp | CircleOp | PathOp | TextOp | BadgeOp;

/**
 * The shared color currency (R1). The preview side renders these triplets
 * through `tripletToPreviewHex()`; both interpreters color every sheet
 * section from here.
 */
export const SHEET_COLORS: Record<
  ColorMode,
  {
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
  }
> = {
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
  },
};

export interface EmitInput {
  config: TargetConfig;
  solution: BallisticSolution;
  layout: TargetSheetLayout;
}

/** Registry numeric read — formula-valued rules need a context the header
 * and notes emit paths never consult. */
function num(value: DivergenceValue): number {
  if (typeof value !== 'number') {
    throw new Error('draw-op emit expects a numeric divergence value');
  }
  return value;
}

/** Registry string read (the notes lines carry per-surface text). */
function text(value: DivergenceValue): string {
  if (typeof value !== 'string') {
    throw new Error('draw-op emit expects a string divergence value');
  }
  return value;
}

/** Registry formula read: evaluate a per-surface rule pair against a context. */
function fnPair(
  entry: { readonly preview: DivergenceValue; readonly pdf: DivergenceValue },
  ctx: DivergenceContext,
): PerSurface<number> {
  if (typeof entry.preview !== 'function' || typeof entry.pdf !== 'function') {
    throw new Error('draw-op emit expects a formula divergence value');
  }
  return { preview: entry.preview(ctx), pdf: entry.pdf(ctx) };
}

/** Registry dash read: "0.04 0.03" / "3 2" strings become numeric arrays. */
function dashArr(value: DivergenceValue): readonly number[] {
  return text(value)
    .split(' ')
    .map(Number);
}

/** Registry numeric-pair read for a per-surface numeric divergence. */
function numPair(
  entry: { readonly preview: DivergenceValue; readonly pdf: DivergenceValue },
): PerSurface<number> {
  return { preview: num(entry.preview), pdf: num(entry.pdf) };
}

/** Registry dash-pair read for a per-surface dash-pattern divergence. */
function dashPair(
  entry: { readonly preview: DivergenceValue; readonly pdf: DivergenceValue },
): PerSurface<readonly number[]> {
  return { preview: dashArr(entry.preview), pdf: dashArr(entry.pdf) };
}

/** Constant dash patterns parsed once. Safe to share across ops: the PDF
 * interpreter copies the array (`[...dashPt]`) before handing it to pdf-lib,
 * and the preview only joins it, so nothing mutates these. */
const OFFSET_LEADER_DASH = dashPair(DIVERGENCES.offsetLeaderDash);
const POI_INNER_DASH = dashPair(DIVERGENCES.poiInnerDash);

/**
 * Header ops in the PDF's grouped emission order (KTD3): title, mode badge,
 * subtitle, scale box rect, quarter ticks, SCALE CHECK label,
 * PRINT-AT-100% caption, bottom divider.
 */
export function emitHeaderOps(input: EmitInput): DrawOp[] {
  const { layout } = input;
  const hdr = layout.header;
  const colors = SHEET_COLORS[input.config.colorMode];
  const D = DIVERGENCES;
  const sbLeftX = hdr.x + hdr.width - hdr.scaleBoxWidthIn;

  const ops: DrawOp[] = [
    {
      kind: 'text',
      text: hdr.title,
      x: hdr.x,
      baselineY: {
        preview: hdr.y + num(D.titleBaseline.preview),
        pdf: hdr.y + num(D.titleBaseline.pdf),
      },
      anchor: 'start',
      size: numPair(D.titleSize),
      font: 'sansBold',
      fill: colors.ink,
    },
    {
      kind: 'badge',
      text: hdr.modeBadge,
      x: hdr.x,
      top: {
        preview: hdr.y + num(D.badgeTop.preview),
        pdf: hdr.y + num(D.badgeTop.pdf),
      },
      height: numPair(D.badgeHeight),
      fontSize: numPair(D.badgeFontSize),
      fill: colors.tableHeaderBg,
      textFill: colors.white,
      textInsetX: numPair(D.badgeTextInset),
      textBaseline: numPair(D.badgeTextBaseline),
      previewWidthRule: {
        charWidth: BADGE_WIDTH_COEFFICIENTS.previewCharWidth,
        pad: BADGE_WIDTH_COEFFICIENTS.previewPad,
        minWidth: BADGE_WIDTH_COEFFICIENTS.previewMinWidth,
        maxWidth: hdr.width - 2.1,
      },
      pdfWidthRule: { padPt: BADGE_WIDTH_COEFFICIENTS.pdfPadPt },
    },
    {
      kind: 'text',
      text: hdr.subtitle,
      x: hdr.x,
      baselineY: {
        preview: hdr.y + num(D.subtitleBaseline.preview),
        pdf: hdr.y + num(D.subtitleBaseline.pdf),
      },
      anchor: 'start',
      size: numPair(D.subtitleSize),
      font: 'sans',
      fill: colors.muted,
    },
    {
      kind: 'rect',
      x: sbLeftX,
      y: { preview: hdr.y + num(D.scaleBoxTop.preview), pdf: hdr.y + num(D.scaleBoxTop.pdf) },
      width: hdr.scaleBoxWidthIn,
      height: numPair(D.scaleBoxHeight),
      fill: colors.white,
      stroke: colors.ink,
      strokeWidth: numPair(D.scaleBoxBorderWidth),
    },
  ];

  // Quarter ticks hang from the (surface-dependent) box bottom
  const pBottom = hdr.y + num(D.scaleBoxTickBottom.preview);
  const fBottom = hdr.y + num(D.scaleBoxTickBottom.pdf);
  for (let i = 1; i <= 3; i += 1) {
    const tx = sbLeftX + (hdr.scaleBoxWidthIn * i) / 4;
    const midTick = i === 2;
    const pTickH = num(midTick ? D.scaleBoxTickMidHeight.preview : D.scaleBoxTickQuarterHeight.preview);
    const fTickH = num(midTick ? D.scaleBoxTickMidHeight.pdf : D.scaleBoxTickQuarterHeight.pdf);
    ops.push({
      kind: 'line',
      x1: tx,
      x2: tx,
      y1: { preview: pBottom, pdf: fBottom },
      y2: { preview: pBottom - pTickH, pdf: fBottom - fTickH },
      stroke: colors.ink,
      width: numPair(D.scaleBoxTickWidth),
    });
  }

  ops.push(
    {
      kind: 'text',
      text: hdr.scaleBoxLabel,
      x: hdr.x + hdr.width,
      baselineY: {
        preview: hdr.y + num(D.scaleBoxLabelBaseline.preview),
        pdf: hdr.y + num(D.scaleBoxLabelBaseline.pdf),
      },
      anchor: 'end',
      size: numPair(D.scaleBoxLabelSize),
      font: 'sansBold',
      fill: colors.ink,
    },
    {
      kind: 'text',
      text: 'PRINT AT 100% / ACTUAL SIZE',
      x: hdr.x + hdr.width,
      baselineY: {
        preview: hdr.y + num(D.scaleBoxCaptionBaseline.preview),
        pdf: hdr.y + num(D.scaleBoxCaptionBaseline.pdf),
      },
      anchor: 'end',
      size: numPair(D.scaleBoxCaptionSize),
      font: 'sansBold',
      fill: colors.muted,
    },
    {
      kind: 'line',
      x1: hdr.x,
      y1: hdr.y + hdr.height,
      x2: hdr.x + hdr.width,
      y2: hdr.y + hdr.height,
      stroke: colors.ink,
      width: numPair(D.headerDividerWidth),
    },
  );
  return ops;
}

/** The bottom fill-in notes line and the bottom-right label. */
export function emitNotesOps(input: EmitInput): DrawOp[] {
  const nl = input.layout.notesLine;
  const colors = SHEET_COLORS[input.config.colorMode];
  const D = DIVERGENCES;
  return [
    {
      kind: 'text',
      text: { preview: text(D.notesLineText.preview), pdf: text(D.notesLineText.pdf) },
      x: nl.x,
      baselineY: nl.y + 0.14,
      anchor: 'start',
      size: numPair(D.notesSizes),
      font: 'sans',
      fill: colors.muted,
    },
    {
      kind: 'text',
      text: { preview: text(D.notesRightText.preview), pdf: text(D.notesRightText.pdf) },
      x: nl.x + nl.width,
      baselineY: nl.y + 0.25,
      anchor: 'end',
      size: numPair(D.notesRightSize),
      font: 'sans',
      fill: colors.muted,
    },
  ];
}

/** Diamond vertices relative to the op origin: top, right, bottom, left. */
function diamondPts(r: number): Array<[number, number]> {
  return [
    [0, -r],
    [r, 0],
    [0, r],
    [-r, 0],
  ];
}

function emitClickCalibratedGridOps(opts: {
  ops: DrawOp[];
  cell: TargetCell;
  isOffsetZero: boolean;
  clickGrid: ClickGridSpec;
  colors: (typeof SHEET_COLORS)[ColorMode];
}): void {
  const { ops, cell, isOffsetZero, clickGrid, colors } = opts;
  const top = cell.y;
  const bottom = cell.y + cell.height;
  const left = cell.x;
  const right = cell.x + cell.width;
  const step = clickGrid.gridStepIn;
  const borderEps = 0.02;
  const labelSize = 0.075;
  const minorWidth = 0.006;
  const majorWidth = 0.012;

  const formatClickLabel = (clicks: number) =>
    clicks === 0 ? '0c' : `${clicks > 0 ? '+' : ''}${clicks}c`;

  // Vertical grid lines radiating from gridCenterX
  const iMin = -Math.floor((cell.gridCenterX - left - borderEps) / step);
  const iMax = Math.floor((right - cell.gridCenterX - borderEps) / step);
  const hasVerticalStrideMatch = (() => {
    for (let i = iMin; i <= iMax; i += 1) {
      if (i === 0 || i % clickGrid.labelStepSquares !== 0) continue;
      const gx = cell.gridCenterX + i * step;
      if (gx >= left + 0.22 && gx <= right - 0.22) return true;
    }
    return false;
  })();
  const vLabelStride = hasVerticalStrideMatch ? clickGrid.labelStepSquares : 1;

  // Pass 1: all vertical and horizontal grid lines (no labels yet so lines never strike through masks)
  for (let i = iMin; i <= iMax; i += 1) {
    const gx = cell.gridCenterX + i * step;
    const isZero = i === 0;
    const isMajor = isZero || i % clickGrid.majorStepSquares === 0;
    ops.push({
      kind: 'line',
      x1: gx,
      y1: top,
      x2: gx,
      y2: bottom,
      stroke: isMajor ? colors.gridAxis : colors.gridLine,
      width: isMajor ? majorWidth : minorWidth,
    });
  }

  // Horizontal grid lines radiating from POI (in Offset mode) or cell center (in Direct mode)
  const originY = isOffsetZero ? cell.poiY : cell.gridCenterY;
  const jMin = -Math.floor((bottom - originY - borderEps) / step);
  const jMax = Math.floor((originY - top - borderEps) / step);
  const hasHorizontalStrideMatch = (() => {
    for (let j = jMin; j <= jMax; j += 1) {
      if (j === 0 || j % clickGrid.labelStepSquares !== 0) continue;
      const gy = originY - j * step;
      if (gy >= top + 0.14 && gy <= bottom - 0.16) return true;
    }
    return false;
  })();
  const hLabelStride = hasHorizontalStrideMatch ? clickGrid.labelStepSquares : 1;

  for (let j = jMin; j <= jMax; j += 1) {
    const gy = originY - j * step;
    const isZero = j === 0;
    const isMajor = isZero || j % clickGrid.majorStepSquares === 0;
    ops.push({
      kind: 'line',
      x1: left,
      y1: gy,
      x2: right,
      y2: gy,
      stroke: isMajor ? colors.gridAxis : colors.gridLine,
      width: isMajor ? majorWidth : minorWidth,
    });
  }

  // Pass 2: masked click-count labels on top of all grid lines
  for (let i = iMin; i <= iMax; i += 1) {
    const gx = cell.gridCenterX + i * step;
    if (i !== 0 && i % vLabelStride === 0 && gx >= left + 0.22 && gx <= right - 0.22) {
      const label = formatClickLabel(i * clickGrid.clicksPerSquare);
      const maskW = label.length * 0.046 + 0.04;
      ops.push(
        {
          kind: 'rect',
          x: gx - maskW / 2,
          y: bottom - 0.115,
          width: maskW,
          height: 0.085,
          fill: colors.white,
        },
        {
          kind: 'text',
          text: label,
          x: gx,
          baselineY: bottom - 0.05,
          anchor: 'middle',
          size: labelSize,
          font: 'mono',
          fill: colors.muted,
        },
      );
    }
  }

  for (let j = jMin; j <= jMax; j += 1) {
    const gy = originY - j * step;
    const isZero = j === 0;
    const shouldLabel =
      ((isOffsetZero && isZero) || (j !== 0 && j % hLabelStride === 0)) &&
      gy >= top + 0.14 &&
      gy <= bottom - 0.16;
    if (shouldLabel) {
      const label = formatClickLabel(j * clickGrid.clicksPerSquare);
      const labelX = left + 0.05;
      const maskW = label.length * 0.046 + 0.04;
      ops.push(
        {
          kind: 'rect',
          x: labelX - 0.015,
          y: gy - 0.04,
          width: maskW,
          height: 0.085,
          fill: colors.white,
        },
        {
          kind: 'text',
          text: label,
          x: labelX,
          baselineY: gy + 0.025,
          anchor: 'start',
          size: labelSize,
          font: isZero ? 'monoBold' : 'mono',
          fill: isZero ? colors.poiStroke : colors.muted,
        },
      );
    }
  }
}

/**
 * Ops for one target cell in the PDF's grouped emission order (KTD3):
 * cell label, vertical grid lines with their labels, horizontal grid lines
 * with theirs, the two half-grid tick passes, the border, and the aiming
 * geometry. Several strokes run their endpoints in opposite directions on
 * the two surfaces (the PDF draws verticals bottom-to-top, and the top/bottom
 * alignment ticks and both vertical crosshair halves flip); those carry
 * per-surface endpoints so each golden stays byte-faithful.
 */
export function emitCellOps(input: EmitInput, cell: TargetCell): DrawOp[] {
  const { config, layout, solution } = input;
  const colors = SHEET_COLORS[config.colorMode];
  const D = DIVERGENCES;
  const s = cell.symbolScale;
  const top = cell.y;
  const bottom = cell.y + cell.height;
  const left = cell.x;
  const right = cell.x + cell.width;
  const ops: DrawOp[] = [];

  if (config.layoutMode !== 'single') {
    ops.push({
      kind: 'text',
      text: cell.label,
      x: cell.x,
      baselineY: {
        preview: cell.y + num(D.cellLabelBaseline.preview),
        pdf: cell.y + num(D.cellLabelBaseline.pdf),
      },
      anchor: 'start',
      size: numPair(D.cellLabelSize),
      font: 'sansBold',
      fill: colors.muted,
    });
  }

  const isClickTemplate = layout.templateId === 'click-calibrated' && layout.clickGrid !== null;

  if (isClickTemplate && layout.clickGrid) {
    emitClickCalibratedGridOps({
      ops,
      cell,
      isOffsetZero: layout.isOffsetZero,
      clickGrid: layout.clickGrid,
      colors,
    });
  } else {
    const gridLabel = (k: number) =>
      config.units === 'metric'
        ? `${k > 0 ? '+' : ''}${(k * 2.5).toFixed(1)}`
        : `${k > 0 ? '+' : ''}${k}"`;

    // Vertical grid lines and their bottom labels
    const maxColInt = Math.floor(cell.halfCols);
    for (let i = -maxColInt; i <= maxColInt; i += 1) {
      const gx = cell.gridCenterX + i * cell.gridStepIn;
      const isAxis = i === 0;
      const isOnBorder =
        Math.abs(i - cell.halfCols) < 0.01 || Math.abs(i + cell.halfCols) < 0.01;
      if (!isOnBorder) {
        ops.push({
          kind: 'line',
          x1: gx,
          y1: { preview: top, pdf: bottom },
          x2: gx,
          y2: { preview: bottom, pdf: top },
          stroke: isAxis ? colors.gridAxis : colors.gridLine,
          width: {
            preview: num(isAxis ? D.axisLineWidth.preview : D.gridLineWidth.preview),
            pdf: num(isAxis ? D.axisLineWidth.pdf : D.gridLineWidth.pdf),
          },
        });
        if (i !== 0) {
          ops.push({
            kind: 'text',
            text: gridLabel(i),
            x: gx,
            baselineY: {
              preview: bottom + num(D.gridVLabelOffset.preview),
              pdf: bottom + num(D.gridVLabelOffset.pdf),
            },
            anchor: 'middle',
            size: numPair(D.gridLabelSize),
            font: 'mono',
            fill: colors.muted,
          });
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
        ops.push({
          kind: 'line',
          x1: left,
          y1: gy,
          x2: right,
          y2: gy,
          stroke: isAxis ? colors.gridAxis : colors.gridLine,
          width: {
            preview: num(isAxis ? D.axisLineWidth.preview : D.gridLineWidth.preview),
            pdf: num(isAxis ? D.axisLineWidth.pdf : D.gridLineWidth.pdf),
          },
        });
        if (j !== 0) {
          ops.push({
            kind: 'text',
            text: gridLabel(j),
            x: { preview: left + num(D.gridHLabelInset.preview), pdf: left + num(D.gridHLabelInset.pdf) },
            baselineY: {
              preview: gy + num(D.gridHLabelBaseline.preview),
              pdf: gy + num(D.gridHLabelBaseline.pdf),
            },
            anchor: 'start',
            size: numPair(D.gridLabelSize),
            font: 'mono',
            fill: colors.muted,
          });
        }
      }
    }

    // Half-grid ticks along the center vertical axis (horizontal marks)
    const tickHalf = numPair(D.halfTickLength);
    for (let j = -maxRowInt; j <= maxRowInt; j += 1) {
      const midY = cell.gridCenterY - (j + 0.5) * cell.gridStepIn;
      if (midY > cell.y + 0.05 && midY < cell.y + cell.height - 0.05) {
        ops.push({
          kind: 'line',
          x1: { preview: cell.gridCenterX - tickHalf.preview, pdf: cell.gridCenterX - tickHalf.pdf },
          y1: midY,
          x2: { preview: cell.gridCenterX + tickHalf.preview, pdf: cell.gridCenterX + tickHalf.pdf },
          y2: midY,
          stroke: colors.gridAxis,
          width: numPair(D.halfTickWidth),
        });
      }
    }

    // Half-grid ticks along the center horizontal axis (vertical marks)
    for (let i = -maxColInt; i <= maxColInt; i += 1) {
      const midX = cell.gridCenterX + (i + 0.5) * cell.gridStepIn;
      if (midX > cell.x + 0.05 && midX < cell.x + cell.width - 0.05) {
        ops.push({
          kind: 'line',
          x1: midX,
          y1: {
            preview: cell.gridCenterY - tickHalf.preview,
            pdf: cell.gridCenterY + tickHalf.pdf,
          },
          x2: midX,
          y2: {
            preview: cell.gridCenterY + tickHalf.preview,
            pdf: cell.gridCenterY - tickHalf.pdf,
          },
          stroke: colors.gridAxis,
          width: numPair(D.halfTickWidth),
        });
      }
    }
  }

  // Grid outer border
  ops.push({
    kind: 'rect',
    x: cell.x,
    y: cell.y,
    width: cell.width,
    height: cell.height,
    stroke: colors.gridBorder,
    strokeWidth: numPair(D.gridBorderWidth),
  });

  if (!layout.isOffsetZero) {
    // Direct zero: reference rings, precision diamond, micro crosshair,
    // 12/3/6/9 alignment ticks.
    if (cell.halfCols >= 2 && cell.halfRows >= 2) {
      ops.push({
        kind: 'circle',
        cx: cell.poaX,
        cy: cell.poaY,
        r: 1.0,
        stroke: colors.gridAxis,
        strokeWidth: numPair(D.poaOuterRingWidth),
      });
    }
    ops.push({
      kind: 'circle',
      cx: cell.poaX,
      cy: cell.poaY,
      r: 0.5,
      stroke: colors.poaStroke,
      strokeWidth: numPair(D.poaInnerRingWidth),
    });
    ops.push({
      kind: 'path',
      points: diamondPts(0.38 * s),
      origin: [cell.poaX, cell.poaY],
      fill: colors.poaFill,
      stroke: colors.poaStroke,
      strokeWidth: numPair(D.poaInnerRingWidth),
    });
    ops.push({
      kind: 'path',
      points: diamondPts(0.16 * s),
      origin: [cell.poaX, cell.poaY],
      fill: colors.white,
    });
    const micro = 0.06 * s;
    ops.push({
      kind: 'line',
      x1: cell.poaX - micro,
      y1: cell.poaY,
      x2: cell.poaX + micro,
      y2: cell.poaY,
      stroke: colors.poaStroke,
      width: numPair(D.poaCrossWidth),
    });
    ops.push({
      kind: 'line',
      x1: cell.poaX,
      y1: { preview: cell.poaY - micro, pdf: cell.poaY + micro },
      x2: cell.poaX,
      y2: { preview: cell.poaY + micro, pdf: cell.poaY - micro },
      stroke: colors.poaStroke,
      width: numPair(D.poaCrossWidth),
    });
    ops.push(
      {
        kind: 'line',
        x1: cell.poaX - 0.75 * s,
        y1: cell.poaY,
        x2: cell.poaX - 0.45 * s,
        y2: cell.poaY,
        stroke: colors.poaStroke,
        width: numPair(D.poaAlignmentTickWidth),
      },
      {
        kind: 'line',
        x1: cell.poaX + 0.45 * s,
        y1: cell.poaY,
        x2: cell.poaX + 0.75 * s,
        y2: cell.poaY,
        stroke: colors.poaStroke,
        width: numPair(D.poaAlignmentTickWidth),
      },
      {
        kind: 'line',
        x1: cell.poaX,
        y1: { preview: cell.poaY - 0.75 * s, pdf: cell.poaY - 0.45 * s },
        x2: cell.poaX,
        y2: { preview: cell.poaY - 0.45 * s, pdf: cell.poaY - 0.75 * s },
        stroke: colors.poaStroke,
        width: numPair(D.poaAlignmentTickWidth),
      },
      {
        kind: 'line',
        x1: cell.poaX,
        y1: { preview: cell.poaY + 0.45 * s, pdf: cell.poaY + 0.75 * s },
        x2: cell.poaX,
        y2: { preview: cell.poaY + 0.75 * s, pdf: cell.poaY + 0.45 * s },
        stroke: colors.poaStroke,
        width: numPair(D.poaAlignmentTickWidth),
      },
    );
  } else {
    // Offset zero: POA diamond with wings, POI double-ring, callout tags.
    const compactOffset = Math.abs(cell.poiY - cell.poaY) < 0.65;
    const offsetScale = compactOffset ? s * 0.78 : s;
    const ctx: DivergenceContext = {
      poaX: cell.poaX,
      poaY: cell.poaY,
      poiX: cell.poiX,
      poiY: cell.poiY,
      s,
      offsetScale,
      poiRadius: 0.26 * offsetScale,
    };
    ops.push({
      kind: 'line',
      x1: cell.poaX,
      y1: cell.poaY,
      x2: cell.poiX,
      y2: cell.poiY,
      stroke: colors.muted,
      width: numPair(D.offsetLeaderWidth),
      dash: OFFSET_LEADER_DASH,
    });
    ops.push({
      kind: 'path',
      points: diamondPts(0.3 * offsetScale),
      origin: [cell.poaX, cell.poaY],
      fill: colors.poaFill,
      stroke: colors.poaStroke,
      strokeWidth: numPair(D.poaInnerRingWidth),
    });
    ops.push({
      kind: 'path',
      points: diamondPts(0.13 * offsetScale),
      origin: [cell.poaX, cell.poaY],
      fill: colors.white,
    });
    ops.push(
      {
        kind: 'line',
        x1: cell.poaX - 0.62 * s,
        y1: cell.poaY,
        x2: {
          preview: cell.poaX - 0.3 * offsetScale - num(D.offsetWingInnerGap.preview),
          pdf: cell.poaX - 0.3 * offsetScale - num(D.offsetWingInnerGap.pdf),
        },
        y2: cell.poaY,
        stroke: colors.poaStroke,
        width: numPair(D.offsetWingWidth),
      },
      {
        kind: 'line',
        x1: {
          preview: cell.poaX + 0.3 * offsetScale + num(D.offsetWingInnerGap.preview),
          pdf: cell.poaX + 0.3 * offsetScale + num(D.offsetWingInnerGap.pdf),
        },
        y1: cell.poaY,
        x2: cell.poaX + 0.62 * s,
        y2: cell.poaY,
        stroke: colors.poaStroke,
        width: numPair(D.offsetWingWidth),
      },
    );
    ops.push({
      kind: 'circle',
      cx: cell.poiX,
      cy: cell.poiY,
      r: 0.26 * offsetScale,
      fill: colors.white,
      stroke: colors.poiStroke,
      strokeWidth: numPair(D.poiOuterRingWidth),
    });
    ops.push({
      kind: 'circle',
      cx: cell.poiX,
      cy: cell.poiY,
      r: fnPair(D.poiInnerRingRadius, ctx),
      stroke: colors.poiStroke,
      strokeWidth: numPair(D.poiInnerRingWidth),
      dash: POI_INNER_DASH,
    });
    const crossHalf = fnPair(D.poiCrossHalfLength, ctx);
    ops.push({
      kind: 'line',
      x1: { preview: cell.poiX - crossHalf.preview, pdf: cell.poiX - crossHalf.pdf },
      y1: cell.poiY,
      x2: { preview: cell.poiX + crossHalf.preview, pdf: cell.poiX + crossHalf.pdf },
      y2: cell.poiY,
      stroke: colors.poiStroke,
      width: numPair(D.poiCrossWidth),
    });
    ops.push({
      kind: 'line',
      x1: cell.poiX,
      y1: { preview: cell.poiY - crossHalf.preview, pdf: cell.poiY + crossHalf.pdf },
      x2: cell.poiX,
      y2: { preview: cell.poiY + crossHalf.preview, pdf: cell.poiY - crossHalf.pdf },
      stroke: colors.poiStroke,
      width: numPair(D.poiCrossWidth),
    });
    const tagSizeFactor = Math.max(0.85, s);
    const tagX = cell.poaX + 0.75 * s;
    const poiLeaderEnd = fnPair(D.poiLeaderEnd, ctx);
    const poiLabelText = `POI (${formatAbsOffset(solution.targetOffsetIn, config.units)} ${
      solution.targetOffsetIn < 0 ? 'LOW' : 'HIGH'
    })`;
    const poiLabelSize = num(D.tagSizeCoef.preview) * tagSizeFactor;
    if (isClickTemplate) {
      ops.push({
        kind: 'rect',
        x: tagX - 0.03,
        y: cell.poiY - 0.06 * tagSizeFactor,
        width: poiLabelText.length * poiLabelSize * 0.62 + 0.06,
        height: 0.12 * tagSizeFactor,
        fill: colors.white,
      });
    }
    ops.push(
      {
        kind: 'text',
        text: 'POA (AIM)',
        x: tagX,
        baselineY: {
          preview: cell.poaY + num(D.tagBaseline.preview),
          pdf: cell.poaY + num(D.tagBaseline.pdf),
        },
        anchor: 'start',
        size: {
          preview: num(D.tagSizeCoef.preview) * tagSizeFactor,
          pdf: num(D.tagSizeCoef.pdf) * tagSizeFactor,
        },
        font: 'sansBold',
        fill: colors.poaStroke,
      },
      {
        kind: 'text',
        text: poiLabelText,
        x: tagX,
        baselineY: {
          preview: cell.poiY + num(D.tagBaseline.preview),
          pdf: cell.poiY + num(D.tagBaseline.pdf),
        },
        anchor: 'start',
        size: {
          preview: num(D.tagSizeCoef.preview) * tagSizeFactor,
          pdf: num(D.tagSizeCoef.pdf) * tagSizeFactor,
        },
        font: 'monoBold',
        fill: colors.poiStroke,
      },
      {
        kind: 'line',
        x1: cell.poaX + 0.68 * s,
        y1: cell.poaY,
        x2: poiLeaderEnd,
        y2: cell.poaY,
        stroke: colors.poaStroke,
        width: numPair(D.tagLeaderWidth),
      },
      {
        kind: 'line',
        x1: fnPair(D.poiLeaderStart, ctx),
        y1: cell.poiY,
        x2: poiLeaderEnd,
        y2: cell.poiY,
        stroke: colors.poiStroke,
        width: numPair(D.tagLeaderWidth),
      },
    );
  }

  return ops;
}

/**
 * The instruction banner: background box, primary bold line, secondary
 * muted line, in that order right after the header.
 */
export function emitBannerOps(input: EmitInput): DrawOp[] {
  const { config } = input;
  const ban = input.layout.instructionBanner;
  const colors = SHEET_COLORS[config.colorMode];
  const D = DIVERGENCES;
  // The legacy PDF anchored banner text at `px(ban.x) + 8`, a point-space
  // sum; carry it verbatim (see the RectOp/TextOp pdf* escape hatch) rather
  // than inch-first through px().
  const textXPt = ban.x * PT_PER_IN + 8;
  return [
    {
      kind: 'rect',
      x: ban.x,
      y: ban.y,
      width: ban.width,
      height: ban.height,
      fill: colors.bannerBg,
      stroke: colors.bannerBorder,
      strokeWidth: numPair(D.bannerBorderWidth),
    },
    {
      kind: 'text',
      text: ban.primaryText,
      x: ban.x + num(D.bannerTextInset.preview),
      baselineY: ban.y + 0.18,
      anchor: 'start',
      size: numPair(D.bannerPrimarySize),
      font: 'sansBold',
      fill: colors.ink,
      pdfX: textXPt,
    },
    {
      kind: 'text',
      text: ban.secondaryText,
      x: ban.x + num(D.bannerTextInset.preview),
      baselineY: ban.y + 0.35,
      anchor: 'start',
      size: numPair(D.bannerSecondarySize),
      font: 'sans',
      fill: colors.muted,
      pdfX: textXPt,
    },
  ];
}

/**
 * The footer holdover table: title, then per row the label cell and its
 * text, then each data cell.
 */
export function emitFooterOps(input: EmitInput): DrawOp[] {
  const { config } = input;
  const ft = input.layout.footerTable;
  if (!ft.visible || ft.columns.length === 0) return [];
  const colors = SHEET_COLORS[config.colorMode];
  const D = DIVERGENCES;

  const topY = ft.y + 0.14;
  const rowCount = ft.hasClicks ? 4 : 3;
  const headerRowHPt = 16;
  // Pre-refactor PDF footer geometry, in absolute points, kept verbatim
  // (KD2): the frozen goldens pin these float groupings, and recomputing
  // them inch-first drifts past the sanctioned 4-ULP bound. They travel on
  // the ops via the pdf*Pt escape hatch (see RectOp); the preview ignores
  // them and uses the inch values below.
  const toPt = (inches: number) => inches * PT_PER_IN;
  const pageHPt = input.layout.pageHeightIn * PT_PER_IN;
  const pyPt = (inches: number) => pageHPt - toPt(inches);
  const labelColWPt = toPt(0.88);
  const dataColWPt = (toPt(ft.width) - labelColWPt) / ft.columns.length;
  const dataRowHPt = (toPt(ft.height) - headerRowHPt - 12) / (rowCount - 1);
  const tableTopYPt = pyPt(ft.y + 0.14);

  const ops: DrawOp[] = [
    {
      kind: 'text',
      text: 'HOLDOVER & TRAJECTORY REFERENCE',
      x: ft.x,
      baselineY: {
        preview: ft.y + num(D.footerTitleBaseline.preview),
        pdf: ft.y + num(D.footerTitleBaseline.pdf),
      },
      anchor: 'start',
      size: numPair(D.footerTitleSize),
      font: 'sansBold',
      fill: colors.ink,
      pdfX: toPt(ft.x),
      pdfBaselinePt: tableTopYPt + 4,
    },
  ];

  const labelColW = 0.88;
  const dataColW = (ft.width - labelColW) / ft.columns.length;
  const rowHeaders = ft.hasClicks
    ? ['DISTANCE', 'POI OFFSET', 'HOLD', 'DIAL (U/D)']
    : ['DISTANCE', 'POI OFFSET', 'HOLD'];
  const headerRowH = numPair(D.footerHeaderRowHeight);
  // Data-row height = (table height - slack) / (rows - 1). See the
  // footerDataRowSlack registry entry: the preview slack excludes the
  // header row (subtracted here) and the PDF slack already folds it in.
  const dataRowH = {
    preview:
      (ft.height - num(D.footerDataRowSlack.preview) - headerRowH.preview) / (rowCount - 1),
    pdf: (ft.height - num(D.footerDataRowSlack.pdf)) / (rowCount - 1),
  };
  const cellStroke = numPair(D.footerCellStrokeWidth);
  const labelInset = numPair(D.footerRowLabelInset);
  // The registry stores the row-label centering delta in the PDF's
  // bottom-left frame; top-down it flips sign.
  const labelBaseline = {
    preview: num(D.footerRowLabelBaseline.preview),
    pdf: -num(D.footerRowLabelBaseline.pdf),
  };

  for (let r = 0; r < rowCount; r += 1) {
    const rowH = r === 0 ? headerRowH : dataRowH;
    const rhPt = r === 0 ? headerRowHPt : dataRowHPt;
    const rowBottomPt =
      r === 0 ? tableTopYPt - headerRowHPt : tableTopYPt - headerRowHPt - r * dataRowHPt;
    const rowTop = {
      preview: r === 0 ? topY : topY + headerRowH.preview + (r - 1) * dataRowH.preview,
      pdf: r === 0 ? topY : topY + headerRowH.pdf + (r - 1) * dataRowH.pdf,
    };
    const rowCenter = {
      preview: rowTop.preview + rowH.preview / 2,
      pdf: rowTop.pdf + rowH.pdf / 2,
    };

    // Label column cell
    ops.push({
      kind: 'rect',
      x: ft.x,
      y: rowTop,
      width: labelColW,
      height: rowH,
      fill: r === 0 ? colors.tableHeaderBg : colors.bannerBg,
      stroke: colors.gridBorder,
      strokeWidth: cellStroke,
      pdfX: toPt(ft.x),
      pdfBottomPt: rowBottomPt,
      pdfHeightPt: rhPt,
      pdfWidthPt: labelColWPt,
    });
    ops.push({
      kind: 'text',
      text: rowHeaders[r],
      x: { preview: ft.x + labelInset.preview, pdf: ft.x + labelInset.pdf },
      pdfX: toPt(ft.x) + 5,
      pdfBaselinePt: rowBottomPt + rhPt / 2 - 2.8,
      baselineY: {
        preview: rowCenter.preview + labelBaseline.preview,
        pdf: rowCenter.pdf + labelBaseline.pdf,
      },
      anchor: 'start',
      size: numPair(D.footerRowLabelSize),
      font: 'sansBold',
      fill: r === 0 ? colors.white : colors.ink,
    });

    // Data columns
    for (let c = 0; c < ft.columns.length; c += 1) {
      const col = ft.columns[c];
      const cellX = ft.x + labelColW + c * dataColW;
      ops.push({
        kind: 'rect',
        x: cellX,
        y: rowTop,
        width: dataColW,
        height: rowH,
        fill:
          r === 0 ? colors.tableHeaderBg : col.isZero ? colors.tableZeroBg : colors.white,
        stroke: colors.gridBorder,
        strokeWidth: cellStroke,
        pdfX: toPt(ft.x) + labelColWPt + c * dataColWPt,
        pdfBottomPt: rowBottomPt,
        pdfHeightPt: rhPt,
        pdfWidthPt: dataColWPt,
      });

      let val = '';
      if (r === 0) val = col.isZero ? `${col.distanceLabel}*` : col.distanceLabel;
      else if (r === 1) val = col.poiLabel;
      else if (r === 2) val = col.holdLabel;
      else val = col.clicksLabel ?? '-';

      const size =
        r === 2 && ft.columns.length > 7
          ? numPair(D.footerSmallHoldSize)
          : r === 0
            ? numPair(D.footerHeaderCellSize)
            : numPair(D.footerDataFontSizes);

      ops.push({
        kind: 'text',
        text: val,
        x: cellX + dataColW / 2,
        baselineY: {
          preview: rowCenter.preview + size.preview * 0.34,
          pdf: rowCenter.pdf + size.pdf * 0.34,
        },
        anchor: 'middle',
        size,
        font: r === 0 || col.isZero ? 'monoBold' : 'mono',
        // The legacy footer wrote font-weight even on regular cells.
        explicitWeight: true,
        fill: r === 0 ? colors.white : colors.ink,
        pdfX: toPt(ft.x) + labelColWPt + c * dataColWPt + dataColWPt / 2,
        pdfBaselinePt:
          rowBottomPt + rhPt / 2 - size.pdf * PT_PER_IN * 0.34,
      });
    }
  }

  return ops;
}

/**
 * Sheet-wide convenience entry: header, notes, cells, then footer table, in
 * that fixed order. (The production interpreters compose these section
 * emitters directly, in the same order plus the banner.)
 */
export function emitTargetOps(input: EmitInput): DrawOp[] {
  return [
    ...emitHeaderOps(input),
    ...emitNotesOps(input),
    ...input.layout.cells.flatMap((cell) => emitCellOps(input, cell)),
    ...emitFooterOps(input),
  ];
}
