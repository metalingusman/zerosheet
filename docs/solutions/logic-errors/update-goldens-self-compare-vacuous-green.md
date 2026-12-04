---
title: UPDATE_GOLDENS re-recorded frozen PDF references with a vacuous green
date: 2026-12-03
category: logic-errors
module: src/lib/goldens
problem_type: logic_error
component: testing_framework
severity: high
symptoms:
  - "UPDATE_GOLDENS=1 overwrote every existing .pdf.txt reference in src/lib/goldens/references/ with no warning"
  - "The golden test then compared current output against the file it had just written, so the run reported green regardless of drift"
  - "Both golden test docstrings claimed re-recording was fenced, but no fence existed in the code"
  - "Pre-fix wording: pdfGolden.test.ts said the flag 'is fenced for sanctioned reorder signoffs and new fixtures only'; previewGolden.test.ts said 'Re-recording is fenced like the PDF side.'"
root_cause: logic_error
resolution_type: test_fix
tags: [goldens, update-goldens, self-compare, vacuous-green, frozen-references, pdf-goldens, test-harness]
---

# UPDATE_GOLDENS re-recorded frozen PDF references with a vacuous green

## Problem

The golden harness treated the `UPDATE_GOLDENS=1` env flag as a blanket re-record switch: in `expectedOrUpdated` (src/lib/goldens/pdfGolden.test.ts) it wrote the current output over any existing reference and returned early, and the test body then diffed against that fresh write. One stray run — an export of the documented capture command, a muscle-memory `UPDATE_GOLDENS=1 npm test` — would have silently destroyed all 16 frozen PDF baselines that AGENTS.md invariant 1 declares never re-recordable, and still reported green.

## Symptoms

- `UPDATE_GOLDENS=1` rewrote existing `*.pdf.txt` references unconditionally.
- The write-then-compare flow made the post-write diff vacuous: the suite could not detect drift introduced by the overwrite itself.
- The docstrings of both golden tests asserted the fence existed — `pdfGolden.test.ts`: the flag "is fenced for sanctioned reorder signoffs and new fixtures only"; `previewGolden.test.ts`: "Re-recording is fenced like the PDF side." Neither claim matched the code.

## What Didn't Work

- **Trusting the docstring.** The harness shipped with prose claiming the fence existed; the review-stage reader who believed it inherited the hazard. A safety claim in a comment is not a control.
- **Green-suite confidence.** A passing `npm test` never exercised the `UPDATE_GOLDENS` branch, so the suite was silent on exactly the path that mattered.

## Solution

`UPDATE_GOLDENS` now creates references for missing fixtures only and fails loudly when the target already exists (src/lib/goldens/pdfGolden.test.ts, `expectedOrUpdated`):

```ts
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
```

Both docstrings were corrected to state what the flag actually does. Preview references stay re-recordable (only for a sanctioned draw-order signoff), per AGENTS.md.

Fix landed on branch `refactor-one-drawing-architecture` (commit 7d70f08 at the time of writing), unmerged to `main` as of this capture.

## Why This Works

The root cause was self-reference: the update mode wrote the very artifact the test then trusted, so the comparison measured nothing. Making the flag create-only removes the write from the compared path; failing loudly on an existing reference converts a silent data-loss event into a build break with a restore command in the message.

## Prevention

- **An update/re-record mode on a self-comparing harness is create-only.** If the harness compares against a file, the same invocation must not both write and verify that file. Either refuse existing targets, or make the re-record a distinct action that never reports the green the comparison would give.
- **Exercise the dangerous branch once for real.** The verification for this fix was `UPDATE_GOLDENS=1 npx vitest run src/lib/goldens/pdfGolden.test.ts` — it must fail loudly (16 guard failures) and `git status --short src/lib/goldens/references/` must stay empty. Fold that into review for any harness change touching write paths.
- **Docstring claims of a guard need a code or test anchor.** If a comment says a flag is "fenced", a reviewer should be able to name the line or test that does the fencing.
- A durable automated version of the exercise (a subprocess test asserting `UPDATE_GOLDENS=1` fails on an existing reference) is a reasonable follow-up check; it was not added because spawning a nested Vitest run adds machinery the repo has no pattern for yet.

## Related Issues

- `docs/decisions.md` — the One-Drawing Architecture ADR's golden-matrix honesty constraint that the defect silently violated.
- `AGENTS.md` invariant 1 — the never-re-record rule the fence now enforces.
- The refactor plan's KTD8 ("`UPDATE_GOLDENS` is fenced during migration") predates this fix; its R8 wording describing the flag as rewriting references is stale for the PDF side.
