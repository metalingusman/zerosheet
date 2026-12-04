import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PNG } from 'pngjs';
import { PDFDocument } from 'pdf-lib';
import { afterEach, describe, expect, it } from 'vitest';
import {
  assertLinuxArm64,
  assertSinglePagePdf,
  comparePngBuffers,
  composeSummaryContactSheet,
  findOrphanBaselines,
  verifyPngAgainstBaselineFile,
} from './rasterEngine';

function solidPng(width: number, height: number, rgba: [number, number, number, number]): Buffer {
  const png = new PNG({ width, height });
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 4;
      png.data[idx] = rgba[0];
      png.data[idx + 1] = rgba[1];
      png.data[idx + 2] = rgba[2];
      png.data[idx + 3] = rgba[3];
    }
  }
  return PNG.sync.write(png);
}

function withChangedPixel(
  buf: Buffer,
  x: number,
  y: number,
  rgba: [number, number, number, number],
): Buffer {
  const png = PNG.sync.read(buf);
  const idx = (y * png.width + x) * 4;
  png.data[idx] = rgba[0];
  png.data[idx + 1] = rgba[1];
  png.data[idx + 2] = rgba[2];
  png.data[idx + 3] = rgba[3];
  return PNG.sync.write(png);
}

const tempDirs: string[] = [];

function makeTempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'zerosheet-raster-test-'));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()!;
    rmSync(dir, { recursive: true, force: true });
  }
});

describe('rasterEngine', () => {
  it('returns match with zero diffPixels for identical PNG buffers', () => {
    const a = solidPng(40, 30, [255, 255, 255, 255]);
    const b = solidPng(40, 30, [255, 255, 255, 255]);

    const res = comparePngBuffers(a, b);
    expect(res).toEqual({
      status: 'match',
      diffPixels: 0,
      width: 40,
      height: 30,
    });
  });

  it('detects a single-pixel difference and builds a 3x-wide [expected | actual | diff] composite', () => {
    const expected = solidPng(20, 15, [255, 255, 255, 255]);
    const actual = withChangedPixel(expected, 5, 5, [0, 0, 0, 255]);

    const res = comparePngBuffers(expected, actual);
    expect(res.status).toBe('pixel_mismatch');
    if (res.status !== 'pixel_mismatch') return;

    expect(res.diffPixels).toBe(1);
    const composite = PNG.sync.read(res.composite);
    expect(composite.width).toBe(60);
    expect(composite.height).toBe(15);
  });

  it('reports dimension mismatch cleanly without throwing inside pixelmatch and stitches [expected | actual]', () => {
    const expected = solidPng(100, 120, [255, 255, 255, 255]);
    const actual = solidPng(100, 140, [255, 255, 255, 255]);

    const res = comparePngBuffers(expected, actual);
    expect(res.status).toBe('dimension_mismatch');
    if (res.status !== 'dimension_mismatch') return;

    expect(res.expectedWidth).toBe(100);
    expect(res.expectedHeight).toBe(120);
    expect(res.actualWidth).toBe(100);
    expect(res.actualHeight).toBe(140);

    const composite = PNG.sync.read(res.composite);
    expect(composite.width).toBe(200);
    expect(composite.height).toBe(140);
  });

  it('rejects multi-page PDFs before raster comparison', async () => {
    const doc = await PDFDocument.create();
    doc.addPage([612, 792]);
    doc.addPage([612, 792]);
    const bytes = await doc.save();

    await expect(assertSinglePagePdf(bytes, 'multi-page-test')).rejects.toThrow(
      /expected 1 page.*found 2/i,
    );
  });

  it('accepts single-page PDFs', async () => {
    const doc = await PDFDocument.create();
    doc.addPage([612, 792]);
    const bytes = await doc.save();

    await expect(assertSinglePagePdf(bytes, 'single-page-test')).resolves.toBeUndefined();
  });

  it('writes actual PNG and reports missing_baseline when baseline file is absent', () => {
    const dir = makeTempDir();
    const diffsDir = join(dir, 'diffs');
    const actual = solidPng(24, 16, [255, 255, 255, 255]);

    const res = verifyPngAgainstBaselineFile({
      id: '01-missing',
      actualPng: actual,
      baselinePath: join(dir, 'baselines', '01-missing.png'),
      diffsDir,
    });

    expect(res.status).toBe('missing_baseline');
    if (res.status !== 'missing_baseline') return;
    expect(res.artifactPath).toBe(join(diffsDir, '01-missing.actual.png'));
  });

  it('identifies orphan PNG baselines not present in the fixture matrix', () => {
    const dir = makeTempDir();
    writeFileSync(join(dir, '01-direct.png'), 'x');
    writeFileSync(join(dir, '99-orphan.png'), 'x');
    writeFileSync(join(dir, 'notes.txt'), 'ignored');

    expect(findOrphanBaselines(dir, ['01-direct'])).toEqual(['99-orphan.png']);
    expect(findOrphanBaselines(join(dir, 'nonexistent'), ['01-direct'])).toEqual([]);
  });

  it('builds a combined vertical summary contact sheet from failure panels', () => {
    const panelA = solidPng(30, 10, [255, 0, 0, 255]);
    const panelB = solidPng(50, 20, [0, 0, 255, 255]);

    const summaryBuf = composeSummaryContactSheet([panelA, panelB]);
    expect(summaryBuf).not.toBeNull();
    const summary = PNG.sync.read(summaryBuf!);
    expect(summary.width).toBe(50);
    expect(summary.height).toBe(10 + 4 + 20);
  });

  it('enforces the linux/arm64 architecture guard', () => {
    expect(() => assertLinuxArm64('darwin', 'arm64')).toThrow(/linux\/arm64/i);
    expect(() => assertLinuxArm64('linux', 'x64')).toThrow(/linux\/arm64/i);
    expect(() => assertLinuxArm64('linux', 'arm64')).not.toThrow();
  });
});
