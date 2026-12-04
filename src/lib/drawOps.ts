/**
 * The draw-op vocabulary of the one-drawing architecture.
 *
 * `emitTargetOps()` will produce one ordered list of these operations for a
 * sheet; `TargetPreview.tsx` and `pdfGenerator.ts` are thin interpreters that
 * translate each op to their native calls and nothing else. Today the op list
 * is empty — no sheet section has migrated yet — and both renderers still run
 * their legacy code paths; each migration step (U3 header, U4 cell, U5
 * footer) appends its section's ops here and deletes the matching legacy
 * drawing code.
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

import type { BallisticSolution, TargetConfig } from '../types/target';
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
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  stroke: RgbTriplet;
  /** Stroke weight: preview inches, PDF points. */
  width: Sided<number>;
  /** Dash pattern: preview inches, PDF points. */
  dash?: Sided<readonly number[]>;
  opacity?: number;
}

export interface RectOp {
  kind: 'rect';
  /** Top-left corner and size in inches. */
  x: number;
  y: number;
  width: number;
  height: number;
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
   * preview renders the string as-is. */
  text: string;
  /** Anchor x in inches. */
  x: number;
  /** Text baseline y in inches (top-left origin), shared by both surfaces. */
  baselineY: number;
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
  /** Pill top-left in inches. */
  x: number;
  top: number;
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

export interface EmitInput {
  config: TargetConfig;
  solution: BallisticSolution;
  layout: TargetSheetLayout;
}

/**
 * The single emit entry point. Sections append their ops in the PDF's
 * grouped draw order (KTD3); a section whose preview order differed got its
 * sanctioned reorder signoff before migrating. The order below is fixed:
 * header (U3), page text/notes (U3), cells (U4), footer table (U5).
 */
export function emitTargetOps(_input: EmitInput): DrawOp[] {
  const ops: DrawOp[] = [];
  // Migration status: no section emits yet — both renderers still draw
  // their legacy paths unchanged. U3 appends header/notes ops here.
  return ops;
}
