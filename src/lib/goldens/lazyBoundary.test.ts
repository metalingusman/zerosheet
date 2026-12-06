import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';

/**
 * Lazy-boundary invariant: pdf-lib must stay importable only from
 * pdfGenerator.ts inside src/lib, and src/App.tsx must import pdfGenerator
 * only via dynamic import() so the initial browser bundle stays lightweight.
 */

const PDF_LIB_IMPORT_RE =
  /from\s+['"]pdf-lib['"]|import\s*\(\s*['"]pdf-lib['"]\s*\)|require\s*\(\s*['"]pdf-lib['"]\s*\)/;
const STATIC_PDF_GEN_IMPORT_RE = /^\s*import\s+[^('"]*from\s+['"]\.\/lib\/pdfGenerator['"]/m;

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

describe('lazy-boundary: pdf-lib stays behind lazy pdfGenerator.ts', () => {
  const libRoot = new URL('../', import.meta.url);
  const appPath = new URL('../../App.tsx', import.meta.url);

  it('no src/lib module outside pdfGenerator.ts imports pdf-lib', () => {
    const offenders: string[] = [];
    for (const rel of collectLibModules(libRoot)) {
      if (rel === 'pdfGenerator.ts') continue;
      if (rel.startsWith('goldens/')) continue;
      if (rel.endsWith('.test.ts')) continue;
      const source = readFileSync(new URL(rel, libRoot), 'utf8');
      if (PDF_LIB_IMPORT_RE.test(source)) offenders.push(rel);
    }
    expect(offenders, `pdf-lib imported outside the lazy boundary: ${offenders.join(', ')}`).toEqual([]);
  });

  it('src/App.tsx dynamically imports pdfGenerator and never imports pdf-lib directly', () => {
    const appSource = readFileSync(appPath, 'utf8');
    expect(PDF_LIB_IMPORT_RE.test(appSource)).toBe(false);
    expect(STATIC_PDF_GEN_IMPORT_RE.test(appSource)).toBe(false);
    expect(appSource).toMatch(/import\(\s*['"]\.\/lib\/pdfGenerator['"]\s*\)/);
  });
});
