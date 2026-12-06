# ZeroSheet — Architecture & Product Decisions (ADR Log)

This document records the significant product, engineering, and UX decisions made during the design and implementation of **ZeroSheet**.

---

## ADR-001: Client-Side SPA Packaged in a Multi-Stage Docker Container
- **Status**: Accepted
- **Context**: The app needs live visual target previews, instant exact-scale PDF generation, and simple local execution on Docker Desktop without operational overhead.
- **Decision**: Build a static client-side SPA with **Vite + React + TypeScript + Tailwind CSS v4**, packaged via a multi-stage `Dockerfile` (`node:22-alpine` builder -> `nginx:1.27-alpine` static server) and `docker-compose.yml` exposing `${PORT:-8080}:80`.
- **Consequences**: Zero backend maintenance, instant sub-5ms preview recalculation, works offline once loaded, and builds into a tiny container image ready for local use or future reverse-proxy hosting.

## ADR-002: Support Both Direct Zeroing and Offset (Reduced-Distance) Zeroing
- **Status**: Accepted
- **Context**: Many pistol shooters want a `15 yd` or `25 yd` zero but only have access to a `7–10 yd` indoor lane (or prefer tighter mechanical accuracy at closer range).
- **Decision**: Support two first-class modes: **Direct Zero** (`POA = POI`) and **Offset Zero** (distinct `POA` aiming diamond and `POI` impact ring offset vertically by the exact calculated `y(targetDistance)`).
- **Consequences**: Requires symmetrical vertical centering of the POA/POI pair within each grid cell and an explicit overflow warning when an extreme offset exceeds cell height.

## ADR-003: Step-Integrated G1 External Ballistics (RK4) Over Simple Vacuum Parabola
- **Status**: Accepted
- **Context**: Pistol bullets have low ballistic coefficients (`0.10–0.21`) and slow down significantly between `0` and `50–100 yd`. A vacuum parabola noticeably understates drop beyond `25 yd`.
- **Decision**: Implement a 2D 4th-order Runge-Kutta (RK4) solver with a 50-point standard ICAO sea-level G1 `Cd(Mach)` lookup table (`dt = 0.0005 s`) and a secant-method root finder to solve exact bore elevation angle for `y(zeroDistance) = 0`.
- **Consequences**: Matches published factory pistol tables (e.g., Federal/Hornady 9mm 124gr & .45 ACP 230gr) within ~1% while remaining pure TypeScript with zero runtime dependencies and `< 5 ms` execution time.

## ADR-004: Progressive-Disclosure Pistol-Only Form Design
- **Status**: Accepted
- **Context**: Exposing dozens of ballistic fields (BC, atmospherics, spin drift, sight height) intimidates casual pistol shooters who just know their caliber, grain, and zero distance.
- **Decision**: Keep the primary form minimal (`Zero Mode`, `Zero Distance`, `Target Distance` in offset mode, `Caliber & Bullet Weight`). Tuck optional pistol-relevant overrides (`Sight Type / HOB`, `Optic Click Value`, `Muzzle Velocity`, `G1 BC`) inside a collapsed native `<details>` disclosure panel. Omit rifle-only inputs entirely in v1.
- **Consequences**: Immediate usability for beginners while still allowing advanced shooters to dial in exact chronograph velocities and measured optic heights.

## ADR-005: Shared Physical-Inch Layout Engine for 1:1 SVG/PDF Parity
- **Status**: Accepted
- **Context**: Maintaining separate layout calculations for the browser preview and the exported PDF risks drift, clipped labels, or inaccurate physical scale on paper.
- **Decision**: Centralize all sheet geometry in `src/lib/targetLayout.ts` using top-left **physical inches** as the coordinate system. Both `TargetPreview.tsx` (SVG `viewBox`) and `pdfGenerator.ts` (converted via `72 pt/in`) render from the exact same `TargetSheetLayout` output.
- **Consequences**: Guarantees 100% WYSIWYG parity between screen preview and printed paper. Any layout fix (such as 0.5-square cell snapping and interior-only axis labels) automatically applies to both renderers.

