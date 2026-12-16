import { describe, expect, it } from 'vitest';
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from 'pdf-lib';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  emitBackgroundOps,
  emitBannerOps,
  emitCellOps,
  emitFooterOps,
  emitHeaderOps,
  emitNotesOps,
  emitTargetOps,
  PT_PER_IN,
  tripletToPreviewHex,
  type CircleOp,
  type DrawOp,
  type FontRole,
  type LineOp,
  type PathOp,
  type RectOp,
  type TextOp,
} from './drawOps';
import { computePoaDiamondGeometry } from './poaGeometry';
import { drawOpsToPdf } from './pdfGenerator';
import { renderDrawOp } from '../components/TargetPreview';
import { serializePreview } from './goldens/previewSerializer';
import { snapshotPdf } from './goldens/pdfStream';
import {
  ALL_RASTER_FIXTURES,
  GOLDEN_FIXTURES,
  solutionFor,
} from './goldens/matrix';
import { DEFAULT_CONFIG } from '../data/presets';
import { solveBallistics } from './ballistics';
import { computeAltShiftBinding } from './storage';
import { computeTargetLayout } from './targetLayout';
import type { TargetConfig } from '../types/target';

const PAGE_W_IN = 8.5;
const PAGE_H_IN = 11;
const PAGE_H_PT = PAGE_H_IN * PT_PER_IN;

const INK = [0.05, 0.05, 0.05] as const;
const MUTED = [0.35, 0.35, 0.35] as const;
const WHITE = [1, 1, 1] as const;

const lineOp: LineOp = {
  kind: 'line',
  x1: 1,
  y1: 2,
  x2: 3,
  y2: 4,
  stroke: MUTED,
  width: 0.75 / PT_PER_IN,
  dash: [3 / PT_PER_IN, 2 / PT_PER_IN],
};

const rectOp: RectOp = {
  kind: 'rect',
  x: 0.5,
  y: 1.5,
  width: 2,
  height: 0.32,
  fill: WHITE,
  stroke: INK,
  strokeWidth: 1.2 / PT_PER_IN,
};

const circleOp: CircleOp = {
  kind: 'circle',
  cx: 4,
  cy: 5,
  r: 0.5,
  stroke: INK,
  strokeWidth: 1.0 / PT_PER_IN,
};

const diamondOp: PathOp = {
  kind: 'path',
  points: [
    [0, -0.38],
    [0.38, 0],
    [0, 0.38],
    [-0.38, 0],
  ],
  origin: [2, 6],
  fill: INK,
  stroke: INK,
  strokeWidth: 1.0 / PT_PER_IN,
};

const textOp: TextOp = {
  kind: 'text',
  text: 'Range Day × 15 yd',
  x: 1,
  baselineY: 0.62,
  anchor: 'start',
  size: 16 / PT_PER_IN,
  font: 'sansBold',
  fill: INK,
};

const centeredTextOp: TextOp = {
  ...textOp,
  text: 'POA',
  x: 4,
  anchor: 'middle',
  font: 'mono',
};

const ALL_OPS: DrawOp[] = [
  lineOp,
  rectOp,
  circleOp,
  diamondOp,
  textOp,
  centeredTextOp,
];

function renderPreview(ops: DrawOp[]): string {
  const markup = renderToStaticMarkup(
    createElement(
      'svg',
      { viewBox: `0 0 ${PAGE_W_IN} ${PAGE_H_IN}` },
      ...ops.map((op, i) => renderDrawOp(op, i)),
    ),
  );
  return serializePreview(markup);
}

interface PdfHarness {
  instructionLines: string[];
  fonts: Record<FontRole, PDFFont>;
}

async function renderPdf(ops: DrawOp[]): Promise<PdfHarness> {
  const pdfDoc = await PDFDocument.create({ updateMetadata: false });
  const page = pdfDoc.addPage([PAGE_W_IN * PT_PER_IN, PAGE_H_PT]);
  const fonts: Record<FontRole, PDFFont> = {
    sans: await pdfDoc.embedFont(StandardFonts.Helvetica),
    sansBold: await pdfDoc.embedFont(StandardFonts.HelveticaBold),
    mono: await pdfDoc.embedFont(StandardFonts.Courier),
    monoBold: await pdfDoc.embedFont(StandardFonts.CourierBold),
  };
  drawOpsToPdf(ops, {
    page,
    px: (xIn) => xIn * PT_PER_IN,
    py: (yIn) => PAGE_H_PT - yIn * PT_PER_IN,
    fonts,
  });
  const bytes = await pdfDoc.save();
  const snapshot = await snapshotPdf(bytes);
  const instructionLines = snapshot.objects.flatMap((obj) => obj.instructions);
  return { instructionLines, fonts };
}

const close = (a: number, b: number) => Math.abs(a - b) < 1e-6;

function firstTranslate(lines: string[]): { x: number; y: number } {
  const cm = lines.find((l) => /^1 0 0 1 \S+ \S+ cm$/.test(l));
  expect(cm, `no translate cm in:\n${lines.join('\n')}`).toBeDefined();
  const parts = cm!.split(' ');
  return { x: Number(parts[4]), y: Number(parts[5]) };
}

