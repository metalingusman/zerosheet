import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ALL_RASTER_FIXTURES, solutionFor } from '../src/lib/goldens/matrix';
import { generateTargetPdf } from '../src/lib/pdfGenerator';
import {
  composeSummaryContactSheet,
  DEFAULT_BASELINES_DIR,
  DEFAULT_DIFFS_DIR,
  findOrphanBaselines,
  rasterizeSinglePagePdf,
  verifyPngAgainstBaselineFile,
} from './rasterEngine';

const failurePanels: Buffer[] = [];

beforeAll(() => {
  rmSync(DEFAULT_DIFFS_DIR, { recursive: true, force: true });
});

afterAll(() => {
  const summary = composeSummaryContactSheet(failurePanels);
  if (summary) {
    mkdirSync(DEFAULT_DIFFS_DIR, { recursive: true });
    writeFileSync(join(DEFAULT_DIFFS_DIR, 'summary.png'), summary, { mode: 0o644 });
  }
});

describe('PDF raster fidelity reftests (pinned linux/arm64)', () => {
  it.concurrent.each(ALL_RASTER_FIXTURES)(
    'matches committed raster baseline for $id ($description)',
    async (fixture) => {
      const solution = solutionFor(fixture);
      const pdfBytes = await generateTargetPdf(fixture.config, solution);
      const actualPng = await rasterizeSinglePagePdf(pdfBytes, fixture.id);
      const baselinePath = join(DEFAULT_BASELINES_DIR, `${fixture.id}.png`);

      const result = verifyPngAgainstBaselineFile({
        id: fixture.id,
        actualPng,
        baselinePath,
        diffsDir: DEFAULT_DIFFS_DIR,
      });

      if (result.status !== 'match') {
        failurePanels.push(result.artifactPng);
      }

      if (result.status === 'missing_baseline') {
        throw new Error(
          `Missing raster baseline at ${baselinePath}. Wrote rendered PNG to ${result.artifactPath}. Run "npm run fidelity:update" inside the pinned container after visual review.`,
        );
      }

      if (result.status === 'dimension_mismatch') {
        throw new Error(
          `Raster dimension mismatch for ${fixture.id}: expected ${result.expectedWidth}x${result.expectedHeight}, got ${result.actualWidth}x${result.actualHeight}. Diagnostic written to ${result.artifactPath}.`,
        );
      }

      if (result.status === 'pixel_mismatch') {
        throw new Error(
          `Raster pixel mismatch for ${fixture.id}: ${result.diffPixels} pixel(s) differ (${result.width}x${result.height}). Composite diff written to ${result.artifactPath}.`,
        );
      }

      expect(result.diffPixels).toBe(0);
    },
  );

  it('has no orphan baseline PNGs outside ALL_RASTER_FIXTURES', () => {
    const orphans = findOrphanBaselines(
      DEFAULT_BASELINES_DIR,
      ALL_RASTER_FIXTURES.map((f) => f.id),
    );
    expect(orphans).toEqual([]);
  });
});
