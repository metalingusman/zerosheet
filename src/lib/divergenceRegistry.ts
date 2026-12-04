/**
 * Divergence registry — the single record of every drawing decision that the
 * live preview and the printed PDF make differently from each other today.
 *
 * The one-drawing architecture emits a single ordered operation stream, but
 * the pre-refactor outputs are pinned byte-for-byte (structure-aware for the
 * PDF) as a deliberate signoff: each surface keeps its own current rendering
 * of these values until a separate divergence-fix follow-up changes them as
 * visible intentional diffs. Until then this registry is the only place
 * per-surface drawing values live; the emit layer reads it and places the
 * chosen surface's value onto each operation, and neither interpreter owns
 * a surface decision of its own (the only interpreter-resident rule is the
 * PDF's font-metric width measurement, which needs the embedded font).
 *
 * Every entry records what differs and where each surface's value comes from.
 * `source` cites the pre-refactor file and lines so the values can be traced
 * back to the code that pinned them.
 */

export type DivergenceValue = number | string | ((ctx: DivergenceContext) => number);

export interface DivergenceEntry {
  /** Stable kebab-case identifier used to reference the rule in ops */
  id: string;
  /** Human-readable description of the divergence */
  description: string;
  /** Value/formula the live preview uses today */
  preview: DivergenceValue;
  /** Value/formula the PDF uses today */
  pdf: DivergenceValue;
  /** Pre-refactor source citation for both values */
  source: string;
}

/** Shared inch-space context available when a formula-valued rule is evaluated */
export interface DivergenceContext {
  /** POA x in inches, top-left origin */
  poaX: number;
  /** POA y in inches, top-left origin */
  poaY: number;
  /** POI x in inches, top-left origin */
  poiX: number;
  /** POI y in inches, top-left origin */
  poiY: number;
  /** Symbol scale factor (1.0 single, 0.85 two-up, 0.72 four-up) */
  s: number;
  /** Offset-scaled symbol factor (s * 0.78 for compact offsets) */
  offsetScale: number;
  /** Offset-ring outer radius in inches (0.26 * offsetScale) */
  poiRadius: number;
  /** Badge text length (badge-width rule input, preview side) */
  badgeLength?: number;
  /** Maximum allowed badge width in inches (preview clamp) */
  badgeMaxWidth?: number;
  /** Measured text width in points via the embedded font (badge-width rule input, PDF side) */
  measuredTextWidthPt?: number;
}

/** Point-to-inch conversion for rules whose PDF side is authored in points */
export const PT_TO_IN = 1 / 72;

/**
 * Numeric coefficients behind the mode-badge width rule (R14). The emit
 * layer copies these onto the badge op's `previewWidthRule` /
 * `pdfWidthRule`; the closures below reuse them so the rule has one home.
 */
export const BADGE_WIDTH_COEFFICIENTS = {
  /** Preview: estimated advance per character, inches */
  previewCharWidth: 0.082,
  /** Preview: constant addend to the character-count estimate, inches */
  previewPad: 0.22,
  /** Preview: minimum pill width, inches */
  previewMinWidth: 1.8,
  /** PDF: points added to the embedded font's measured text width */
  pdfPadPt: 14,
} as const;

