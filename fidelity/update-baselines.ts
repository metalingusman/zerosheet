import { mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { GOLDEN_FIXTURES, solutionFor } from '../src/lib/goldens/matrix';
import { generateTargetPdf } from '../src/lib/pdfGenerator';
import {
  assertLinuxArm64,
  DEFAULT_BASELINES_DIR,
  rasterizeSinglePagePdf,
} from './rasterEngine';

export interface BaselineEntry {
  id: string;
  png: Buffer;
}

export interface WriteBaselineSummary {
  written: string[];
  pruned: string[];
}

export function writeBaselineSet(opts: {
  entries: readonly BaselineEntry[];
  targetDir: string;
}): WriteBaselineSummary {
  const { entries, targetDir } = opts;
  mkdirSync(targetDir, { recursive: true });

  const validFiles = new Set(entries.map((entry) => `${entry.id}.png`));
  const pruned: string[] = [];

  for (const file of readdirSync(targetDir)) {
    if (file.endsWith('.png') && !validFiles.has(file)) {
      rmSync(join(targetDir, file));
      pruned.push(file);
    }
  }
  pruned.sort();

  const written: string[] = [];
  for (const entry of entries) {
    const filename = `${entry.id}.png`;
    writeFileSync(join(targetDir, filename), entry.png, { mode: 0o644 });
    written.push(filename);
  }

  return { written, pruned };
}

export async function updateAllBaselines(
  targetDir: string = DEFAULT_BASELINES_DIR,
): Promise<WriteBaselineSummary> {
  assertLinuxArm64();

  const entries: BaselineEntry[] = [];
  for (const fixture of GOLDEN_FIXTURES) {
    const solution = solutionFor(fixture);
    const pdfBytes = await generateTargetPdf(fixture.config, solution);
    const png = await rasterizeSinglePagePdf(pdfBytes, fixture.id);
    entries.push({ id: fixture.id, png });
  }

  return writeBaselineSet({ entries, targetDir });
}

const isEntrypoint =
  typeof process.argv[1] === 'string' &&
  import.meta.url === pathToFileURL(process.argv[1]).href;

if (isEntrypoint) {
  const summary = await updateAllBaselines();
  console.log(`Updated ${summary.written.length} raster baseline PNG(s) in fidelity/baselines.`);
  if (summary.pruned.length > 0) {
    console.log(`Pruned ${summary.pruned.length} orphan baseline PNG(s): ${summary.pruned.join(', ')}`);
  }
  console.log(
    'No pixel comparison was performed. Review the rendered PNGs visually and run "npm run fidelity:raster" separately to check.',
  );
}
