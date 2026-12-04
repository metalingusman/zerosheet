/**
 * The draw-op vocabulary of the one-drawing architecture.
 *
 * `emitTargetOps()` produces one ordered list of these operations for a
 * sheet; `TargetPreview.tsx` and `pdfGenerator.ts` are thin interpreters that
 * translate each op to their native calls and nothing else. The header and
 * notes sections are migrated (U3); the instruction banner, cells, and footer
 * table still run their legacy drawing code, and each later migration step
 * appends its section's ops here and deletes the matching legacy code.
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

import type { BallisticSolution, ColorMode, TargetConfig } from '../types/target';
import { BADGE_WIDTH_COEFFICIENTS, DIVERGENCES } from './divergenceRegistry';
import type { DivergenceValue } from './divergenceRegistry';
import type { TargetSheetLayout } from './targetLayout';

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
}

export interface CircleOp {
  kind: 'circle';
  cx: number;
  cy: number;
  /** Radius in inches (the PDF recipe maps it to drawCircle's `size`). */
  r: number;
  fill?: RgbTriplet;
  stroke?: RgbTriplet;
  /** Stroke weight: preview inches, PDF points. */
  strokeWidth?: Sided<number>;
  /** Dash pattern: preview inches, PDF points (drawCircle's borderDashArray). */
  dash?: Sided<readonly number[]>;
  opacity?: number;
}

/**
 * A closed polygon. The PDF interpreter builds the same relative
 * `drawSvgPath` template the pre-refactor diamond helper used, with the
 * first point as the path origin.
 */
export interface PathOp {
  kind: 'path';
  points: ReadonlyArray<readonly [number, number]>;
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
  /** Anchor x in inches. */
  x: number;
  /** Text baseline y in inches (top-left origin); baselines the surfaces
   * place differently carry a `PerSurface` pair. */
  baselineY: Sided<number>;
  anchor: TextAnchor;
  /** Font size: preview inches, PDF inches-converted-to-points on the PDF
   * side is NOT done here — the PDF number is authored in inches too and
   * multiplied by 72 by the PDF interpreter (KTD5). */
  size: Sided<number>;
  font: FontRole;
  fill: RgbTriplet;
  opacity?: number;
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
 * The shared color currency (R1). These are exactly the triplets
 * `pdfGenerator.ts`'s getPalette() emits today; the preview side renders them
 * through `tripletToPreviewHex()`, which reproduces the legacy `#rrggbb`
 * strings digit-for-digit (verified against getSvgPalette). U6 deletes both
 * legacy palettes once every section colors itself from here.
 */
export const SHEET_COLORS: Record<
  ColorMode,
  { ink: RgbTriplet; muted: RgbTriplet; tableHeaderBg: RgbTriplet; white: RgbTriplet }
> = {
  bw: {
    ink: [0.05, 0.05, 0.05],
    muted: [0.35, 0.35, 0.35],
    tableHeaderBg: [0.12, 0.12, 0.12],
    white: [1, 1, 1],
  },
  color: {
    ink: [0.08, 0.1, 0.14],
    muted: [0.35, 0.39, 0.46],
    tableHeaderBg: [0.11, 0.15, 0.22],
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

/**
 * Header ops in the PDF's legacy emission order (KTD3; the preview's
 * scale-box reorder got its sanctioned signoff first): title, mode badge,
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
      size: { preview: num(D.titleSize.preview), pdf: num(D.titleSize.pdf) },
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
      height: { preview: num(D.badgeHeight.preview), pdf: num(D.badgeHeight.pdf) },
      fontSize: { preview: num(D.badgeFontSize.preview), pdf: num(D.badgeFontSize.pdf) },
      fill: colors.tableHeaderBg,
      textFill: colors.white,
      textInsetX: { preview: num(D.badgeTextInset.preview), pdf: num(D.badgeTextInset.pdf) },
      textBaseline: {
        preview: num(D.badgeTextBaseline.preview),
        pdf: num(D.badgeTextBaseline.pdf),
      },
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
      size: { preview: num(D.subtitleSize.preview), pdf: num(D.subtitleSize.pdf) },
      font: 'sans',
      fill: colors.muted,
    },
    {
      kind: 'rect',
      x: sbLeftX,
      y: { preview: hdr.y + num(D.scaleBoxTop.preview), pdf: hdr.y + num(D.scaleBoxTop.pdf) },
      width: hdr.scaleBoxWidthIn,
      height: { preview: num(D.scaleBoxHeight.preview), pdf: num(D.scaleBoxHeight.pdf) },
      fill: colors.white,
      stroke: colors.ink,
      strokeWidth: {
        preview: num(D.scaleBoxBorderWidth.preview),
        pdf: num(D.scaleBoxBorderWidth.pdf),
      },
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
      width: { preview: num(D.scaleBoxTickWidth.preview), pdf: num(D.scaleBoxTickWidth.pdf) },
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
      size: { preview: num(D.scaleBoxLabelSize.preview), pdf: num(D.scaleBoxLabelSize.pdf) },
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
      size: {
        preview: num(D.scaleBoxCaptionSize.preview),
        pdf: num(D.scaleBoxCaptionSize.pdf),
      },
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
      width: {
        preview: num(D.headerDividerWidth.preview),
        pdf: num(D.headerDividerWidth.pdf),
      },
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
      size: { preview: num(D.notesSizes.preview), pdf: num(D.notesSizes.pdf) },
      font: 'sans',
      fill: colors.muted,
    },
    {
      kind: 'text',
      text: { preview: text(D.notesRightText.preview), pdf: text(D.notesRightText.pdf) },
      x: nl.x + nl.width,
      baselineY: nl.y + 0.25,
      anchor: 'end',
      size: { preview: num(D.notesRightSize.preview), pdf: num(D.notesRightSize.pdf) },
      font: 'sans',
      fill: colors.muted,
    },
  ];
}

/**
 * The single emit entry point. Sections append their ops in the PDF's
 * grouped draw order (KTD3); a section whose preview order differed got its
 * sanctioned reorder signoff before migrating. The order below is fixed:
 * header (U3), page text/notes (U3), cells (U4), footer table (U5).
 */
export function emitTargetOps(input: EmitInput): DrawOp[] {
  return [...emitHeaderOps(input), ...emitNotesOps(input)];
}
