---
title: Painter's-order draw-op emission caused grid lines to strike through masked click labels
date: 2026-12-04
category: logic-errors
module: src/lib
problem_type: logic_error
component: frontend
symptoms:
  - "Horizontal grid lines painted over the white pill mask rects and text of vertical-axis click labels"
  - "Raster baseline inspection of 19-click-offset-25at10-1moa.png showed grid lines crossing click labels even though all vitest assertions and PNG-vs-baseline pixel checks passed"
  - "Checking cellOps[0] for the first mask/text op misclassifies multi-up cells whose outer TARGET 1/2/3/4 cell.label sits at index 0 ahead of the grid"
root_cause: logic_error
resolution_type: code_fix
severity: medium
tags:
  - draw-ops
  - painters-algorithm
  - z-order
  - click-calibrated-grid
  - raster-baseline
  - pdf-lib
  - svg
---

# Painter's-order draw-op emission caused grid lines to strike through masked click labels

## Problem

ZeroSheet's `DrawOp` stream (`src/lib/drawOps.ts`) has no Z-index or layer field, so both the SVG preview interpreter (`renderDrawOp` in `src/components/TargetPreview.tsx`) and the PDF interpreter (`drawOpsToPdf` in `src/lib/pdfGenerator.ts`) paint operations strictly in array order using painter's-algorithm compositing. When the Click-Calibrated Grid template originally interleaved vertical grid lines with their white pill masks and click labels before emitting horizontal grid lines, the horizontal lines painted directly over the vertical labels' white masks and struck through the text.

## Symptoms

- In rendered PDFs and previews before the fix in `#2`, horizontal grid lines crossed right through the vertical axis click labels (`+5c`, `-5c`, etc.) inside the cell bottom edge.
- Unit tests and snapshot comparisons that only verified op counts, bounding coordinates, or `pdf-lib` text strings passed without flagging visual occlusion, because the strike-through was purely a Z-order overlap on shared canvas pixels caught only during visual review of `fidelity/baselines/19-click-offset-25at10-1moa.png`.
- In multi-up sheets (`config.layoutMode !== 'single'`), `emitCellOps` pushes `cell.label` (such as `TARGET 1`) at `cellOps[0]` before any grid lines, so checking grid-region ordering from index `0` instead of skipping the leading outer label flags valid two-pass cells falsely.

## What Didn't Work

- **Interleaving per-axis lines and labels (copying the classic-diamond pattern):** `emitCellOps` in `src/lib/drawOps.ts` emits vertical lines + labels in one loop and horizontal lines + labels in a second loop for the default `classic-diamond` template. Reusing that per-axis loop structure with interior white-masked labels breaks as soon as the second axis emits full-span lines across the first axis's masks.
- **Relying on unit/golden structural checks alone:** Checking that `rect` masks exist ahead of `text` labels, or comparing deterministic output streams against self-recorded first-run baselines, does not catch background lines emitted *between* one label group and another.
- **Slicing `cellOps.slice(0, borderIdx)` blindly for grid ordering assertions:** On `four-up` layouts (`21-click-color-four-up`), `cellOps[0]` is the external `cell.label` (`text`), so assuming every op before the border rect is inside the grid fails on legitimate multi-up sheets.

## Solution

Split Click-Calibrated Grid emission in `src/lib/clickCalibratedGrid.ts` (`emitClickCalibratedGridOps`) into two explicit painter's passes — Pass 1 emits all vertical and horizontal grid lines, and Pass 2 emits all white pill mask rectangles (`fill: colors.white`) paired with their click labels — and placed an opaque white mask rectangle behind the Offset-mode `POI (...)` callout text in `src/lib/drawOps.ts` (`emitCellOps`, guarded by `hasClickGrid`) after the grid and border have already been painted:

```ts
// Pass 1: all grid lines (background layer)
for (let i = iMin; i <= iMax; i += 1) {
  const gx = vCoord(i);
  pushGridLine(gx, top, gx, bottom, i);
}
for (let j = jMin; j <= jMax; j += 1) {
  const gy = hCoord(j);
  pushGridLine(left, gy, right, gy, j);
}

// Pass 2: all white pill masks + click labels (foreground over lines)
for (let i = Math.ceil(iMin / vLabelStride) * vLabelStride; i <= iMax; i += vLabelStride) {
  // pushMaskedClickLabel(...)
}
for (let j = jMin; j <= jMax; j += 1) {
  // pushMaskedClickLabel(...)
}
```

Shipped in `#2` alongside visually reviewed raster baselines `fidelity/baselines/17-click-direct-25yd-1moa.png` through `fidelity/baselines/21-click-color-four-up.png`.

## Why This Works

Because `TargetPreview` renders `cellOps` sequentially as SVG child nodes and `drawOpsToPdf` iterates `for (const op of ops)` calling `page.drawLine`, `page.drawRectangle`, and `page.drawText` onto the PDF stream in order, stream index *is* Z-order. Separating all full-span grid strokes (Pass 1) from all opaque white pill masks and text labels (Pass 2) guarantees that every background stroke finishes before any label mask paints its cutout, eliminating cross-axis strike-through identically on both SVG and PDF without adding a Z-index/layer primitive to `DrawOp`.

## Prevention

1. **Automated painter's Z-order conformance check (`src/lib/drawOps.conformance.test.ts`):**
   - Keeps per-cell Click-Calibrated invariants covered on direct and offset configs (`emits Click-Calibrated Grid lines before all click-label masks so lines never strike through labels`).
   - Enforces across every fixture in `ALL_RASTER_FIXTURES` (`src/lib/goldens/matrix.ts`) and every cell in `layout.cells` that whenever fill-only mask rectangles (`op.kind === 'rect' && op.fill !== undefined && op.stroke === undefined`) are present, the last full-span grid line precedes the first mask rectangle, and across `TEMPLATE_RASTER_FIXTURES` (skipping `cellOps[0]` when `config.layoutMode !== 'single'`) no grid-region `line` follows any mask or label (`keeps grid-span lines ahead of white mask rects and click labels across all raster fixtures (painter Z-order)`).
2. **Template authoring discipline for new templates (`DrawOp` stream order):**
   - For any new template that places labels, masks, or callouts inside the grid area (such as future box/bulls-eye templates), emit background strokes in an earlier pass than masks and typography — do not copy `classic-diamond`'s interleaved axis loops when labels overlap grid strokes.
   - Visually inspect rendered PNGs in `fidelity/baselines/` whenever updating baselines, because structural tests still cannot detect overlap between background fills and *unmasked* interior text.

## Related Issues

- [#2](https://github.com/metalingusman/zerosheet/pull/2) — Target Template Registry & Click-Calibrated Grid (where the two-pass fix, conformance test, and baselines `17`–`21` landed on `main`)
- [update-goldens-self-compare-vacuous-green.md](update-goldens-self-compare-vacuous-green.md) — Sibling verification learning covering `src/lib/goldens/` vs `fidelity/baselines/`
- [CONCEPTS.md](../../../CONCEPTS.md) — Defines `Draw-op stream`, `Raster baseline`, and `Click-calibrated grid`