## ADR-006: Pure Vector PDF Generation via Lazy-Loaded `pdf-lib` + Scale Check Box
- **Status**: Accepted
- **Context**: Rasterizing a canvas/DOM screenshot into a PDF produces blurry lines, large files, and unreliable printer scaling. Meanwhile, bundling `pdf-lib` eagerly adds ~440 KB to the initial page load.
- **Decision**: Draw every grid line, bullseye, and table cell directly as native PDF vector primitives with `pdf-lib` using `StandardFonts` at exact `72 pt/in`, dynamically imported (`import('./lib/pdfGenerator')`) only when the user downloads or opens a PDF. Always print a calibrated `1.00"` / `25 mm` scale verification box in the top-right header.
- **Consequences**: Initial JS bundle stays under `325 KB` (`~97 KB` gzip), generated PDFs are ~4–5 KB razor-sharp vector files, and shooters can physically verify `100% / Actual Size` printing with a ruler.

## ADR-007: Printer-Friendly B&W Default + Non-Red High-Vis Color Mode
- **Status**: Accepted
- **Context**: Home printers are frequently monochrome laser/inkjet, heavy solid fills waste toner, and red aiming targets wash out red-dot optics.
- **Decision**: Default to crisp, low-ink **B&W** with a hollow white center inside a black diamond frame. Offer an optional **High-Vis Color** mode using **Cyan/Teal (`POA`)** and **Amber/Orange (`POI`)**—intentionally avoiding red—while retaining distinct shapes (diamond vs. double-ring circle) so B&W remains unmistakable.
- **Consequences**: High sight-picture contrast for both iron sights and red/green dots across any printer.

## ADR-008: Structured Custom Ammo Loads with Smart Ballistic Auto-Estimation
- **Status**: Accepted
- **Context**: Shooters use specialty loads (e.g., `9mm — 135 gr — Flat Nose — Complete Synthetic Jacket`) not present in built-in presets, and may not have chronograph velocity or G1 BC on hand.
- **Decision**: Provide an Add/Edit/Delete custom load workflow persisted in `localStorage` and listed under **My Custom Loads** at the top of the dropdown. Use structured selectors for **Caliber** (+ *"Other / New caliber…"*), **Weight (gr)**, **Bullet Profile**, and **Jacket / Coating**, while keeping **Muzzle Velocity** and **G1 BC** optional with automatic interpolation from known caliber baselines + nose-profile drag multipliers.
- **Consequences**: Users can enter specialty loads cleanly without needing ballistic tables, and the PDF header stays compact by printing standardized short tags (e.g., `FN CSJ`).

## ADR-009: Compact Single-Line PDF Header Notation for Custom Loads
- **Status**: Accepted
- **Context**: Verbose custom load names (`9mm Luger — 135 gr — Flat Nose — Complete Synthetic Jacket (Federal Syntech)`) can overflow or collide with the top-right scale check box on narrower sheets (Letter/A4).
- **Decision**: Store a compact descriptor (e.g., `FN CSJ`, auto-derived from structured profile/jacket selections) and print it inline in the single-line header subtitle (`9mm Luger 135gr FN CSJ | 1075 fps | HOB 0.95" | 1 MOA / click`).
- **Consequences**: Preserves fixed header height and generous target grid space across Letter, A4, and `11×17"` paper without wrapping or collisions.

## ADR-010: Browser Persistence, URL Sharing, and Single-File JSON Backup/Restore
- **Status**: Accepted
- **Context**: With no backend server, users still need to save multiple pistol setups, share target configs via link, and move their custom loads + profiles between browsers or computers.
- **Decision**: Persist profiles, custom loads, and last-used config in `localStorage`; encode active target state (including custom `ld` descriptor) in URL query params; and provide a versioned (`schemaVersion: 1`) single-file JSON backup containing both `customLoads` and `profiles`, with **Merge (skip duplicates)** and **Replace** import modes.
- **Consequences**: Complete data portability and shareability while preserving zero-backend simplicity and privacy.

