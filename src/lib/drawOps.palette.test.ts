import { describe, expect, it } from 'vitest';
import { DEFAULT_CONFIG } from '../data/presets';
import { solveBallistics } from './ballistics';
import {
  emitBannerOps,
  emitCellOps,
  emitFooterOps,
  emitHeaderOps,
  emitTargetOps,
  isDarkSheet,
  resolveSheetColors,
  SHEET_COLORS,
  type DrawOp,
  type RgbTriplet,
  type SheetPalette,
} from './drawOps';
import { computeTargetLayout } from './targetLayout';
import type { OpticColor, OpticFlavor, SheetScheme, TargetConfig } from '../types/target';

const PT_TO_IN = 1 / 72;
const pt = (points: number) => points * PT_TO_IN;

const cfg = (over: Partial<TargetConfig>): TargetConfig => ({ ...DEFAULT_CONFIG, ...over });
const lum = (t: RgbTriplet) => 0.2126 * t[0] + 0.7152 * t[1] + 0.0722 * t[2];
const key = (t: RgbTriplet) => t.join(',');
const redDominant = (t: RgbTriplet) => t[0] >= t[1] + 0.3 && t[0] >= t[2] + 0.3;

function collectTriplets(ops: DrawOp[]): RgbTriplet[] {
  const out: RgbTriplet[] = [];
  for (const op of ops) {
    if ('stroke' in op && op.stroke) out.push(op.stroke);
    if ('fill' in op && op.fill) out.push(op.fill);
  }
  return out;
}

function strokeWidths(ops: DrawOp[]): number[] {
  const out: number[] = [];
  for (const op of ops) {
    if (op.kind === 'line') out.push(op.width);
    if (op.kind === 'rect' && op.strokeWidth) out.push(op.strokeWidth);
    if (op.kind === 'circle' && op.strokeWidth) out.push(op.strokeWidth);
    if (op.kind === 'path' && op.strokeWidth) out.push(op.strokeWidth);
  }
  return out;
}

const streams = (config: TargetConfig) => {
  const solution = solveBallistics(config);
  const layout = computeTargetLayout(config, solution);
  const input = { config, solution, layout };
  return {
    input,
    layout,
    all: emitTargetOps(input),
    cells: layout.cells.flatMap((cell) => emitCellOps(input, cell)),
  };
};

const SCHEMES: SheetScheme[] = ['bw', 'color', 'blackout', 'heavy', 'midtone'];
const OPTICS: Exclude<OpticColor, 'none'>[] = ['red', 'green', 'gold'];
const FLAVORS: OpticFlavor[] = ['contrast', 'match'];

describe('scheme palettes', () => {
  it('resolves the expected sheetBg per scheme', () => {
    expect(resolveSheetColors(cfg({ sheetScheme: 'bw' })).sheetBg).toEqual([1, 1, 1]);
    expect(resolveSheetColors(cfg({ sheetScheme: 'color' })).sheetBg).toEqual([1, 1, 1]);
    expect(resolveSheetColors(cfg({ sheetScheme: 'heavy' })).sheetBg).toEqual([1, 1, 1]);
    expect(resolveSheetColors(cfg({ sheetScheme: 'midtone' })).sheetBg).toEqual([0.85, 0.86, 0.88]);
    expect(resolveSheetColors(cfg({ sheetScheme: 'blackout' })).sheetBg).toEqual([0.13, 0.14, 0.16]);
  });

  it('keeps the bw and color base palettes deep-equal to their pre-scheme values', () => {
    const bw: SheetPalette = {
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
    };
    const color: SheetPalette = {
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
    };
    expect(SHEET_COLORS.bw).toEqual(bw);
    expect(SHEET_COLORS.color).toEqual(color);
  });

  it('classifies only Blackout as a dark sheet (KTD4 brightness rule)', () => {
    expect(isDarkSheet(SHEET_COLORS.blackout)).toBe(true);
    expect(isDarkSheet(SHEET_COLORS.bw)).toBe(false);
    expect(isDarkSheet(SHEET_COLORS.color)).toBe(false);
    expect(isDarkSheet(SHEET_COLORS.heavy)).toBe(false);
    expect(isDarkSheet(SHEET_COLORS.midtone)).toBe(false);
  });
});

