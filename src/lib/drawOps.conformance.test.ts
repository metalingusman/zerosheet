import { describe, expect, it } from 'vitest';
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from 'pdf-lib';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  emitCellOps,
  emitTargetOps,
  pickSided,
  tripletToPreviewHex,
  type BadgeOp,
  type CircleOp,
  type DrawOp,
  type FontRole,
  type LineOp,
  type PathOp,
  type RectOp,
  type TextOp,
} from './drawOps';
import { drawOpsToPdf } from './pdfGenerator';
import { renderDrawOp } from '../components/TargetPreview';
import { serializePreview } from './goldens/previewSerializer';
import { snapshotPdf } from './goldens/pdfStream';
import { ALL_RASTER_FIXTURES, GOLDEN_FIXTURES, TEMPLATE_RASTER_FIXTURES, solutionFor } from './goldens/matrix';
import { DEFAULT_CONFIG } from '../data/presets';
import { solveBallistics } from './ballistics';
import { BADGE_WIDTH_COEFFICIENTS } from './divergenceRegistry';
import { computeTargetLayout } from './targetLayout';

/**
 * R15 conformance gate: one synthetic op set goes through both interpreters
 * and each output is checked against the written draw-op contract — the
 * shared inch/top-left coordinate frame, the per-surface unit rules
 * (preview inches / PDF points for dash, inch-first scaling on the PDF
 * side), text anchoring, rect corner handling, the R1 color round-trip, the
 * KTD4 primitive recipes (path == today's drawSvgPath diamond, circle ==
 * today's drawCircle), the R14 badge measurement hook with coefficients
 * sourced from the registry, and R6 WinAnsi sanitization on the PDF side.
 *
 * No sheet section consumes ops until this file is green.
 */

const PAGE_W_IN = 8.5;
const PAGE_H_IN = 11;
const PAGE_H_PT = PAGE_H_IN * 72;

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
  width: { preview: 0.01, pdf: 0.75 / 72 },
  dash: { preview: [0.04, 0.03], pdf: [3, 2] },
};

const rectOp: RectOp = {
  kind: 'rect',
  x: 0.5,
  y: 1.5,
  width: 2,
  height: 0.32,
  fill: WHITE,
  stroke: INK,
  strokeWidth: { preview: 0.017, pdf: 1.2 / 72 },
};

const circleOp: CircleOp = {
  kind: 'circle',
  cx: 4,
  cy: 5,
  r: 0.5,
  stroke: INK,
  strokeWidth: { preview: 0.014, pdf: 1.0 / 72 },
};

// Diamond centered at (2, 6) with half-extent 0.38 in, same vertices today's
// drawDiamond recipe produces from the center.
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
  strokeWidth: { preview: 0.014, pdf: 1.0 / 72 },
};

