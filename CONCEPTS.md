# Concepts

Shared domain vocabulary for this project — entities, named processes, and status concepts with project-specific meaning. Seeded with core domain vocabulary, then accretes as ce-compound captures and refreshes learnings; direct edits are fine. Glossary only, not a spec or catch-all.

## Aiming points

### POA
The **Point of Aim** — where the shooter's sights are placed on the target. Printed as the aiming mark each cell centers on, and the reference origin for where a bullet should land.

### POI
The **Point of Impact** — where the bullet actually strikes at a given distance relative to the **POA**. Printed as a separate mark from the POA, and the quantity a zeroing target exists to reveal.

### Impact overlay
The printed layering in **Alt Ammo mode** where the predicted **POI** marker renders on top of the aiming mark at its chosen size, staying readable (white backing) even when it lands inside the diamond's ink.

## Drawing pipeline

### Draw-op stream
The single ordered list of typed drawing operations (lines, circles, rects, text runs in physical inches) computed once for a sheet, which the screen preview and the PDF export each interpret independently. One stream interpreted twice is the core idea: any sheet content must be expressible in it, and neither surface may own drawing values.

### Divergence registry
The one place that records every deliberate difference between the preview surface and the PDF surface as a labeled preview/pdf pair. It is the sole per-surface decision point: a preview/PDF difference that is not a registry entry is a bug.

### Golden matrix
The fixture set and verification gates that pin sheet rendering across ZeroSheet's direct, offset, layout, unit, paper, WinAnsi, and template branches. Combines committed **Raster baselines** in the container suite with fast local structural, scale, Z-order, and preview/PDF parity assertions.

### Frozen reference
Legacy text snapshot of pre-refactor stream output captured during the one-drawing migration and later retired in favor of **Raster baselines** and local sheet invariants.

### Raster baseline
A committed PNG image of a fixture PDF rasterized inside the pinned `linux/arm64` container and compared at zero pixel tolerance to catch rendered visual regressions. Serves as ZeroSheet's sole visual golden gate, refreshed only through a dedicated update-only workflow after intentional visual changes.

## Print color schemes

### Sheet scheme
A named print palette a shooter selects for the sheet — B&W, High-Vis, Blackout, Heavy Line Art, or Mid-tone. The scheme owns sheet background, grid, and text colors; it never changes geometry. It reaches both surfaces through the one palette source feeding the **Draw-op stream**.

### Optic declaration
The shooter's declared dot color — none, red, green, or gold. It recolors only the **POA** aiming mark and **POI** mark; everything else follows the **Sheet scheme**.

### Flavor (Contrast and Match)
The **Flavor** of an **Optic declaration** decides how the aiming marks relate to a declared dot: **Contrast** (default) keeps the mark away from the dot color so the projected dot stands off it; **Match** prints the mark in the dot's own color. Red appears on a sheet only via a red Match selection.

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

## Zeroing modes

### Alt Ammo mode
A zeroing mode that holds a pistol's bore angle fixed from a zeroed load and distance, then predicts vertical and optional measured horizontal **POI** relative to **POA** for a second load across distances, rendered on screen and on `1:1` confirmation sheets through the active **Target template** and **Draw-op stream**.

### Estimated clicks
Optic dial-click prescriptions in **Alt Ammo mode**'s **Pure G1 state**, derived from the predicted **POI** without any range data, visibly marked as estimates alongside a barrel-time caveat. Entering a measured shift replaces every estimated click with a data-backed one.

### Pure G1 state
The starting state of **Alt Ammo mode** in which no measured group shift has been entered, so the predicted **POI** and any derived **Estimated clicks** come solely from the ballistic model of the alternate load. Once a measured shift is entered the solution is no longer Pure G1; clicks become data-backed, or extrapolated when predictions extend materially beyond the distance the shift was measured at, rather than merely differing from it.