describe('optic × flavor overrides', () => {
  it('red match resolves the dot triplet onto the diamond and POI marks', () => {
    const p = resolveSheetColors(cfg({ opticColor: 'red', opticFlavor: 'match' }));
    expect(p.poaStroke).toEqual([0.83, 0.07, 0.1]);
    expect(p.poaFill).toEqual([0.83, 0.07, 0.1]);
    expect(p.poiStroke).toEqual([0.83, 0.07, 0.1]);
  });

  it('red match on Blackout uses the dark-sheet variant', () => {
    const p = resolveSheetColors(
      cfg({ sheetScheme: 'blackout', opticColor: 'red', opticFlavor: 'match' }),
    );
    expect(p.poaStroke).toEqual([0.9, 0.2, 0.22]);
    expect(p.poiStroke).toEqual([0.9, 0.2, 0.22]);
  });

  it('red contrast stays on the proven cyan and prints no red-dominant triplet', () => {
    const p = resolveSheetColors(cfg({ opticColor: 'red', opticFlavor: 'contrast' }));
    expect(p.poaStroke).toEqual([0.03, 0.48, 0.62]);
    expect(p.poaFill).toEqual([0.05, 0.58, 0.72]);
    const { cells, input } = streams(cfg({ opticColor: 'red', opticFlavor: 'contrast' }));
    const reds = [...collectTriplets(cells), ...collectTriplets(emitBannerOps(input))].filter(
      redDominant,
    );
    expect(reds).toEqual([]);
  });

  it('optic none leaves the scheme marks untouched', () => {
    const p = resolveSheetColors(cfg({ opticColor: 'none' }));
    expect(p.poaStroke).toEqual(SHEET_COLORS.bw.poaStroke);
    expect(p.poiStroke).toEqual(SHEET_COLORS.bw.poiStroke);
  });
});

describe('optic changes touch only mark colors (AE4)', () => {
  it('green vs gold on Mid-tone differ only in resolved poa/poi mark triplets', () => {
    const greenCfg = cfg({ sheetScheme: 'midtone', opticColor: 'green' });
    const goldCfg = cfg({ sheetScheme: 'midtone', opticColor: 'gold' });
    const greenP = resolveSheetColors(greenCfg);
    const goldP = resolveSheetColors(goldCfg);
    const greenHues = new Set([key(greenP.poaStroke), key(greenP.poaFill), key(greenP.poiStroke)]);
    const goldHues = new Set([key(goldP.poaStroke), key(goldP.poaFill), key(goldP.poiStroke)]);

    const green = streams(greenCfg);
    const gold = streams(goldCfg);

    // Banner and header carry no mark tokens at all.
    expect(emitBannerOps(green.input)).toEqual(emitBannerOps(gold.input));
    expect(emitHeaderOps(green.input)).toEqual(emitHeaderOps(gold.input));

    // Footer only differs where a mark token (poiStroke) is used.
    const footerGreen = emitFooterOps(green.input);
    const footerGold = emitFooterOps(gold.input);
    expect(footerGreen.length).toBe(footerGold.length);
    let footerDiffs = 0;
    for (let i = 0; i < footerGreen.length; i += 1) {
      const a = collectTriplets([footerGreen[i]]);
      const b = collectTriplets([footerGold[i]]);
      for (let j = 0; j < a.length; j += 1) {
        if (key(a[j]) === key(b[j])) continue;
        footerDiffs += 1;
        expect(greenHues.has(key(a[j])), `green footer triplet ${key(a[j])}`).toBe(true);
        expect(goldHues.has(key(b[j])), `gold footer triplet ${key(b[j])}`).toBe(true);
      }
    }
    // The footer carries no optic mark token in this config, so any footer
    // difference must be an optic hue (there are none today); the cell-stream
    // precondition below is what pins that the recolor is not a no-op.
    expect(footerDiffs).toBe(0);

    // Cell streams: every differing triplet is an optic hue.
    expect(green.cells.length).toBe(gold.cells.length);
    let cellDiffs = 0;
    for (let i = 0; i < green.cells.length; i += 1) {
      const a = collectTriplets([green.cells[i]]);
      const b = collectTriplets([gold.cells[i]]);
      for (let j = 0; j < a.length; j += 1) {
        if (key(a[j]) === key(b[j])) continue;
        cellDiffs += 1;
        expect(greenHues.has(key(a[j])), `green cell triplet ${key(a[j])}`).toBe(true);
        expect(goldHues.has(key(b[j])), `gold cell triplet ${key(b[j])}`).toBe(true);
      }
    }
    expect(cellDiffs).toBeGreaterThan(0);
  });
});