const textOp: TextOp = {
  kind: 'text',
  text: 'Range Day × 15 yd',
  x: 1,
  baselineY: 0.62,
  anchor: 'start',
  size: { preview: 0.21, pdf: 16 / 72 },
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

const badgeOp: BadgeOp = {
  kind: 'badge',
  text: '15 YD ZERO',
  x: 0.4,
  top: 0.72,
  height: { preview: 0.22, pdf: 16 / 72 },
  fontSize: { preview: 0.125, pdf: 9.5 / 72 },
  fill: INK,
  textFill: WHITE,
  textInsetX: { preview: 0.1, pdf: 7 / 72 },
  textBaseline: { preview: 0.15, pdf: (16 - 4.5) / 72 },
  previewWidthRule: {
    charWidth: BADGE_WIDTH_COEFFICIENTS.previewCharWidth,
    pad: BADGE_WIDTH_COEFFICIENTS.previewPad,
    minWidth: BADGE_WIDTH_COEFFICIENTS.previewMinWidth,
    maxWidth: 6.4,
  },
  pdfWidthRule: { padPt: BADGE_WIDTH_COEFFICIENTS.pdfPadPt },
};

const ALL_OPS: DrawOp[] = [
  lineOp,
  rectOp,
  circleOp,
  diamondOp,
  textOp,
  centeredTextOp,
  badgeOp,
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
  const page = pdfDoc.addPage([PAGE_W_IN * 72, PAGE_H_PT]);
  const fonts: Record<FontRole, PDFFont> = {
    sans: await pdfDoc.embedFont(StandardFonts.Helvetica),
    sansBold: await pdfDoc.embedFont(StandardFonts.HelveticaBold),
    mono: await pdfDoc.embedFont(StandardFonts.Courier),
    monoBold: await pdfDoc.embedFont(StandardFonts.CourierBold),
  };
  drawOpsToPdf(ops, {
    page,
    px: (xIn) => xIn * 72,
    py: (yIn) => PAGE_H_PT - yIn * 72,
    fonts,
  });
  const bytes = await pdfDoc.save();
  const snapshot = await snapshotPdf(bytes);
  const instructionLines = snapshot.objects.flatMap((obj) => obj.instructions);
  return { instructionLines, fonts };
}

describe('draw-op conformance: preview interpreter', () => {
  const preview = renderPreview(ALL_OPS);
  const lines = preview.split('\n');

  it('passes inch geometry through unchanged (shared top-left frame)', () => {
    expect(lines).toContain(
      'line stroke=#595959 stroke-dasharray=0.04 0.03 stroke-width=0.01 x1=1 x2=3 y1=2 y2=4',
    );
    expect(lines).toContain(
      'rect fill=#ffffff height=0.32 stroke=#0d0d0d stroke-width=0.017 width=2 x=0.5 y=1.5',
    );
    // A stroke-only shape renders fill="none" — the legacy preview rule.
    expect(lines).toContain(
      'circle cx=4 cy=5 fill=none r=0.5 stroke=#0d0d0d stroke-width=0.014',
    );
  });

  it('renders a closed path op as a diamond polygon', () => {
    const pathLine = lines.find((l) => l.startsWith('polygon '));
    expect(pathLine).toContain(
      `points=2,${6 - 0.38} ${2 + 0.38},6 2,${6 + 0.38} ${2 - 0.38},6`,
    );
    expect(pathLine).toContain('fill=#0d0d0d');
  });

  it('maps text anchor, baseline, size, and font role to SVG attributes', () => {
    const plain = lines.find((l) => l.startsWith('text') && l.includes('"Range Day × 15 yd"'));
    expect(plain).toContain('font-size=0.21');
    expect(plain).toContain('font-weight=700');
    // SVG defaults are omitted to keep the migrated markup byte-identical to
    // the pre-refactor preview: 'start' anchors and weight-400 runs carry no
    // attribute.
    expect(plain).not.toContain('text-anchor');
    expect(plain).toContain('y=0.62');
    const centered = lines.find((l) => l.startsWith('text') && l.includes('"POA"'));
    expect(centered).toContain('text-anchor=middle');
    expect(centered).toContain('font-family=ui-monospace, SFMono-Regular, Menlo, monospace');
  });

  it('resolves the badge width via the character-count estimate rule', () => {
    // '15 YD ZERO' (10 chars): 10*0.082 + 0.22 = 1.04 -> clamped up to min 1.8
    const badgeRect = lines.find(
      (l) => l.startsWith('rect') && l.includes('height=0.22') && l.includes('fill=#0d0d0d'),
    );
    expect(badgeRect).toContain('width=1.8');
    expect(badgeRect).toContain('x=0.4');
    expect(badgeRect).toContain('y=0.72');
  });

  it('keeps Unicode glyphs verbatim (no PDF sanitization here)', () => {
    expect(preview).toContain('Range Day × 15 yd');
  });
});

const close = (a: number, b: number) => Math.abs(a - b) < 1e-6;

/** pdf-lib wraps drawLine/drawRectangle/drawSvgPath in a translate cm. */
function firstTranslate(lines: string[]): { x: number; y: number } {
  const cm = lines.find((l) => /^1 0 0 1 \S+ \S+ cm$/.test(l));
  expect(cm, `no translate cm in:\n${lines.join('\n')}`).toBeDefined();
  const parts = cm!.split(' ');
  return { x: Number(parts[4]), y: Number(parts[5]) };
}

/**
 * Local-space coordinates of m/l vertex instructions made absolute by the
 * active translate. Handles both axis orientations pdf-lib uses: the plain
 * `1 0 0 1` translate for drawLine/drawRectangle and the `1 0 0 -1` flip
 * drawSvgPath emits (its path coordinates are top-down).
 */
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
      // pdf-lib can repeat the current point before a line; keep one entry
      if (prev && Math.abs(prev[0] - abs[0]) < 1e-9 && Math.abs(prev[1] - abs[1]) < 1e-9) continue;
      verts.push(abs);
    }
  }
  return verts;
}

