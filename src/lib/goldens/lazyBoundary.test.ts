import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';

/**
 * Lazy-boundary invariant: pdf-lib must stay importable only from
 * pdfGenerator.ts inside src/lib. The PDF generator is pulled in behind a
 * dynamic import in App.tsx so the initial bundle stays lightweight (see the
 * project engineering guidelines); any other src/lib module that imports
 * pdf-lib at module scope would drag the whole library into the first paint.
 *
 * Exempted:
 *  - pdfGenerator.ts itself,
 *  - the golden harness under src/lib/goldens (test-only code, never part of
 *    the browser bundle; it inspects pdf-lib object models and content
 *    streams directly).
 */

const PDF_LIB_IMPORT_RE = /from\s+['"]pdf-lib['"]|import\s*\(\s*['"]pdf-lib['"]\s*\)|require\s*\(\s*['"]pdf-lib['"]\s*\)/;

function collectLibModules(dir: URL, prefix = ''): string[] {
  const found: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.isDirectory()) {
      found.push(...collectLibModules(new URL(`${entry.name}/`, dir), rel));
    } else if (entry.name.endsWith('.ts')) {
      found.push(rel);
    }
  }
  return found;
}

describe('lazy-boundary: pdf-lib stays behind pdfGenerator.ts', () => {
  const libRoot = new URL('../', import.meta.url);

  it('no src/lib module outside pdfGenerator.ts imports pdf-lib', () => {
    const offenders: string[] = [];
    for (const rel of collectLibModules(libRoot)) {
      if (rel === 'pdfGenerator.ts') continue;
      if (rel.startsWith('goldens/')) continue;
      if (rel.endsWith('.test.ts')) continue; // test files never reach the bundle
      const source = readFileSync(new URL(rel, libRoot), 'utf8');
      if (PDF_LIB_IMPORT_RE.test(source)) offenders.push(rel);
    }
    expect(offenders, `pdf-lib imported outside the lazy boundary: ${offenders.join(', ')}`).toEqual([]);
  });
});