function absoluteVertices(lines: string[]): Array<[number, number]> {
  let tx = 0;
  let ty = 0;
  let sy = 1;
  const verts: Array<[number, number]> = [];
  for (const line of lines) {
    const cm = line.match(/^1 0 0 (-?1) (-?[\d.]+) (-?[\d.]+) cm$/);
    if (cm) {
      const s = Number(cm[1]);
      tx += Number(cm[2]);
      ty += sy * Number(cm[3]);
      sy *= s;
      continue;
    }
    const vertex = line.match(/^(-?[\d.]+) (-?[\d.]+) [ml]$/);
    if (vertex) {
      const abs: [number, number] = [tx + Number(vertex[1]), ty + sy * Number(vertex[2])];
      const prev = verts[verts.length - 1];
      if (prev && Math.abs(prev[0] - abs[0]) < 1e-9 && Math.abs(prev[1] - abs[1]) < 1e-9) continue;
      verts.push(abs);
    }
  }
  return verts;
}

describe('draw-op conformance: preview interpreter', () => {
  const preview = renderPreview(ALL_OPS);
  const lines = preview.split('\n');

  it('passes inch geometry, stroke weights, and inch-space dash patterns unchanged', () => {
    expect(lines).toContain(
      `line stroke=#595959 stroke-dasharray=${3 / 72} ${2 / 72} stroke-width=${0.75 / 72} x1=1 x2=3 y1=2 y2=4`,
    );
    expect(lines).toContain(
      `rect fill=#ffffff height=0.32 stroke=#0d0d0d stroke-width=${1.2 / 72} width=2 x=0.5 y=1.5`,
    );
    expect(lines).toContain(
      `circle cx=4 cy=5 fill=none r=0.5 stroke=#0d0d0d stroke-width=${1 / 72}`,
    );
  });

  it('renders a closed path op as a diamond polygon', () => {
    const pathLine = lines.find((l) => l.startsWith('polygon '));
    expect(pathLine).toContain(
      `points=2,${6 - 0.38} ${2 + 0.38},6 2,${6 + 0.38} ${2 - 0.38},6`,
    );
    expect(pathLine).toContain('fill=#0d0d0d');
  });

  it('maps text anchor, baseline, size, font role, filled circles, unfilled rects, and opacity to SVG attributes', () => {
    const plain = lines.find((l) => l.startsWith('text') && l.includes('"Range Day × 15 yd"'));
    expect(plain).toContain(`font-size=${16 / 72}`);
    expect(plain).toContain('font-weight=700');
    expect(plain).not.toContain('text-anchor');
    expect(plain).toContain('y=0.62');
    const centered = lines.find((l) => l.startsWith('text') && l.includes('"POA"'));
    expect(centered).toContain('text-anchor=middle');
    expect(centered).toContain('font-family=ui-monospace, SFMono-Regular, Menlo, monospace');

    const extraOps: DrawOp[] = [
      {
        kind: 'rect',
        x: 1,
        y: 1,
        width: 2,
        height: 1,
        stroke: INK,
        strokeWidth: 1.1 / PT_PER_IN,
        dash: [2 / PT_PER_IN, 1 / PT_PER_IN],
        opacity: 0.5,
      },
      {
        kind: 'circle',
        cx: 3,
        cy: 3,
        r: 0.25,
        fill: INK,
        stroke: MUTED,
        strokeWidth: 0.9 / PT_PER_IN,
        dash: [1.5 / PT_PER_IN, 1 / PT_PER_IN],
        opacity: 0.75,
      },
      {
        kind: 'text',
        text: 'RIGHT',
        x: 7.5,
        baselineY: 2.5,
        anchor: 'end',
        size: 6.2 / PT_PER_IN,
        font: 'sans',
        fill: MUTED,
        opacity: 0.8,
      },
    ];
    const extraLines = renderPreview(extraOps).split('\n');
    expect(extraLines).toContain(
      `rect fill=none height=1 opacity=0.5 stroke=#0d0d0d stroke-dasharray=${2 / 72} ${1 / 72} stroke-width=${1.1 / 72} width=2 x=1 y=1`,
    );
    expect(extraLines).toContain(
      `circle cx=3 cy=3 fill=#0d0d0d opacity=0.75 r=0.25 stroke=#595959 stroke-dasharray=${1.5 / 72} ${1 / 72} stroke-width=${0.9 / 72}`,
    );
    expect(extraLines).toContain(
      `text fill=#595959 font-family=system-ui, -apple-system, Helvetica, Arial, sans-serif font-size=${6.2 / 72} opacity=0.8 text-anchor=end x=7.5 y=2.5 | "RIGHT"`,
    );
  });
});