## ADR-011: Native HTML Platform Primitives for Modals, Disclosures, and Responsive Tables
- **Status**: Accepted
- **Context**: Custom React modal overlays and JS accordions often break focus management, Escape handling, or scroll containment.
- **Decision**: Follow **Modern Web Guidance**: use native `<dialog>` with `showModal()` and `closedby="any"` (+ Safari pointer-bounds fallback) for `CustomLoadDialog` and `BackupDialog`, native `<details>`/`<summary>` for optional fine-tuning, and CSS `@container` queries + sticky headers for `HoldoverTable`.
- **Consequences**: Built-in accessibility, top-layer rendering, automatic focus return on close, and zero third-party modal/accordion dependencies.

## ADR-012: One-Drawing Architecture — Shared Draw-Op Stream with Two Interpreters
- **Status**: Accepted
- **Context**: ADR-005's parity invariant was enforced only by review and the manual visual PDF ritual. Verified live, both renderers duplicated the same drawing constants (e.g., the 0.38·s POA diamond), and the pre-refactor code carried dozens of silent preview/PDF divergences (sizes, insets, dash patterns, emission order, even float-arithmetic grouping) that nobody could enumerate without reading both files line by line.
- **Decision**: `computeTargetLayout()` plus `src/lib/drawOps.ts` emit one ordered typed draw-op stream (lines, rects, circles, paths, text, badges) in physical inches; `TargetPreview.tsx` and `pdfGenerator.ts` are thin interpreters that own no drawing values. Every legitimate per-surface divergence lives in `src/lib/divergenceRegistry.ts` as a labeled `preview`/`pdf` pair (the sole per-surface decision point); geometry both surfaces share appears once. Both renderers migrated section-by-section (header/notes → cells → footer → banner) with golden tests written **before** the first migration capturing the pre-refactor PDF content-stream structure and serialized preview markup for a 16-fixture matrix, compared under sanctioned tolerance rules (4-ULP for coordinates, exact for colors/dashes/text). Sections whose emission order differed adopt the PDF's grouped order with a sanctioned re-record. Values the pre-refactor PDF computed in absolute point space (footer row stack, banner text inset) travel on ops via `pdf*Pt` escape hatches rather than being re-derived inch-first, which drifts past the tolerance.
- **Consequences**: Parity is mechanically checked, not asserted: any unintended output change fails a golden test. New roadmap templates are one emit module against the same stream and both interpreters. Divergences are now a documented, auditable backlog (registry) instead of folklore — fixing them is a separate, deliberate product step per KD2. The cost: the golden matrix must stay honest (PDF references are never re-recorded after capture) and the manual §5.2 visual ritual stays until the deferred CI fidelity harness replaces it.

