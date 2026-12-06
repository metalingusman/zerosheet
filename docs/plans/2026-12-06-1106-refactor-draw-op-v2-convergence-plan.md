---
title: Draw-Op v2 Convergence - Plan
type: refactor
date: 2026-12-06
topic: draw-op-v2-convergence
artifact_contract: ce-unified-plan/v1
product_contract_source: ce-brainstorm
execution: code
---

# Draw-Op v2 Convergence - Plan

## Goal Capsule

- **Objective:** ZeroSheet's live browser preview matches printed PDF target geometry, typography, and badge sizing while maintainers can extend printed targets without fighting a temporary compatibility bridge or permanently locked PDF command snapshots.
- **Means:** Converge the shared drawing pipeline onto canonical PDF values in physical inches, retire the legacy divergence registry and raw stream goldens in favor of the 21 rendered PDF PNG baselines plus fast local invariants, add shared Helvetica-Bold font-width metrics and explicit Z-pass layering, and unify POA diamond geometry with the reticle fit-check.
- **Product authority:** This Product Contract governs only Draw-Op v2 Convergence for ZeroSheet's pistol-only v1 drawing pipeline and verification policy; opt-in larger printed aiming marks, the cramped 10-column footer spacing fix, circular clipping primitives, PR #4's optional test follow-ups, saved-profile editing, and multi-page or dry-fire sheets are not active scope here.
- **Execution profile:** `code` (single PR)
- **Who finishes and ships:** `ce-work` -> `ce-simplify-code` -> `ce-code-review` -> `ce-commit-push-pr` -> `ce-babysit-pr`
- **Product Contract preservation:** Product Contract unchanged.
- **Open blockers:** None.

---

## Product Contract

### Summary

ZeroSheet converges its shared drawing pipeline so the live SVG preview matches the printed PDF's exact geometry, typography, badge sizing, and WinAnsi-safe punctuation while keeping all 21 printed PDF raster baselines visually unchanged. The convergence retires the legacy divergence registry, point-space escape hatches, and permanently locked `.pdf.txt` and `.preview.txt` stream snapshots, replacing stream diffs with fast local geometric, `72 pt/in` scale, Z-order, and preview/PDF parity invariants alongside the 21 rendered PNG baselines. It also introduces shared pure-TypeScript Standard-14 Helvetica-Bold WinAnsi advance-width and AFM kerning metrics that keep `pdf-lib` lazy-loaded, explicit Z-pass layering buckets in the emitter, and one shared POA diamond geometry source consumed by both target rendering and Reticle Fit-Check.

### Problem Frame

During the One-Drawing Architecture migration (`ADR-012`), ZeroSheet pinned pre-refactor preview and PDF outputs byte-for-byte to prove the refactor broke nothing. That proof left behind a temporary compatibility scaffold: 70 per-surface preview/PDF value pairs and dual badge-width coefficients in `src/lib/divergenceRegistry.ts`, point-space `pdf*Pt` escape hatches and `explicitWeight` flags in `src/lib/drawOps.ts`, reversed vertical stroke directions, and 16 permanently locked `.pdf.txt` stream references alongside 16 `.preview.txt` snapshots.

Because the live preview still carries rounded inch approximations while the PDF uses exact point values and embedded font metrics, the two surfaces subtly disagree on scale-box height and placement, font sizes, stroke weights, POI leader endpoints, mode-badge widths, notes lines, and WinAnsi punctuation (`•` vs. `|`). Meanwhile, `src/lib/reticleFitCheck.ts` had to duplicate POA diamond constants from `src/lib/drawOps.ts`, and `docs/solutions/logic-errors/painters-order-gridlines-overwrite-masked-labels.md` recorded a visual defect where interleaved grid lines painted over white label masks undetected by structural snapshots. Now that `ADR-013` and `ADR-014` provide 21 deterministic `linux/arm64` 150 DPI rendered PNG baselines, the temporary pre-refactor bridge and frozen stream snapshots add carrying cost to every drawing change and block future printed features such as larger 25 yd+ aiming marks.

### Key Decisions