export const DIVERGENCES = {
  // ---------------- Header ----------------
  titleSize: {
    id: 'title-size',
    description: 'Title font size: preview 0.21 in (15.12 pt) vs PDF 16 pt',
    preview: 0.21,
    pdf: 16 * PT_TO_IN,
    source: 'src/components/TargetPreview.tsx:95 vs src/lib/pdfGenerator.ts:156',
  },
  titleBaseline: {
    id: 'title-baseline',
    description: 'Title baseline offset below header top: preview +0.22 in vs PDF +0.24 in',
    preview: 0.22,
    pdf: 0.24,
    source: 'src/components/TargetPreview.tsx:94 vs src/lib/pdfGenerator.ts:155',
  },
  badgeWidth: {
    id: 'badge-width',
    description:
      'Mode badge width rule: preview character-count estimate (length * 0.082 + 0.22 in, clamped to [1.8, headerWidth - 2.1]) vs PDF exact font metrics (widthOfTextAtSize(text, 9.5) + 14 pt)',
    preview: (ctx: DivergenceContext) =>
      Math.min(
        ctx.badgeMaxWidth ?? Infinity,
        Math.max(
          BADGE_WIDTH_COEFFICIENTS.previewMinWidth,
          (ctx.badgeLength ?? 0) * BADGE_WIDTH_COEFFICIENTS.previewCharWidth +
            BADGE_WIDTH_COEFFICIENTS.previewPad,
        ),
      ),
    pdf: (ctx: DivergenceContext) =>
      (ctx.measuredTextWidthPt ?? 0) * PT_TO_IN +
      BADGE_WIDTH_COEFFICIENTS.pdfPadPt * PT_TO_IN,
    source: 'src/components/TargetPreview.tsx:108 vs src/lib/pdfGenerator.ts:164',
  },
  badgeFontSize: {
    id: 'badge-font-size',
    description: 'Badge font size: preview 0.125 in (9 pt) vs PDF 9.5 pt',
    preview: 0.125,
    pdf: 9.5 * PT_TO_IN,
    source: 'src/components/TargetPreview.tsx:115 vs src/lib/pdfGenerator.ts:163',
  },
  badgeHeight: {
    id: 'badge-height',
    description: 'Badge height: preview 0.22 in vs PDF 16 pt (0.222 in)',
    preview: 0.22,
    pdf: 16 * PT_TO_IN,
    source: 'src/components/TargetPreview.tsx:109 vs src/lib/pdfGenerator.ts:165',
  },
  badgeTextInset: {
    id: 'badge-text-inset',
    description:
      'Badge text position: preview x +0.1 in, baseline y +0.15 in from badge top vs PDF x +7 pt, baseline +4.5 pt from badge bottom (bottom-left PDF frame)',
    preview: 0.1,
    pdf: 7 * PT_TO_IN,
    source: 'src/components/TargetPreview.tsx:113-114 vs src/lib/pdfGenerator.ts:176-177',
  },
  subtitleSize: {
    id: 'subtitle-size',
    description: 'Subtitle font size: preview 0.105 in (7.56 pt) vs PDF 8 pt',
    preview: 0.105,
    pdf: 8 * PT_TO_IN,
    source: 'src/components/TargetPreview.tsx:128 vs src/lib/pdfGenerator.ts:188',
  },
  subtitleBaseline: {
    id: 'subtitle-baseline',
    description: 'Subtitle baseline offset below header top: preview +0.72 in vs PDF +0.76 in',
    preview: 0.72,
    pdf: 0.76,
    source: 'src/components/TargetPreview.tsx:127 vs src/lib/pdfGenerator.ts:186',
  },
  scaleBoxHeight: {
    id: 'scale-box-height',
    description: 'Scale verification box height: preview 0.31 in vs PDF 0.32 in',
    preview: 0.31,
    pdf: 0.32,
    source: 'src/components/TargetPreview.tsx:152 vs src/lib/pdfGenerator.ts:194',
  },
  scaleBoxBorderWidth: {
    id: 'scale-box-border-width',
    description: 'Scale box border width: preview 0.017 in (1.224 pt) vs PDF 1.2 pt',
    preview: 0.017,
    pdf: 1.2 * PT_TO_IN,
    source: 'src/components/TargetPreview.tsx:155 vs src/lib/pdfGenerator.ts:206',
  },
  scaleBoxLabelSize: {
    id: 'scale-box-label-size',
    description:
      'Scale box label font size: preview 0.098 in (7.06 pt) vs PDF 7.5 pt; and the PRINT AT 100% caption: preview 0.084 in (6.05 pt) vs PDF 6.5 pt',
    preview: 0.098,
    pdf: 7.5 * PT_TO_IN,
    source: 'src/components/TargetPreview.tsx:141,176 vs src/lib/pdfGenerator.ts:228,237',
  },
  scaleBoxCaptionSize: {
    id: 'scale-box-caption-size',
    description: 'PRINT AT 100% caption size: preview 0.084 in (6.05 pt) vs PDF 6.5 pt',
    preview: 0.084,
    pdf: 6.5 * PT_TO_IN,
    source: 'src/components/TargetPreview.tsx:176 vs src/lib/pdfGenerator.ts:237',
  },
  badgeTop: {
    id: 'badge-top',
    description:
      'Badge pill top below header top: preview +0.32 in vs PDF pill bottom +0.54 in minus 16 pt height (+0.3178 in)',
    preview: 0.32,
    pdf: 0.54 - 16 * PT_TO_IN,
    source: 'src/components/TargetPreview.tsx:246 vs src/lib/pdfGenerator.ts:166-168',
  },
  badgeTextBaseline: {
    id: 'badge-text-baseline',
    description:
      'Badge text baseline below pill top: preview +0.15 in vs PDF +11.5 pt (16 pt pill height minus 4.5 pt from the bottom edge)',
    preview: 0.15,
    pdf: (16 - 4.5) * PT_TO_IN,
    source: 'src/components/TargetPreview.tsx:253 vs src/lib/pdfGenerator.ts:178',
  },
  scaleBoxTop: {
    id: 'scale-box-top',
    description:
      'Scale verification box top below header top: preview +0.15 in vs PDF box bottom +0.42 in minus 0.32 in height (+0.10 in)',
    preview: 0.15,
    pdf: 0.42 - 0.32,
    source: 'src/components/TargetPreview.tsx:289 vs src/lib/pdfGenerator.ts:198-204',
  },
  scaleBoxLabelBaseline: {
    id: 'scale-box-label-baseline',
    description:
      'SCALE CHECK label baseline below header top: preview +0.10 in vs PDF box top (+0.10 in) raised 4 pt',
    preview: 0.1,
    pdf: 0.1 - 4 * PT_TO_IN,
    source: 'src/components/TargetPreview.tsx:304 vs src/lib/pdfGenerator.ts:226',
  },
  scaleBoxCaptionBaseline: {
    id: 'scale-box-caption-baseline',
    description:
      'PRINT AT 100% caption baseline below header top: preview +0.60 in vs PDF box bottom +0.42 in lowered 10 pt',
    preview: 0.6,
    pdf: 0.42 + 10 * PT_TO_IN,
    source: 'src/components/TargetPreview.tsx:313 vs src/lib/pdfGenerator.ts:235',
  },
  scaleBoxTickBottom: {
    id: 'scale-box-tick-bottom',
    description:
      'Scale-box quarter ticks hang from the box bottom: preview +0.46 in vs PDF +0.42 in below header top',
    preview: 0.46,
    pdf: 0.42,
    source: 'src/components/TargetPreview.tsx:303 vs src/lib/pdfGenerator.ts:215',
  },
  scaleBoxTickMidHeight: {
    id: 'scale-box-tick-mid-height',
    description:
      'Half-inch (middle) scale-box tick height: preview 0.17 in vs PDF 0.32 in box height * 0.55',
    preview: 0.17,
    pdf: 0.32 * 0.55,
    source: 'src/components/TargetPreview.tsx:298 vs src/lib/pdfGenerator.ts:213',
  },
  scaleBoxTickQuarterHeight: {
    id: 'scale-box-tick-quarter-height',
    description:
      'Quarter-inch scale-box tick height: preview 0.11 in vs PDF 0.32 in box height * 0.35',
    preview: 0.11,
    pdf: 0.32 * 0.35,
    source: 'src/components/TargetPreview.tsx:298 vs src/lib/pdfGenerator.ts:213',
  },
  scaleBoxTickWidth: {
    id: 'scale-box-tick-width',
    description: 'Scale-box tick stroke width: preview 0.011 in (0.792 pt) vs PDF 0.75 pt',
    preview: 0.011,
    pdf: 0.75 * PT_TO_IN,
    source: 'src/components/TargetPreview.tsx:307 vs src/lib/pdfGenerator.ts:217',
  },
  headerDividerWidth: {
    id: 'header-divider-width',
    description: 'Header bottom rule stroke width: preview 0.017 in (1.224 pt) vs PDF 1.2 pt',
    preview: 0.017,
    pdf: 1.2 * PT_TO_IN,
    source: 'src/components/TargetPreview.tsx:331 vs src/lib/pdfGenerator.ts:245',
  },
  notesLineText: {
    id: 'notes-line-text',
    description:
      'Bottom notes fill-in line: preview underscores (DATE 15, AMMO 25, NOTES 31) differ from PDF (DATE 14, AMMO 28, NOTES 38)',
    preview:
      'DATE: _______________   AMMO / LOT: _________________________   NOTES: _______________________________',
    pdf: 'DATE: ______________   AMMO / LOT: ____________________________   NOTES: ____________________________________',
    source: 'src/components/TargetPreview.tsx:340 vs src/lib/pdfGenerator.ts:384',
  },
  notesRightText: {
    id: 'notes-right-text',
    description:
      'Bottom-right notes label: preview " * = Zero Distance | 1:1 Scale Vector PDF" (single spaces) vs PDF "...Distance  |  1:1..." (double spaces)',
    preview: '* = Zero Distance | 1:1 Scale Vector PDF',
    pdf: '* = Zero Distance  |  1:1 Scale Vector PDF',
    source: 'src/components/TargetPreview.tsx:350 vs src/lib/pdfGenerator.ts:395',
  },
  notesSizes: {
    id: 'notes-sizes',
    description:
      'Notes line font sizes: preview 0.095 in (6.84 pt) / right label 0.082 in (5.90 pt) vs PDF 7.2 pt / 6.2 pt',
    preview: 0.095,
    pdf: 7.2 * PT_TO_IN,
    source: 'src/components/TargetPreview.tsx:336,346 vs src/lib/pdfGenerator.ts:388,400',
  },
  notesRightSize: {
    id: 'notes-right-size',
    description:
      'Bottom-right notes label font size: preview 0.082 in (5.90 pt) vs PDF 6.2 pt',
    preview: 0.082,
    pdf: 6.2 * PT_TO_IN,
    source: 'src/components/TargetPreview.tsx:487 vs src/lib/pdfGenerator.ts:400',
  },
  bannerPrimarySize: {
    id: 'banner-primary-size',
    description:
      'Instruction banner primary text size: preview 0.108 in (7.78 pt) vs PDF 8.2 pt; secondary: preview 0.098 in (7.06 pt) vs PDF 7.4 pt',
    preview: 0.108,
    pdf: 8.2 * PT_TO_IN,
    source: 'src/components/TargetPreview.tsx:208 vs src/lib/pdfGenerator.ts:264',
  },
  bannerTextInset: {
    id: 'banner-text-inset',
    description:
      'Banner text x inset: preview +0.11 in vs PDF +8 pt (0.111 in)',
    preview: 0.11,
    pdf: 8 * PT_TO_IN,
    source: 'src/components/TargetPreview.tsx:206 vs src/lib/pdfGenerator.ts:261',
  },

  // ---------------- Cell grid ----------------
  gridLineWidth: {
    id: 'grid-line-width',
    description: 'Minor grid line width: preview 0.0065 in (0.468 pt) vs PDF 0.45 pt',
    preview: 0.0065,
    pdf: 0.45 * PT_TO_IN,
    source: 'src/components/TargetPreview.tsx:421 vs src/lib/pdfGenerator.ts:452',
  },
  axisLineWidth: {
    id: 'axis-line-width',
    description: 'Center axis line width: preview 0.013 in (0.936 pt) vs PDF 0.9 pt',
    preview: 0.013,
    pdf: 0.9 * PT_TO_IN,
    source: 'src/components/TargetPreview.tsx:421 vs src/lib/pdfGenerator.ts:452',
  },
  halfTickWidth: {
    id: 'half-tick-width',
    description: 'Half-grid tick width: preview 0.008 in (0.576 pt) vs PDF 0.55 pt',
    preview: 0.008,
    pdf: 0.55 * PT_TO_IN,
    source: 'src/components/TargetPreview.tsx:444 vs src/lib/pdfGenerator.ts:506',
  },
  halfTickLength: {
    id: 'half-tick-length',
    description: 'Half-grid tick half-length: preview ±0.05 in vs PDF ±3.5 pt (0.0486 in)',
    preview: 0.05,
    pdf: 3.5 * PT_TO_IN,
    source: 'src/components/TargetPreview.tsx:441-442 vs src/lib/pdfGenerator.ts:503-504',
  },
  gridBorderWidth: {
    id: 'grid-border-width',
    description: 'Grid outer border width: preview 0.016 in (1.152 pt) vs PDF 1.1 pt',
    preview: 0.016,
    pdf: 1.1 * PT_TO_IN,
    source: 'src/components/TargetPreview.tsx:509 vs src/lib/pdfGenerator.ts:531',
  },
  cellLabelSize: {
    id: 'cell-label-size',
    description: 'Multi-target cell label size: preview 0.086 in (6.19 pt) vs PDF 6.5 pt',
    preview: 0.086,
    pdf: 6.5 * PT_TO_IN,
    source: 'src/components/TargetPreview.tsx:392 vs src/lib/pdfGenerator.ts:436',
  },
  gridLabelSize: {
    id: 'grid-label-size',
    description:
      'Grid scale label size: preview 0.075 in (5.4 pt) vs PDF 5.5 pt; vertical-label y offset preview cell.bottom - 0.05 in vs PDF bottom + 3.5 pt',
    preview: 0.075,
    pdf: 5.5 * PT_TO_IN,
    source: 'src/components/TargetPreview.tsx:428 vs src/lib/pdfGenerator.ts:462',
  },

  // ---------------- Aiming elements ----------------
  poaOuterRingWidth: {
    id: 'poa-outer-ring-width',
    description: 'Direct-zero 2" reference ring stroke: preview 0.011 in (0.792 pt) vs PDF 0.75 pt',
    preview: 0.011,
    pdf: 0.75 * PT_TO_IN,
    source: 'src/components/TargetPreview.tsx:522 vs src/lib/pdfGenerator.ts:550',
  },
  poaInnerRingWidth: {
    id: 'poa-inner-ring-width',
    description: 'Direct-zero 1" ring stroke: preview 0.014 in (1.008 pt) vs PDF 1.0 pt; same stroke used on the POA diamond border',
    preview: 0.014,
    pdf: 1.0 * PT_TO_IN,
    source: 'src/components/TargetPreview.tsx:531 vs src/lib/pdfGenerator.ts:559',
  },
  poaCrossWidth: {
    id: 'poa-cross-width',
    description: 'Micro center crosshair width: preview 0.009 in (0.648 pt) vs PDF 0.65 pt',
    preview: 0.009,
    pdf: 0.65 * PT_TO_IN,
    source: 'src/components/TargetPreview.tsx:546 vs src/lib/pdfGenerator.ts:577',
  },
  poaAlignmentTickWidth: {
    id: 'poa-alignment-tick-width',
    description: 'Direct-zero outer alignment ticks: preview 0.022 in (1.584 pt) vs PDF 1.6 pt',
    preview: 0.022,
    pdf: 1.6 * PT_TO_IN,
    source: 'src/components/TargetPreview.tsx:557 vs src/lib/pdfGenerator.ts:590',
  },
  offsetLeaderWidth: {
    id: 'offset-leader-width',
    description: 'POA-POI dashed connector stroke: preview 0.014 in (1.008 pt) vs PDF 1.0 pt',
    preview: 0.014,
    pdf: 1.0 * PT_TO_IN,
    source: 'src/components/TargetPreview.tsx:571 vs src/lib/pdfGenerator.ts:605',
  },
  offsetLeaderDash: {
    id: 'offset-leader-dash',
    description: 'POA-POI dash pattern: preview "0.04 0.03" in vs PDF [3, 2] pt',
    preview: '0.04 0.03',
    pdf: '3 2',
    source: 'src/components/TargetPreview.tsx:572 vs src/lib/pdfGenerator.ts:606',
  },
  offsetWingInnerGap: {
    id: 'offset-wing-inner-gap',
    description:
      'POA wing inner edge gap from diamond: preview 0.04 in vs PDF 3 pt (0.0417 in)',
    preview: 0.04,
    pdf: 3 * PT_TO_IN,
    source: 'src/components/TargetPreview.tsx:585 vs src/lib/pdfGenerator.ts:623',
  },
  offsetWingWidth: {
    id: 'offset-wing-width',
    description: 'POA wing stroke width: preview 0.021 in (1.512 pt) vs PDF 1.5 pt',
    preview: 0.021,
    pdf: 1.5 * PT_TO_IN,
    source: 'src/components/TargetPreview.tsx:588 vs src/lib/pdfGenerator.ts:624',
  },
  poiInnerRingRadius: {
    id: 'poi-inner-ring-radius',
    description:
      'POI dashed inner ring radius: preview 0.135 * offsetScale vs PDF 0.52 * poiRadius (= 0.1352 * offsetScale)',
    preview: (ctx: DivergenceContext) => 0.135 * ctx.offsetScale,
    pdf: (ctx: DivergenceContext) => 0.52 * ctx.poiRadius,
    source: 'src/components/TargetPreview.tsx:611 vs src/lib/pdfGenerator.ts:646',
  },
  poiInnerRingWidth: {
    id: 'poi-inner-ring-width',
    description: 'POI dashed inner ring stroke: preview 0.013 in (0.936 pt) vs PDF 0.9 pt',
    preview: 0.013,
    pdf: 0.9 * PT_TO_IN,
    source: 'src/components/TargetPreview.tsx:614 vs src/lib/pdfGenerator.ts:648',
  },
  poiCrossHalfLength: {
    id: 'poi-cross-half-length',
    description:
      'POI crosshair half-length: preview 0.22 * offsetScale vs PDF 0.85 * poiRadius (= 0.221 * offsetScale)',
    preview: (ctx: DivergenceContext) => 0.22 * ctx.offsetScale,
    pdf: (ctx: DivergenceContext) => 0.85 * ctx.poiRadius,
    source: 'src/components/TargetPreview.tsx:618 vs src/lib/pdfGenerator.ts:652',
  },
  poiCrossWidth: {
    id: 'poi-cross-width',
    description: 'POI crosshair stroke width: preview 0.012 in (0.864 pt) vs PDF 0.85 pt',
    preview: 0.012,
    pdf: 0.85 * PT_TO_IN,
    source: 'src/components/TargetPreview.tsx:623 vs src/lib/pdfGenerator.ts:654',
  },
  poiInnerDash: {
    id: 'poi-inner-dash',
    description: 'POI inner ring dash pattern: preview "0.035 0.028" in vs PDF [2.5, 2] pt',
    preview: '0.035 0.028',
    pdf: '2.5 2',
    source: 'src/components/TargetPreview.tsx:615 vs src/lib/pdfGenerator.ts:649',
  },
  poiLeaderStart: {
    id: 'poi-leader-start',
    description:
      'POI tag leader start: preview poiX + 0.31 * s vs PDF poiX + poiRadius + 2 pt (different formulas, not just coefficients)',
    preview: (ctx: DivergenceContext) => ctx.poiX + 0.31 * ctx.s,
    pdf: (ctx: DivergenceContext) => ctx.poiX + ctx.poiRadius + 2 * PT_TO_IN,
    source: 'src/components/TargetPreview.tsx:655 vs src/lib/pdfGenerator.ts:692',
  },
  poiLeaderEnd: {
    id: 'poi-leader-end',
    description:
      'Tag leader end x: preview poaX + 0.72 * s vs PDF tagX - 3 pt where tagX = poaX + 0.75 * s (72 pt scale)',
    preview: (ctx: DivergenceContext) => ctx.poaX + 0.72 * ctx.s,
    pdf: (ctx: DivergenceContext) => ctx.poaX + 0.75 * ctx.s - 3 * PT_TO_IN,
    source: 'src/components/TargetPreview.tsx:657 vs src/lib/pdfGenerator.ts:693',
  },
  tagLeaderWidth: {
    id: 'tag-leader-width',
    description: 'POA/POI tag leader stroke width: preview 0.009 in (0.648 pt) vs PDF 0.6 pt',
    preview: 0.009,
    pdf: 0.6 * PT_TO_IN,
    source: 'src/components/TargetPreview.tsx:641 vs src/lib/pdfGenerator.ts:689',
  },
  cellLabelBaseline: {
    id: 'cell-label-baseline',
    description:
      'Multi-target cell label baseline offset from cell top: preview -0.04 in vs PDF -3 pt',
    preview: -0.04,
    pdf: -3 * PT_TO_IN,
    source: 'src/components/TargetPreview.tsx:420 vs src/lib/pdfGenerator.ts:316',
  },
  gridVLabelOffset: {
    id: 'grid-v-label-offset',
    description:
      'Vertical grid label baseline offset from cell bottom (top-down): preview -0.05 in vs PDF -3.5 pt',
    preview: -0.05,
    pdf: -3.5 * PT_TO_IN,
    source: 'src/components/TargetPreview.tsx:458 vs src/lib/pdfGenerator.ts:343',
  },
  gridHLabelInset: {
    id: 'grid-h-label-inset',
    description: 'Horizontal grid label x inset from cell left: preview 0.05 in vs PDF 3.5 pt',
    preview: 0.05,
    pdf: 3.5 * PT_TO_IN,
    source: 'src/components/TargetPreview.tsx:496 vs src/lib/pdfGenerator.ts:369',
  },
  gridHLabelBaseline: {
    id: 'grid-h-label-baseline',
    description:
      'Horizontal grid label baseline offset below the grid line (top-down): preview +0.025 in vs PDF +2 pt',
    preview: 0.025,
    pdf: 2 * PT_TO_IN,
    source: 'src/components/TargetPreview.tsx:497 vs src/lib/pdfGenerator.ts:370',
  },
  tagSizeCoef: {
    id: 'tag-size-coef',
    description:
      'Callout tag font size coefficient (multiplied by max(0.85, s)): preview 0.1 in vs PDF 7.2 pt',
    preview: 0.1,
    pdf: 7.2 * PT_TO_IN,
    source: 'src/components/TargetPreview.tsx:681 vs src/lib/pdfGenerator.ts:550',
  },
  tagBaseline: {
    id: 'tag-baseline',
    description:
      'Callout tag baseline offset below the tag anchor y (top-down): preview +0.032 in vs PDF +2.5 pt',
    preview: 0.032,
    pdf: 2.5 * PT_TO_IN,
    source: 'src/components/TargetPreview.tsx:680 vs src/lib/pdfGenerator.ts:549',
  },
  poiOuterRingWidth: {
    id: 'poi-outer-ring-width',
    description: 'POI impact circle stroke: preview 0.025 in (1.8 pt) vs PDF 1.8 pt',
    preview: 0.025,
    pdf: 1.8 * PT_TO_IN,
    source: 'src/components/TargetPreview.tsx:648 vs src/lib/pdfGenerator.ts:522',
  },

  // ---------------- Footer holdover table ----------------
  footerTitleSize: {
    id: 'footer-title-size',
    description: 'Footer table title size: preview 0.1 in (7.2 pt) vs PDF 7.5 pt',
    preview: 0.1,
    pdf: 7.5 * PT_TO_IN,
    source: 'src/components/TargetPreview.tsx:243 vs src/lib/pdfGenerator.ts:303',
  },
  footerRowLabelSize: {
    id: 'footer-row-label-size',
    description: 'Footer row-label size: preview 0.09 in (6.48 pt) vs PDF 6.8 pt',
    preview: 0.09,
    pdf: 6.8 * PT_TO_IN,
    source: 'src/components/TargetPreview.tsx:277 vs src/lib/pdfGenerator.ts:332',
  },
  footerRowLabelBaseline: {
    id: 'footer-row-label-baseline',
    description:
      'Footer row-label vertical centering: preview rowMidY + 0.032 in vs PDF rowMidY - 2.8 pt (bottom-left frame)',
    preview: 0.032,
    pdf: -2.8 * PT_TO_IN,
    source: 'src/components/TargetPreview.tsx:276 vs src/lib/pdfGenerator.ts:331',
  },
  footerHeaderRowHeight: {
    id: 'footer-header-row-height',
    description: 'Footer header row height: preview 0.22 in vs PDF 16 pt (0.222 in)',
    preview: 0.22,
    pdf: 16 * PT_TO_IN,
    source: 'src/components/TargetPreview.tsx:256 vs src/lib/pdfGenerator.ts:295',
  },
  footerCellStrokeWidth: {
    id: 'footer-cell-stroke-width',
    description: 'Footer cell border width: preview 0.009 in (0.648 pt) vs PDF 0.6 pt',
    preview: 0.009,
    pdf: 0.6 * PT_TO_IN,
    source: 'src/components/TargetPreview.tsx:272 vs src/lib/pdfGenerator.ts:326',
  },
  footerDataFontSizes: {
    id: 'footer-data-font-sizes',
    description:
      'Footer data cell font sizes: preview header 0.096 / data 0.088 / small-hold 0.078 in (6.9/6.3/5.6 pt) vs PDF 7.2 / 6.6 / 5.8 pt',
    preview: 0.088,
    pdf: 6.6 * PT_TO_IN,
    source: 'src/components/TargetPreview.tsx:298 vs src/lib/pdfGenerator.ts:365',
  },
  footerHeaderCellSize: {
    id: 'footer-header-cell-size',
    description: 'Footer header row data-cell font size: preview 0.096 in vs PDF 7.2 pt',
    preview: 0.096,
    pdf: 7.2 * PT_TO_IN,
    source: 'src/components/TargetPreview.tsx:298 vs src/lib/pdfGenerator.ts:365',
  },
  footerSmallHoldSize: {
    id: 'footer-small-hold-size',
    description:
      'Footer HOLD row font size on wide (>7-column) tables: preview 0.078 in vs PDF 5.8 pt',
    preview: 0.078,
    pdf: 5.8 * PT_TO_IN,
    source: 'src/components/TargetPreview.tsx:298 vs src/lib/pdfGenerator.ts:365',
  },
  footerTitleBaseline: {
    id: 'footer-title-baseline',
    description:
      'Footer title baseline offset from table anchor y: preview +0.09 in vs PDF table-top(+0.14 in) - 4 pt',
    preview: 0.09,
    pdf: 0.14 - 4 * PT_TO_IN,
    source: 'src/components/TargetPreview.tsx:242 vs src/lib/pdfGenerator.ts:179',
  },
  footerDataRowSlack: {
    id: 'footer-data-row-slack',
    description:
      'Footer data-row height divisor slack (table height minus header minus this): preview 0.16 in vs PDF 16+12 = 28 pt',
    preview: 0.16,
    pdf: 28 * PT_TO_IN,
    source: 'src/components/TargetPreview.tsx:257 vs src/lib/pdfGenerator.ts:174',
  },
  footerRowLabelInset: {
    id: 'footer-row-label-inset',
    description: 'Footer row-label x inset from table left: preview 0.07 in vs PDF 5 pt',
    preview: 0.07,
    pdf: 5 * PT_TO_IN,
    source: 'src/components/TargetPreview.tsx:275 vs src/lib/pdfGenerator.ts:208',
  },
  bannerSecondarySize: {
    id: 'banner-secondary-size',
    description: 'Instruction banner secondary text size: preview 0.098 in vs PDF 7.4 pt',
    preview: 0.098,
    pdf: 7.4 * PT_TO_IN,
    source: 'src/components/TargetPreview.tsx:270 vs src/lib/pdfGenerator.ts:144',
  },
  bannerBorderWidth: {
    id: 'banner-border-width',
    description: 'Instruction banner border width: preview 0.011 in vs PDF 0.75 pt',
    preview: 0.011,
    pdf: 0.75 * PT_TO_IN,
    source: 'src/components/TargetPreview.tsx:255 vs src/lib/pdfGenerator.ts:130',
  },
} as const satisfies Record<string, DivergenceEntry>;

export type DivergenceKey = keyof typeof DIVERGENCES;

/**
 * Draw-order audit record. The two renderers' element emission order differs
 * in the places listed below; the single emitted stream adopts the PDF's
 * grouped order, and each listed section gets a preview reorder (signoff
 * re-record against unmigrated code) before its migration.
 *
 * - cell: preview interleaves each vertical grid line with its half-grid tick
 *   and label per iteration, then does the same for horizontal lines; the PDF
 *   draws all vertical lines, then all horizontal lines, then both tick
 *   groups as trailing passes. Also the direct-zero alignment ticks emit
 *   [left, right, top, bottom] in the preview vs [left, right, bottom, top]
 *   in the PDF, and the offset block emits tag leaders before tag text in the
 *   preview vs tag text before leaders in the PDF.
 * - header: within the scale-verification group, preview emits the label text
 *   before the box rect; the PDF emits rect, ticks, then label.
 * - footer: emission order already matches (title text, then per-row label
 *   cell + text, then per-column cells). No reorder needed.
 */
export const DRAW_ORDER_DIVERGENCE_SECTIONS = ['header', 'cell'] as const;