## ADR-013: Automated CI Print-Fidelity Harness (Pinned ARM64 Container + Raster Reftests + Browser Smoke)
- **Status**: Accepted
- **Context**: ADR-012 proved structural parity between `drawOps.ts` and the pre-refactor renderers, but structural PDF stream snapshots cannot verify rendered typography, clipping, or browser export behavior, leaving `AGENTS.md` §5.2 reliant on manual scratch-PDF inspection. Additionally, `pdfGenerator.ts` uses non-embedded PDF `StandardFonts`, which rasterize differently across macOS vs Linux and across `x86_64` vs `arm64` floating-point paths.
- **Decision**: Run CI on GitHub Actions `ubuntu-24.04-arm` and pin a single `linux/arm64` container (`Dockerfile.fidelity` based on `mcr.microsoft.com/playwright` digest + `poppler-utils` + `fonts-urw-base35` + `fontconfig`) used identically on Apple Silicon and in CI. Rasterize all 16 `GOLDEN_FIXTURES` PDFs at 150 DPI (`pdftoppm -png -r 150`, verifying strictly 1 emitted page) and compare with `pixelmatch` (`threshold: 0, includeAA: true`) against visually signed-off baselines in `fidelity/baselines/`. Keep all harness code isolated under `fidelity/` outside `src/` (preserving `tsconfig.json` `"types": []` and `lazyBoundary.test.ts`), separate baseline generation into an update-only CLI (`npm run fidelity:update`, never reusing `UPDATE_GOLDENS=1` and never comparing against what it wrote), emit composite diff PNGs plus a combined `summary.png` on failure, and pair the raster suite with headless Chromium functional smoke (`fidelity/browserSmoke.spec.ts`) verifying live preview reactivity and lazy `pdf-lib` PDF downloads.
- **Consequences**: Manual PDF eyeballing in `AGENTS.md` §5.2 is retired in favor of mechanical pixel verification and visual diff review on every push and PR. Existing frozen structural `.pdf.txt` references stay untouched by `fidelity:update` (amending the structural golden policy remains a future step when intentional visual divergence fixes land; initial baseline signoff also noted tight column text spacing in the 10-column `09-direct-wide-holdovers` footer table as a follow-up visual fix).

## ADR-014: Curated Target Template Registry & Click-Calibrated Grid
- **Status**: Accepted
- **Context**: Pistol shooters zeroing optics at 7–50+ yards frequently want grid squares calibrated directly to their optic click value (`1 MOA`, `0.5 MOA`, `0.25 MOA`, `0.1 MRAD`) at the active shooting distance so they can count squares and dial without mental conversion, while shooters on iron sights or classic drills still expect the `1.00"` / `25 mm` reference grid. Adding ad-hoc grid overrides or scattered conditional flags across UI, layout, and interpreters would fragment validation and risk regressions in pre-existing outputs.
- **Decision**: Introduce `src/lib/targetTemplates.ts` as a curated Target Template Registry shipping **Classic Diamond Grid** (`'classic-diamond'`, default) and **Click-Calibrated Grid** (`'click-calibrated'`). Each registered template declares user-facing metadata and optic-click requirements; `TargetPreview.tsx` and `pdfGenerator.ts` remain completely template-agnostic interpreters of the shared draw-op stream (`drawOps.ts`), and all 16 frozen Classic Diamond `.pdf.txt` structural references, existing `01`–`16` raster baselines, and existing `divergenceRegistry.ts` entries remain untouched. Click-Calibrated Grid computes exact physical square spacing from active shooting distance using the same `Math.tan` angular math as `ballistics.ts`, picks the smallest multiple in `[1, 2, 5, 10, 20, 25, 50]` clicks/square at or above `0.25"` (allowing `1` click/square to scale naturally at long ranges), anchors Offset Zero's `0c` horizontal axis and vertical click labels to `cell.poiY` with white label masks, surfaces a synced top-level Optic Click Value control when active, enforces a bidirectional Iron Sights guard in the UI, falls back deterministically to `'classic-diamond'` in `sanitizeConfig()` for missing/unknown templates or uncalibrated click settings, and verifies five deterministic fixtures (`TEMPLATE_RASTER_FIXTURES`) via pinned `linux/arm64` Poppler/`pixelmatch` baselines.
- **Consequences**: Adding future curated templates (such as Precision Box & Corner or an NRA B-8 Repair Center once circular clipping is added) plugs into `targetTemplates.ts`, layout/draw emission, and `TEMPLATE_RASTER_FIXTURES` without adding template branching to the SVG or PDF interpreters.

