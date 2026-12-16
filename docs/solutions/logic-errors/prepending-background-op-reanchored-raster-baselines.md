---
title: Prepending a full-page background op changed every "unchanged" raster baseline, and the refresh re-anchored the 0-pixel gate
date: 2026-12-15
category: logic-errors
module: fidelity
problem_type: logic_error
component: testing_framework
severity: medium
symptoms:
  - "The color-schemes plan's Definition-of-Done tripwire — after the baseline refresh, `git diff` shows only the six new PNGs — fired immediately: all 36 pre-existing baselines under fidelity/baselines/ were rewritten in the same commit that added the new fixtures"
  - "ADR-024 and the plan claimed the pre-existing 36 baselines 'stay pixel-identical because B&W/High-Vis palettes and stream order are unchanged apart from the prepended page rect', but a per-pixel comparison of the committed PNGs against the pre-change base found every one of them differing (7,527-14,886 pixels per fixture, max channel delta <=2/255)"
  - "`fidelity/pdfRaster.test.ts` still reported `0` differing pixels on every fixture after the change, because it compares against baselines that the same change had re-recorded — the green run no longer witnessed legacy stability"
root_cause: logic_error
resolution_type: workflow_improvement
tags: [raster-baselines, re-anchoring, pixel-identical, anti-aliasing, draw-ops, pdfRaster, fidelity-gate, vacuous-green]
related_components: [frontend, documentation]
---

# Prepending a full-page background op changed every "unchanged" raster baseline, and the refresh re-anchored the 0-pixel gate

## Problem

Adding an op to the canonical draw-op stream can change the rendered pixels of fixtures that were never touched, even when no color or geometry for those fixtures changed. The page previously had no background op at all — paper white came from the renderer — so prepending a full-page `sheetBg` fill (`emitBackgroundOps`, now first in `emitTargetOps` in `src/lib/drawOps.ts`) switched every fixture from transparent-under-strokes to opaque-white-under-strokes. Poppler's rasterizer blends stroke edge anti-aliasing against what is actually composited underneath, so legacy B&W/High-Vis output shifted by <=2/255 on a few thousand pixels per fixture. The plan treated "pixel-identical" as a logical consequence of unchanged palettes; it was an empirical claim, and it was false.

## Symptoms

- The DoD tripwire — `git diff` after `npm run fidelity:update` should show only the six new PNGs — showed all 36 legacy PNGs rewritten, and the change proceeded anyway.
- The claim shipped into ADR-024 ("stay pixel-identical …apart from the prepended page rect") while the same branch carried falsifying evidence in its own diff.
- The 0-differing-pixel raster gate passed 42/42 with high confidence, because the gate and the thing it gates (the expected render) moved together.

## What Didn't Work

- **Reasoning from stream semantics instead of measuring pixels.** "Palette values and op order are unchanged for B&W/High-Vis, therefore the rasters are identical" held only if the rasterizer's output depended solely on the strokes' own colors. It does not: AA at stroke edges depends on the composited background, and transparent->opaque is a background change for every stroke on the sheet. `docs/solutions/logic-errors/poppler-150dpi-ulp-and-stroke-direction-aa.md` had already established the same amplification from the other side — 1-ULP coordinate shifts producing nonzero pixel diffs — and was not consulted when the assumption was made.
- **Letting one commit both alter the render path and re-record the baselines.** AGENTS.md sanctions `npm run fidelity:update` after an intentional visual change, so the fenced-UPDATE_GOLDENS control (see `docs/solutions/logic-errors/update-goldens-self-compare-vacuous-green.md`) could not catch this: the refresh was authorized, just applied to the wrong set. After it, no check in the tree could distinguish "36 fixtures legitimately shifted by AA jitter" from "36 fixtures silently regressed".
- **Contrasting with the ADR-017 precedent.** A convergence change kept all then-21 baselines byte-identical, and that success was overgeneralized into a design rule — "pure additions to the stream don't move existing pixels". A background op is the exception: it lands under *everything*.

## Solution

Accept the shift but make it evidenced instead of asserted:

1. Before declaring "no visual change" to pre-existing fixtures, decode and compare old vs new PNGs (e.g. pngjs per-pixel abs diff) and record the numbers — the review for this change produced exactly this measurement: 7,527-14,886 differing pixels per legacy fixture, max channel delta <=2/255, consistent with AA jitter under the opaque page fill.
2. Refresh baselines with `npm run fidelity:update`, visually review the PNGs, then run `npm run fidelity:raster` separately (AGENTS.md §5.2), and state in the commit/PR which pre-existing baselines changed and why. ADR-024's "pixel-identical" wording should be amended to record the measured <=2/255 jitter (flagged as a residual in the review run; the learning captures it so the fact survives whether or not the ADR is reworded).
3. Keep the render-path change and the baseline re-anchor as separately reviewable commits when feasible, so a reviewer can see the render delta while the old expected images are still intact.

## Why This Works

The gate's only witness that untouched fixtures stayed untouched is that their expected images are the pre-change ones. Once the same change re-records them, that witness is destroyed, and the only remaining evidence is the explicit old-vs-new pixel measurement. Making the claim empirical ("measured <=2/255 on N fixtures, attributed to compositing AA under the new page fill") is verifiable by anyone comparing the branch against its base; "by construction, pixel-identical" is not, and was wrong here.

## Prevention

- **Any op that lands underneath existing strokes — a page background, a full-canvas fill, a knockout layer — is a visual change for every fixture, even when every existing op keeps its color.** Plan for baseline churn and measure it; do not promise byte-identity.
- **Never assert "legacy baselines are unchanged" without an old-vs-new PNG comparison in hand.** Numbers: fixtures, differing-pixel counts, max channel delta.
- **A green 0-pixel raster run immediately after a baseline refresh proves nothing about legacy output.** This is the procedural sibling of the vacuous-green family: `update-goldens-self-compare-vacuous-green.md` (wrote-then-compared) and `conditional-guard-test-assertions-vacuous-green.md` (unreachable assertions) — same rule, "a check that cannot fail is not a check"; here the check was made unfailable by re-anchoring its reference in the same change.
- If a future run can add a cheap guard, the natural shape is a script that diffs each pre-existing baseline PNG against its base-commit version and fails on unexpected changes with the pixel counts printed (recommended form, not written in this capture — it needs container-decoded PNGs of two revisions).