describe('draw-op conformance: PDF interpreter', () => {
  it('converts inches and inch-space dash patterns to points once, flipping y from the page bottom', async () => {
    const { instructionLines } = await renderPdf([lineOp]);
    const verts = absoluteVertices(instructionLines);
    expect(close(verts[0][0], 72)).toBe(true);
    expect(close(verts[0][1], 648)).toBe(true);
    expect(close(verts[1][0], 216)).toBe(true);
    expect(close(verts[1][1], 504)).toBe(true);
    const styled = instructionLines.filter((l) => l === '0.75 w' || l === '[ 3 2 ] 0 d');
    expect(styled.length, instructionLines.join('\n')).toBe(2);
  });

  it('places rects by top-left inch corners converted to PDF bottom-left', async () => {
    const { instructionLines } = await renderPdf([rectOp]);
    const t = firstTranslate(instructionLines);
    expect(close(t.x, 0.5 * 72)).toBe(true);
    expect(close(t.y, PAGE_H_PT - (1.5 + 0.32) * 72)).toBe(true);
    const verts = absoluteVertices(instructionLines);
    expect(verts.length).toBe(4);
    expect(close(verts[1][1], PAGE_H_PT - (1.5 + 0.32) * 72 + 0.32 * 72)).toBe(true);
    expect(close(verts[2][0], 0.5 * 72 + 2 * 72)).toBe(true);
  });

  it('emits the drawCircle recipe for circle ops', async () => {
    const { instructionLines } = await renderPdf([circleOp]);
    const control = await PDFDocument.create({ updateMetadata: false });
    const page: PDFPage = control.addPage([PAGE_W_IN * 72, PAGE_H_PT]);
    page.drawCircle({
      x: 4 * 72,
      y: PAGE_H_PT - 5 * 72,
      size: 0.5 * 72,
      borderColor: rgb(INK[0], INK[1], INK[2]),
      borderWidth: 1.0,
    });
    const controlLines = (
      await snapshotPdf(await control.save())
    ).objects.flatMap((o) => o.instructions);
    expect(instructionLines).toEqual(controlLines);
  });

  it('emits the same drawSvgPath operators for a path diamond', async () => {
    const { instructionLines } = await renderPdf([diamondOp]);
    const control = await PDFDocument.create({ updateMetadata: false });
    const page = control.addPage([PAGE_W_IN * 72, PAGE_H_PT]);
    const r = 0.38 * 72;
    page.drawSvgPath(`M 0 ${-r} L ${r} 0 L 0 ${r} L ${-r} 0 Z`, {
      x: 2 * 72,
      y: PAGE_H_PT - 6 * 72,
      color: rgb(INK[0], INK[1], INK[2]),
      borderColor: rgb(INK[0], INK[1], INK[2]),
      borderWidth: 1.0,
    });
    const controlLines = (await snapshotPdf(await control.save())).objects.flatMap(
      (o) => o.instructions,
    );
    expect(instructionLines.map((l) => l.split(' ').pop())).toEqual(
      controlLines.map((l) => l.split(' ').pop()),
    );
    const expectVerts: Array<[number, number]> = [
      [144, PAGE_H_PT - (6 - 0.38) * 72],
      [144 + 0.38 * 72, PAGE_H_PT - 6 * 72],
      [144, PAGE_H_PT - (6 + 0.38) * 72],
      [144 - 0.38 * 72, PAGE_H_PT - 6 * 72],
    ];
    for (const verts of [controlLines, instructionLines].map(absoluteVertices)) {
      expect(verts.length).toBe(4);
      for (let i = 0; i < 4; i += 1) {
        expect(
          Math.hypot(verts[i][0] - expectVerts[i][0], verts[i][1] - expectVerts[i][1]),
        ).toBeLessThan(1e-6);
      }
    }
  });

  it('shifts anchored text by measured font width', async () => {
    const { instructionLines, fonts } = await renderPdf([centeredTextOp]);
    const sizePt = 16;
    const w = fonts.mono.widthOfTextAtSize('POA', sizePt);
    const xOperand = 4 * 72 - w / 2;
    const tm = instructionLines.find((l) => l.endsWith(' Tm'));
    expect(tm, instructionLines.join('\n')).toBeDefined();
    const parts = tm!.split(' ');
    expect(close(Number(parts[4]), xOperand)).toBe(true);
  });

  it('emits identical badge pill width on preview and PDF using Standard-14 Helvetica-Bold metrics', async () => {
    const solution = solveBallistics(DEFAULT_CONFIG);
    const layout = computeTargetLayout(DEFAULT_CONFIG, solution);
    const headerOps = emitHeaderOps({ config: DEFAULT_CONFIG, solution, layout });
    const badgeRect = headerOps.find((op): op is RectOp => op.kind === 'rect' && op.stroke === undefined);
    expect(badgeRect).toBeDefined();

    const { instructionLines, fonts } = await renderPdf([badgeRect!]);
    const expectedWidthPt = fonts.sansBold.widthOfTextAtSize(layout.header.modeBadge, 9.5) + 14;
    expect(close(badgeRect!.width * PT_PER_IN, expectedWidthPt)).toBe(true);

    const preview = renderPreview([badgeRect!]);
    expect(preview).toContain(`width=${badgeRect!.width}`);
    const verts = absoluteVertices(instructionLines);
    const xs = verts.map((v) => v[0]);
    expect(close(Math.max(...xs) - Math.min(...xs), expectedWidthPt)).toBe(true);
  });

  it('sanitizes WinAnsi-unfriendly glyphs identically at emission time for both preview and PDF', async () => {
    const cfg = { ...DEFAULT_CONFIG, title: 'Range Day × — 15 Yards • 中' };
    const solution = solveBallistics(cfg);
    const layout = computeTargetLayout(cfg, solution);
    const ops = emitHeaderOps({ config: cfg, solution, layout });

    const preview = renderPreview(ops);
    expect(preview).toContain('RANGE DAY x - 15 YARDS |');
    expect(preview).not.toContain('•');
    expect(preview).not.toContain('—');
    expect(preview).not.toContain('中');

    const { instructionLines } = await renderPdf(ops);
    const tjLine = instructionLines.find((l) => l.endsWith(' Tj'));
    expect(tjLine).toBeDefined();
  });
});

