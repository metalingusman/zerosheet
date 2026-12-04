import { describe, expect, it } from 'vitest';
import { PDFDocument } from 'pdf-lib';
import { DEFAULT_CONFIG } from '../data/presets';
import { solveBallistics } from './ballistics';
import { generateTargetPdf } from './pdfGenerator';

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
      colorMode: 'color' as const,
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
