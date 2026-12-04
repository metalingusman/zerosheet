import { describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { GOLDEN_FIXTURES, solutionFor } from './matrix';
import { TargetPreview } from '../../components/TargetPreview';
import { serializePreview } from './previewSerializer';

/**
 * Preview golden references: the whole <TargetPreview /> component is
 * server-rendered (the test environment is `node`, so there is no DOM) and
 * normalized to a flattened, attribute-order-insensitive element listing.
 * This covers the printed sheet region and the preview-only grid-overflow
 * banner that renders outside the sheet's <svg> element.
 *
 * The snapshot has zero numeric tolerance by design: the emit layer mirrors
 * the preview's inch arithmetic, so any drift in migrated sections shows up
 * immediately. Unlike the frozen PDF references, preview references are
 * re-recordable — but only for a sanctioned draw-order signoff, never casually.
 */

declare const process: { env: Record<string, string | undefined> };

const UPDATE_GOLDENS = process.env.UPDATE_GOLDENS === '1';
const REFERENCES_DIR = new URL('./references/', import.meta.url);

function referencePath(id: string): URL {
  return new URL(`${id}.preview.txt`, REFERENCES_DIR);
}

function renderFixture(fixture: (typeof GOLDEN_FIXTURES)[number]): string {
  const markup = renderToStaticMarkup(
    createElement(TargetPreview, { config: fixture.config, solution: solutionFor(fixture) }),
  );
  return serializePreview(markup);
}

describe('preview golden matrix', () => {
  for (const fixture of GOLDEN_FIXTURES) {
    it(`matches the frozen preview structure for ${fixture.id}`, () => {
      const current = renderFixture(fixture);
      const path = referencePath(fixture.id);
      if (UPDATE_GOLDENS) {
        mkdirSync(REFERENCES_DIR, { recursive: true });
        writeFileSync(path, current);
        return;
      }
      if (!existsSync(path)) {
        throw new Error(`missing golden reference ${path} — capture it with UPDATE_GOLDENS=1 before committing`);
      }
      const reference = readFileSync(path, 'utf8');
      expect(current, `preview drift for ${fixture.id}`).toBe(reference);
    });
  }

  it('pins the grid-overflow banner on the warning fixture and its absence elsewhere', () => {
    const warning = GOLDEN_FIXTURES.find((f) => f.id === '13-offset-grid-overflow-warning');
    expect(warning).toBeDefined();
    const withBanner = renderFixture(warning!);
    expect(withBanner).toContain('role=alert');
    expect(withBanner).toContain('Calculated offset');

    for (const fixture of GOLDEN_FIXTURES) {
      if (fixture.id === warning!.id) continue;
      expect(renderFixture(fixture), `unexpected banner in ${fixture.id}`).not.toContain('role=alert');
    }
  });
});