describe('draw-op conformance: PDF interpreter', () => {
  it('converts inches to points once, flipping y from the page bottom', async () => {
    const { instructionLines } = await renderPdf([lineOp]);
    // (1,2)-(3,4) in -> (72, 792-144)-(216, 792-288); drawLine emits absolute
    // m/l with no cm wrap
    const verts = absoluteVertices(instructionLines);
    expect(close(verts[0][0], 72)).toBe(true);
    expect(close(verts[0][1], 648)).toBe(true);
    expect(close(verts[1][0], 216)).toBe(true);
    expect(close(verts[1][1], 504)).toBe(true);
    // thickness 0.75 pt (from the op's pdf-inch 0.75/72 * 72), dash array in
    // points passed through
    const styled = instructionLines.filter((l) => l === '0.75 w' || l === '[ 3 2 ] 0 d');
    expect(styled.length, instructionLines.join('\n')).toBe(2);
  });

  it('places rects by top-left inch corners converted to PDF bottom-left', async () => {
    const { instructionLines } = await renderPdf([rectOp]);
    // x=0.5in, y bottom = 792 - (1.5+0.32)*72, w=144, h=23.04
    const t = firstTranslate(instructionLines);
    expect(close(t.x, 0.5 * 72)).toBe(true);
    expect(close(t.y, PAGE_H_PT - (1.5 + 0.32) * 72)).toBe(true);
    const verts = absoluteVertices(instructionLines);
    expect(verts.length).toBe(4);
    expect(close(verts[1][1], PAGE_H_PT - (1.5 + 0.32) * 72 + 0.32 * 72)).toBe(true);
    expect(close(verts[2][0], 0.5 * 72 + 2 * 72)).toBe(true);
  });

  it('emits the drawCircle recipe for circle ops (primitive pin, KTD4)', async () => {
    const { instructionLines } = await renderPdf([circleOp]);
    // pdf-lib's drawCircle approximates with bezier curves; pin the recipe's
    // center and radius against a direct drawCircle call
    const control = await PDFDocument.create({ updateMetadata: false });
    const page: PDFPage = control.addPage([PAGE_W_IN * 72, PAGE_H_PT]);
    const font = await control.embedFont(StandardFonts.Helvetica);
    void font;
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

  it('emits the same drawSvgPath operators for a path diamond as the legacy recipe (primitive pin, KTD4)', async () => {
    const { instructionLines } = await renderPdf([diamondOp]);
    const control = await PDFDocument.create({ updateMetadata: false });
    const page = control.addPage([PAGE_W_IN * 72, PAGE_H_PT]);
    const r = 0.38 * 72;
    // The pre-refactor drawDiamond helper's exact recipe (center-relative):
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
    // Same operator sequence...
    expect(instructionLines.map((l) => l.split(' ').pop())).toEqual(
      controlLines.map((l) => l.split(' ').pop()),
    );
    // ...and the same four absolute vertices: top, right, bottom, left.
    const expectVerts: Array<[number, number]> = [
      [144, PAGE_H_PT - (6 - 0.38) * 72],
      [144 + 0.38 * 72, PAGE_H_PT - 6 * 72],
      [144, PAGE_H_PT - (6 + 0.38) * 72],
      [144 - 0.38 * 72, PAGE_H_PT - 6 * 72],
    ];
    for (const verts of [controlLines, instructionLines].map(absoluteVertices)) {
      expect(verts.length, `expected 4 vertices in:\n${verts.map(String).join('\n')}`).toBe(4);
      for (let i = 0; i < 4; i += 1) {
        expect(
          Math.hypot(verts[i][0] - expectVerts[i][0], verts[i][1] - expectVerts[i][1]),
          `vertex ${i}: ${String(verts[i])} vs ${String(expectVerts[i])}`,
        ).toBeLessThan(1e-6);
      }
    }
  });

  it('shifts anchored text by measured font width (R14, interpreter-resident)', async () => {
    const { instructionLines, fonts } = await renderPdf([centeredTextOp]);
    const sizePt = 16; // op's pdf side 16/72 in -> *72
    const w = fonts.mono.widthOfTextAtSize('POA', sizePt);
    const xOperand = 4 * 72 - w / 2;
    // pdf-lib writes the text matrix `1 0 0 1 x y Tm` then `(POA) Tj`.
    const tm = instructionLines.find((l) => l.endsWith(' Tm'));
    expect(tm, instructionLines.join('\n')).toBeDefined();
    const parts = tm!.split(' ');
    expect(close(Number(parts[4]), xOperand)).toBe(true);
  });

  it('measures the badge width with the embedded font (KTD4/R14 hook)', async () => {
    const { instructionLines, fonts } = await renderPdf([badgeOp]);
    const w = fonts.sansBold.widthOfTextAtSize('15 YD ZERO', (9.5 / 72) * 72);
    const widthPt = w + BADGE_WIDTH_COEFFICIENTS.pdfPadPt;
    // The badge pill is the first shape drawn; its path vertices' x extent
    // equals the measured width.
    const verts = absoluteVertices(instructionLines.slice(
      0,
      instructionLines.findIndex((l) => l === 'f' || l === 'B') + 1,
    ));
    const xs = verts.map((v) => v[0]);
    expect(close(Math.max(...xs) - Math.min(...xs), widthPt)).toBe(true);
  });

  it('sanitizes WinAnsi-unfriendly glyphs for the PDF only (R6)', async () => {
    const { instructionLines } = await renderPdf([textOp]);
    const textLine = instructionLines.find((l) => l.endsWith(' Tj'));
    expect(textLine, instructionLines.join('\n')).toBeDefined();
    // pdf-lib writes WinAnsi text as a hex string operand.
    const operand = textLine!.split(' ')[0];
    expect(operand.startsWith('<') && operand.endsWith('>')).toBe(true);
    const hex = operand.slice(1, -1);
    let decoded = '';
    for (let i = 0; i + 1 < hex.length; i += 2) {
      decoded += String.fromCharCode(parseInt(hex.slice(i, i + 2), 16));
    }
    expect(decoded).toBe('Range Day x 15 yd');
  });
});

describe('draw-op conformance: R1 palette round-trip', () => {
  it('formats every triplet to the preview hex and the identical PDF triplet', async () => {
    const triplets = [
      [0.05, 0.05, 0.05, '#0d0d0d'],
      [0.35, 0.35, 0.35, '#595959'],
      [1, 1, 1, '#ffffff'],
      [0.05, 0.58, 0.72, '#0d94b8'],
      [0.96, 0.62, 0.05, '#f59e0d'],
      // Cell-region triplets (SHEET_COLORS extended for U4):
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

describe('draw-op vocabulary: emitted sections', () => {
  it('emits header, notes, and cell ops for every fixture (footer still legacy)', () => {
    // U3 migrated the header (KTD3 order: title, badge, subtitle, scale-box
    // rect, three quarter ticks, label, caption, divider) and the notes line;
    // U4 appended the target cells (label, grid lines with labels, tick
    // passes, border, aiming geometry) after them.
    const headerThenNotesOrder = [
      'text', // title
      'badge', // mode badge
      'text', // subtitle
      'rect', // scale verification box
      'line', // quarter tick 1
      'line', // half tick
      'line', // quarter tick 3
      'text', // SCALE CHECK label
      'text', // PRINT AT 100% caption
      'line', // header divider
      'text', // notes fill-in line
      'text', // notes right label
    ];
    // Every fixture draws at least one cell: grid labels (text), grid and
    // tick lines, the border rect, reference/impact circles, and diamonds.
    const cellKindSet = new Set(['text', 'line', 'rect', 'circle', 'path']);
    for (const fixture of GOLDEN_FIXTURES) {
      const solution = solutionFor(fixture);
      const layout = computeTargetLayout(fixture.config, solution);
      const ops = emitTargetOps({ config: fixture.config, solution, layout });
      expect(ops.slice(0, headerThenNotesOrder.length).map((op) => op.kind), fixture.id).toEqual(
        headerThenNotesOrder,
      );
      const cellOps = ops.slice(headerThenNotesOrder.length);
      expect(cellOps.length, fixture.id).toBeGreaterThan(0);
      expect(
        new Set(cellOps.map((op) => op.kind)),
        fixture.id,
      ).toEqual(cellKindSet);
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
          (op) => op.kind === 'text' && typeof op.text === 'string' && op.text.startsWith('POI ('),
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

  it('keeps grid-span lines ahead of white mask rects and click labels across all raster fixtures (painter Z-order)', () => {
    const isCellSpanLine = (op: DrawOp, cell: { x: number; y: number; width: number; height: number }) => {
      if (op.kind !== 'line') return false;
      const x1 = pickSided(op.x1, 'preview');
      const x2 = pickSided(op.x2, 'preview');
      const y1 = pickSided(op.y1, 'preview');
      const y2 = pickSided(op.y2, 'preview');
      const eps = 1e-6;
      const spansX = Math.abs(x1 - cell.x) < eps && Math.abs(x2 - (cell.x + cell.width)) < eps;
      const spansY = Math.abs(y1 - cell.y) < eps && Math.abs(y2 - (cell.y + cell.height)) < eps;
      return spansX || spansY;
    };

    for (const fixture of ALL_RASTER_FIXTURES) {
      const solution = solutionFor(fixture);
      const layout = computeTargetLayout(fixture.config, solution);
      for (const cell of layout.cells) {
        const cellOps = emitCellOps({ config: fixture.config, solution, layout }, cell);
        let lastGridSpanLineIdx = -1;
        let firstMaskRectIdx = cellOps.length;
        cellOps.forEach((op, idx) => {
          if (isCellSpanLine(op, cell)) lastGridSpanLineIdx = idx;
          if (op.kind === 'rect' && op.fill !== undefined && op.stroke === undefined && idx < firstMaskRectIdx) {
            firstMaskRectIdx = idx;
          }
        });
        if (firstMaskRectIdx < cellOps.length) {
          expect(
            lastGridSpanLineIdx,
            `${fixture.id} (${cell.id}): grid line emitted after mask rect`,
          ).toBeLessThan(firstMaskRectIdx);
        }
      }
    }

    for (const fixture of TEMPLATE_RASTER_FIXTURES) {
      const solution = solutionFor(fixture);
      const layout = computeTargetLayout(fixture.config, solution);
      const gridStartIdx = fixture.config.layoutMode !== 'single' ? 1 : 0;
      for (const cell of layout.cells) {
        const cellOps = emitCellOps({ config: fixture.config, solution, layout }, cell);
        const borderIdx = cellOps.findIndex((op) => op.kind === 'rect' && op.stroke !== undefined);
        const gridRegionOps = cellOps.slice(gridStartIdx, borderIdx);
        let lastGridLineIdx = -1;
        let firstMaskOrTextIdx = gridRegionOps.length;
        gridRegionOps.forEach((op, idx) => {
          if (op.kind === 'line') lastGridLineIdx = idx;
          if ((op.kind === 'rect' || op.kind === 'text') && idx < firstMaskOrTextIdx) {
            firstMaskOrTextIdx = idx;
          }
        });
        expect(lastGridLineIdx, `${fixture.id} (${cell.id})`).toBeGreaterThan(-1);
        expect(lastGridLineIdx, `${fixture.id} (${cell.id})`).toBeLessThan(firstMaskOrTextIdx);
      }
    }
  });
});