describe('draw-op conformance: palette round-trip', () => {
  it('formats every triplet to the preview hex and the identical PDF triplet', async () => {
    const triplets = [
      [0.05, 0.05, 0.05, '#0d0d0d'],
      [0.35, 0.35, 0.35, '#595959'],
      [1, 1, 1, '#ffffff'],
      [0.05, 0.58, 0.72, '#0d94b8'],
      [0.96, 0.62, 0.05, '#f59e0d'],
      [0.78, 0.78, 0.78, '#c7c7c7'],
      [0.42, 0.42, 0.42, '#6b6b6b'],
      [0.18, 0.22, 0.28, '#2e3847'],
      [0.06, 0.06, 0.06, '#0f0f0f'],
      [0.08, 0.08, 0.08, '#141414'],
      [0.18, 0.18, 0.18, '#2e2e2e'],
      [0.03, 0.48, 0.62, '#087a9e'],
      [0.82, 0.42, 0.04, '#d16b0a'],
    ] as const;
    for (const [r, g, b, hex] of triplets) {
      expect(tripletToPreviewHex([r, g, b])).toBe(hex);
    }
    const { instructionLines } = await renderPdf([
      { kind: 'rect', x: 1, y: 1, width: 1, height: 1, fill: [0.05, 0.58, 0.72] },
    ]);
    const fillLine = instructionLines.find((l) => l.endsWith('rg'));
    expect(fillLine).toContain('0.05 0.58 0.72 rg');
  });
});