describe('weightScale (Heavy Line Art)', () => {
  it('scales grid, mark, and knockout-tick widths by 1.6 and leaves header geometry unscaled', () => {
    // Offset Zero so the stream contains both direct aiming and POI-circle widths.
    const offsetOver = {
      zeroMode: 'offset' as const,
      zeroDistanceYds: 25,
      targetDistanceYds: 15,
    };
    const bw = streams(cfg({ sheetScheme: 'bw', ...offsetOver }));
    const heavy = streams(cfg({ sheetScheme: 'heavy', ...offsetOver }));

    // Header/band geometry (scale box, dividers, banner border) never sees the factor.
    expect(emitHeaderOps(heavy.input)).toEqual(emitHeaderOps(bw.input));
    expect(emitBannerOps(heavy.input)).toEqual(emitBannerOps(bw.input));

    const bwW = strokeWidths(bw.cells);
    const hvW = strokeWidths(heavy.cells);
    const hasWidth = (vals: number[], points: number) =>
      vals.some((v) => Math.abs(v - points * PT_TO_IN) < 1e-12);

    // Scaled widths move to 1.6× and their unscaled originals disappear from cells.
    for (const base of [0.45, 0.9, 0.55, 1.1, 1.8]) {
      expect(hasWidth(bwW, base), `bw has ${base}pt`).toBe(true);
      expect(hasWidth(hvW, base * 1.6), `heavy has ${base}pt × 1.6`).toBe(true);
      expect(hasWidth(hvW, base), `heavy drops raw ${base}pt`).toBe(false);
    }
    // Alignment ticks (direct-standard only) scale pt(1.6) → 2.56.
    const bwDirect = streams(cfg({ sheetScheme: 'bw' }));
    const hvDirect = streams(cfg({ sheetScheme: 'heavy' }));
    expect(hasWidth(strokeWidths(bwDirect.cells), 1.6)).toBe(true);
    expect(hasWidth(strokeWidths(hvDirect.cells), 2.56)).toBe(true);
    // (Scaled pt(1.0) marks also land on 1.6 in Heavy, so raw 1.6 presence
    // here is not by itself informative; 2.56 exists only via the scaled ticks.)

    // Knockout band ticks (enlarged aiming view only) stay at least as wide as
    // the widest band grid rule they clear (the pt(0.75) axis × weightScale).
    const knockoutWidths = (ops: DrawOp[], sheetBg: RgbTriplet) =>
      ops
        .filter(
          (op): op is Extract<DrawOp, { kind: 'line' }> =>
            op.kind === 'line' && key(op.stroke) === key(sheetBg),
        )
        .map((op) => op.width);
    const bwLarge = streams(cfg({ sheetScheme: 'bw', aimingMarkSize: 'large' }));
    const hvLarge = streams(cfg({ sheetScheme: 'heavy', aimingMarkSize: 'large' }));
    expect(knockoutWidths(bwLarge.cells, SHEET_COLORS.bw.sheetBg)).toContain(pt(0.8));
    expect(knockoutWidths(hvLarge.cells, SHEET_COLORS.heavy.sheetBg)).toContain(pt(0.8) * 1.6);
    expect(Math.max(...knockoutWidths(bwLarge.cells, SHEET_COLORS.bw.sheetBg))).toBeGreaterThanOrEqual(pt(0.75));
    expect(Math.max(...knockoutWidths(hvLarge.cells, SHEET_COLORS.heavy.sheetBg))).toBeGreaterThanOrEqual(pt(0.75) * 1.6);

    // Dash patterns and text sizes are byte-identical between schemes.
    const dashes = (ops: DrawOp[]) =>
      ops
        .filter((op) => op.kind === 'line' && op.dash)
        .map((op) => (op as Extract<DrawOp, { kind: 'line' }>).dash!.join(','))
        .sort();
    expect(dashes(heavy.cells)).toEqual(dashes(bw.cells));
    const sizes = (ops: DrawOp[]) =>
      ops.filter((op) => op.kind === 'text').map((op) => (op as Extract<DrawOp, { kind: 'text' }>).size);
    expect(sizes(heavy.all).sort()).toEqual(sizes(bw.all).sort());
  });
});

describe('background op', () => {
  it('emits the page sheetBg rect as the first op of every scheme stream', () => {
    for (const scheme of SCHEMES) {
      const { input } = streams(cfg({ sheetScheme: scheme }));
      const bg = emitTargetOps(input)[0];
      expect(bg, scheme).toEqual({
        kind: 'rect',
        x: 0,
        y: 0,
        width: input.layout.pageWidthIn,
        height: input.layout.pageHeightIn,
        fill: SHEET_COLORS[scheme].sheetBg,
      });
    }
  });
});

describe('R3 mark visibility across all 35 scheme × optic × flavor combinations', () => {
  it('keeps every resolved mark stroke separated from sheetBg, gridLine, and gridAxis', () => {
    for (const scheme of SCHEMES) {
      for (const optic of [
        'none',
        ...OPTICS,
      ] as (OpticColor | 'none')[]) {
        for (const flavor of optic === 'none' ? (['contrast'] as OpticFlavor[]) : FLAVORS) {
          const p = resolveSheetColors(cfg({ sheetScheme: scheme, opticColor: optic, opticFlavor: flavor }));
          const id = `${scheme}/${optic}/${flavor}`;
          // Separation is luminance distance, with chromatic channel distance accepted
          // as an equivalent escape for saturated hues whose luminance happens to land
          // near a light-gray grid token (e.g. cyan on the B&W axis gray).
          const separated = (mark: RgbTriplet, token: RgbTriplet) =>
            Math.abs(lum(mark) - lum(token)) >= 0.2 ||
            Math.max(
              Math.abs(mark[0] - token[0]),
              Math.abs(mark[1] - token[1]),
              Math.abs(mark[2] - token[2]),
            ) >= 0.2;
          for (const mark of [p.poaStroke, p.poiStroke]) {
            expect(separated(mark, p.sheetBg), `${id} mark vs sheetBg`).toBe(true);
            expect(separated(mark, p.gridLine), `${id} mark vs gridLine`).toBe(true);
            expect(separated(mark, p.gridAxis), `${id} mark vs gridAxis`).toBe(true);
          }
        }
      }
    }
  });
});
