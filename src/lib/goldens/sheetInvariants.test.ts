import { describe, expect, it } from 'vitest';
import { PDFDocument, StandardFonts } from 'pdf-lib';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { TargetPreview } from '../../components/TargetPreview';
import { DEFAULT_CONFIG } from '../../data/presets';
import { solveBallistics } from '../ballistics';
import { emitCellOps, emitTargetOps, PT_PER_IN, type PathOp, type RectOp, type TextOp } from '../drawOps';
import { generateTargetPdf } from '../pdfGenerator';
import { computePoaDiamondGeometry } from '../poaGeometry';
import { computePoaDiamondMetrics } from '../reticleFitCheck';
import { computeTargetLayout } from '../targetLayout';
import { sanitizePdfText } from '../winAnsi';
import { ALL_RASTER_FIXTURES, solutionFor } from './matrix';
import { snapshotPdf } from './pdfStream';
import { serializePreview } from './previewSerializer';

function decodeHexOperand(operand: string): string {
  const hex = operand.slice(1, -1);
  let out = '';
  for (let i = 0; i + 1 < hex.length; i += 2) {
    out += String.fromCharCode(parseInt(hex.slice(i, i + 2), 16));
  }
  return out;
}

function extractPdfTextStrings(instructions: string[]): string[] {
  const texts: string[] = [];
  for (const instr of instructions) {
    if (!instr.endsWith(' Tj')) continue;
    const operand = instr.split(' ')[0];
    if (operand.startsWith('<') && operand.endsWith('>')) {
      texts.push(decodeHexOperand(operand));
    }
  }
  return texts;
}

function extractPdfSegments(instructions: string[]) {
  const segs: Array<{ x1: number; y1: number; x2: number; y2: number }> = [];
  for (let i = 0; i + 1 < instructions.length; i += 1) {
    const move = instructions[i].match(/^(-?[\d.]+) (-?[\d.]+) m$/);
    const line = instructions[i + 1].match(/^(-?[\d.]+) (-?[\d.]+) l$/);
    if (move && line) {
      segs.push({
        x1: Number(move[1]),
        y1: Number(move[2]),
        x2: Number(line[1]),
        y2: Number(line[2]),
      });
    }
  }
  return segs;
}

function extractScaleBoxWidthPt(instructions: string[], scaleBoxTopPt: number): number | null {
  for (let i = 0; i + 6 < instructions.length; i += 1) {
    const cm = instructions[i].match(/^1 0 0 1 (-?[\d.]+) (-?[\d.]+) cm$/);
    if (!cm || (Number(cm[1]) === 0 && Number(cm[2]) === 0)) continue;
    const ty = Number(cm[2]);
    let j = i + 1;
    while (j < instructions.length && instructions[j] === '1 0 0 1 0 0 cm') {
      j += 1;
    }
    if (j + 2 >= instructions.length) continue;
    const v2 = instructions[j + 1].match(/^(-?[\d.]+) (-?[\d.]+) l$/);
    const v3 = instructions[j + 2].match(/^(-?[\d.]+) (-?[\d.]+) l$/);
    if (instructions[j] === '0 0 m' && v2 && v3) {
      const h = Number(v2[2]);
      const w = Number(v3[1]);
      if (Math.abs(ty + h - scaleBoxTopPt) < 1 && Math.abs(h - 0.32 * PT_PER_IN) < 1) {
        return w;
      }
    }
  }
  return null;
}

function sortedUnique(values: number[], eps = 1e-3): number[] {
  const sorted = [...values].sort((a, b) => a - b);
  const out: number[] = [];
  for (const v of sorted) {
    if (out.length === 0 || Math.abs(v - out[out.length - 1]) > eps) {
      out.push(v);
    }
  }
  return out;
}

function opTagName(kind: string): string {
  return kind === 'path' ? 'polygon' : kind;
}

function extractAttr(line: string, name: string): string | null {
  const m = line.match(new RegExp(`(?:^|\\s)${name}=([^\\s]+)`));
  return m ? m[1] : null;
}

function extractTextContent(line: string): string {
  const idx = line.indexOf('| "');
  if (idx === -1) return '';
  return line.slice(idx + 3, -1);
}