## ADR-015: Unified Pistol Display-Unit Scale Contract
- **Status**: Accepted
- **Context**: Metric pistol shooters previously experienced silent truncation on inputs whose displayed maximum exceeded canonical yard clamps (`150 m` vs `150 yd` / `137.16 m`), lost user-added holdover distances whenever toggling units, and saw yard-derived fractional meter ticks (`4.6m`, `9.1m`, `13.7m`) and `50.3m` bounds on the trajectory chart. Additionally, muzzle velocity, sight-height, and G1 BC limits varied across `TargetForm`, `CustomLoadDialog`, `ammoEstimator.ts`, and `storage.ts`, while HTML `step` attributes could reject carried-over cross-unit values or valid non-step-aligned edits.
- **Decision**: Centralize pistol display-unit rules in `src/lib/displayScale.ts` while keeping `TargetConfig` canonical storage in Imperial units (`yd`, `in`, `fps`, `gr`) and leaving all PDF/preview goldens (`src/lib/goldens/`, `fidelity/baselines/`) untouched:
  - Enforce display-unit ceilings (`1..150 yd` Imperial / `1..135 m` Metric for zero & target distance; `1..200 yd` / `1..180 m` for holdover entry) alongside shared canonical clamps (`300..3500 fps`, `0.2..3.5 in`, `0.03..1.5` G1 BC, `15..500 gr` grains-only) and `noValidate` range validation in `CustomLoadDialog`.
  - Provide `getEffectiveInputBounds()` with aligned fallback steps (`[bound.step, 1, 0.1, 0.01, 0.001]`) so carried-over cross-unit values above `135 m` (`137.2 m` from `150 yd`) or fine-step decimals (`0.151` G1 BC, `0.98 in` sight height, `351 m/s`) stay HTML-valid for display until edited.
  - Use `resolveUnitSwitchPatch()` so toggling units preserves exact physical zero/target distances and optic click presets, swaps unmodified default holdovers cleanly (`3, 5, 7, 10, 15, 25, 50` in the active unit), and keeps customized holdover ladders intact.
  - Drive `TrajectoryChart.tsx` and `ballistics.ts` curve sampling from `computeChartDistanceAxis()`, enforcing a `50`-unit minimum span rounded up to active `10`- or `20`-unit display ticks without affecting ballistic holdovers or PDF output.
- **Consequences**: All UI controls, URL/storage sanitizers, and chart axes share a single pistol-only source of truth with zero changes to persisted v1 schemas or printed targets.

## ADR-016: Ephemeral Pre-Print Optical & Ballistic Fit-Check Workbench
- **Status**: Accepted
- **Context**: Pistol red dots larger than `1 MOA` begin exceeding the `1-up` POA diamond's `0.23"` inscribed hollow center by `25 yd` (and `3.25–6 MOA` dots completely obscure its `0.54"` inscribed outer width), while shooters also lacked a way to evaluate dead-hold MPBR reach across candidate zeros before printing. Meanwhile, printed aiming-mark sizing changes belong after Draw-Op v2 Convergence cleans up `drawOps.ts` and `divergenceRegistry.ts`.
- **Decision**: Add two independent, off-by-default, web-UI-only pre-print tools (`src/lib/reticleFitCheck.ts` + `ReticleFitCheckBar.tsx` on `TargetPreview.tsx`, and `src/lib/mpbr.ts` on `TrajectoryChart.tsx`) while keeping `TargetConfig`, `localStorage`, URL query links, `BackupPayload` v1, all `16` golden fixture pairs, and all `21` PDF raster baselines untouched:
  - Compare red-dot subtensions against the 45-degree POA diamond's inscribed flat-to-flat widths (`tipWidth / √2`) on the primary target cell only (clipped to cell bounds), render the approximate `0.125"` (`26"` eye distance) iron front blade as an opaque rising front post for informational scale reference only, gate `>= 5 yd / 5 m` Offset Zero shortcuts to full occlusion (with a combined `1-up + Offset Zero` fallback on multi-cell deadlocks), and keep `1-up` upgrades available for partial and full occlusion.
  - Solve MPBR optimal bore elevation directly against `+tolerance` (`±0.75" / ±1.0" / ±1.5"` Imperial; `±20 / ±25 / ±40 mm` Metric, middle default), recommend the practical rising near zero (avoiding whole-unit far-crossing discretization bias), compute first-exit `[near .. far]` spans (with `+tolerance` overshoot flagging), transiently expand chart X/Y bounds and quick stats while active, and switch Offset Zero to Direct Zero whenever the recommended zero is at or closer than the active target distance.
