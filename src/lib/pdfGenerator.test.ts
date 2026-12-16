import { describe, expect, it } from 'vitest';
import { PDFDocument, StandardFonts } from 'pdf-lib';
import { DEFAULT_CONFIG } from '../data/presets';
import { solveBallistics } from './ballistics';
import { snapshotPdf } from './goldens/pdfStream';
import { generateTargetPdf, sanitizePdfText } from './pdfGenerator';
import { computeAltShiftBinding } from './storage';
import { computeTargetLayout, type TargetCell } from './targetLayout';
import type { TargetConfig } from '../types/target';

interface PdfSegment {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

interface PdfTextDraw {
  text: string;
  x: number;
  y: number;
}

function extractPdfSegments(instructions: string[]): PdfSegment[] {
  const segs: PdfSegment[] = [];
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

function decodeHexOperand(operand: string): string {
  const hex = operand.slice(1, -1);
  let out = '';
  for (let i = 0; i + 1 < hex.length; i += 2) {
    out += String.fromCharCode(parseInt(hex.slice(i, i + 2), 16));
  }
  return out;
}

function extractPdfTextDraws(instructions: string[]): PdfTextDraw[] {
  const draws: PdfTextDraw[] = [];
  let lastX = 0;
  let lastY = 0;
  for (const instr of instructions) {
    const tm = instr.match(/^1 0 0 1 (-?[\d.]+) (-?[\d.]+) Tm$/);
    if (tm) {
      lastX = Number(tm[1]);
      lastY = Number(tm[2]);
      continue;
    }
    if (instr.endsWith(' Tj')) {
      const operand = instr.split(' ')[0];
      if (operand.startsWith('<') && operand.endsWith('>')) {
        draws.push({ text: decodeHexOperand(operand), x: lastX, y: lastY });
      }
    }
  }
  return draws;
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
      if (Math.abs(ty + h - scaleBoxTopPt) < 1 && Math.abs(h - 0.32 * 72) < 1) {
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

function extractVerticalGridXs(segs: PdfSegment[], cell: TargetCell): number[] {
  return sortedUnique(
    segs
      .filter(
        (s) =>
          Math.abs(s.x1 - s.x2) < 0.01 &&
          Math.abs(Math.abs(s.y2 - s.y1) - cell.height * 72) < 0.5 &&
          s.x1 > cell.x * 72 + 1 &&
          s.x1 < (cell.x + cell.width) * 72 - 1
      )
      .map((s) => s.x1)
  );
}

describe('Vector PDF Target Generator', () => {
  it('generates valid exact-scale US Letter PDF (612 × 792 pt)', async () => {
    const sol = solveBallistics(DEFAULT_CONFIG);
    const bytes = await generateTargetPdf(DEFAULT_CONFIG, sol);
    expect(bytes.byteLength).toBeGreaterThan(1500);

    const parsed = await PDFDocument.load(bytes);
    expect(parsed.getPageCount()).toBe(1);
    const page = parsed.getPage(0);
    expect(page.getWidth()).toBeCloseTo(612, 1);
    expect(page.getHeight()).toBeCloseTo(792, 1);
  });

  it('generates valid offset-zeroing color A4 4-up PDF (595.28 × 841.89 pt)', async () => {
    const cfg = {
      ...DEFAULT_CONFIG,
      title: 'Glock 19 MOS — 124gr HST',
      units: 'metric' as const,
      zeroMode: 'offset' as const,
      zeroDistanceYds: 25,
      targetDistanceYds: 10,
      paperSize: 'a4' as const,
      layoutMode: 'four-up' as const,
      sheetScheme: 'color' as const,
    };
    const sol = solveBallistics(cfg);
    const bytes = await generateTargetPdf(cfg, sol);
    const parsed = await PDFDocument.load(bytes);
    const page = parsed.getPage(0);
    expect(page.getWidth()).toBeCloseTo(595.28, 0);
    expect(page.getHeight()).toBeCloseTo(841.89, 0);
  });

  it('generates valid 11×17 Ledger PDF (792 × 1224 pt)', async () => {
    const cfg = {
      ...DEFAULT_CONFIG,
      paperSize: 'ledger' as const,
      layoutMode: 'two-up' as const,
    };
    const sol = solveBallistics(cfg);
    const bytes = await generateTargetPdf(cfg, sol);
    const parsed = await PDFDocument.load(bytes);
    const page = parsed.getPage(0);
    expect(page.getWidth()).toBeCloseTo(792, 1);
    expect(page.getHeight()).toBeCloseTo(1224, 1);
  });
});

describe('Click-Calibrated Grid PDF exact scale & coordinates', () => {
  it('prints 25 yd / 1 MOA at exact 1 click per square and 1.00" scale check box', async () => {
    const cfg: TargetConfig = {
      ...DEFAULT_CONFIG,
      templateId: 'click-calibrated',
      zeroMode: 'direct',
      zeroDistanceYds: 25,
      clickValueId: '1-moa',
      units: 'imperial',
      paperSize: 'letter',
      layoutMode: 'single',
    };
    const sol = solveBallistics(cfg);
    const layout = computeTargetLayout(cfg, sol);
    expect(layout.clickGrid?.clicksPerSquare).toBe(1);

    const bytes = await generateTargetPdf(cfg, sol);
    const instructions = (await snapshotPdf(bytes)).objects.flatMap((o) => o.instructions);
    const segs = extractPdfSegments(instructions);
    const pageH = layout.pageHeightIn * 72;
    const cell = layout.cells[0];

    const vGridXs = extractVerticalGridXs(segs, cell);
    expect(vGridXs.length).toBeGreaterThan(8);
    const expectedStepIn = 25 * 36 * Math.tan(Math.PI / (180 * 60));
    const measuredStepIn = (vGridXs[1] - vGridXs[0]) / 72;
    expect(Math.abs(measuredStepIn - expectedStepIn)).toBeLessThan(0.001);

    const scaleBoxW = extractScaleBoxWidthPt(instructions, pageH - (layout.header.y + 0.1) * 72);
    expect(scaleBoxW).not.toBeNull();
    expect(scaleBoxW!).toBeCloseTo(72, 3);
  });

  it('prints 10 yd / 1 MOA at 5 clicks per square with exact click spacing', async () => {
    const cfg: TargetConfig = {
      ...DEFAULT_CONFIG,
      templateId: 'click-calibrated',
      zeroMode: 'direct',
      zeroDistanceYds: 10,
      clickValueId: '1-moa',
      units: 'imperial',
      paperSize: 'letter',
      layoutMode: 'single',
    };
    const sol = solveBallistics(cfg);
    const layout = computeTargetLayout(cfg, sol);
    expect(layout.clickGrid?.clicksPerSquare).toBe(5);

    const bytes = await generateTargetPdf(cfg, sol);
    const instructions = (await snapshotPdf(bytes)).objects.flatMap((o) => o.instructions);
    const segs = extractPdfSegments(instructions);
    const cell = layout.cells[0];

    const vGridXs = extractVerticalGridXs(segs, cell);
    const expectedStepIn = 5 * 10 * 36 * Math.tan(Math.PI / (180 * 60));
    expect(Math.abs((vGridXs[1] - vGridXs[0]) / 72 - expectedStepIn)).toBeLessThan(0.001);

    const labels = extractPdfTextDraws(instructions).map((t) => t.text);
    expect(labels).toContain('-5c');
    expect(labels).toContain('+5c');
  });

  it('anchors Offset Zero 25 @ 10 yd 0c axis line and 0c label to cell.poiY', async () => {
    const cfg: TargetConfig = {
      ...DEFAULT_CONFIG,
      templateId: 'click-calibrated',
      zeroMode: 'offset',
      zeroDistanceYds: 25,
      targetDistanceYds: 10,
      clickValueId: '1-moa',
      units: 'imperial',
      paperSize: 'letter',
      layoutMode: 'single',
    };
    const sol = solveBallistics(cfg);
    const layout = computeTargetLayout(cfg, sol);
    expect(layout.clickGrid?.clicksPerSquare).toBe(5);

    const bytes = await generateTargetPdf(cfg, sol);
    const instructions = (await snapshotPdf(bytes)).objects.flatMap((o) => o.instructions);
    const segs = extractPdfSegments(instructions);
    const pageH = layout.pageHeightIn * 72;
    const cell = layout.cells[0];
    const expectedPoiYPt = pageH - cell.poiY * 72;

    const hLineAtPoi = segs.find(
      (s) =>
        Math.abs(s.y1 - s.y2) < 0.01 &&
        Math.abs(s.x2 - s.x1 - cell.width * 72) < 0.5 &&
        Math.abs(s.y1 - expectedPoiYPt) < 0.05
    );
    expect(hLineAtPoi).toBeDefined();

    const zeroLabel = extractPdfTextDraws(instructions).find((t) => t.text === '0c');
    expect(zeroLabel).toBeDefined();
    expect(Math.abs(zeroLabel!.y - (pageH - (cell.poiY + 0.025) * 72))).toBeLessThan(0.1);

    const scaleBoxW = extractScaleBoxWidthPt(instructions, pageH - (layout.header.y + 0.1) * 72);
    expect(scaleBoxW!).toBeCloseTo(72, 3);
  });

  it('prints Metric 25 m / 0.1 MRAD at 5 clicks (12.5 mm) per square and exact 25 mm scale box', async () => {
    const dist25mInYds = 25 / 0.9144;
    const cfg: TargetConfig = {
      ...DEFAULT_CONFIG,
      templateId: 'click-calibrated',
      zeroMode: 'direct',
      zeroDistanceYds: dist25mInYds,
      clickValueId: '0.1-mrad',
      units: 'metric',
      paperSize: 'a4',
      layoutMode: 'single',
    };
    const sol = solveBallistics(cfg);
    const layout = computeTargetLayout(cfg, sol);
    expect(layout.clickGrid?.clicksPerSquare).toBe(5);

    const bytes = await generateTargetPdf(cfg, sol);
    const instructions = (await snapshotPdf(bytes)).objects.flatMap((o) => o.instructions);
    const segs = extractPdfSegments(instructions);
    const pageH = layout.pageHeightIn * 72;
    const cell = layout.cells[0];

    const vGridXs = extractVerticalGridXs(segs, cell);
    const expectedStepIn = 12.5 / 25.4;
    expect(Math.abs((vGridXs[1] - vGridXs[0]) / 72 - expectedStepIn)).toBeLessThan(0.001);

    const scaleBoxW = extractScaleBoxWidthPt(instructions, pageH - (layout.header.y + 0.1) * 72);
    expect(scaleBoxW!).toBeCloseTo((25 / 25.4) * 72, 3);
  });

  it('emits non-empty click labels on 100 yd / 1 MOA / 4-Up', async () => {
    const cfg: TargetConfig = {
      ...DEFAULT_CONFIG,
      templateId: 'click-calibrated',
      zeroMode: 'direct',
      zeroDistanceYds: 100,
      clickValueId: '1-moa',
      units: 'imperial',
      paperSize: 'letter',
      layoutMode: 'four-up',
    };
    const sol = solveBallistics(cfg);
    const bytes = await generateTargetPdf(cfg, sol);
    const instructions = (await snapshotPdf(bytes)).objects.flatMap((o) => o.instructions);
    const labels = extractPdfTextDraws(instructions).map((t) => t.text);
    expect(labels).toContain('-1c');
    expect(labels).toContain('+1c');
  });

  it('keeps Click-Calibrated banner copy WinAnsi-safe and within A4 width', async () => {
    const doc = await PDFDocument.create();
    const font = await doc.embedFont(StandardFonts.Helvetica);
    const cases: TargetConfig[] = [
      { ...DEFAULT_CONFIG, templateId: 'click-calibrated', paperSize: 'a4', zeroDistanceYds: 25 },
      {
        ...DEFAULT_CONFIG,
        templateId: 'click-calibrated',
        paperSize: 'a4',
        zeroMode: 'offset',
        zeroDistanceYds: 25,
        targetDistanceYds: 10,
      },
      {
        ...DEFAULT_CONFIG,
        templateId: 'click-calibrated',
        paperSize: 'a4',
        units: 'metric',
        clickValueId: '0.1-mrad',
        zeroDistanceYds: 25 / 0.9144,
      },
      {
        ...DEFAULT_CONFIG,
        templateId: 'click-calibrated',
        paperSize: 'a4',
        units: 'metric',
        clickValueId: '0.1-mrad',
        zeroMode: 'offset',
        zeroDistanceYds: 25 / 0.9144,
        targetDistanceYds: 10 / 0.9144,
      },
    ];

    for (const cfg of cases) {
      const layout = computeTargetLayout(cfg, solveBallistics(cfg));
      const sec = layout.instructionBanner.secondaryText;
      const unsupportedOutsideBullet = sec.replace(/•/g, '').replace(/[\x20-\x7E\xA0-\xFF]/g, '');
      expect(unsupportedOutsideBullet).toBe('');
      const sanitized = sanitizePdfText(sec);
      expect(font.widthOfTextAtSize(sanitized, 7.6)).toBeLessThan(layout.instructionBanner.width * 72 - 16);
    }
  });

  it('exports exact 72 pt/in PDFs for enlarged Large/XL Direct Zero presets without changing Standard', async () => {
    const standardBytes = await generateTargetPdf(DEFAULT_CONFIG, solveBallistics(DEFAULT_CONFIG));
    const xlCfg: TargetConfig = {
      ...DEFAULT_CONFIG,
      zeroDistanceYds: 25,
      aimingMarkSize: 'xl',
    };
    const xlBytes = await generateTargetPdf(xlCfg, solveBallistics(xlCfg));
    const xlSnapshot = await snapshotPdf(xlBytes);
    const xlInstr = xlSnapshot.objects.flatMap((o) => o.instructions).join('\n');
    const xlPage = (await PDFDocument.load(xlBytes)).getPage(0);
    expect(xlPage.getWidth()).toBeCloseTo(612, 1);
    expect(xlPage.getHeight()).toBeCloseTo(792, 1);
    // 1.60" XL diamond radius = 115.2 pt; 0.55" hollow radius = 39.6 pt
    expect(xlInstr).toContain('115.2');
    expect(xlInstr).toContain('39.6');
    expect(standardBytes.byteLength).toBeGreaterThan(1500);
  });

  it('generates Alt Ammo Pure G1 PDF with estimated click dial row, RTZ summary, and barrel-time caveat', async () => {
    const cfg: TargetConfig = {
      ...DEFAULT_CONFIG,
      zeroMode: 'alt-ammo',
      zeroDistanceYds: 25,
      altTargetDistanceYds: 10,
      ammoPresetId: '9mm-135-csj',
      muzzleVelocityFps: 1125,
      bcG1: 0.145,
      bulletWeightGr: 135,
      caliberLabel: '9mm Luger',
      loadDescriptor: 'FN CSJ',
      altAmmoPresetId: '9mm-100-frn',
      altMuzzleVelocityFps: 1250,
      altBcG1: 0.11,
      altBulletWeightGr: 100,
      altCaliberLabel: '9mm Luger',
      altLoadDescriptor: 'FN FRN',
      clickValueId: '1-moa',
    };
    const sol = solveBallistics(cfg);
    const layout = computeTargetLayout(cfg, sol);
    expect(layout.header.modeBadge).toContain('PURE G1');
    expect(layout.footerTable.hasClicks).toBe(true);
    expect(layout.footerTable.summaryLine).not.toContain('withheld');
    expect(layout.footerTable.summaryLine).toContain('~');
    expect(layout.footerTable.summaryLine).toContain('RTZ');
    expect(layout.footerTable.summaryLine).toContain(
      'barrel time & recoil-impulse differences still require live confirmation',
    );
    expect(layout.instructionBanner.secondaryText).not.toContain('withheld');
    expect(layout.instructionBanner.secondaryText).toContain('~');
    expect(layout.instructionBanner.secondaryText).toContain(
      'barrel time & recoil-impulse differences still require live confirmation',
    );

    // Width-proof the replacement copy at the sizes drawOps renders it (no auto-shrink)
    const doc = await PDFDocument.create();
    const font = await doc.embedFont(StandardFonts.Helvetica);
    const bold = await doc.embedFont(StandardFonts.HelveticaBold);
    expect(bold.widthOfTextAtSize(sanitizePdfText(layout.footerTable.summaryLine ?? ''), 7.0)).toBeLessThan(
      layout.footerTable.width * 72 - 16,
    );
    expect(font.widthOfTextAtSize(sanitizePdfText(layout.instructionBanner.secondaryText), 7.4)).toBeLessThan(
      layout.instructionBanner.width * 72 - 16,
    );

    const bytes = await generateTargetPdf(cfg, sol);
    const parsed = await PDFDocument.load(bytes);
    expect(parsed.getPage(0).getWidth()).toBeCloseTo(612, 1);
    const instr = (await snapshotPdf(bytes)).objects.flatMap((o) => o.instructions);
    const labels = extractPdfTextDraws(instr).map((t) => t.text);
    expect(labels.some((t) => t.includes('PURE G1'))).toBe(true);
    expect(labels.some((t) => t.startsWith('Zeroed: 9mm Luger 135gr'))).toBe(true);
    expect(labels.some((t) => t.startsWith('Shooting: 9mm Luger 100gr'))).toBe(true);
    expect(labels).toContain('DIAL (U/D)');
    const markedClickLabels = labels.filter((t) => t.startsWith('~'));
    expect(markedClickLabels.length).toBeGreaterThan(0);
    // Windage has no Pure G1 estimate: no horizontal click markers on print
    expect(labels.some((t) => /^[~\-]?\d+(\.\d+)? [LR]$/.test(t))).toBe(false);
  });

  it('shows estimated dial and RTZ lines in the banner when Alt Ammo Pure G1 hides the footer table', async () => {
    const cfg: TargetConfig = {
      ...DEFAULT_CONFIG,
      zeroMode: 'alt-ammo',
      zeroDistanceYds: 25,
      altTargetDistanceYds: 10,
      ammoPresetId: '9mm-135-csj',
      muzzleVelocityFps: 1125,
      bcG1: 0.145,
      bulletWeightGr: 135,
      caliberLabel: '9mm Luger',
      loadDescriptor: 'FN CSJ',
      altAmmoPresetId: '9mm-100-frn',
      altMuzzleVelocityFps: 1250,
      altBcG1: 0.11,
      altBulletWeightGr: 100,
      altCaliberLabel: '9mm Luger',
      altLoadDescriptor: 'FN FRN',
      clickValueId: '1-moa',
      includeHoldoverTable: false,
    };
    const sol = solveBallistics(cfg);
    const layout = computeTargetLayout(cfg, sol);
    // Predicted shift must exceed the 0.02" gate for this fixture to exercise the banner path
    const altShiftMag = Math.hypot(
      sol.altSolution!.shootingPoiOffsetIn,
      sol.altSolution!.shootingWindageOffsetIn,
    );
    expect(altShiftMag).toBeGreaterThanOrEqual(0.02);
    expect(layout.footerTable.visible).toBe(false);
    expect(layout.instructionBanner.height).toBeCloseTo(0.58, 6);
    expect(layout.instructionBanner.tertiaryText).toContain('Dial for alt: ~');
    expect(layout.instructionBanner.tertiaryText).toContain('RTZ to 25 yd primary zero: ~');

    const doc = await PDFDocument.create();
    const font = await doc.embedFont(StandardFonts.Helvetica);
    expect(font.widthOfTextAtSize(sanitizePdfText(layout.instructionBanner.secondaryText), 7.4)).toBeLessThan(
      layout.instructionBanner.width * 72 - 16,
    );
    expect(
      font.widthOfTextAtSize(sanitizePdfText(layout.instructionBanner.tertiaryText ?? ''), 7.4),
    ).toBeLessThan(layout.instructionBanner.width * 72 - 16);

    const bytes = await generateTargetPdf(cfg, sol);
    const instr = (await snapshotPdf(bytes)).objects.flatMap((o) => o.instructions);
    const labels = extractPdfTextDraws(instr).map((t) => t.text);
    expect(labels.some((t) => t.startsWith('Dial for alt: ~'))).toBe(true);
  });

  it('keeps the Pure G1 banner on its no-Dial line when the predicted shift is below 0.02 inches', async () => {
    const cfg: TargetConfig = {
      ...DEFAULT_CONFIG,
      zeroMode: 'alt-ammo',
      zeroDistanceYds: 25,
      altTargetDistanceYds: 25,
      ammoPresetId: '9mm-135-csj',
      muzzleVelocityFps: 1125,
      bcG1: 0.145,
      bulletWeightGr: 135,
      caliberLabel: '9mm Luger',
      loadDescriptor: 'FN CSJ',
      altAmmoPresetId: '9mm-135-csj',
      altMuzzleVelocityFps: 1125,
      altBcG1: 0.145,
      altBulletWeightGr: 135,
      altCaliberLabel: '9mm Luger',
      altLoadDescriptor: 'FN CSJ',
      clickValueId: '1-moa',
      includeHoldoverTable: false,
    };
    const sol = solveBallistics(cfg);
    const altShiftMag = Math.hypot(
      sol.altSolution!.shootingPoiOffsetIn,
      sol.altSolution!.shootingWindageOffsetIn,
    );
    expect(altShiftMag).toBeLessThan(0.02);
    const layout = computeTargetLayout(cfg, sol);
    expect(layout.instructionBanner.height).toBeCloseTo(0.44, 6);
    expect(layout.instructionBanner.tertiaryText).toBeUndefined();
    expect(layout.instructionBanner.secondaryText).toContain('~');
    expect(layout.instructionBanner.secondaryText).toContain(
      'barrel time & recoil-impulse differences still require live confirmation',
    );
  });

  it('keeps Alt Ammo Measured and Extrapolated print copy unmarked and unchanged', async () => {
    const extCfg: TargetConfig = {
      ...DEFAULT_CONFIG,
      zeroMode: 'alt-ammo',
      zeroDistanceYds: 25,
      altTargetDistanceYds: 25,
      clickValueId: '1-moa',
      altAmmoPresetId: '9mm-100-frn',
      altMuzzleVelocityFps: 1250,
      altBcG1: 0.11,
      altBulletWeightGr: 100,
      altCaliberLabel: '9mm Luger',
      altLoadDescriptor: 'FN FRN',
      altTestDistanceYds: 10,
      altMeasuredElevIn: -0.9,
      altMeasuredWindIn: 0.35,
    };
    extCfg.altShiftBinding = computeAltShiftBinding(extCfg);
    const sol = solveBallistics(extCfg);
    expect(sol.altSolution?.basis).toBe('extrapolated');

    const layout = computeTargetLayout(extCfg, sol);
    expect(layout.footerTable.summaryLine).toContain('RTZ from 25 yd (Extrapolated)');
    expect(layout.footerTable.summaryLine).not.toContain('~');
    expect(layout.instructionBanner.secondaryText).not.toContain('~');
    expect(layout.instructionBanner.secondaryText).not.toContain(
      'barrel time & recoil-impulse differences still require live confirmation',
    );

    const bytes = await generateTargetPdf(extCfg, sol);
    const instr = (await snapshotPdf(bytes)).objects.flatMap((o) => o.instructions);
    const labels = extractPdfTextDraws(instr).map((t) => t.text);
    expect(labels.some((t) => t.includes('~'))).toBe(false);

    const hidden = computeTargetLayout({ ...extCfg, includeHoldoverTable: false }, sol);
    expect(hidden.instructionBanner.tertiaryText).toContain('Dial for alt: ');
    expect(hidden.instructionBanner.tertiaryText).not.toContain('~');
  });

  it('generates Alt Ammo Measured 2D PDF with stacked V/H footer cells, RTZ summary, and hidden-footer banner clicks', async () => {
    const baseMeasured: TargetConfig = {
      ...DEFAULT_CONFIG,
      zeroMode: 'alt-ammo',
      zeroDistanceYds: 25,
      altTargetDistanceYds: 15,
      ammoPresetId: '9mm-135-csj',
      muzzleVelocityFps: 1125,
      bcG1: 0.145,
      bulletWeightGr: 135,
      caliberLabel: '9mm Luger',
      loadDescriptor: 'FN CSJ',
      altAmmoPresetId: '9mm-100-frn',
      altMuzzleVelocityFps: 1250,
      altBcG1: 0.11,
      altBulletWeightGr: 100,
      altCaliberLabel: '9mm Luger',
      altLoadDescriptor: 'FN FRN',
      clickValueId: '1-moa',
      altTestDistanceYds: 15,
      altMeasuredElevIn: -1.25,
      altMeasuredWindIn: 0.45,
    };
    baseMeasured.altShiftBinding = computeAltShiftBinding(baseMeasured);

    const sol = solveBallistics(baseMeasured);
    const layout = computeTargetLayout(baseMeasured, sol);
    expect(layout.isAltAmmo).toBe(true);
    expect(layout.footerTable.hasClicks).toBe(true);
    expect(layout.footerTable.hasWindage).toBe(true);
    expect(layout.footerTable.summaryLine).toContain('RTZ from 15 yd (Measured) to 25 yd primary zero');
    expect(layout.cells[0].poiX).toBeGreaterThan(layout.cells[0].poaX);
    expect(layout.cells[0].poiY).toBeGreaterThan(layout.cells[0].poaY);

    const bytes = await generateTargetPdf(baseMeasured, sol);
    const instr = (await snapshotPdf(bytes)).objects.flatMap((o) => o.instructions);
    const labels = extractPdfTextDraws(instr).map((t) => t.text);
    expect(labels).toContain('ALT POI (V/H)');
    expect(labels).toContain('DIAL (V/H)');
    expect(labels.some((t) => t.startsWith('ALT POI (1.25" LOW, 0.45" R)'))).toBe(true);
    expect(labels.some((t) => t.startsWith('RTZ from 15 yd (Measured)'))).toBe(true);
    expect(labels.some((t) => t.includes('~'))).toBe(false);

    // Hidden footer table surfaces click & RTZ adjustments directly in instruction banner
    const hiddenFooterCfg: TargetConfig = { ...baseMeasured, includeHoldoverTable: false };
    const hiddenLayout = computeTargetLayout(hiddenFooterCfg, sol);
    expect(hiddenLayout.footerTable.visible).toBe(false);
    expect(hiddenLayout.instructionBanner.tertiaryText).toContain('Dial for alt:');
    expect(hiddenLayout.instructionBanner.tertiaryText).toContain('RTZ to 25 yd primary zero:');
  });

  it('clamps oversized Alt Ammo 2D separation proportionally with [CLAMPED - NOT TO SCALE] and keeps A4 text within width', async () => {
    const bigShiftCfg: TargetConfig = {
      ...DEFAULT_CONFIG,
      units: 'metric',
      paperSize: 'a4',
      layoutMode: 'four-up',
      templateId: 'click-calibrated',
      clickValueId: '0.1-mrad',
      zeroMode: 'alt-ammo',
      zeroDistanceYds: 25 / 0.9144,
      altTargetDistanceYds: 15 / 0.9144,
      altAmmoPresetId: '9mm-100-frn',
      altMuzzleVelocityFps: 1250,
      altBcG1: 0.11,
      altBulletWeightGr: 100,
      altCaliberLabel: '9mm Luger',
      altLoadDescriptor: 'FN FRN',
      altTestDistanceYds: 15 / 0.9144,
      altMeasuredElevIn: -6,
      altMeasuredWindIn: 4,
    };
    bigShiftCfg.altShiftBinding = computeAltShiftBinding(bigShiftCfg);
    const sol = solveBallistics(bigShiftCfg);
    const layout = computeTargetLayout(bigShiftCfg, sol);
    expect(layout.offsetExceedsGrid).toBe(true);
    expect(layout.instructionBanner.primaryText).toContain('[CLAMPED - NOT TO SCALE]');

    // Preserve true ray direction vector (dx / dy ratio preserved on clamp)
    const cell = layout.cells[0];
    const drawnDx = cell.poiX - cell.poaX;
    const drawnDy = cell.poaY - cell.poiY; // positive = HIGH, negative = LOW
    expect(drawnDx / drawnDy).toBeCloseTo(
      sol.altSolution!.shootingWindageOffsetIn / sol.altSolution!.shootingPoiOffsetIn,
      4,
    );

    const doc = await PDFDocument.create();
    const font = await doc.embedFont(StandardFonts.Helvetica);
    const bold = await doc.embedFont(StandardFonts.HelveticaBold);
    const lines = [
      { text: layout.header.subtitle, font, size: 7.8, maxW: layout.header.width * 72 },
      { text: layout.header.secondarySubtitle ?? '', font, size: 7.8, maxW: layout.header.width * 72 },
      { text: layout.instructionBanner.primaryText, font: bold, size: 8.2, maxW: layout.instructionBanner.width * 72 - 16 },
      { text: layout.instructionBanner.secondaryText, font, size: 7.4, maxW: layout.instructionBanner.width * 72 - 16 },
      { text: layout.footerTable.summaryLine ?? '', font: bold, size: 7.0, maxW: layout.footerTable.width * 72 },
    ];
    for (const item of lines) {
      const sanitized = sanitizePdfText(item.text);
      expect(item.font.widthOfTextAtSize(sanitized, item.size)).toBeLessThan(item.maxW);
    }

    const bytes = await generateTargetPdf(bigShiftCfg, sol);
    expect(bytes.byteLength).toBeGreaterThan(1500);
  });

  it('keeps DIAL clicks and RTZ visible across footer and banner when Alt Ammo basis is extrapolated', async () => {
    const extCfg: TargetConfig = {
      ...DEFAULT_CONFIG,
      zeroMode: 'alt-ammo',
      zeroDistanceYds: 25,
      altTargetDistanceYds: 25,
      clickValueId: '1-moa',
      altAmmoPresetId: '9mm-100-frn',
      altMuzzleVelocityFps: 1250,
      altBcG1: 0.11,
      altBulletWeightGr: 100,
      altCaliberLabel: '9mm Luger',
      altLoadDescriptor: 'FN FRN',
      altTestDistanceYds: 10,
      altMeasuredElevIn: -0.9,
      altMeasuredWindIn: 0.35,
    };
    extCfg.altShiftBinding = computeAltShiftBinding(extCfg);
    const sol = solveBallistics(extCfg);
    expect(sol.altSolution?.basis).toBe('extrapolated');
    expect(sol.altSolution?.hasMeasuredShift).toBe(true);

    const bytes = await generateTargetPdf(extCfg, sol);
    const instr = (await snapshotPdf(bytes)).objects.flatMap((o) => o.instructions);
    const labels = extractPdfTextDraws(instr).map((t) => t.text);
    expect(labels).toContain('DIAL (V/H)');
    expect(labels.some((t) => t.startsWith('RTZ from 25 yd (Extrapolated)'))).toBe(true);

    const hiddenBannerLayout = computeTargetLayout({ ...extCfg, includeHoldoverTable: false }, sol);
    expect(hiddenBannerLayout.instructionBanner.tertiaryText).toContain('Dial for alt:');
    expect(hiddenBannerLayout.instructionBanner.tertiaryText).toContain('RTZ to 25 yd primary zero:');
  });
});
