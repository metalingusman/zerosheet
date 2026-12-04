import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { writeBaselineSet } from './update-baselines';

const tempDirs: string[] = [];

function makeTempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'zerosheet-guard-'));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    rmSync(tempDirs.pop()!, { recursive: true, force: true });
  }
});

describe('fidelity harness invariants', () => {
  it('keeps pdfRaster.test.ts strictly comparison-only without baseline write or UPDATE_GOLDENS paths', () => {
    const source = readFileSync(resolve('fidelity/pdfRaster.test.ts'), 'utf8');
    expect(source).not.toMatch(/UPDATE_GOLDENS|UPDATE_RASTER_GOLDENS/);
    expect(source).not.toMatch(/writeBaselineSet|update-baselines/);
    expect(source).not.toMatch(/writeFileSync\s*\(\s*baselinePath/);
  });

  it('keeps update-baselines.ts free of comparison imports so updates cannot self-compare', () => {
    const source = readFileSync(resolve('fidelity/update-baselines.ts'), 'utf8');
    expect(source).not.toMatch(/pixelmatch|comparePngBuffers|verifyPngAgainstBaselineFile/);
    expect(source).not.toMatch(/src\/lib\/goldens\/references/);
  });

  it('pins the exact @playwright/test version in package.json matching Dockerfile.fidelity', () => {
    const pkg = JSON.parse(readFileSync(resolve('package.json'), 'utf8')) as {
      devDependencies: Record<string, string>;
    };
    const pwVersion = pkg.devDependencies['@playwright/test'];
    expect(pwVersion).toMatch(/^\d+\.\d+\.\d+$/);

    const dockerfile = readFileSync(resolve('Dockerfile.fidelity'), 'utf8');
    const match = dockerfile.match(/mcr\.microsoft\.com\/playwright:v(\d+\.\d+\.\d+)-noble@sha256:[a-f0-9]{64}/);
    expect(match).not.toBeNull();
    expect(match?.[1]).toBe(pwVersion);
  });

  it('writes only PNG files and prunes orphan PNGs in writeBaselineSet without modifying frozen references', () => {
    const dir = makeTempDir();
    writeFileSync(join(dir, '99-orphan.png'), Buffer.from('stale'));
    writeFileSync(join(dir, 'keep.txt'), 'not a png');

    const summary = writeBaselineSet({
      entries: [
        { id: '01-test', png: Buffer.from('png-a') },
        { id: '02-test', png: Buffer.from('png-b') },
      ],
      targetDir: dir,
    });

    expect(summary).toEqual({
      written: ['01-test.png', '02-test.png'],
      pruned: ['99-orphan.png'],
    });
    expect(existsSync(join(dir, '99-orphan.png'))).toBe(false);
    expect(readdirSync(dir).sort()).toEqual(['01-test.png', '02-test.png', 'keep.txt']);
  });

  it('refuses UPDATE_GOLDENS=1 against existing frozen .pdf.txt references in a subprocess', () => {
    const refsDir = resolve('src/lib/goldens/references');
    const beforeSnapshot = new Map(
      readdirSync(refsDir)
        .filter((f) => f.endsWith('.pdf.txt'))
        .sort()
        .map((f) => [f, readFileSync(join(refsDir, f), 'utf8')]),
    );
    expect(beforeSnapshot.size).toBe(16);

    const run = spawnSync(
      'npx',
      ['vitest', 'run', 'src/lib/goldens/pdfGolden.test.ts'],
      {
        env: { ...process.env, UPDATE_GOLDENS: '1' },
        encoding: 'utf8',
      },
    );

    expect(run.status).not.toBe(0);
    expect(run.stdout + run.stderr).toMatch(/will not re-record the frozen PDF reference/);

    for (const [file, content] of beforeSnapshot) {
      expect(readFileSync(join(refsDir, file), 'utf8')).toBe(content);
    }
  }, 15000);
});
