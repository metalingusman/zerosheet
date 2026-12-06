---
title: 150 DPI Poppler raster tests fail on 1-ULP IEEE-754 shifts and flipped vertical strokes
date: 2026-12-06
category: logic-errors
module: src/lib
problem_type: logic_error
component: frontend
symptoms:
  - "All 21 container PDF raster tests in fidelity/pdfRaster.test.ts failed by 12 to 67 pixels while local Vitest unit and invariant suites passed 100%"
  - "Fixture 16 (no footer table) showed 12 differing edge pixels at vertical half-grid ticks; fixtures with footer tables showed 55 additional differing pixels concentrated on the single capital Y in HOLDOVER & TRAJECTORY REFERENCE"
  - "Wide 10-column fixture 09-direct-wide-holdovers differed by 49 pixels on D and + inside HOLD +0.43\" HI even after fixing PT_TO_IN and vertical stroke directions"
root_cause: logic_error
resolution_type: code_fix
severity: medium
tags:
  - poppler
  - pdftoppm
  - freetype
  - ieee-754
  - ulp
  - anti-aliasing
  - draw-ops
  - raster-baseline
---

# 150 DPI Poppler raster tests fail on 1-ULP IEEE-754 shifts and flipped vertical strokes

## Problem

When `src/lib/drawOps.ts` converged emitted operations onto a single physical-inch coordinate stream while keeping the 21 committed 150 DPI `linux/arm64` PNG baselines in `fidelity/baselines/` unchanged at `0` differing pixels, algebraically equivalent IEEE-754 expressions and normalized top-to-bottom vertical line endpoints (`y1 < y2`) caused `12` to `67` pixel failures per sheet in Poppler `pdftoppm`.

## Symptoms

- On sheets without a footer table (`16-offset-metric-no-table`), all `12` differing pixels sat at the exact top and bottom anti-aliased endpoints of the `6` vertical half-grid ticks. On direct/offset targets (`01`, `19`), `2` to `4` extra differing pixels sat on vertical alignment ticks and vertical crosshair strokes.
- On every fixture with a footer holdover table, `55` pixels shifted horizontally by roughly half a pixel inside the single glyph `Y` of `HOLDOVER & TRAJECTORY REFERENCE`, while adjacent characters (`R`, `EFERENCE`) matched pixel-for-pixel.
- On `09-direct-wide-holdovers` (10 footer columns), `49` pixels shifted on `D` and `+` in column 2's `HOLD +0.43" HI` cell despite `5.8 pt` font scaling and vertical lines already matching `0` diff elsewhere.

## What Didn't Work

- **Blaming PDF font resource ordering or Z-pass bucket order:** Moving the `HOLDOVER & TRAJECTORY REFERENCE` text op ahead of footer border rectangles left the identical `55`-pixel `Y` mismatch unchanged, proving Poppler's glyph cache was not the cause.
- **Inspecting only rounded numbers or 4-ULP tolerances:** Local PDF stream diffs reported both `7.499999999999999` vs `7.5` (`points * (1 / 72) * 72` vs `points / 72 * 72`, `~8.9e-16 pt`) and `190.56000000000003` vs `190.56` (`~2.8e-14 pt`) as negligible, masking the fact that FreeType 26.6 fixed-point hinting rounds across `1/64 px` boundaries sharply rather than proportionally.

## Solution

Three exact numeric and direction invariants in `src/lib/drawOps.ts` eliminated all differing pixels across all 21 fixtures (`0` diffs without modifying any PNG baseline):

1. **Preserve IEEE-754 point-to-inch multiplication (`PT_TO_IN = 1 / PT_PER_IN`)**:

```ts
// src/lib/drawOps.ts — pt()
const PT_TO_IN = 1 / PT_PER_IN;
const pt = (points: number): number => points * PT_TO_IN;
```

Using `points * (1 / 72)` instead of `points / 72` produces `7.499999999999999` rather than `7.5` after `* 72` at `pdfGenerator.ts`. Because `7.5 pt` at 150 DPI equals `15.625 px` (`1000 / 64`, an exact FreeType 26.6 fixed-point boundary), that 1-ULP difference flips hinted stem placement on `Y`.

2. **Keep bottom-to-top vertical stroke direction (`y1 > y2` in layout inches) in `emitCellOps`**:

Restore `(y1 > y2)` for the six classic-grid and aiming vertical `LineOp`s in `emitCellOps` of `src/lib/drawOps.ts` (vertical grid lines, horizontal-axis half-grid ticks, Direct POA micro vertical crosshair, Direct POA top/bottom vertical alignment ticks, and Offset POI vertical crosshair). Poppler anti-aliases vertical stroke start/end caps asymmetrically by 1 pixel when segment direction flips, whereas SVG renders identically either way.

3. **Keep exact IEEE-754 addition grouping for footer data-column centers**:

```ts
// src/lib/drawOps.ts — emitFooterOps()
x: ft.x + (labelColW + (c + 0.5) * dataColW),
```

Grouping `(cellX + dataColW / 2)` as `(ft.x + labelColW + c * dataColW) + dataColW / 2` evaluates column `c = 2` on a 10-column table to `2.9850000000000003 in` (`214.92000000000002 pt`, yielding PDF `Tm` left-edge `x = 190.56000000000003 pt` after `pdfGenerator.ts` subtracts half the `5.8 pt` string width), whereas `ft.x + (labelColW + (c + 0.5) * dataColW)` yields exact `2.985 in` (`214.92 pt`, yielding `Tm` `x = 190.56 pt = 397.0 px` at 150 DPI, an exact pixel boundary). Pinned by unit test `preserves exact IEEE-754 footer column center grouping for wide-table pixel parity` in `src/lib/goldens/sheetInvariants.test.ts`.

## Why This Works

- PDF rasterizers convert floating-point point coordinates to FreeType 26.6 fixed-point (`1/64 px`) and Splash/Poppler pixel coverage tables. Values sitting on exact `1/64` or integer pixel boundaries (`7.5 * 150 / 72 = 15.625 px`, `190.56 * 150 / 72 = 397.0 px`) magnify a `~1e-14 pt` floating-point ULP change into a full pixel shift across glyph bitmaps.
- Poppler's stroke rasterizer is not symmetric under endpoint reversal `(y1, y2) <-> (y2, y1)` on axis-aligned segments, shifting start/end cap subpixel coverage by `~6/255` alpha (6 gray levels on white) on `1`-px-wide strokes.

## Prevention

- Do not "simplify" `points * PT_TO_IN` to `points / 72`, swap `y1`/`y2` on existing vertical `LineOp`s, or regroup footer column center expressions in `src/lib/drawOps.ts` without running `npm run fidelity:raster` inside the pinned `linux/arm64` container.
- When debugging tiny (`< 100` px) raster mismatches after an intended-zero-visual-change refactor, localize failing pixel coordinates from the gitignored diff output in `fidelity/test-results/pdf-diffs/` (`DEFAULT_DIFFS_DIR` in `fidelity/rasterEngine.ts`, generated on raster failure) first and diff the uncompressed PDF content streams line-by-line (checking exact float operands on `Tf`, `Tm`, and `m`/`l`, not rounded values or ULP-tolerant diffs).
- Pin sensitive floating-point grouping expressions with exact-equality (`toBe`, not `toBeCloseTo`) regression tests in `src/lib/goldens/sheetInvariants.test.ts`.

## Related Issues

- `docs/solutions/logic-errors/painters-order-gridlines-overwrite-masked-labels.md`
- `docs/solutions/logic-errors/update-goldens-self-compare-vacuous-green.md`
