import { execFileSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import pixelmatch from 'pixelmatch';
import { PNG } from 'pngjs';
import { PDFDocument } from 'pdf-lib';

export const RASTER_DPI = 150;
export const DEFAULT_BASELINES_DIR = resolve('fidelity/baselines');
export const DEFAULT_DIFFS_DIR = resolve('fidelity/test-results/pdf-diffs');

const PADDING_BG: [number, number, number, number] = [241, 245, 249, 255];
const DIVIDER_BG: [number, number, number, number] = [51, 65, 85, 255];
const DIVIDER_HEIGHT_PX = 4;

export type CompareResult =
  | { status: 'match'; diffPixels: 0; width: number; height: number }
  | {
      status: 'dimension_mismatch';
      expectedWidth: number;
      expectedHeight: number;
      actualWidth: number;
      actualHeight: number;
      composite: Buffer;
    }
  | {
      status: 'pixel_mismatch';
      diffPixels: number;
      width: number;
      height: number;
      composite: Buffer;
    };

export type VerifyBaselineResult =
  | { status: 'match'; diffPixels: 0; width: number; height: number }
  | { status: 'missing_baseline'; artifactPath: string; artifactPng: Buffer }
  | {
      status: 'dimension_mismatch';
      expectedWidth: number;
      expectedHeight: number;
      actualWidth: number;
      actualHeight: number;
      artifactPath: string;
      artifactPng: Buffer;
    }
  | {
      status: 'pixel_mismatch';
      diffPixels: number;
      width: number;
      height: number;
      artifactPath: string;
      artifactPng: Buffer;
    };

export function assertLinuxArm64(
  platform: string = process.platform,
  arch: string = process.arch,
): void {
  if (platform !== 'linux' || arch !== 'arm64') {
    throw new Error(
      `PDF rasterization must run inside the pinned linux/arm64 container (detected ${platform}/${arch}).`,
    );
  }
}

export async function assertSinglePagePdf(pdfBytes: Uint8Array, id: string): Promise<void> {
  const parsed = await PDFDocument.load(pdfBytes);
  const count = parsed.getPageCount();
  if (count !== 1) {
    throw new Error(`Fixture ${id}: expected 1 page in generated PDF, found ${count}.`);
  }
}

export async function rasterizeSinglePagePdf(
  pdfBytes: Uint8Array,
  id: string,
  dpi: number = RASTER_DPI,
): Promise<Buffer> {
  assertLinuxArm64();
  await assertSinglePagePdf(pdfBytes, id);

  const workDir = mkdtempSync(join(tmpdir(), `zerosheet-ppm-${id}-`));
  try {
    const pdfPath = join(workDir, `${id}.pdf`);
    const outPrefix = join(workDir, 'page');
    writeFileSync(pdfPath, pdfBytes);

    execFileSync('pdftoppm', ['-png', '-r', String(dpi), pdfPath, outPrefix], {
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    const pngFiles = readdirSync(workDir)
      .filter((name) => name.startsWith('page-') && name.endsWith('.png'))
      .sort();

    if (pngFiles.length !== 1) {
      throw new Error(
        `Fixture ${id}: expected pdftoppm to emit 1 PNG page, found ${pngFiles.length} (${pngFiles.join(', ')}).`,
      );
    }

    return readFileSync(join(workDir, pngFiles[0]));
  } finally {
    rmSync(workDir, { recursive: true, force: true });
  }
}

function fillRgba(png: PNG, rgba: [number, number, number, number]): void {
  for (let i = 0; i < png.data.length; i += 4) {
    png.data[i] = rgba[0];
    png.data[i + 1] = rgba[1];
    png.data[i + 2] = rgba[2];
    png.data[i + 3] = rgba[3];
  }
}

function blitPng(dst: PNG, src: PNG, offsetX: number, offsetY: number): void {
  PNG.bitblt(src, dst, 0, 0, src.width, src.height, offsetX, offsetY);
}

export function composeSideBySideDiff(expected: PNG, actual: PNG, diff: PNG): Buffer {
  const composite = new PNG({ width: expected.width * 3, height: expected.height });
  fillRgba(composite, PADDING_BG);
  blitPng(composite, expected, 0, 0);
  blitPng(composite, actual, expected.width, 0);
  blitPng(composite, diff, expected.width * 2, 0);
  return PNG.sync.write(composite);
}

export function composeDimensionMismatch(expected: PNG, actual: PNG): Buffer {
  const composite = new PNG({
    width: expected.width + actual.width,
    height: Math.max(expected.height, actual.height),
  });
  fillRgba(composite, PADDING_BG);
  blitPng(composite, expected, 0, 0);
  blitPng(composite, actual, expected.width, 0);
  return PNG.sync.write(composite);
}

export function composeSummaryContactSheet(panels: readonly Buffer[]): Buffer | null {
  if (panels.length === 0) return null;
  const decoded = panels.map((buf) => PNG.sync.read(buf));
  const width = Math.max(...decoded.map((p) => p.width));
  const height =
    decoded.reduce((sum, p) => sum + p.height, 0) + DIVIDER_HEIGHT_PX * (decoded.length - 1);

  const summary = new PNG({ width, height });
  fillRgba(summary, DIVIDER_BG);

  let y = 0;
  for (const panel of decoded) {
    blitPng(summary, panel, 0, y);
    y += panel.height + DIVIDER_HEIGHT_PX;
  }
  return PNG.sync.write(summary);
}

export function comparePngBuffers(expectedBuf: Buffer, actualBuf: Buffer): CompareResult {
  const expected = PNG.sync.read(expectedBuf);
  const actual = PNG.sync.read(actualBuf);

  if (expected.width !== actual.width || expected.height !== actual.height) {
    return {
      status: 'dimension_mismatch',
      expectedWidth: expected.width,
      expectedHeight: expected.height,
      actualWidth: actual.width,
      actualHeight: actual.height,
      composite: composeDimensionMismatch(expected, actual),
    };
  }

  const diff = new PNG({ width: expected.width, height: expected.height });
  const diffPixels = pixelmatch(
    expected.data,
    actual.data,
    diff.data,
    expected.width,
    expected.height,
    {
      threshold: 0,
      includeAA: true,
      diffColor: [255, 0, 0],
      diffColorAlt: [0, 0, 255],
      alpha: 0.2,
    },
  );

  if (diffPixels > 0) {
    return {
      status: 'pixel_mismatch',
      diffPixels,
      width: expected.width,
      height: expected.height,
      composite: composeSideBySideDiff(expected, actual, diff),
    };
  }

  return {
    status: 'match',
    diffPixels: 0,
    width: expected.width,
    height: expected.height,
  };
}

export function verifyPngAgainstBaselineFile(opts: {
  id: string;
  actualPng: Buffer;
  baselinePath: string;
  diffsDir: string;
}): VerifyBaselineResult {
  const { id, actualPng, baselinePath, diffsDir } = opts;

  if (!existsSync(baselinePath)) {
    mkdirSync(diffsDir, { recursive: true });
    const artifactPath = join(diffsDir, `${id}.actual.png`);
    writeFileSync(artifactPath, actualPng, { mode: 0o644 });
    return { status: 'missing_baseline', artifactPath, artifactPng: actualPng };
  }

  const expectedPng = readFileSync(baselinePath);
  const cmp = comparePngBuffers(expectedPng, actualPng);

  if (cmp.status === 'match') {
    return cmp;
  }

  mkdirSync(diffsDir, { recursive: true });
  const artifactPath = join(diffsDir, `${id}.diff.png`);
  writeFileSync(artifactPath, cmp.composite, { mode: 0o644 });

  if (cmp.status === 'dimension_mismatch') {
    return {
      status: 'dimension_mismatch',
      expectedWidth: cmp.expectedWidth,
      expectedHeight: cmp.expectedHeight,
      actualWidth: cmp.actualWidth,
      actualHeight: cmp.actualHeight,
      artifactPath,
      artifactPng: cmp.composite,
    };
  }

  return {
    status: 'pixel_mismatch',
    diffPixels: cmp.diffPixels,
    width: cmp.width,
    height: cmp.height,
    artifactPath,
    artifactPng: cmp.composite,
  };
}

export function findOrphanBaselines(baselinesDir: string, validIds: readonly string[]): string[] {
  if (!existsSync(baselinesDir)) return [];
  const valid = new Set(validIds);
  return readdirSync(baselinesDir)
    .filter((file) => file.endsWith('.png') && !valid.has(file.slice(0, -4)))
    .sort();
}