- **Consequences**: Shooters can catch dot occlusion and pick practical MPBR near zeros before printing with zero PDF raster drift or persistence schema churn.

## ADR-017: Draw-Op v2 Convergence & Raster-First Verification Gate (Supersedes ADR-012 Temporary Scaffold)
- **Status**: Accepted
- **Context**: `ADR-012` migrated `TargetPreview.tsx` and `pdfGenerator.ts` onto a shared draw-op stream while pinning pre-refactor outputs via `src/lib/divergenceRegistry.ts` (`70` preview-vs-PDF overrides plus `BADGE_WIDTH_COEFFICIENTS`), point-space `pdf*Pt` escape hatches, `explicitWeight`, reversed vertical strokes, dual `BadgeOp` width measurement, and `16` permanently frozen `.pdf.txt` / `.preview.txt` stream references. Once `ADR-013` and `ADR-014` established `21` deterministic `linux/arm64` 150 DPI rendered PNG baselines (`fidelity/baselines/`), that temporary compatibility bridge and frozen stream snapshots added friction to every drawing change and duplicated POA diamond geometry between `drawOps.ts` and `reticleFitCheck.ts`.
- **Decision**: Converge the shared drawing pipeline onto printed PDF values in physical inches while keeping all `21` printed raster PNG baselines pixel-identical:
  - Retire `src/lib/divergenceRegistry.ts`, `PerSurface`/`Sided`/`pickSided`, `BadgeOp`, `pdf*Pt` escape hatches, reversed vertical strokes, and `explicitWeight`, collapsing the stream to 5 pure physical-inch primitives (`LineOp`, `RectOp`, `CircleOp`, `PathOp`, `TextOp`) with inch-space `dash` arrays and WinAnsi sanitization applied at emission via `src/lib/winAnsi.ts`.
  - Add pure-TS Standard-14 Helvetica-Bold WinAnsi advance widths and AFM kerning pairs in `src/lib/winAnsi.ts` (`measureHelveticaBoldWidthIn()`) so mode badges match `pdf-lib`'s `widthOfTextAtSize()` identically on both preview and PDF while keeping `pdf-lib` strictly lazy-loaded.
  - Collect sheet-band and cell ops into explicit painter Z-pass buckets (`LayeredOpCollector` / `CellOpLayers`) flattened deterministically back-to-front so grid lines cannot overwrite white text masks or labels, and extract one shared POA diamond geometry module (`src/lib/poaGeometry.ts`) consumed by both `drawOps.ts` and `reticleFitCheck.ts`.
  - Retire `src/lib/goldens/references/` (`16` `.pdf.txt` + `16` `.preview.txt`), `pdfGolden.test.ts`, and `previewGolden.test.ts` (superseding ADR-012's frozen-`.pdf.txt` rule), replacing stream diffs with fast local Vitest invariants (`src/lib/goldens/sheetInvariants.test.ts`) across all `21` fixtures alongside the `21` `linux/arm64` raster baselines in `fidelity/baselines/`.
- **Consequences**: Live browser preview and printed PDF now share identical geometry, badge sizing, typography sizes, and WinAnsi-safe punctuation with zero legacy divergence debt; `0`-pixel raster comparison in `fidelity/pdfRaster.test.ts` + `npm run fidelity:update` serves as the sole visual golden gate, unblocking future printed features such as opt-in larger 25 yd+ aiming marks.