- **Converge the live preview onto printed PDF values.** (session-settled: user-approved — chosen over clean inch-native values across both surfaces and over hybrid visual cleanup: preserves range-tested printed PDF appearance while snapping the browser preview into exact parity and removing the legacy bridge.) Governs R1, R2, R3, R9.
- **Retire the frozen `.pdf.txt` and `.preview.txt` stream snapshots.** (session-settled: user-approved — chosen over re-freezing v2 stream snapshots and over maintaining parallel updateable structural and raster golden sets: removes brittle raw-command locks now that the 21 rendered PNG baselines verify real visual output alongside fast local invariants.) Governs R10, R11, R12.
- **Scope Draw-Op v2 Convergence to the zero-visual-change cleanup core.** (session-settled: user-approved — chosen over bundling the cramped 10-column footer spacing fix and a speculative `ClipOp` primitive: removes all legacy bridge debt and prevents painter's-order regressions without introducing visual churn or unused primitives.) Governs R1, R4, R5, R6, R7, R9.
- **Keep ZeroSheet pistol-only v1.** (session-settled: user-directed — chosen over multi-platform Rifle/PCC support: aligns with prior product contracts and avoids rifle-only UI clutter.) Governs R7.
- **Render identical WinAnsi-safe text on both preview and PDF.** Unifying sanitization at emission removes silent punctuation drift (`•` vs. `|`, `×` vs. `x`, `—` vs. `-`) so the browser preview matches what prints on paper. Governs R3.
- **Keep the grid-overflow warning as preview-only browser chrome.** Preserves PDF sheet silence when an offset exceeds printable grid bounds without adding UI alerts to the draw-op stream. Governs R8.

<!-- ce-section: work-relationships -->
### How This Work Fits Together

This plan covers only Draw-Op v2 Convergence for the shared drawing pipeline and golden verification policy; the surrounding areas below reflect current prioritization from `docs/ideation/2026-12-05-open-ideation.html` and are not committed scope here.

- **Pre-Print Optical and Ballistic Fit-Check Workbench (`docs/plans/2026-12-06-0043-feat-fit-check-workbench-plan.md`)** — `Shares` POA diamond geometry semantics; this plan replaces the duplicated constants in `src/lib/reticleFitCheck.ts` with one shared geometry source while preserving all web-UI fit-check behavior unchanged.
- **Opt-In Printed Aiming-Mark Sizing (25 yd+ POA Marks)** — `Depends on` this plan retiring the legacy bridge and frozen `.pdf.txt` policy; `Still to decide` as the next separate feature plan.
- **Wide-Holdover Footer Spacing Pass (`09-direct-wide-holdovers`)** — `Can proceed independently of` this plan after convergence lands; `Still to decide` as a small intentional visual update verified via `npm run fidelity:update`.
- **Circular Target Templates & Scoped Clipping (e.g., NRA B-8 Repair Center)** — `Enables` cleaner template composition once Draw-Op v2 lands; `Still to decide` when a circular template actually requires a `ClipOp` primitive.
- **Saved-Profile Editing & Profile Comparison** — `Can proceed independently of` this plan; `Still to decide`.
- **Multi-Page Range-Day Packets & Dry-Fire Bore-Laser Targets** — `Still to decide` after the drawing pipeline converges.

### Requirements

**Unified draw-op currency and bridge retirement**

- R1. All emitted draw operations carry single physical-inch values derived from the current printed PDF geometry, stroke weights, dash patterns, font sizes, and copy, with zero `PerSurface` pairs or `divergenceRegistry` lookups remaining in production code.
- R2. Point-space PDF escape hatches (`pdfX`, `pdfBottomPt`, `pdfHeightPt`, `pdfWidthPt`, `pdfBaselinePt`), reversed vertical stroke endpoints, and the SVG-only `explicitWeight` flag are removed so both interpreters consume one uniform inch-space stream.
- R3. Sheet text is sanitized for WinAnsi safety before emission so the live browser preview and printed PDF display identical characters without throwing PDF encoding errors.

**Shared font metrics, layering, and aiming geometry**

- R4. Mode-badge width uses a pure-TypeScript Standard-14 Helvetica-Bold WinAnsi advance-width and AFM kerning calculator in the emit layer so preview and PDF render identical badge widths matching `pdf-lib` without importing `pdf-lib` outside `src/lib/pdfGenerator.ts`.
- R5. Cell and sheet emitters collect operations into explicit painter Z-pass buckets flattened in deterministic back-to-front order so grid lines cannot overwrite white text masks or labels.
- R6. Direct Zero and Offset Zero POA diamond dimensions, including compact-offset scaling, are defined in one shared geometry helper consumed by both target rendering and Reticle Fit-Check.

**Rendering boundaries and non-regression**

- R7. Exact `72 pt/in` physical scale, dynamic `pdf-lib` loading in `src/App.tsx`, pistol-only v1 UI scope, and existing `TargetConfig`, `localStorage`, URL, and backup v1 schemas remain intact.
- R8. The grid-overflow layout warning remains browser-only UI chrome outside the draw-op stream and never prints into exported PDFs.
- R9. All 21 committed `linux/arm64` PDF raster baselines in `fidelity/baselines/` remain pixel-identical at zero differing pixels after convergence.

**Verification policy and documentation alignment**

- R10. The 16 frozen `.pdf.txt` and 16 `.preview.txt` stream reference files and their snapshot harness tests are retired, leaving the 21 rendered PNGs in `fidelity/baselines/` as the sole visual golden gate.
- R11. Fast local Vitest invariants replace raw stream diffs by verifying exact `72 pt/in` page and scale-box dimensions, grid-step physical accuracy, painter Z-pass ordering, WinAnsi text safety, emitted-op and rendered `TargetPreview` SVG parity with PDF output, shared POA diamond parity, and the `pdf-lib` lazy-import boundary across the full 21-fixture matrix.
- R12. Repository governance across `docs/decisions.md`, `AGENTS.md`, `docs/architecture.md`, and `fidelity/guard.test.ts` is updated via a new ADR superseding ADR-012's frozen-`.pdf.txt` policy while preserving separation between comparison-only raster verification and `npm run fidelity:update`.

```mermaid
flowchart TB
  Layout["targetLayout.ts (Physical Inches)"] --> Emit["drawOps.ts (Single Inch Stream + Z-Pass Buckets + Standard-14 Metrics + WinAnsi Sanitization)"]
  Geom["Shared POA Diamond Geometry Helper"] --> Emit
  Geom --> FitCheck["reticleFitCheck.ts (Preview-Only Occlusion Check)"]
  Emit --> Preview["TargetPreview.tsx (Thin SVG Interpreter)"]
  Emit --> Pdf["pdfGenerator.ts (Lazy pdf-lib 72 pt/in Interpreter)"]
  Pdf --> Raster["fidelity/baselines/ (21 linux/arm64 PNGs, 0-Pixel Gate)"]
  Emit --> LocalTests["Local Vitest Invariants (Scale, Z-Order, Parity, Lazy Boundary)"]
```

### Acceptance Examples

- AE1. Preview and PDF share identical mode-badge and header geometry without loading `pdf-lib` eagerly
  - **Covers R1, R3, R4, R7.**
  - **Given:** An Imperial `15 yd` Direct Zero sheet whose header subtitle contains `•` separators and whose custom title contains `×` and `—`.
  - **When:** The app renders the live SVG preview and generates the PDF export.
  - **Then:** Both surfaces receive identical inch-space header coordinates, identical Standard-14 Helvetica-Bold badge pill width (including AFM kerning pairs), and identical WinAnsi-safe punctuation (`|`, `x`, `-`), while `pdf-lib` remains absent from `src/lib/` imports outside `src/lib/pdfGenerator.ts`.
- AE2. Click-Calibrated Grid masks stay above all grid lines without shifting printed pixels
  - **Covers R5, R9, R11.**
  - **Given:** Any of the 5 Click-Calibrated Grid fixtures (`17`–`21` in `fidelity/baselines/`).
  - **When:** Cell emission flattens its Z-pass buckets and exports the PDF.
  - **Then:** Every vertical and horizontal grid line precedes every white label mask and label text op in the stream, and all 5 rendered PNGs match `fidelity/baselines/` at `0` differing pixels.
- AE3. Single POA diamond geometry source drives both rendering and Reticle Fit-Check
  - **Covers R6, R11.**
  - **Given:** Direct Zero (`1-up`, `2-up`, `4-up`) and Offset Zero (standard and compact offset `< 0.65"`) layouts.
  - **When:** Target rendering emits POA diamond vertices and Reticle Fit-Check computes inscribed outer and hollow-center widths.
  - **Then:** Both read the same shared helper and agree to floating-point precision with no duplicated radius constants in `src/lib/reticleFitCheck.ts`.
- AE4. Grid-overflow warning stays out of the PDF while all 21 raster baselines stay green
  - **Covers R2, R8, R9, R10, R12.**
  - **Given:** The `13-offset-grid-overflow-warning` fixture and the full 21-fixture matrix after retiring `src/lib/goldens/references/`.
  - **When:** Local Vitest invariants and `npm run fidelity:all` run.
  - **Then:** The browser preview renders the amber warning chrome outside the SVG, rendered `TargetPreview` SVG geometry, badge widths, WinAnsi text, and element order match the emitted stream across all 21 fixtures, the exported PDF contains no warning text, all 21 raster PNGs report `0` differing pixels, and `fidelity/guard.test.ts` continues enforcing comparison-only raster verification without referencing retired `.pdf.txt` files.

### Scope Boundaries

**Deferred for later**

- Opt-in larger printed POA aiming-mark sizing for 25 yd+ pistol zeroing (unblocked by this convergence; warrants its own product, UX, and persistence plan).
- Tightening column spacing on the 10-column `09-direct-wide-holdovers` footer table (flagged in ADR-013; belongs in a dedicated intentional visual update).
- Scoped `ClipOp` (`rect` / `circle`) primitive (deferred until a circular template such as an NRA B-8 repair center requires it).
- Additional Standard-14 font metric tables (such as Courier or regular Helvetica for future masked labels) until a template or label change consumes them.
- Two optional P2 test follow-ups from PR #4 (`TrajectoryChart.tsx` quick-stats, tolerance-switch, preview-curve, and Offset-to-Direct Apply UI assertions, plus `reticleFitCheck.ts` `32/2 MOA` and cell-bounds clipping tests).

**Outside this product's identity**

- Rifle or PCC multi-platform controls and rifle-only ballistic inputs (ZeroSheet remains pistol-only v1).

### Dependencies / Assumptions

- **Assumption — inch-first banner and footer math produces zero pixel shift at 150 DPI:** Removing `pdf*Pt` escape hatches shifts PDF coordinates only at IEEE-754 floating-point ULP scale (`~1e-13 pt` versus `0.48 pt/pixel` at 150 DPI); if any single fixture exhibits a 1-pixel anti-aliasing shift during implementation, planning and verification check whether float rounding preserves `0` pixel diff before considering any baseline refresh.
- **Assumption — Click-Calibrated Grid label masks stay pixel-identical:** Existing mask padding on fixtures `17`–`21` is preserved so all 21 rendered PNGs verify at `0` differing pixels.
- **Dependency — pinned `linux/arm64` fidelity container:** Visual verification of R9 runs via `npm run fidelity:all` inside the pinned Docker container (`Dockerfile.fidelity`), while fast local checks run through Vitest (R11).

### Sources / Research

- `docs/decisions.md` — ADR-012 (One-Drawing Architecture and temporary frozen `.pdf.txt` policy), ADR-013 (150 DPI `linux/arm64` raster PNG baselines and `npm run fidelity:update`), ADR-014 (Target Template Registry adding 5 baselines to reach 21), and ADR-016 (Fit-Check Workbench deferring printed aiming-mark sizing until after Draw-Op v2).
- `docs/plans/2026-12-03-2102-refactor-one-drawing-architecture-plan.md` — Original migration contract designating `src/lib/divergenceRegistry.ts` (`R13`) and dual badge measurement (`R14`) as temporary shims to remove in this follow-up.
- `docs/plans/2026-12-06-0043-feat-fit-check-workbench-plan.md` — Completed prior plan whose POA diamond metrics mirror `src/lib/drawOps.ts` and whose `work-relationships` section sequences this work before printed aiming-mark sizing.
- `src/lib/divergenceRegistry.ts` — 70 legacy preview/PDF entries (`:71-602`) plus `BADGE_WIDTH_COEFFICIENTS` (`:60-69`), imported in production only by `src/lib/drawOps.ts`.
- `src/lib/drawOps.ts`, `src/lib/pdfGenerator.ts`, `src/components/TargetPreview.tsx`, `src/lib/clickCalibratedGrid.ts`, `src/lib/reticleFitCheck.ts`, `src/lib/targetLayout.ts` — Current emit-once/interpret-twice pipeline, `pdf*Pt` escape hatches (`emitBannerOps`, `emitFooterOps`), `explicitWeight`, `StandardFonts` usage, `sanitizePdfText()` (`•` -> `|`), duplicated POA diamond math (`computePoaDiamondMetrics`), and preview-only `layoutWarning`.
- `src/lib/goldens/pdfGolden.test.ts`, `src/lib/goldens/previewGolden.test.ts`, `src/lib/goldens/lazyBoundary.test.ts`, `src/lib/goldens/matrix.ts`, `fidelity/guard.test.ts`, `fidelity/pdfRaster.test.ts` — Existing 16 frozen `.pdf.txt` and 16 `.preview.txt` references, 21 raster baseline harness, `src/lib/` lazy-boundary check, and guard tests.
- `docs/solutions/logic-errors/painters-order-gridlines-overwrite-masked-labels.md` & `docs/solutions/logic-errors/update-goldens-self-compare-vacuous-green.md` — Recorded pitfalls driving explicit Z-pass layering (R5) and preserving separation between comparison and baseline updates (R12).
- Machine-local ideation reference (untracked): `docs/ideation/2026-12-05-open-ideation.html` — Original Option 2 (`Draw-Op v2 Convergence`) framing and sibling candidates.

---

## Planning Contract

### Key Technical Decisions

- KTD1. **Pure-TS WinAnsi sanitizer and Helvetica-Bold AFM metrics (`src/lib/winAnsi.ts`)**: Move `sanitizePdfText()` out of `src/lib/pdfGenerator.ts` (re-exporting it from `src/lib/pdfGenerator.ts` for existing test/caller compatibility) into `src/lib/winAnsi.ts`, alongside `measureHelveticaBoldWidthIn(text, fontSizeIn)` carrying the exact 191-code-point WinAnsi (`0x20..0x7E`, `0xA0..0xFF`) Helvetica-Bold glyph advance widths and all non-zero AFM kerning pairs extracted from `@pdf-lib/standard-fonts`. Preserves dynamic `pdf-lib` loading while reproducing `StandardFonts.HelveticaBold.widthOfTextAtSize()` to floating-point precision (`R3`, `R4`, `R7`, `R9`).
- KTD2. **Pure 5-primitive inch-space `DrawOp` vocabulary (`LineOp | RectOp | CircleOp | PathOp | TextOp`)**: Collapse `BadgeOp` into a filled `RectOp` plus a WinAnsi-sanitized `TextOp` emitted by `emitHeaderOps` using `measureHelveticaBoldWidthIn(text, 9.5 / 72) + 14 / 72`, express `dash` arrays in physical inches (`pdfGenerator.ts` multiplies by `PT_PER_IN`), delete `src/lib/divergenceRegistry.ts`, and remove `PerSurface`/`Sided`/`pickSided`, `pdf*Pt` escape hatches, reversed vertical stroke endpoints, and `explicitWeight` (`R1`, `R2`, `R3`, `R4`).
- KTD3. **Explicit Z-pass layering collector in `drawOps.ts`**: Introduce a typed `LayeredOpCollector` in `src/lib/drawOps.ts` (`gridLines`, `gridMasks`, `gridLabels`, `border`, `aiming`, `calloutMasks`, `calloutLabels` for cells; `background`, `strokes`, `labels` for sheet bands) flattened deterministically back-to-front so grid lines can never overwrite white text masks or labels (`R5`, `R9`).
- KTD4. **Single shared POA diamond geometry module (`src/lib/poaGeometry.ts`)**: Extract Direct Zero (`0.38 * s`, `0.16 * s`) and Offset Zero (`compactOffset = Math.abs(cell.poiY - cell.poaY) < 0.65`, `offsetScale = compactOffset ? s * 0.78 : s`, `0.3 * offsetScale`, `0.13 * offsetScale`) outer/hollow radii, diamond vertices, tip widths, and inscribed flat-to-flat widths into `src/lib/poaGeometry.ts`, consumed by both `src/lib/drawOps.ts` and `src/lib/reticleFitCheck.ts` (`R6`).
- KTD5. **Raster-first visual gate + 21-fixture local Vitest invariants (`ADR-017`)**: Retire `src/lib/goldens/references/` (all 32 `.pdf.txt`/`.preview.txt` files), `src/lib/goldens/pdfGolden.test.ts`, and `src/lib/goldens/previewGolden.test.ts`, while keeping `src/lib/goldens/matrix.ts`, `src/lib/goldens/pdfStream.ts`, `src/lib/goldens/previewSerializer.ts`, and `src/lib/goldens/lazyBoundary.test.ts`. Replace raw stream diffs with `src/lib/goldens/sheetInvariants.test.ts` covering all 21 `ALL_RASTER_FIXTURES` and update `fidelity/guard.test.ts`, `docs/decisions.md` (`ADR-017`), `AGENTS.md`, and `docs/architecture.md` (`R7`–`R12`).

### High-Level Technical Design

```mermaid
flowchart TB
  WinAnsi["src/lib/winAnsi.ts\n(WinAnsi Sanitizer + Helvetica-Bold Widths & Kerning)"] --> Emit["src/lib/drawOps.ts\n(5-Op Inch Stream + Z-Pass Buckets)"]
  PoaGeom["src/lib/poaGeometry.ts\n(Single POA Diamond Source)"] --> Emit
  PoaGeom --> FitCheck["src/lib/reticleFitCheck.ts\n(Inscribed Occlusion Math)"]
  ClickGrid["src/lib/clickCalibratedGrid.ts\n(Z-Pass Grid/Mask/Label Buckets)"] --> Emit
  Emit --> Preview["src/components/TargetPreview.tsx\n(Thin SVG Interpreter + Chrome Alert)"]
  Emit --> Pdf["src/lib/pdfGenerator.ts\n(Thin Lazy pdf-lib Interpreter)"]
  Pdf --> Raster["fidelity/baselines/*.png\n(21 ARM64 0-Pixel Gate)"]
  Emit --> Invariants["src/lib/goldens/sheetInvariants.test.ts\n(21-Fixture Local Invariants)"]
```

Implementation sequences from pure foundational modules (`U1`) through draw-op convergence and interpreter simplification (`U2`), test/harness migration (`U3`), and governance docs (`U4`), keeping `npm run build` and each unit's `Verification` command verifiable at every boundary and restoring full `npm test` at `U3` once the retired `.pdf.txt`/`.preview.txt` stream harnesses are deleted.

---

## Implementation Units

### U1. Pure-TS WinAnsi sanitizer, Helvetica-Bold AFM metrics, and shared POA geometry

- **Goal:** Provide zero-dependency Helvetica-Bold WinAnsi width/kerning measurement, shared WinAnsi text sanitization, and one POA diamond geometry source consumed by both rendering and Reticle Fit-Check.
- **Requirements:** R3, R4, R6, R7, R9
- **Files:**
  - Create `src/lib/winAnsi.ts`
  - Create `src/lib/winAnsi.test.ts`
  - Create `src/lib/poaGeometry.ts`
  - Modify `src/lib/reticleFitCheck.ts`
  - Modify `src/lib/pdfGenerator.ts` (re-export `sanitizePdfText`)
- **Approach:**
  - Build `src/lib/winAnsi.ts` with `sanitizePdfText()` and `measureHelveticaBoldWidthIn(text, fontSizeIn)` using the exact WinAnsi (`0x20..0x7E`, `0xA0..0xFF`) advance widths and non-zero AFM kerning pairs matching `@pdf-lib/standard-fonts` `HelveticaBold`, returning `(totalUnits * fontSizeIn) / 1000`.
  - Build `src/lib/poaGeometry.ts` exporting `computePoaDiamondGeometry(cell, isOffsetZero)` (outer/hollow radii, `offsetScale`, `compactOffset`, `diamondPoints()`, and `poaOuterTipIn`/`poaHollowTipIn`/`poaInscribedOuterIn`/`poaInscribedHollowIn`) and refactor `computePoaDiamondMetrics()` in `src/lib/reticleFitCheck.ts` to delegate to it.
- **Test Scenarios:**
  - Verify `measureHelveticaBoldWidthIn()` matches `pdf-lib` `StandardFonts.HelveticaBold.widthOfTextAtSize()` within `1e-9 pt` across all 21 fixture mode badges, all 191 WinAnsi characters (`0x20..0x7E`, `0xA0..0xFF`), and kerning-heavy pairs (`VA`, `We`, `To`, `YA`, `@`).
  - Verify `computePoaDiamondGeometry()` and `computePoaDiamondMetrics()` agree across Direct Zero (`1-up`, `2-up`, `4-up`) and Offset Zero (standard and compact `< 0.65"`).
- **Verification:** `npx vitest run src/lib/winAnsi.test.ts src/lib/reticleFitCheck.test.ts`

### U2. Converge draw-op stream, click grid, and interpreters onto single inch-space primitives

- **Goal:** Delete `src/lib/divergenceRegistry.ts`, collapse all draw ops to PDF-canonical physical inches with explicit Z-pass layering and WinAnsi sanitization, and simplify both interpreters.
- **Requirements:** R1, R2, R3, R4, R5, R6, R7, R8, R9
- **Files:**
  - Delete `src/lib/divergenceRegistry.ts`
  - Modify `src/lib/drawOps.ts`
  - Modify `src/lib/clickCalibratedGrid.ts`
  - Modify `src/components/TargetPreview.tsx`
  - Modify `src/lib/pdfGenerator.ts`
  - Modify `src/lib/drawOps.conformance.test.ts`
- **Approach:**
  - Remove `PerSurface`, `Surface`, `Sided`, `pickSided`, `BadgeOp`, `pdf*Pt` escape hatches, reversed vertical stroke endpoints, and `explicitWeight`; express `dash` arrays in physical inches (`pdfGenerator.ts` converts via `* PT_PER_IN`).
  - Replace all 70 `DIVERGENCES` lookups with PDF-canonical inch constants (`titleSize = 16 / 72`, `badgeHeight = 16 / 72`, `badgeFontSize = 9.5 / 72`, `scaleBoxHeight = 0.32`, `footerHeaderRowHeight = 16 / 72`, `footerDataRowSlack = 28 / 72`, PDF notes strings, etc.) and emit mode badges via `measureHelveticaBoldWidthIn(badgeText, 9.5 / 72) + 14 / 72` as `RectOp` + `TextOp`.
  - Sanitize all emitted `TextOp.text` through `sanitizePdfText()`, update `emitTargetOps` to emit the canonical five-band order (`header`, `banner`, `cells`, `footer`, `notes`) matching `TargetPreview.tsx` and `pdfGenerator.ts`, and introduce `LayeredOpCollector` in `src/lib/drawOps.ts` and `src/lib/clickCalibratedGrid.ts` so `gridLines` always flush before `gridMasks` and `gridLabels`, preserving Click-Calibrated Grid's existing mask sizing (`label.length * 0.046 + 0.04` and POI label mask) for zero pixel diff.
  - Keep `layout.layoutWarning` strictly in `TargetPreview.tsx` React chrome outside `<svg>`.
- **Test Scenarios:**
  - Verify `drawOps.conformance.test.ts` validates all 5 converged `DrawOp` primitives, inch-space dash scaling, `RectOp` + `TextOp` badge parity, WinAnsi sanitization on both SVG and PDF outputs, canonical five-band `emitTargetOps` ordering, and Z-pass ordering across all 21 fixtures.
- **Verification:** `npx vitest run src/lib/drawOps.conformance.test.ts src/lib/pdfGenerator.test.ts`

### U3. Retire frozen stream references and establish 21-fixture invariant suite

- **Goal:** Retire `.pdf.txt`/`.preview.txt` stream snapshots and replace them with fast local Vitest invariants covering all 21 fixtures, lazy-boundary enforcement including `src/App.tsx`, and raster guardrails.
- **Requirements:** R7, R8, R9, R10, R11, R12
- **Files:**
  - Delete `src/lib/goldens/references/` (all 32 files)
  - Delete `src/lib/goldens/pdfGolden.test.ts`
  - Delete `src/lib/goldens/previewGolden.test.ts`
  - Create `src/lib/goldens/sheetInvariants.test.ts`
  - Modify `src/lib/goldens/lazyBoundary.test.ts`
  - Modify `fidelity/guard.test.ts`
- **Approach:**
  - Remove the retired stream-equality harnesses and frozen `.pdf.txt`/`.preview.txt` directories while retaining `matrix.ts`, `pdfStream.ts`, and `previewSerializer.ts`.
  - Add `src/lib/goldens/sheetInvariants.test.ts` sweeping all 21 `ALL_RASTER_FIXTURES` to assert: exact `72 pt/in` PDF page count and dimensions, physical scale-box width (`1.00"` / `25 mm`), grid-step spacing, Z-pass ordering, WinAnsi text safety, rendered `TargetPreview` static SVG geometry/badge width/WinAnsi text/element order parity with emitted ops and PDF text/badge widths, `13-offset-grid-overflow-warning` browser-only alert + PDF silence, and POA diamond parity.
  - Extend `src/lib/goldens/lazyBoundary.test.ts` to verify `src/App.tsx` contains no static import of `pdfGenerator` or `pdf-lib`.
  - Update `fidelity/guard.test.ts` to remove the retired `.pdf.txt` subprocess check while retaining comparison-only `pdfRaster.test.ts` and `update-baselines.ts` isolation checks plus Playwright version-pin verification.
- **Test Scenarios:**
  - Full 21-fixture invariant sweep passes locally in Vitest (`npm test`) and catches any simulated divergence in `TargetPreview` SVG attributes, WinAnsi characters, badge widths, or `72 pt/in` page dimensions.
- **Verification:** `npm test && npm run fidelity:typecheck && npm run fidelity:all`

### U4. Update governance ADRs and documentation

- **Goal:** Document Draw-Op v2 Convergence and the raster-first verification policy across repository docs.
- **Requirements:** R10, R11, R12
- **Files:**
  - Modify `docs/decisions.md` (append `ADR-017`)
  - Modify `AGENTS.md`
  - Modify `docs/architecture.md`
- **Approach:**
  - Append `ADR-017: Draw-Op v2 Convergence & Raster-First Verification Gate` to `docs/decisions.md`, explicitly superseding ADR-012's temporary `divergenceRegistry.ts` bridge and frozen `.pdf.txt`/`.preview.txt` reference policy.
  - Update `AGENTS.md` (§2 repository map, §4.1 One Drawing Architecture, §5.2 verification workflow) and `docs/architecture.md` (§4.1/4.2) to reflect `winAnsi.ts`, `poaGeometry.ts`, Z-pass layering, and `sheetInvariants.test.ts` + `fidelity/baselines/`.
- **Test Scenarios:** `Test expectation: none -- documentation-only unit; verified by link/symbol consistency with U1-U3 and final suite checks.`
- **Verification:** `npm test && npm run build && npm run fidelity:typecheck`

---

## Verification Contract

1. `npm test` — Full Vitest suite passes with zero failures or skipped assertions.
2. `npm run build` — `tsc -b` and `vite build` succeed with zero TypeScript errors and keep `pdfGenerator`/`pdf-lib` in a separate lazy-loaded chunk.
3. `npm run fidelity:typecheck` — `fidelity/` TypeScript check passes cleanly.
4. `npm run fidelity:all` — Inside the pinned `linux/arm64` container, all **21/21** PDF raster baselines match `fidelity/baselines/` at **`0` differing pixels** (`npm run fidelity:update` NOT used unless explicitly diagnosed and re-planned) and all **5/5** Chromium smoke tests pass.
5. `docker compose up -d --build` + `docker ps --filter name=zerosheet` (`healthy`) + `curl -sI http://localhost:8080/` (`HTTP/1.1 200 OK`).

---

## Definition of Done

- All `R1`–`R12` requirements and `AE1`–`AE4` acceptance examples satisfied.
- `src/lib/divergenceRegistry.ts` and `src/lib/goldens/references/` removed cleanly; no `PerSurface`, `pdf*Pt`, or `explicitWeight` remnants in `src/`.
- All verification gates in `## Verification Contract` pass on the final committed state.
- Untracked machine-local files (`docs/ideation/2026-12-05-open-ideation.html`) and `fidelity/test-results/` remain untracked/excluded; branch pushed and PR CI green.