describe('draw-op vocabulary: canonical five-band order and Z-pass layering', () => {
  it('emits background, header, banner, cells, footer, and notes in canonical painter order via emitTargetOps', () => {
    for (const fixture of GOLDEN_FIXTURES) {
      const solution = solutionFor(fixture);
      const layout = computeTargetLayout(fixture.config, solution);
      const input = { config: fixture.config, solution, layout };
      const expected = [
        ...emitBackgroundOps(input),
        ...emitHeaderOps(input),
        ...emitBannerOps(input),
        ...layout.cells.flatMap((cell) => emitCellOps(input, cell)),
        ...emitFooterOps(input),
        ...emitNotesOps(input),
      ];
      expect(emitTargetOps(input), fixture.id).toEqual(expected);
    }
  });

  it('emits Click-Calibrated Grid lines before all click-label masks so lines never strike through labels', async () => {
    const clickConfigs = [
      { ...DEFAULT_CONFIG, templateId: 'click-calibrated' as const, zeroDistanceYds: 25 },
      {
        ...DEFAULT_CONFIG,
        templateId: 'click-calibrated' as const,
        zeroMode: 'offset' as const,
        zeroDistanceYds: 25,
        targetDistanceYds: 10,
      },
    ];

    for (const cfg of clickConfigs) {
      const solution = solveBallistics(cfg);
      const layout = computeTargetLayout(cfg, solution);
      const cellOps = emitCellOps({ config: cfg, solution, layout }, layout.cells[0]);
      const borderIdx = cellOps.findIndex((op) => op.kind === 'rect' && op.stroke !== undefined);
      const gridRegionOps = borderIdx > 0 ? cellOps.slice(0, borderIdx) : cellOps;

      let lastGridLineIdx = -1;
      let firstLabelMaskOrTextIdx = gridRegionOps.length;
      gridRegionOps.forEach((op, idx) => {
        if (op.kind === 'line') lastGridLineIdx = idx;
        if ((op.kind === 'rect' || op.kind === 'text') && idx < firstLabelMaskOrTextIdx) {
          firstLabelMaskOrTextIdx = idx;
        }
      });

      expect(lastGridLineIdx).toBeGreaterThan(-1);
      expect(lastGridLineIdx).toBeLessThan(firstLabelMaskOrTextIdx);

      if (layout.isOffsetZero) {
        const poiTextIdx = cellOps.findIndex(
          (op) => op.kind === 'text' && op.text.startsWith('POI ('),
        );
        const poiMaskIdx = cellOps.findIndex(
          (op, idx) => idx > borderIdx && idx < poiTextIdx && op.kind === 'rect',
        );
        expect(poiTextIdx).toBeGreaterThan(borderIdx);
        expect(poiMaskIdx).toBeGreaterThan(borderIdx);
        expect(poiMaskIdx).toBeLessThan(poiTextIdx);
      }

      const ops = emitTargetOps({ config: cfg, solution, layout });
      const svg = renderPreview(ops);
      if (layout.isOffsetZero) {
        expect(svg).toContain('| "0c"');
      } else {
        expect(svg).not.toContain('| "0c"');
      }
      const { instructionLines } = await renderPdf(ops);
      expect(instructionLines.length).toBeGreaterThan(20);
    }
  });

  it('enforces explicit cell Z-pass order (gridLines < gridMasks < gridLabels and calloutMasks < calloutLabels) across all 30 raster fixtures', () => {
    for (const fixture of ALL_RASTER_FIXTURES) {
      const solution = solutionFor(fixture);
      const layout = computeTargetLayout(fixture.config, solution);
      const gridStartIdx = fixture.config.layoutMode !== 'single' ? 1 : 0;
      for (const cell of layout.cells) {
        const cellOps = emitCellOps({ config: fixture.config, solution, layout }, cell);
        if (fixture.config.layoutMode !== 'single') {
          expect(cellOps[0]?.kind, `${fixture.id} (${cell.id}) cellLabel`).toBe('text');
        }
        const borderIdx = cellOps.findIndex((op) => op.kind === 'rect' && op.stroke !== undefined);
        expect(borderIdx, `${fixture.id} (${cell.id}) border rect`).toBeGreaterThan(gridStartIdx);

        const gridRegionOps = cellOps.slice(gridStartIdx, borderIdx);
        let lastGridLineIdx = -1;
        let firstGridMaskIdx = gridRegionOps.length;
        let lastGridMaskIdx = -1;
        let firstGridLabelIdx = gridRegionOps.length;
        gridRegionOps.forEach((op, idx) => {
          if (op.kind === 'line') lastGridLineIdx = idx;
          if (op.kind === 'rect') {
            firstGridMaskIdx = Math.min(firstGridMaskIdx, idx);
            lastGridMaskIdx = idx;
          }
          if (op.kind === 'text') firstGridLabelIdx = Math.min(firstGridLabelIdx, idx);
        });
        expect(lastGridLineIdx, `${fixture.id} (${cell.id}) gridLines`).toBeGreaterThan(-1);
        expect(lastGridLineIdx, `${fixture.id} (${cell.id}) gridLines < gridLabels`).toBeLessThan(
          firstGridLabelIdx,
        );
        if (layout.clickGrid !== null) {
          expect(lastGridMaskIdx, `${fixture.id} (${cell.id}) gridMasks`).toBeGreaterThan(-1);
          expect(lastGridLineIdx, `${fixture.id} (${cell.id}) gridLines < gridMasks`).toBeLessThan(
            firstGridMaskIdx,
          );
          expect(lastGridMaskIdx, `${fixture.id} (${cell.id}) gridMasks < gridLabels`).toBeLessThan(
            firstGridLabelIdx,
          );
        }

        const postBorderOps = cellOps.slice(borderIdx + 1);
        let lastCalloutMaskIdx = -1;
        let firstCalloutLabelIdx = postBorderOps.length;
        postBorderOps.forEach((op, idx) => {
          if (op.kind === 'rect') lastCalloutMaskIdx = idx;
          if (op.kind === 'text') firstCalloutLabelIdx = Math.min(firstCalloutLabelIdx, idx);
        });
        if (lastCalloutMaskIdx !== -1 && firstCalloutLabelIdx < postBorderOps.length) {
          expect(
            lastCalloutMaskIdx,
            `${fixture.id} (${cell.id}) calloutMasks < calloutLabels`,
          ).toBeLessThan(firstCalloutLabelIdx);
        }
      }
    }
  });

  it('emits enlarged Direct Zero aiming marks in layers.aiming with clipped hollow grid lines, white band ticks, and clamped multi-up bounds', () => {
    const cases = [
      {
        name: '1-up classic XL',
        cfg: {
          ...DEFAULT_CONFIG,
          zeroMode: 'direct' as const,
          zeroDistanceYds: 25,
          layoutMode: 'single' as const,
          aimingMarkSize: 'xl' as const,
        },
      },
      {
        name: '1-up click-calibrated XL',
        cfg: {
          ...DEFAULT_CONFIG,
          templateId: 'click-calibrated' as const,
          clickValueId: '1-moa',
          zeroMode: 'direct' as const,
          zeroDistanceYds: 25,
          layoutMode: 'single' as const,
          aimingMarkSize: 'xl' as const,
        },
      },
      {
        name: '4-up metric A4 XL with holdover table',
        cfg: {
          ...DEFAULT_CONFIG,
          units: 'metric' as const,
          paperSize: 'a4' as const,
          zeroMode: 'direct' as const,
          zeroDistanceYds: 25,
          layoutMode: 'four-up' as const,
          includeHoldoverTable: true,
          aimingMarkSize: 'xl' as const,
        },
      },
    ];

    for (const { name, cfg } of cases) {
      const solution = solveBallistics(cfg);
      const layout = computeTargetLayout(cfg, solution);
      const cell = layout.cells[0];
      const ops = emitCellOps({ config: cfg, solution, layout }, cell);

      // No 0.5" or 1.0" reference circles on enlarged Direct Zero
      expect(ops.filter((op) => op.kind === 'circle'), `${name} no circles`).toHaveLength(0);

      const pathOps = ops.filter((op): op is PathOp => op.kind === 'path');
      expect(pathOps, `${name} exactly 2 POA diamond PathOps`).toHaveLength(2);

      const hollowRadius = pathOps[1].points[1][0];
      const outerRadius = pathOps[0].points[1][0];
      const lastPathIdx = ops.lastIndexOf(pathOps[1]);
      const postHollowLines = ops
        .slice(lastPathIdx + 1)
        .filter((op): op is LineOp => op.kind === 'line');

      // Clipped interior hollow grid/axis lines and outer brackets exist after hollow PathOp
      expect(postHollowLines.length, `${name} post-hollow LineOps`).toBeGreaterThanOrEqual(6);

      // Every post-hollow line stays inside the cell border with >= 0.25" breathing room for labels
      for (const line of postHollowLines) {
        expect(line.x1, `${name} x1 in cell`).toBeGreaterThan(cell.x + 0.25);
        expect(line.x2, `${name} x2 in cell`).toBeGreaterThan(cell.x + 0.25);
        expect(line.x1, `${name} x1 < right`).toBeLessThan(cell.x + cell.width - 0.25);
        expect(line.x2, `${name} x2 < right`).toBeLessThan(cell.x + cell.width - 0.25);
        expect(line.y1, `${name} y1 > top`).toBeGreaterThan(cell.y + 0.25);
        expect(line.y2, `${name} y2 > top`).toBeGreaterThan(cell.y + 0.25);
        expect(line.y1, `${name} y1 < bottom`).toBeLessThan(cell.y + cell.height - 0.25);
        expect(line.y2, `${name} y2 < bottom`).toBeLessThan(cell.y + cell.height - 0.25);
        if (Math.abs(line.x1 - line.x2) < 1e-6) {
          // Vertical strokes preserve bottom-to-top Poppler AA convention
          expect(line.y1, `${name} vertical y1 > y2`).toBeGreaterThan(line.y2);
        }
      }

      // White knockout band ticks appear strictly inside the outer diamond band
      const whiteTicks = postHollowLines.filter(
        (l) => l.stroke[0] === 1 && l.stroke[1] === 1 && l.stroke[2] === 1,
      );
      expect(whiteTicks.length, `${name} knockout ticks`).toBeGreaterThanOrEqual(4);
      for (const tick of whiteTicks) {
        const d1 = Math.abs(tick.x1 - cell.poaX) + Math.abs(tick.y1 - cell.poaY);
        const d2 = Math.abs(tick.x2 - cell.poaX) + Math.abs(tick.y2 - cell.poaY);
        expect(d1, `${name} tick endpoint inside outer`).toBeLessThan(outerRadius);
        expect(d2, `${name} tick endpoint inside outer`).toBeLessThan(outerRadius);
      }

      // Interior hollow lines remain strictly inside the hollow diamond
      const hollowLines = postHollowLines.filter((l) => {
        const d1 = Math.abs(l.x1 - cell.poaX) + Math.abs(l.y1 - cell.poaY);
        const d2 = Math.abs(l.x2 - cell.poaX) + Math.abs(l.y2 - cell.poaY);
        return d1 <= hollowRadius + 1e-6 && d2 <= hollowRadius + 1e-6;
      });
      expect(hollowLines.length, `${name} interior hollow lines`).toBeGreaterThanOrEqual(2);
    }
  });

  it('enforces Alt Ammo Z-order at the configured XL mark size (marker over diamond, no wings) and anchors Click-Calibrated 0c cleanly', () => {
    const baseAlt: TargetConfig = {
      ...DEFAULT_CONFIG,
      templateId: 'click-calibrated',
      clickValueId: '1-moa',
      aimingMarkSize: 'xl',
      zeroMode: 'alt-ammo',
      zeroDistanceYds: 25,
      altTargetDistanceYds: 15,
      altAmmoPresetId: '9mm-100-frn',
      altMuzzleVelocityFps: 1250,
      altBcG1: 0.11,
      altBulletWeightGr: 100,
      altCaliberLabel: '9mm Luger',
      altLoadDescriptor: 'FN FRN',
      altTestDistanceYds: 15,
      altMeasuredElevIn: -0.9,
      altMeasuredWindIn: 0.45,
    };
    baseAlt.altShiftBinding = computeAltShiftBinding(baseAlt);

    const separatedSol = solveBallistics(baseAlt);
    const separatedLayout = computeTargetLayout(baseAlt, separatedSol);
    expect(separatedLayout.isAltAmmo).toBe(true);
    expect(separatedLayout.offsetExceedsGrid).toBe(false);

    const sepCell = separatedLayout.cells[0];
    const sepOps = emitCellOps({ config: baseAlt, solution: separatedSol, layout: separatedLayout }, sepCell);

    // Separated Alt Ammo reaches the enlarged preset at XL (no longer locked
    // to the 0.30" compact diamond).
    const sepPaths = sepOps.filter((op): op is PathOp => op.kind === 'path');
    expect(sepPaths).toHaveLength(2);
    const sepOuterRadius = Math.max(...sepPaths[0].points.map(([x]) => Math.abs(x)));
    expect(sepOuterRadius).toBeGreaterThan(0.3);

    // The ALT POI marker overlays the diamond ink: every marker op (the
    // white-filled backing circle at minimum) sits strictly after both
    // diamond path ops in the flattened stream.
    const sepLastPathIdx = sepOps.lastIndexOf(sepPaths[1]);
    const sepCircleIdxs = sepOps.map((op, i) => (op.kind === 'circle' ? i : -1)).filter((i) => i >= 0);
    expect(sepCircleIdxs.length).toBeGreaterThanOrEqual(2);
    expect(Math.min(...sepCircleIdxs)).toBeGreaterThan(sepLastPathIdx);
    const markerBacking = sepOps.find(
      (op): op is CircleOp =>
        op.kind === 'circle' &&
        op.fill !== undefined &&
        Math.abs(op.cx - sepCell.poiX) < 1e-6 &&
        Math.abs(op.cy - sepCell.poiY) < 1e-6,
    );
    expect(markerBacking).toBeDefined();
    // AE4: backing radius stays 0.26 * offsetScale — unchanged by mark size.
    const sepSeparation = Math.hypot(sepCell.poiX - sepCell.poaX, sepCell.poiY - sepCell.poaY);
    expect(markerBacking!.r).toBeCloseTo(0.26 * sepCell.symbolScale * (sepSeparation < 0.65 ? 0.78 : 1), 9);

    // AE7: wing strokes are dropped for enlarged marks — no aiming `line`
    // op terminates at the poaX ± 0.62 * s wing extent on the POA axis.
    expect(
      sepOps.filter(
        (op): op is LineOp =>
          op.kind === 'line' &&
          Math.abs(op.y1 - sepCell.poaY) < 1e-9 &&
          Math.abs(op.y2 - sepCell.poaY) < 1e-9 &&
          (Math.abs(Math.abs(op.x1 - sepCell.poaX) - 0.62 * sepCell.symbolScale) < 1e-9 ||
            Math.abs(Math.abs(op.x2 - sepCell.poaX) - 0.62 * sepCell.symbolScale) < 1e-9),
      ),
    ).toHaveLength(0);

    // Explicitly separated & unclamped Click-Calibrated anchors 0c gridlines on (poiX, poiY)
    const borderIdx = sepOps.findIndex((op) => op.kind === 'rect' && op.stroke !== undefined);
    const gridOps = sepOps.slice(0, borderIdx);
    const vZeroLine = gridOps.find(
      (op): op is LineOp =>
        op.kind === 'line' &&
        Math.abs(op.x1 - sepCell.poiX) < 1e-6 &&
        Math.abs(op.x2 - sepCell.poiX) < 1e-6,
    );
    const hZeroLine = gridOps.find(
      (op): op is LineOp =>
        op.kind === 'line' &&
        Math.abs(op.y1 - sepCell.poiY) < 1e-6 &&
        Math.abs(op.y2 - sepCell.poiY) < 1e-6,
    );
    expect(vZeroLine).toBeDefined();
    expect(hZeroLine).toBeDefined();

    // Z-order: gridLines < gridMasks < gridLabels, calloutMasks < calloutLabels
    let lastLineIdx = -1;
    let firstMaskIdx = gridOps.length;
    let lastMaskIdx = -1;
    let firstLabelIdx = gridOps.length;
    gridOps.forEach((op, idx) => {
      if (op.kind === 'line') lastLineIdx = idx;
      if (op.kind === 'rect') {
        firstMaskIdx = Math.min(firstMaskIdx, idx);
        lastMaskIdx = idx;
      }
      if (op.kind === 'text') firstLabelIdx = Math.min(firstLabelIdx, idx);
    });
    expect(lastLineIdx).toBeLessThan(firstMaskIdx);
    expect(lastMaskIdx).toBeLessThan(firstLabelIdx);
    const gridZeroTexts = gridOps.filter(
      (op): op is TextOp => op.kind === 'text' && op.text === '0c',
    );
    expect(gridZeroTexts.length).toBeGreaterThanOrEqual(2);

    const postBorderOps = sepOps.slice(borderIdx + 1);
    const maskIdxs = postBorderOps.map((op, i) => (op.kind === 'rect' ? i : -1)).filter((i) => i >= 0);
    const textIdxs = postBorderOps.map((op, i) => (op.kind === 'text' ? i : -1)).filter((i) => i >= 0);
    expect(maskIdxs.length).toBeGreaterThanOrEqual(2);
    expect(Math.max(...maskIdxs)).toBeLessThan(Math.min(...textIdxs));

    // Coinciding (< 0.02") dead-on Alt Ammo XL: enlarged mark emits no ring
    // circles, no 0c label, and the dead-on tag survives at XL.
    const coincidingCfg: TargetConfig = {
      ...baseAlt,
      altMeasuredElevIn: 0,
      altMeasuredWindIn: 0,
    };
    coincidingCfg.altShiftBinding = computeAltShiftBinding(coincidingCfg);
    const coincideSol = solveBallistics(coincidingCfg);
    const coincideLayout = computeTargetLayout(coincidingCfg, coincideSol);
    const coincideCell = coincideLayout.cells[0];
    const coincideOps = emitCellOps(
      { config: coincidingCfg, solution: coincideSol, layout: coincideLayout },
      coincideCell,
    );
    expect(coincideOps.filter((op) => op.kind === 'circle').length).toBe(0);
    expect(coincideOps.some((op) => op.kind === 'text' && op.text === '0c')).toBe(false);
    const deadOnTexts = coincideOps.filter(
      (op): op is TextOp => op.kind === 'text' && op.text.includes('ALT POI = POA'),
    );
    expect(deadOnTexts).toHaveLength(1);
    // Dead-on tag anchors beyond the XL bracket extent, not the Standard 0.56*s anchor.
    const coincGeom = computePoaDiamondGeometry(coincideCell, false, 'xl');
    expect(coincGeom.outerBracket).not.toBeNull();
    const deadOnRect = coincideOps.find(
      (op): op is RectOp =>
        op.kind === 'rect' && op.fill !== undefined && Math.abs(op.x - (deadOnTexts[0].x - 0.03)) < 1e-6,
    );
    expect(deadOnRect).toBeDefined();
    expect(deadOnRect!.x).toBeGreaterThanOrEqual(coincideCell.poaX + coincGeom.outerBracket!.endIn - 0.03);

    // AE2: dead-on Large — tag text + mask ops present, anchored beyond the
    // Large bracket extent (and outside the Standard 0.56*s anchor).
    const deadOnLargeCfg: TargetConfig = { ...coincidingCfg, aimingMarkSize: 'large' };
    deadOnLargeCfg.altShiftBinding = computeAltShiftBinding(deadOnLargeCfg);
    const largeSol = solveBallistics(deadOnLargeCfg);
    const largeLayout = computeTargetLayout(deadOnLargeCfg, largeSol);
    const largeCell = largeLayout.cells[0];
    const largeOps = emitCellOps(
      { config: deadOnLargeCfg, solution: largeSol, layout: largeLayout },
      largeCell,
    );
    const largeTag = largeOps.find(
      (op): op is TextOp => op.kind === 'text' && op.text.includes('ALT POI = POA'),
    );
    expect(largeTag).toBeDefined();
    const largeGeom = computePoaDiamondGeometry(largeCell, false, 'large');
    expect(largeGeom.outerBracket).not.toBeNull();
    const largeRect = largeOps.find(
      (op): op is RectOp =>
        op.kind === 'rect' && op.fill !== undefined && Math.abs(op.x - (largeTag!.x - 0.03)) < 1e-6,
    );
    expect(largeRect).toBeDefined();
    expect(largeRect!.x).toBeGreaterThanOrEqual(largeCell.poaX + largeGeom.outerBracket!.endIn - 0.03);

    // Characterization: Standard Alt Ammo separated keeps today's compact
    // stream — 0.30" x offsetScale diamond, wings terminating at ±0.62 * s.
    const standardAltCfg: TargetConfig = { ...baseAlt, aimingMarkSize: 'standard' };
    standardAltCfg.altShiftBinding = computeAltShiftBinding(standardAltCfg);
    const stdSol = solveBallistics(standardAltCfg);
    const stdLayout = computeTargetLayout(standardAltCfg, stdSol);
    const stdCell = stdLayout.cells[0];
    const stdOps = emitCellOps(
      { config: standardAltCfg, solution: stdSol, layout: stdLayout },
      stdCell,
    );
    const stdPaths = stdOps.filter((op): op is PathOp => op.kind === 'path');
    expect(stdPaths).toHaveLength(2);
    const stdSeparation = Math.hypot(stdCell.poiX - stdCell.poaX, stdCell.poiY - stdCell.poaY);
    expect(Math.max(...stdPaths[0].points.map(([x]) => Math.abs(x)))).toBeCloseTo(
      0.3 * stdCell.symbolScale * (stdSeparation < 0.65 ? 0.78 : 1),
      9,
    );
    const stdWings = stdOps.filter(
      (op): op is LineOp =>
        op.kind === 'line' &&
        Math.abs(op.y1 - stdCell.poaY) < 1e-9 &&
        Math.abs(op.y2 - stdCell.poaY) < 1e-9 &&
        (Math.abs(Math.abs(op.x1 - stdCell.poaX) - 0.62 * stdCell.symbolScale) < 1e-9 ||
          Math.abs(Math.abs(op.x2 - stdCell.poaX) - 0.62 * stdCell.symbolScale) < 1e-9),
    );
    expect(stdWings).toHaveLength(2);

    // Characterization: Offset Zero stays byte-identical to today's locked
    // compact emission even when an XL size is saved in config.
    const offsetCfg: TargetConfig = {
      ...DEFAULT_CONFIG,
      zeroMode: 'offset',
      zeroDistanceYds: 25,
      targetDistanceYds: 10,
      layoutMode: 'single',
    };
    const offsetSolStd = solveBallistics(offsetCfg);
    const offsetLayoutStd = computeTargetLayout(offsetCfg, offsetSolStd);
    const offsetOpsStd = emitCellOps(
      { config: offsetCfg, solution: offsetSolStd, layout: offsetLayoutStd },
      offsetLayoutStd.cells[0],
    );
    const offsetCfgXl: TargetConfig = { ...offsetCfg, aimingMarkSize: 'xl' };
    const offsetSolXl = solveBallistics(offsetCfgXl);
    const offsetLayoutXl = computeTargetLayout(offsetCfgXl, offsetSolXl);
    const offsetOpsXl = emitCellOps(
      { config: offsetCfgXl, solution: offsetSolXl, layout: offsetLayoutXl },
      offsetLayoutXl.cells[0],
    );
    expect(JSON.stringify(offsetOpsXl)).toBe(JSON.stringify(offsetOpsStd));

    // Clamped 4-up falls back 0c anchor to POA (does not label POI as 0c)
    const clampedCfg: TargetConfig = {
      ...baseAlt,
      layoutMode: 'four-up',
      altMeasuredElevIn: -6,
      altMeasuredWindIn: 4,
    };
    clampedCfg.altShiftBinding = computeAltShiftBinding(clampedCfg);
    const clampedSol = solveBallistics(clampedCfg);
    const clampedLayout = computeTargetLayout(clampedCfg, clampedSol);
    expect(clampedLayout.offsetExceedsGrid).toBe(true);
    const clampedCell = clampedLayout.cells[0];
    const clampedOps = emitCellOps(
      { config: clampedCfg, solution: clampedSol, layout: clampedLayout },
      clampedCell,
    );
    const clampedBorderIdx = clampedOps.findIndex((op) => op.kind === 'rect' && op.stroke !== undefined);
    const clampedGridOps = clampedOps.slice(0, clampedBorderIdx);
    expect(
      clampedGridOps.some(
        (op): op is LineOp =>
          op.kind === 'line' &&
          Math.abs(op.x1 - clampedCell.poaX) < 1e-6 &&
          Math.abs(op.x2 - clampedCell.poaX) < 1e-6,
      ),
    ).toBe(true);
    expect(
      clampedGridOps.some(
        (op): op is LineOp =>
          op.kind === 'line' &&
          Math.abs(op.y1 - clampedCell.poaY) < 1e-6 &&
          Math.abs(op.y2 - clampedCell.poaY) < 1e-6,
      ),
    ).toBe(true);
    expect(clampedOps[0]?.kind).toBe('text');
    expect(clampedOps.some((op) => op.kind === 'text' && op.text === '0c')).toBe(false);
  });
});
