import { describe, expect, it, vi } from 'vitest';
import { PDFDocument } from 'pdf-lib';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { GOLDEN_FIXTURES, solutionFor } from './matrix';
import { generateTargetPdf } from '../pdfGenerator';
import {
  COORD_ULP_TOLERANCE,
  compareInstruction,
  diffSnapshots,
  parseSnapshot,
  renderSnapshot,
  snapshotPdf,
} from './pdfStream';

/**
 * PDF golden references: every fixture's current PDF output is captured as a
 * normalized structure snapshot and pinned. Migrations must keep these green
 * untouched. The UPDATE_GOLDENS flag only creates references for missing
 * fixtures: it refuses to overwrite an existing .pdf.txt and fails the run,
 * because PDF references are frozen after capture (AGENTS.md invariant 1) —
 * restore one accidentally lost with `git checkout --
 * src/lib/goldens/references/*.pdf.txt`.
 *
 * pdf-lib stamps /CreationDate and /ModDate on every save unless told
 * otherwise, which would make every reference flake from the second run on.
 * The spy injects { updateMetadata: false } into the document constructor
 * from the harness only — the production generator stays untouched.
 */

declare const process: { env: Record<string, string | undefined> };

const UPDATE_GOLDENS = process.env.UPDATE_GOLDENS === '1';
const REFERENCES_DIR = new URL('./references/', import.meta.url);

function referencePath(id: string): URL {
  return new URL(`${id}.pdf.txt`, REFERENCES_DIR);
}

async function capturePdf(config: (typeof GOLDEN_FIXTURES)[number]['config'], solution: unknown) {
  const originalCreate = PDFDocument.create;
  vi.spyOn(PDFDocument, 'create').mockImplementation(
    (() => originalCreate({ updateMetadata: false })) as typeof PDFDocument.create,
  );
  try {
    const bytes = await generateTargetPdf(config, solution as never);
    return await snapshotPdf(bytes);
  } finally {
    vi.restoreAllMocks();
  }
}

async function expectedOrUpdated(id: string, current: ReturnType<typeof renderSnapshot>) {
  const path = referencePath(id);
  if (UPDATE_GOLDENS) {
    if (existsSync(path)) {
      // Frozen per AGENTS.md invariant 1: a re-record must fail loudly, never
      // green, because the self-compare below could never detect it.
      throw new Error(
        `UPDATE_GOLDENS will not re-record the frozen PDF reference ${id} — ` +
          'PDF references are never re-recorded after capture; restore with ' +
          '`git checkout -- src/lib/goldens/references/*.pdf.txt`',
      );
    }
    mkdirSync(REFERENCES_DIR, { recursive: true });
    writeFileSync(path, current);
    return null;
  }
  if (!existsSync(path)) {
    return `missing golden reference ${path} — capture it with UPDATE_GOLDENS=1 before committing`;
  }
  return null;
}

describe('PDF golden matrix', () => {
  for (const fixture of GOLDEN_FIXTURES) {
    it(`matches the frozen PDF structure for ${fixture.id}`, async () => {
      const solution = solutionFor(fixture);
      const snapshot = await capturePdf(fixture.config, solution);
      const current = renderSnapshot(snapshot);

      const problem = await expectedOrUpdated(fixture.id, current);
      if (problem) throw new Error(problem);

      const reference = parseSnapshot(readFileSync(referencePath(fixture.id), 'utf8'));
      const diff = diffSnapshots(reference, snapshot);
      expect(diff.mismatch, `PDF drift for ${fixture.id}`).toBeNull();
    });
  }

  it('the grid-overflow fixture pins the PDF silence (warning text absent from the stream)', async () => {
    const fixture = GOLDEN_FIXTURES.find((f) => f.id === '13-offset-grid-overflow-warning');
    expect(fixture).toBeDefined();
    const snapshot = await capturePdf(fixture!.config, solutionFor(fixture!));
    const text = renderSnapshot(snapshot);
    expect(text).not.toContain('Calculated offset');
    // The preview warning case must really be a warning configuration:
    const { computeTargetLayout } = await import('../targetLayout');
    expect(computeTargetLayout(fixture!.config, solutionFor(fixture!) as never).layoutWarning).toContain(
      'Calculated offset',
    );
  });

  it('two consecutive captures of identical documents produce byte-identical snapshots', async () => {
    const fixture = GOLDEN_FIXTURES[0];
    const a = renderSnapshot(await capturePdf(fixture.config, solutionFor(fixture)));
    const b = renderSnapshot(await capturePdf(fixture.config, solutionFor(fixture)));
    expect(a).toBe(b);
  });
});