describe('21-fixture sheet invariants (Draw-Op v2)', () => {
  it('verifies 72 pt/in scale, grid spacing, Z-pass ordering, WinAnsi safety, and TargetPreview SVG parity across all 21 fixtures', async () => {
    const refDoc = await PDFDocument.create();
    const boldFont = await refDoc.embedFont(StandardFonts.HelveticaBold);

    for (const fixture of ALL_RASTER_FIXTURES) {
      const solution = solutionFor(fixture);
      const layout = computeTargetLayout(fixture.config, solution);
      const ops = emitTargetOps({ config: fixture.config, solution, layout });

      // 1. Exact 72 pt/in PDF dimensions & single-page export
      const pdfBytes = await generateTargetPdf(fixture.config, solution);
      const parsed = await PDFDocument.load(pdfBytes);
      expect(parsed.getPageCount(), fixture.id).toBe(1);
      const page = parsed.getPage(0);
      expect(page.getWidth(), fixture.id).toBeCloseTo(layout.pageWidthIn * PT_PER_IN, 3);
      expect(page.getHeight(), fixture.id).toBeCloseTo(layout.pageHeightIn * PT_PER_IN, 3);

      const snapshot = await snapshotPdf(pdfBytes);
      const instructions = snapshot.objects.flatMap((o) => o.instructions);

      // 2. Physical scale verification box width (1.00" Imperial / 25 mm Metric)
      const expectedScaleBoxIn = fixture.config.units === 'metric' ? 25 / 25.4 : 1.0;
      const scaleBoxTopPt = (layout.pageHeightIn - (layout.header.y + 0.1)) * PT_PER_IN;
      const pdfScaleBoxW = extractScaleBoxWidthPt(instructions, scaleBoxTopPt);
      expect(pdfScaleBoxW, `${fixture.id} scale box in PDF`).not.toBeNull();
      expect(pdfScaleBoxW!, `${fixture.id} scale box width`).toBeCloseTo(
        expectedScaleBoxIn * PT_PER_IN,
        3,
      );

      // 3. Physical grid-step spacing in PDF stream
      const cell0 = layout.cells[0];
      const pdfSegs = extractPdfSegments(instructions);
      const vGridXsPt = sortedUnique(
        pdfSegs
          .filter(
            (s) =>
              Math.abs(s.x1 - s.x2) < 0.01 &&
              Math.abs(Math.abs(s.y2 - s.y1) - cell0.height * PT_PER_IN) < 0.5 &&
              s.x1 > cell0.x * PT_PER_IN + 1 &&
              s.x1 < (cell0.x + cell0.width) * PT_PER_IN - 1,
          )
          .map((s) => s.x1),
      );
      expect(vGridXsPt.length, `${fixture.id} vertical grid lines`).toBeGreaterThanOrEqual(2);
      const expectedGridStepIn = layout.clickGrid ? layout.clickGrid.gridStepIn : expectedScaleBoxIn;
      expect(
        Math.abs((vGridXsPt[1] - vGridXsPt[0]) / PT_PER_IN - expectedGridStepIn),
        `${fixture.id} grid step`,
      ).toBeLessThan(0.001);

      // 4. WinAnsi safety on every emitted TextOp and PDF Tj string
      for (const op of ops) {
        if (op.kind === 'text') {
          expect(op.text, fixture.id).toBe(sanitizePdfText(op.text));
          expect(op.text, fixture.id).not.toMatch(/[•×—–]/);
        }
      }
      const pdfTexts = extractPdfTextStrings(instructions);
      const emittedTexts = ops
        .filter((op): op is TextOp => op.kind === 'text')
        .map((op) => op.text);
      expect(pdfTexts, `${fixture.id} PDF text count`).toEqual(emittedTexts);

      // 5. Render TargetPreview static markup and verify SVG primitive parity
      const staticMarkup = renderToStaticMarkup(
        createElement(TargetPreview, { config: fixture.config, solution }),
      );
      const sheetSvgIndex = staticMarkup.indexOf('<svg viewBox=');
      expect(sheetSvgIndex, fixture.id).toBeGreaterThan(-1);
      const sheetMarkup = staticMarkup.slice(sheetSvgIndex);
      const serialized = serializePreview(sheetMarkup);
      const allLines = serialized.split('\n').filter(Boolean);
      const svgStart = allLines.findIndex((l) => l.startsWith('svg '));
      expect(svgStart, fixture.id).toBe(0);
      const svgLines = allLines.slice(1);

      // First element inside <svg> is the white full-page backdrop rect
      expect(svgLines[0], fixture.id).toBe(
        `rect fill=#ffffff height=${layout.pageHeightIn} width=${layout.pageWidthIn} x=0 y=0`,
      );
      const renderedOpLines = svgLines.slice(1);
      expect(renderedOpLines.length, `${fixture.id} SVG element count`).toBe(ops.length);
      expect(
        renderedOpLines.map((l) => l.split(' ')[0]),
        `${fixture.id} SVG tag order`,
      ).toEqual(ops.map((op) => opTagName(op.kind)));

      // Check SVG scale box width & badge pill width parity with pdf-lib
      const svgScaleBox = renderedOpLines.find(
        (l) =>
          l.startsWith('rect ') &&
          extractAttr(l, 'height') === '0.32' &&
          extractAttr(l, 'fill') === '#ffffff',
      );
      expect(svgScaleBox, `${fixture.id} SVG scale box`).toBeDefined();
      expect(Number(extractAttr(svgScaleBox!, 'width'))).toBeCloseTo(expectedScaleBoxIn, 6);

      const badgeRectOp = ops.find(
        (op): op is RectOp => op.kind === 'rect' && op.stroke === undefined,
      );
      expect(badgeRectOp, `${fixture.id} badge rect op`).toBeDefined();
      const expectedBadgePt =
        boldFont.widthOfTextAtSize(sanitizePdfText(layout.header.modeBadge), 9.5) + 14;
      expect(badgeRectOp!.width * PT_PER_IN, `${fixture.id} badge width`).toBeCloseTo(
        expectedBadgePt,
        6,
      );
      const svgBadgeLine = renderedOpLines[0];
      expect(Number(extractAttr(svgBadgeLine, 'width')) * PT_PER_IN).toBeCloseTo(
        expectedBadgePt,
        6,
      );

      // Every SVG <text> element carries exact sanitized text matching PDF text
      const svgTexts = renderedOpLines
        .filter((l) => l.startsWith('text '))
        .map(extractTextContent);
      expect(svgTexts, `${fixture.id} SVG vs PDF text`).toEqual(
        pdfTexts.map((t) => t.replace(/\s+/g, ' ').trim()),
      );
      const rawSvgTexts = [...staticMarkup.matchAll(/<text\b[^>]*>([^<]*)<\/text>/g)].map((m) =>
        m[1]
          .replace(/&#x27;/g, "'")
          .replace(/&quot;/g, '"')
          .replace(/&amp;/g, '&')
          .replace(/&lt;/g, '<')
          .replace(/&gt;/g, '>'),
      );
      expect(rawSvgTexts, `${fixture.id} raw SVG vs PDF text`).toEqual(pdfTexts);
    }
  });

  it('keeps grid-overflow warning in browser preview chrome only and absent from exported PDF', async () => {
    const fixture = ALL_RASTER_FIXTURES.find((f) => f.id === '13-offset-grid-overflow-warning');
    expect(fixture).toBeDefined();
    const solution = solutionFor(fixture!);
    const layout = computeTargetLayout(fixture!.config, solution);
    expect(layout.layoutWarning).toContain('Calculated offset');

    const markup = renderToStaticMarkup(
      createElement(TargetPreview, { config: fixture!.config, solution }),
    );
    const sheetSvgStart = markup.indexOf('<svg viewBox=');
    expect(sheetSvgStart).toBeGreaterThan(-1);
    const alertPart = markup.slice(0, sheetSvgStart);
    const svgPart = markup.slice(sheetSvgStart);
    expect(alertPart).toContain('role="alert"');
    expect(alertPart).toContain('Calculated offset');
    expect(svgPart).not.toContain('Calculated offset');

    const pdfBytes = await generateTargetPdf(fixture!.config, solution);
    const snapshot = await snapshotPdf(pdfBytes);
    const pdfTexts = extractPdfTextStrings(snapshot.objects.flatMap((o) => o.instructions));
    expect(pdfTexts.join('\n')).not.toContain('Calculated offset');
  });

  it('uses one shared POA diamond geometry across drawOps and reticleFitCheck (Direct, Offset, Compact Offset)', () => {
    const cases: Array<{ cfg: typeof DEFAULT_CONFIG; desc: string }> = [
      { cfg: { ...DEFAULT_CONFIG, layoutMode: 'single' }, desc: 'direct 1-up' },
      { cfg: { ...DEFAULT_CONFIG, layoutMode: 'two-up' }, desc: 'direct 2-up' },
      { cfg: { ...DEFAULT_CONFIG, layoutMode: 'four-up' }, desc: 'direct 4-up' },
      {
        cfg: {
          ...DEFAULT_CONFIG,
          zeroMode: 'offset',
          zeroDistanceYds: 25,
          targetDistanceYds: 10,
        },
        desc: 'offset standard',
      },
      {
        cfg: {
          ...DEFAULT_CONFIG,
          zeroMode: 'offset',
          zeroDistanceYds: 15,
          targetDistanceYds: 10,
        },
        desc: 'offset compact (< 0.65 in)',
      },
    ];

    for (const { cfg, desc } of cases) {
      const solution = solveBallistics(cfg);
      const layout = computeTargetLayout(cfg, solution);
      const cell = layout.cells[0];
      const geom = computePoaDiamondGeometry(cell, layout.isOffsetZero);
      const metrics = computePoaDiamondMetrics(cell, layout.isOffsetZero);

      expect(metrics.poaOuterTipIn, desc).toBe(geom.poaOuterTipIn);
      expect(metrics.poaHollowTipIn, desc).toBe(geom.poaHollowTipIn);
      expect(metrics.poaInscribedOuterIn, desc).toBe(geom.poaInscribedOuterIn);
      expect(metrics.poaInscribedHollowIn, desc).toBe(geom.poaInscribedHollowIn);

      const cellOps = emitCellOps({ config: cfg, solution, layout }, cell);
      const pathOps = cellOps.filter((op): op is PathOp => op.kind === 'path');
      expect(pathOps.length, desc).toBe(2);
      expect(pathOps[0].points[1][0], `${desc} outer diamond`).toBeCloseTo(geom.outerRadiusIn, 12);
      expect(pathOps[1].points[1][0], `${desc} hollow diamond`).toBeCloseTo(geom.hollowRadiusIn, 12);
    }
  });
});
