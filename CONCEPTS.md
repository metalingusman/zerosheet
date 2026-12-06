# Concepts

Shared domain vocabulary for this project — entities, named processes, and status concepts with project-specific meaning. Seeded with core domain vocabulary, then accretes as ce-compound captures and refreshes learnings; direct edits are fine. Glossary only, not a spec or catch-all.

## Aiming points

### POA
The **Point of Aim** — where the shooter's sights are placed on the target. Printed as the aiming mark each cell centers on, and the reference origin for where a bullet should land.

### POI
The **Point of Impact** — where the bullet actually strikes at a given distance relative to the **POA**. Printed as a separate mark from the POA, and the quantity a zeroing target exists to reveal.

## Drawing pipeline

### Draw-op stream
The single ordered list of typed drawing operations (lines, circles, rects, text runs in physical inches) computed once for a sheet, which the screen preview and the PDF export each interpret independently. One stream interpreted twice is the core idea: any sheet content must be expressible in it, and neither surface may own drawing values.

### Divergence registry
The one place that records every deliberate difference between the preview surface and the PDF surface as a labeled preview/pdf pair. It is the sole per-surface decision point: a preview/PDF difference that is not a registry entry is a bug.

### Golden matrix
The frozen fixture set and reference outputs that pin both surface renderings, so a refactor that claims to change nothing can be checked mechanically rather than asserted.

### Frozen reference
A golden output, once captured, that must never be regenerated afterwards — the PDF references in particular, whose capture point is the pre-refactor baseline every later change is proved against. Re-recording one silently would destroy the proof the matrix exists to provide.

### Raster baseline
A committed PNG image of a fixture PDF rasterized inside the pinned `linux/arm64` container, compared at zero pixel tolerance to catch rendered visual regressions. Sits beside the **Frozen reference** text snapshots in the **Golden matrix**; unlike frozen structural references, raster baselines use a dedicated update-only refresh workflow for intentional visual changes.

## Target templates

### Target template
A curated, named zeroing-sheet definition registered in ZeroSheet that owns its exact physical geometry, grid and aiming conventions, and valid sheet constraints (such as supported layouts and optic-click requirements), emitting through the **Draw-op stream** so screen preview and PDF stay identical.

### Click-calibrated grid
A **Target template** whose physical square size is computed directly from the active shooting distance and optic click value using a clean printable multiple (1, 2, 5, or 10 clicks per square), labeling axes in clicks so shooters count squares and dial without mental conversion.

## Fit-check workbench

### Reticle fit-check
A non-printing, 1:1 angular sight-picture overlay rendered only on the live web preview (outside the **Draw-op stream**). Red-dot reticles compare dot diameter against the primary cell's inscribed **POA** diamond widths to flag occlusion before printing, while the approximate iron front sight blade renders as a rising front post for informational scale reference.

### MPBR corridor
The continuous distance span `[near .. far]` over which a pistol's bullet path remains within a chosen vertical vital-zone tolerance around line of sight, starting at the near crossing rather than the muzzle whenever height-over-bore begins below the lower tolerance limit.