describe('inch-first arithmetic precheck', () => {
  // The emit layer will compute layout values in inches and multiply by 72
  // last, while today's generator accumulates some coordinates in point
  // space. This sweeps both forms of every affected coordinate across the
  // full fixture matrix and asserts the drift stays inside the sanctioned
  // 1 ULP tolerance before any migration relies on it.
  const ulp = (value: number) => (value === 0 ? Number.MIN_VALUE : 2 ** (Math.floor(Math.log2(Math.abs(value))) - 52));
  const bound = (value: number) => COORD_ULP_TOLERANCE * ulp(value);

  it('grid coordinates: point-space sum vs inch-first agree within the sanctioned ULP bound', async () => {
    const { computeTargetLayout } = await import('../targetLayout');
    for (const fixture of GOLDEN_FIXTURES) {
      const layout = computeTargetLayout(fixture.config, solutionFor(fixture) as never);
      const pageH = layout.pageHeightIn * 72;
      for (const cell of layout.cells) {
        const cx = cell.gridCenterX * 72;
        const cy = pageH - cell.gridCenterY * 72; // pdfGenerator's py() form
        const stepPt = cell.gridStepIn * 72;
        for (let i = -Math.floor(cell.halfCols); i <= Math.floor(cell.halfCols); i += 1) {
          const pointSpace = cx + i * stepPt;
          const inchFirst = (cell.gridCenterX + i * cell.gridStepIn) * 72;
          expect(
            Math.abs(pointSpace - inchFirst),
            `${fixture.id} cell ${cell.id} vertical line ${i}`,
          ).toBeLessThanOrEqual(bound(Math.max(Math.abs(pointSpace), Math.abs(inchFirst))));

          const midPoint = cx + (i + 0.5) * stepPt;
          const midInch = (cell.gridCenterX + (i + 0.5) * cell.gridStepIn) * 72;
          expect(
            Math.abs(midPoint - midInch),
            `${fixture.id} cell ${cell.id} vertical tick ${i}`,
          ).toBeLessThanOrEqual(bound(Math.max(Math.abs(midPoint), Math.abs(midInch))));
        }
        // PDF y-flip form for horizontal lines/ticks: the current generator
        // flips once at the center then accumulates in point space; the emit
        // layer will compute the inch offset first, then flip.
        for (let j = -Math.floor(cell.halfRows); j <= Math.floor(cell.halfRows); j += 1) {
          const pointSpace = cy + j * stepPt;
          const inchFirst = pageH - (cell.gridCenterY - j * cell.gridStepIn) * 72;
          expect(
            Math.abs(pointSpace - inchFirst),
            `${fixture.id} cell ${cell.id} horizontal line ${j}`,
          ).toBeLessThanOrEqual(bound(Math.max(Math.abs(pointSpace), Math.abs(inchFirst))));

          const midPoint = cy + (j + 0.5) * stepPt;
          const midInch = pageH - (cell.gridCenterY - (j + 0.5) * cell.gridStepIn) * 72;
          expect(
            Math.abs(midPoint - midInch),
            `${fixture.id} cell ${cell.id} horizontal tick ${j}`,
          ).toBeLessThanOrEqual(bound(Math.max(Math.abs(midPoint), Math.abs(midInch))));
        }
      }
    }
  });
});

describe('structure-aware comparator behavior', () => {
  it('accepts a half-ULP coordinate drift', () => {
    // 273.6's double spacing is 2**-44; half of it is inside the tolerance.
    const ulp = 2 ** -44;
    const drifted = String(273.6 + ulp / 2);
    expect(compareInstruction('273.6 72 m', `${drifted} 72 m`)).toBeNull();
  });

  it('rejects a drift past the sanctioned ULP bound', () => {
    const ulp = 2 ** -44;
    const drifted = String(273.6 + ulp * (COORD_ULP_TOLERANCE + 1));
    expect(compareInstruction('273.6 72 m', `${drifted} 72 m`)).not.toBeNull();
  });

  it('rejects a changed operator token', () => {
    expect(compareInstruction('273.6 72 m', '273.6 72 l')).toContain('operator');
  });

  it('rejects changed colors even within floating noise', () => {
    expect(compareInstruction('0.35 0.35 0.35 rg', '0.3500000000000001 0.35 0.35 rg')).not.toBeNull();
  });

  it('rejects changed dash-array numbers', () => {
    expect(compareInstruction('[3 2] 0 d', '[3 2.0000000000000004] 0 d')).not.toBeNull();
  });

  it('rejects changed text operands', () => {
    expect(compareInstruction('(POI) Tj', '(POA) Tj')).not.toBeNull();
  });
});
