---
title: Target Template Registry - Plan
type: feat
date: 2026-12-04
topic: target-template-registry
artifact_contract: ce-unified-plan/v1
product_contract_source: ce-brainstorm
execution: code
---

# Target Template Registry - Plan

## Goal Capsule

- **Objective:** Give accuracy-focused pistol shooters exact 1:1 printable zeroing targets tailored to their optic's click adjustments at any pistol shooting distance, without mental MOA/MRAD conversion at the bench.
- **Means:** Introduce a curated Target Template Registry on top of ZeroSheet's shared drawing stream, keeping Classic Diamond Grid as the untouched default and shipping Click-Calibrated Grid as the first new template (`KTD1`, `KTD4`).
- **Product authority:** Product Contract unchanged (`ce-brainstorm` requirements `R1`–`R13`, `F1`–`F3`, `AE1`–`AE6` govern what gets built; scoped follow-up candidates Precision Box & Corner and NRA B-8 Repair Center remain deferred).
- **Execution profile:** Single pull request on branch `feat/target-template-registry`; autonomous implementation, simplification, code review, `linux/arm64` raster fidelity baseline capture, and browser smoke verification before PR open and CI watch.
- **Stop conditions:** Any pixel diff or structural drift on the 16 frozen Classic Diamond references, or any invalidated session-settled constraint.
- **Open blockers:** None (`Resolve Before Planning` is empty).

---

## Product Contract

### Summary

ZeroSheet will introduce a curated Target Template Registry that keeps the existing Classic Diamond Grid untouched as the default and adds **Click-Calibrated Grid** as the first selectable zeroing template. Click-Calibrated Grid sizes its grid squares directly from the shooter's active shooting distance and optic click value using clean printable multiples (1, 2, 5, 10, 20, 25, or 50 clicks per square) and labels axes in clicks so shooters count squares and dial without mental conversion. Each registered template declares its own geometry and valid configuration constraints against ZeroSheet's shared drawing stream, establishing the foundation for future zeroing templates.

### Problem Frame

Pistol shooters zeroing optics at 7 to 50 yards have strong, practical preferences around grid spacing and aiming references because 1 MOA equals roughly 0.10" at 10 yards and 0.25" at 25 yards. Today, ZeroSheet prints only a fixed 1.00" (or 25 mm) hollow-diamond grid, which forces shooters who want click-direct dialing to divide measured offsets in their heads or download static third-party PDFs (such as OEM or instructor click grids). Those static PDFs are locked to one distance and one click value, lack custom height-over-bore offset zeroing and load-specific holdover tables, and risk silent printer-scaling errors across Letter and A4 paper.

### Key Decisions

- **Curated zeroing-only scope for v1** (session-settled: user-directed — chosen over bundling non-zeroing drills like Dot Torture or reference cards like Pocket DOPE Card: exact zeroing accuracy is a primary goal of ZeroSheet). Governs R1, R2.
- **Curated named templates with template-aware constraints** (session-settled: user-approved — chosen over a hybrid grid-override control or a full mix-and-match reticle/grid/layout builder: each template enforces its own true-scale geometry and prevents invalid combinations). Governs R1, R3, R4.
- **Click-Calibrated Grid first on the new registry** (session-settled: user-approved — chosen over shipping all three new templates or a Click-Calibrated + B-8 pair in v1: delivers the highest-leverage accuracy template immediately without blocking on circular clipping primitives needed for NRA B-8 on Letter/A4). Governs R2, R5, R6, R7.
- **Bidirectional Iron Sights guard on Click-Calibrated Grid** (session-settled: user-approved — chosen over disabling the template behind collapsed Fine-Tuning or falling back to an uncalibrated grid: keeps Click-Calibrated Grid usable in one click while preventing an undefined uncalibrated state if the shooter switches back to Iron Sights). Governs R8, R9.
- **Sequence after shared drawing pipeline and CI raster harness** (session-settled: user-directed — chosen over building templates before the one-drawing refactor and raster CI harness: every new template inherits automatic preview/PDF parity and zero-pixel-diff raster regression coverage). Governs R12, R13.
- **Zero mutation of existing frozen PDF references and divergence registry entries** (session-settled: user-approved — chosen over revising pre-refactor divergences in this release: guarantees existing Classic Diamond output remains byte-identical). Governs R2, R12.
- **Click-Calibrated Grid reuses ZeroSheet's hollow-center aiming marks and red-dot-safe palettes** — keeps visual continuity with Classic Diamond in both Direct and Offset modes while changing grid spacing, major click lines, and click-count axis labels (with Offset mode anchoring the `0c` horizontal axis and vertical click labels to the target POI center). Governs R6, R7.

<!-- ce-section: work-relationships -->
### How This Work Fits Together

This plan covers **Curated Target Template Registry + Click-Calibrated Grid**. The broader template breakdown below reflects current understanding from scoping and research, not a committed roadmap; future plans may revise, split, merge, or discard any candidate area.

- **Curated Target Template Registry + Click-Calibrated Grid (this plan)**
  - Depends on the landed one-drawing architecture (`docs/plans/2026-12-03-2102-refactor-one-drawing-architecture-plan.md`, commit `1279e75`) and CI print-fidelity harness (`docs/plans/2026-12-04-0850-feat-ci-print-fidelity-harness-plan.md`, PR #1 / `fbac10a`).
  - Enables all subsequent curated templates by establishing the template registry contract, template selector UI, config/URL/backup persistence, and new-template raster baseline onboarding.
- **Precision Box & Corner zeroing template (scoped follow-up candidate)**
  - Depends on this plan's Target Template Registry.
  - Current scoped shape: fine 0.25" (5 mm metric) grid with a 1.00" bold open square frame, 0.50" hollow white interior, and four inward N/S/E/W axis pointer triangles supporting Single, 2-Up, and 4-Up layouts.
- **NRA B-8 Repair Center zeroing template (scoped follow-up candidate)**
  - Depends on this plan's Target Template Registry and adds circular clipping or arc-segment support across preview and PDF.
  - Current scoped shape: exact true-scale official rings (X 1.695", 10 3.36", 9 5.54", 8 8.00"), light-gray 9-ring fill, Single-only layout constraint, full 8-ring on 11×17", and honest clipped 8-ring on Letter/A4 while keeping the header and holdover table.
- **Non-zeroing range drills and reference cards (deferred future candidates — Dot Torture, Pocket DOPE Card)**
  - Can proceed independently of zeroing-only templates once a non-zeroing sheet mode is designed.
  - Still to decide whether non-zeroing drills share the same template selector or sit under a separate sheet-purpose mode so pistol zeroing stays uncluttered.

### Requirements

**Template Registry & Selection**

- R1. ZeroSheet provides a curated Target Template Registry where each registered template defines its user-facing metadata, exact physical layout rules, drawing emission through the shared draw-op stream, and supported configuration constraints.
- R2. The registry ships with two active templates — **Classic Diamond Grid** (the default) and **Click-Calibrated Grid** — with Classic Diamond Grid producing byte-identical preview and PDF output to pre-registry behavior.
- R3. The main sidebar exposes a clear Target Template selector at the top-level progressive-disclosure surface without hiding it inside collapsed Fine-Tuning; whenever Click-Calibrated Grid is active, the top-level sidebar also surfaces the synced Optic Click Value selector directly beneath it while keeping Optic Click Value tucked inside collapsed Fine-Tuning for Classic Diamond Grid.
- R4. Each template declares its optic requirements so ZeroSheet enforces valid combinations consistently in both the UI and static config/layout computation (falling back deterministically to Classic Diamond Grid when an unsupported click state is supplied outside interactive selection).

**Click-Calibrated Grid Geometry & Behavior**

- R5. Click-Calibrated Grid computes exact physical grid-square size from the shooter's active shooting distance (target distance in Offset Zero mode, zero distance in Direct Zero mode) and active optic click value using the exact same angular MOA/MRAD conversion as the ballistic solver.
- R6. Click-Calibrated Grid automatically chooses the smallest clean click multiple from `{1, 2, 5, 10, 20, 25, 50}` clicks per square that reaches at least `0.25"` per square (or `1` click per square when a single click already exceeds `0.65"` at long pistol distances), drawing bold major lines at `5`- or `10`-click intervals (or every square when `>= 10` clicks/square) and labeling axes directly in click counts (such as `-10c`, `-5c`, `+5c`, `+10c`) anchored to POI (`0c` on POI in Offset mode and cell center in Direct mode).
- R7. Click-Calibrated Grid preserves ZeroSheet's hollow-center diamond POA mark, double-ring Offset POI mark, B&W and Cyan/Amber High-Vis color modes, Single / 2-Up / 4-Up layouts across US Letter / A4 / 11×17" paper, optional holdover footer, exact `1.00"` (Imperial) or `25 mm` (Metric) top-right scale verification box, and an explicit banner key stating the exact clicks and physical size per square at the active shooting distance (with Offset mode anchoring the click grid origin to POI so vertical click readings match dialing to POI).
- R8. When a shooter selects Click-Calibrated Grid while Optic Click Value is set to `"Iron sights / hide clicks"`, ZeroSheet automatically switches Optic Click Value to `1 MOA` (Imperial) or `0.1 MRAD` (Metric), updates Sight Type from `'iron-sights'` to `'custom'` while preserving the active height-over-bore, and displays a brief inline notice explaining the switch.
- R9. When a shooter is on Click-Calibrated Grid and triggers any Fine-Tuning change that sets Optic Click Value to `"Iron sights / hide clicks"` (including choosing the Sight Type `"Iron Sights"` preset), ZeroSheet switches the active template back to Classic Diamond Grid and displays a brief inline notice explaining the switch.

**Persistence, Portability & Fidelity**

- R10. Selected template identity persists in browser `localStorage` (last config and saved pistol profiles), shareable URL query parameters, and portable JSON backup/restore without breaking existing storage keys, URL parameters, or `BackupPayload` `schemaVersion: 1`.
- R11. Missing, legacy, or unrecognized template identifiers—and any loaded profile, shared URL, or imported backup pairing Click-Calibrated Grid with `"Iron sights / hide clicks"` (or an unrecognized click value)—safely default the active template to Classic Diamond Grid without mutating the optic click setting or throwing an error.
- R12. All 16 existing frozen structural `.pdf.txt` references, all 16 existing raster baselines, and all existing `divergenceRegistry.ts` entries remain untouched and pass at zero pixel diff.
- R13. Click-Calibrated Grid ships with deterministic fixtures covering key pistol distances, units, and modes (Imperial/Metric, Direct/Offset, MOA/MRAD) verified by automated exact-scale geometry tests and zero-pixel-diff `linux/arm64` PDF raster baselines.

### Key Flows

```mermaid
flowchart TB
  S["Shooter picks Click-Calibrated Grid"] --> C{"Click value = Iron Sights?"}
  C -->|Yes| A["Auto-switch click value to 1 MOA or 0.1 MRAD + show inline notice"]
  C -->|No| K["Keep active optic click value"]
  A --> G["Compute angular click size at shooting distance and pick 1 / 2 / 5 / 10 / 20 / 25 / 50 clicks per square"]
  K --> G
  G --> E["Emit template via shared draw-op stream to Preview SVG and 72 pt/in PDF"]
  E --> I{"Shooter later sets Iron Sights or Sight Type Iron Sights?"}
  I -->|Yes| B["Switch template back to Classic Diamond Grid + show inline notice"]
  I -->|No| D["Stay on Click-Calibrated Grid"]
```

- F1. Selecting Click-Calibrated Grid from a red-dot setup
  - **Trigger:** Shooter has a pistol optic configured (e.g., 1 MOA at 15 yd) and selects **Click-Calibrated Grid** from the sidebar.
  - **Steps:** ZeroSheet computes exact physical click size at the active shooting distance, picks the clean printable click multiple (`1`, `2`, `5`, `10`, `20`, `25`, or `50` clicks per square), surfaces the synced Optic Click Value selector beneath the template selector, and updates the banner calibration text, click-labeled axes, live 1:1 SVG preview, and PDF export stream identically.
  - **Outcome:** Shooter prints at 100% scale, confirms the top-right `1.00"` / `25 mm` box with a ruler, fires a group, counts squares directly in clicks, and dials without manual math.
  - **Covered by:** R1, R3, R5, R6, R7.
- F2. Selecting Click-Calibrated Grid while on Iron Sights (and switching back)
  - **Trigger:** Shooter has Optic Click Value set to `"Iron sights / hide clicks"` and picks **Click-Calibrated Grid**, or later triggers `"Iron sights / hide clicks"` (via Optic Click Value or the `"Iron Sights"` Sight Type preset) while Click-Calibrated Grid is active.
  - **Steps:** On entering Click-Calibrated Grid from Iron Sights, ZeroSheet switches click value to `1 MOA` (Imperial) or `0.1 MRAD` (Metric), updates Sight Type from `'iron-sights'` to `'custom'` preserving HOB, and announces the change inline; if the shooter later explicitly selects Iron Sights or `"Iron sights / hide clicks"` in Fine-Tuning, ZeroSheet switches the template back to **Classic Diamond Grid** and announces the change inline.
  - **Outcome:** No dead-end disabled control inside collapsed Fine-Tuning and no uncalibrated click sheet can ever be printed.
  - **Covered by:** R4, R8, R9.
- F3. Opening a legacy profile, shared URL, or v1 JSON backup
  - **Trigger:** User loads an existing saved profile, opens a pre-registry share link, or imports a `schemaVersion: 1` JSON backup with no template field, an unrecognized template ID, or Click-Calibrated Grid paired with `"Iron sights / hide clicks"`.
  - **Steps:** Config sanitization defaults the active template to **Classic Diamond Grid** while preserving all other fields (including any saved optic click choice) intact.
  - **Outcome:** Existing workflows and saved setups continue working identically with zero migration prompts.
  - **Covered by:** R2, R10, R11.

### Acceptance Examples

- AE1. **Covers R5, R6, R7.**
  - **Given** Direct Zero at `25 yd` with `1 MOA` clicks in Imperial units and **Click-Calibrated Grid** selected.
  - **When** the sheet layout and PDF are generated at `72 pt/in`.
  - **Then** 1 click equals `25 * 36 * tan(1 / 60 deg) ≈ 0.2618"`, the template chooses `1 click/square` (`0.2618"` squares, bold lines every `5` clicks), axis labels read in clicks (`-10c`, `-5c`, `+5c`, `+10c`), the banner states `1 sq = 1 click (0.26") @ 25 yd`, and the top-right scale check box remains exact `1.00"`.
- AE2. **Covers R5, R6.**
  - **Given** Direct Zero at `10 yd` with `1 MOA` clicks in Imperial units and **Click-Calibrated Grid** selected.
  - **When** the sheet layout and PDF are generated.
  - **Then** 1 click equals `~0.1047"`, so the template selects `5 clicks/square` (`~0.5236"` squares) rather than unreadable `0.10"` mesh lines, with axis labels marking multiples of `5c`.
- AE3. **Covers R5, R7.**
  - **Given** Offset Zero (`25 yd` zero shot at `10 yd` target) with `1 MOA` clicks and **Click-Calibrated Grid** selected.
  - **When** the sheet layout and PDF are generated.
  - **Then** grid squares are calibrated to the `10 yd` physical shooting distance (`5 clicks/square ≈ 0.5236"`), POA and POI separate by the exact ballistic offset `y(10 yd)`, the `0c` horizontal axis and vertical click labels anchor to POI (so vertical click counts measure offset directly from POI), and the top-right scale check box remains exact `1.00"`.
- AE4. **Covers R5, R6, R7.**
  - **Given** Direct Zero at `25 m` with `0.1 MRAD` clicks in Metric units and **Click-Calibrated Grid** selected.
  - **When** the sheet layout and PDF are generated.
  - **Then** 1 click equals `2.5 mm` (`~0.0984"`), the template selects `5 clicks/square` (`12.5 mm ≈ 0.4921"` squares), and the top-right scale check box remains exact `25 mm`.
- AE5. **Covers R8, R9.**
  - **Given** Optic Click Value is `"Iron sights / hide clicks"` (with Sight Type `'iron-sights'`) in Imperial units.
  - **When** the shooter selects **Click-Calibrated Grid**, and then later opens Fine-Tuning and selects either `"Iron sights / hide clicks"` or the `"Iron Sights"` Sight Type preset.
  - **Then** selecting Click-Calibrated Grid switches click value to `1 MOA` and Sight Type to `'custom'` (preserving HOB) with an inline notice, and selecting either Iron Sights option switches the template back to **Classic Diamond Grid** with an inline notice.
- AE6. **Covers R2, R4, R10, R11, R12.**
  - **Given** a pre-registry saved profile, share URL without a template parameter, `schemaVersion: 1` JSON backup, or an imported/URL config pairing Click-Calibrated Grid with `"Iron sights / hide clicks"`.
  - **When** loaded into ZeroSheet and exported to PDF.
  - **Then** it resolves to **Classic Diamond Grid** without mutating the click setting and all 16 frozen `.pdf.txt` references and raster baselines pass with `0` differing pixels.

### Success Criteria

- Every printed Click-Calibrated Grid square in PDF vector coordinates (`72 pt/in`) matches exact angular click math within floating-point precision (`< 0.001"` error against `shootingDist * tan(clickAngle) * clicksPerSquare`).
- `npm test`, `npm run build`, `npm run fidelity:typecheck`, and `npm run fidelity:all` (inside the pinned `linux/arm64` container) pass with `0` differing pixels across all 16 existing baselines plus all newly committed Click-Calibrated Grid baselines.
- Adding the next curated template (such as Precision Box & Corner) requires registering a new template module and its fixtures without branching on template IDs inside `TargetPreview.tsx` or `pdfGenerator.ts`.

### Scope Boundaries

**Deferred for later**
- **Precision Box & Corner** template (0.25" / 5 mm fine grid, 1.00" open square with 0.50" hollow white center and four axis pointer triangles) — scoped during this brainstorm; queued for the next PR on the registry.
- **NRA B-8 Repair Center** template (true-scale X 1.695" / 10 3.36" / 9 5.54" / 8 8.00", light-gray 9-ring, single-only, clipped 8-ring on Letter/A4) and **per-template layout-mode restriction enforcement** (only needed once a layout-restricted template like B-8 ships) — scoped during this brainstorm; queued behind circular clipping/arc support across preview and PDF.
- **Minimalist 6-Up Multi-Group Dots** zeroing sheet.
- **Non-zeroing range drills and reference cards** (Dot Torture, diagnostic targets, Printable Pocket DOPE Card).
- **Additional reticle-color palettes** (such as green-dot-specific High-Vis variants; neutral B&W already serves red, green, and gold optics cleanly).
- **Deferred PR #1 P2 harness items** (`Dockerfile.fidelity` apt pins, `fidelity/rasterEngine.test.ts` mismatch-branch tests) and **09-direct-wide-holdovers.png** HOLD-row spacing adjustments.

**Outside this product's identity**
- User-authored custom template builders or arbitrary third-party template import/export.
- Non-pistol rifle/long-range zeroing systems (wind drift, G7 drag, atmospheric density altitude) inside this template release.

### Dependencies and Assumptions

- **Shared drawing vocabulary suffices for v1:** Click-Calibrated Grid uses only ZeroSheet's existing 6-op draw-op vocabulary (`LineOp`, `RectOp`, `CircleOp`, `PathOp`, `TextOp`, `BadgeOp`), requiring no new interpreter primitives.
- **Existing angular math authority:** Click-Calibrated Grid relies on the same exact angular MOA/MRAD math already implemented in `src/lib/ballistics.ts`, so grid clicks and holdover-table clicks never drift apart.
- **Extreme distance/click edge cases:** At very long pistol distances (e.g., `100 yd` with `1 MOA` clicks, where 1 click is `1.047"`), `1` click per square naturally scales above `0.65"` without physical inch clamping; at very short distances with fine clicks (e.g., `3–5 yd` with `0.25 MOA` or `0.1 MRAD`), the `{1, 2, 5, 10, 20, 25, 50}` ladder selects the smallest clean integer multiple `>= 0.25"` so every square always represents an exact integer click count.

### Outstanding Questions

**Resolve Before Planning**
- None.

**Deferred to Planning**
- All planning questions from brainstorm resolved in `Planning Contract` (`KTD2`, `KTD5`, `KTD7`).

### Sources and Research

- **Verified codebase anchors:**
  - `src/types/target.ts:5,49-88` — Current `TargetLayoutMode` (`'single' | 'two-up' | 'four-up'`) and `TargetConfig` without a template selector field.
  - `src/lib/targetLayout.ts:100,108-109,114,168-176,208-209,293` — `marginIn = 0.4`, active `shootingDistYds`, `1.00"` / `25 mm` scale box width, and hardcoded layout branching.
  - `src/lib/drawOps.ts:229,352,480,527,943,992,1163-1170` — 6-op `DrawOp` union (no clip primitive) and 5 section emitters consumed by `src/lib/pdfGenerator.ts:61-71` and `src/components/TargetPreview.tsx:174-181`.
  - `src/lib/ballistics.ts:223-228,360-365,384-391` — Exact `Math.atan2` angular MOA/MRAD click calculations.
  - `src/data/presets.ts:238,290` — `'none'` Iron Sights option and `DEFAULT_CONFIG.clickValueId: '1-moa'`.
  - `src/lib/storage.ts:4-6,115-162,173-258,263-272` — `localStorage` keys, `sanitizeConfig`, URL codec, and `schemaVersion: 1` backup format.
  - `src/components/TargetForm.tsx:108-121,437-443,601-617` — `handleSightSelect`, Target Layout radio group, and `#click-value` select inside collapsed Fine-Tuning.
  - `src/components/TrajectoryChart.tsx:336-343` — Quick ballistic stats strip displaying `1 Grid Sq` click count.
  - `src/lib/goldens/matrix.ts:25-143`, `fidelity/pdfRaster.test.ts:30-77`, and `fidelity/guard.test.ts:70-95` — 16 frozen golden fixtures, raster baseline checks, and strict 16-file frozen `.pdf.txt` guard.
- **Authoritative project docs:** `AGENTS.md`, `docs/requirements.md`, `docs/decisions.md` (`ADR-010`–`ADR-013`), `CONCEPTS.md`, `docs/solutions/logic-errors/update-goldens-self-compare-vacuous-green.md`, `docs/solutions/logic-errors/playwright-lazy-chunk-body-and-response-teardown.md`.
- **Pistol zeroing ecosystem research (in-session Tavily synthesis):** Convergent standards across Rifle Configurator (10/15/25 yd click-calibrated grids at 5 clicks/sq), T.REX ARMS (0.25" pistol red-dot grid with boxes/triangles), Aimpoint & Trijicon/ARMA Dynamics (click-graduated OEM zero targets), Kinetic Consulting (graduated 10-to-25 yd offset target), and DrillLane / NRA B-8 repair center specifications (X 1.695", 10 3.36", 9 5.54", 8 8.00").

---

## Planning Contract

### Key Technical Decisions

- KTD1. **Dedicated `src/lib/targetTemplates.ts` registry module** (session-settled: user-approved — chosen over scattering template lists and optic guards across UI and layout files: keeps metadata, optic constraints, and grid geometry specs in one acyclic module while `TargetPreview.tsx` and `pdfGenerator.ts` stay completely template-agnostic). Governs `R1`, `R2`, `R4`.
  - Registry exports `TargetTemplateId` (`'classic-diamond' | 'click-calibrated'`), `DEFAULT_TEMPLATE_ID = 'classic-diamond'`, `TARGET_TEMPLATES`, `isTargetTemplateId()`, `getTargetTemplate()`, `computeClickGridSpec()`, and `resolveEffectiveTemplateId(config)` (returning `'classic-diamond'` when `click-calibrated` has `clickValueId === 'none'` or an unrecognized click option). `drawOps.ts` dispatches grid/label emission using the resolved layout/template spec without adding template logic to interpreters.
- KTD2. **Exact angular click-grid sizing and deterministic major/label stride cadence** (Governs `R5`, `R6`).
  - Compute `singleClickIn = shootingDistYds * 36 * Math.tan(clickAngleRad)` where `clickAngleRad` uses exact MOA (`valuePerClick * Math.PI / (180 * 60)`) or MRAD (`valuePerClick / 1000`), matching `src/lib/ballistics.ts` (`Math.atan2` inverse).
  - Select `clicksPerSquare` as the smallest value in `[1, 2, 5, 10, 20, 25, 50]` where `clicksPerSquare * singleClickIn >= 0.25`, falling back to `50` when even `50` is under `0.25"` (zero physical inch clamping; at long distances where `1` click > `0.65"`, `1` is selected naturally).
  - Preserve minor/major hierarchy and non-overlapping text across `1–150 yd` and `Single`/`2-Up`/`4-Up`: `majorStepSquares` is `5` for `1c/sq` and `2c/sq`, and `Math.max(2, Math.ceil(0.50 / gridStepIn))` snapped to `[2, 5, 10]` for `>= 5c/sq`; `labelStepSquares` selects the smallest multiple aligned with `majorStepSquares` (or divisor `1` on small `<= 4`-square cells when no `majorStepSquares` non-zero label fits inside cell bounds) whose consecutive spacing is `>= 0.48"`.
- KTD3. **POI-anchored Offset Zero gridlines, half-tick omission, and tag-collision clearance** (Governs `R6`, `R7`, `AE3`).
  - Keep cell outer boundaries and `poaY`/`poiY` symmetric around `gridCenterY` (`poiY - poaY = -effectiveOffset`), and allow `halfCols`/`halfRows` in `src/lib/targetLayout.ts` to snap in `0.5`-square steps down to `0.5` (`Math.max(0.5, ...)`) so large click squares on `4-Up` never exceed `availCellH`.
  - In Click-Calibrated Grid, radiate vertical lines from `cell.gridCenterX` and horizontal lines from `originY = layout.isOffsetZero ? cell.poiY : cell.gridCenterY`, computing exact integer bounds `[jMin..jMax]` strictly inside `[cell.y + 0.03, cell.y + cell.height - 0.03]` so no line overflows the cell box or hugs borders.
  - Omit half-grid ticks (`±0.5` square ticks) on Click-Calibrated Grid; suppress horizontal labels within `0.14"` of cell top or `0.16"` of cell bottom (and vertical labels within `0.22"` of left/right edges); in Offset mode, emit an explicit `0c` horizontal axis label at `poiY` and place a white background `RectOp` behind the `POI (...)` callout text so the `0c` axis line never strikes through it.
- KTD4. **Bit-identical Classic Diamond isolation and zero `divergenceRegistry.ts` churn** (session-settled: user-approved — chosen over unifying classic and new template emitters immediately: keeps all 16 frozen `.pdf.txt` references and `09-direct-wide-holdovers.png` untouched). Governs `R2`, `R12`.
  - When `resolveEffectiveTemplateId(config) === 'classic-diamond'`, `targetLayout.ts` and `drawOps.ts` execute the exact pre-registry arithmetic unchanged and `divergenceRegistry.ts` receives zero new entries. Click-Calibrated Grid emits shared inch-space numbers on `DrawOp` (identical across preview and PDF).
- KTD5. **Backward-compatible persistence, `tpl` URL key, and strict `sanitizeConfig()` validation** (Governs `R4`, `R10`, `R11`).
  - `TargetConfig.templateId` defaults to `'classic-diamond'`; `encodeConfigToQuery` emits `tpl=click-calibrated` only when non-default (omitted for `'classic-diamond'` so existing share URLs stay unchanged); `decodeConfigFromQuery` reads `tpl`.
  - `sanitizeConfig` resolves `merged.templateId = resolveEffectiveTemplateId(merged)` **before** resetting any unrecognized `clickValueId` to `DEFAULT_CONFIG.clickValueId`, ensuring missing/unknown `templateId` OR `click-calibrated` paired with `'none'` or an unrecognized click value deterministically falls back to `'classic-diamond'` without mutating valid `'none'`; `App.tsx` `handleLoadProfile` also passes `profile.config` through `sanitizeConfig`.
- KTD6. **Top-level template selector, synced click control, `TrajectoryChart` alignment, and bidirectional Iron Sights guard** (session-settled: user-approved — chosen over keeping click selection buried inside collapsed Fine-Tuning or disabling the template on Iron Sights). Governs `R3`, `R8`, `R9`.
  - `TargetForm.tsx` renders a top-level **Target Template** radio group (`Classic Diamond Grid`, `Click-Calibrated Grid`) in Section 2, renders a synced Optic Click Value `<select>` with distinct `id="template-click-value"` directly beneath it only while `click-calibrated` is active, and keeps `#click-value` inside Fine-Tuning synced.
  - Selecting `click-calibrated` when `clickValueId === 'none'` switches `clickValueId` to `'1-moa'` (Imperial) or `'0.1-mrad'` (Metric), switches `sightPresetId` from `'iron-sights'` to `'custom'` preserving `sightHeightIn`, and displays an inline notice beneath the template controls (plus `announce()`). Any Fine-Tuning or top-level change that sets `clickValueId` to `'none'` (including `handleSightSelect('iron-sights')`, while also aligning `handleSightSelect`'s optic restore default with `units === 'metric' ? '0.1-mrad' : '1-moa'`) switches `templateId` back to `'classic-diamond'` with an inline notice.
  - `TrajectoryChart.tsx` reads the active template's resolved grid calibration (`clicksPerSquare` and square size) for its `1 Grid Sq` stat so it never contradicts the Click-Calibrated sheet banner.
- KTD7. **Separate `TEMPLATE_RASTER_FIXTURES` for zero-pixel-diff raster baselines without touching `GOLDEN_FIXTURES`** (Governs `R12`, `R13`).
  - `src/lib/goldens/matrix.ts` preserves `GOLDEN_FIXTURES` at its exact 16 Classic Diamond fixtures (`fidelity/guard.test.ts` stays untouched at 16 `.pdf.txt` snapshots) and exports `TEMPLATE_RASTER_FIXTURES` (covering Click-Calibrated Direct 25 yd 1 MOA, Direct 10 yd 1 MOA, Offset 25@10 yd 1 MOA, Metric 25 m 0.1 MRAD, and Color 4-Up) plus `ALL_RASTER_FIXTURES = [...GOLDEN_FIXTURES, ...TEMPLATE_RASTER_FIXTURES]`. `fidelity/pdfRaster.test.ts` and `fidelity/update-baselines.ts` iterate `ALL_RASTER_FIXTURES`.

### High-Level Technical Design

```mermaid
flowchart TB
  Form["TargetForm (templateId + synced click guard)"] --> Config["TargetConfig (sanitized by storage.ts)"]
  Config --> Solver["ballistics.ts (physics + 1in ref)"]
  Config --> Reg["targetTemplates.ts (resolveEffectiveTemplateId + computeClickGridSpec)"]
  Solver --> Layout["targetLayout.ts (snapped cells, POI/POA, template banner key)"]
  Reg --> Layout
  Reg --> Chart["TrajectoryChart.tsx (1 Grid Sq readout)"]
  Layout --> Emit["drawOps.ts (dispatches grid/labels from layout spec; Classic untouched)"]
  Reg --> Emit
  Emit --> Preview["TargetPreview.tsx (SVG interpreter)"]
  Emit --> Pdf["pdfGenerator.ts (72 pt/in PDF interpreter)"]
```

---

## Implementation Units

### U1. Core types, Target Template Registry, and click-grid math
- **Goal:** Establish `TargetTemplateId`, `TargetConfig.templateId`, `TARGET_TEMPLATES`, `resolveEffectiveTemplateId`, and exact click-grid step/cadence calculation in one pure module.
- **Requirements:** `R1`, `R2`, `R4`, `R5`, `R6`, `KTD1`, `KTD2`.
- **Dependencies:** None.
- **Files:**
  - `src/types/target.ts` (modify — add `TargetTemplateId`, `ClickGridSpec`, and `templateId: TargetTemplateId` on `TargetConfig`)
  - `src/data/presets.ts` (modify — set `DEFAULT_CONFIG.templateId = 'classic-diamond'`)
  - `src/lib/targetTemplates.ts` (create — registry definitions, `computeClickGridSpec`, `resolveEffectiveTemplateId`, `getTemplateSwitchResolution` helper for UI guard)
  - `src/lib/targetTemplates.test.ts` (create — unit tests for registry contract, angular math, ladder step selection, major/label strides, and edge cases)
- **Approach:**
  1. Add `TargetTemplateId = 'classic-diamond' | 'click-calibrated'` to `src/types/target.ts` and `templateId` to `TargetConfig` + `DEFAULT_CONFIG`.
  2. Implement `src/lib/targetTemplates.ts` exporting `TARGET_TEMPLATES`, `isTargetTemplateId`, `getTargetTemplate`, `resolveEffectiveTemplateId`, and `computeClickGridSpec({ shootingDistYds, clickValueId, units })` using exact `Math.tan` angular click sizing and the `[1, 2, 5, 10, 20, 25, 50]` ladder plus `majorStepSquares` / `labelStepSquares`.
  3. Keep `src/lib/targetTemplates.ts` free of `pdf-lib` imports so `src/lib/goldens/lazyBoundary.test.ts` stays green.
- **Patterns to follow:** `PAPER_SIZES` / `findClickOption` in `src/data/presets.ts`; angular math in `src/lib/ballistics.ts`.
- **Test scenarios:**
  - Covers `AE1`: `25 yd` + `1 MOA` selects `1` click/sq (`~0.2618"`), `majorStepSquares = 5`.
  - Covers `AE2`: `10 yd` + `1 MOA` selects `5` clicks/sq (`~0.5236"`), `majorStepSquares = 2`.
  - Covers `AE4`: `25 m` (`27.340 yd`) + `0.1 MRAD` selects `5` clicks/sq (`12.5 mm ≈ 0.4921"`).
  - Edge cases: `5 yd` + `0.25 MOA` selects `20` clicks/sq (`>= 0.25"`, non-overlapping label stride); `1 yd` + `0.25 MOA` falls back cleanly to `50` clicks/sq without crashing; `100 yd` + `1 MOA` selects `1` click/sq (`~1.047"`), and `resolveEffectiveTemplateId` falls back to `'classic-diamond'` when paired with `'none'` or `'unknown'`.
- **Verification:** `npm test` runs `src/lib/targetTemplates.test.ts` cleanly with zero TypeScript errors.

### U2. Layout engine and draw-op emission for Click-Calibrated Grid
- **Goal:** Wire `targetLayout.ts` and `drawOps.ts` to the template registry while preserving Classic Diamond bit-identical and adding exact Click-Calibrated Grid geometry, POI-anchored Offset `0c` origin, and WinAnsi-safe banner copy.
- **Requirements:** `R1`, `R2`, `R5`, `R6`, `R7`, `R12`, `KTD2`, `KTD3`, `KTD4`.
- **Dependencies:** `U1`.
- **Files:**
  - `src/lib/targetLayout.ts` (modify — resolve effective template, compute template `gridStepIn` & banner calibration strings, allow `halfCols`/`halfRows` down to `0.5` for large click steps, pass template grid metadata cleanly on `TargetSheetLayout` / `TargetCell`)
  - `src/lib/drawOps.ts` (modify — branch in `emitCellOps` after header/label so `'classic-diamond'` executes the untouched classic code path and `'click-calibrated'` emits bounds-filtered gridlines anchored at `poiY` in Offset mode / `gridCenterY` in Direct mode, major-line emphasis, click-count axis labels with edge clearance, explicit `0c` Offset axis label, white `RectOp` mask behind `POI (...)`, and no half-grid ticks)
  - `src/lib/pdfGenerator.test.ts` (modify — add Click-Calibrated Grid PDF stream/coordinate accuracy tests `< 0.001"` and A4 WinAnsi banner width/safety assertions)
  - `src/lib/drawOps.conformance.test.ts` (modify — add conformance assertions verifying Click-Calibrated Grid emits valid ops identical to preview/PDF interpreters without mutating `DIVERGENCES`)
- **Approach:**
  1. In `computeTargetLayout`, keep Classic Diamond arithmetic untouched when `effectiveTemplateId === 'classic-diamond'`. For `'click-calibrated'`, set `gridStepIn = clickSpec.gridStepIn`, allow `Math.max(0.5, ...)` when computing `halfCols`/`halfRows` so huge click steps never overflow `availCellH`, and format `instructionBanner.secondaryText` within ~`115` WinAnsi-safe ASCII characters (e.g., `Click grid: 1 sq = 5 clicks (0.52") @ 10 yd  •  0c on POI  •  Hitting LOW? Dial UP  •  LEFT? Dial RIGHT` in Offset or `Click grid: 1 sq = 1 click (0.26") @ 25 yd  •  Bold every 5c  •  Hitting LOW? Dial UP` in Direct). Keep `scaleBoxWidthIn` locked at `1.00"` / `25 mm`.
  2. In `emitCellOps`, delegate Classic Diamond straight through the existing classic block (bit-identical) and render `'click-calibrated'` with shared inch-space op fields, `jMin..jMax` bounds filtering around `originY = layout.isOffsetZero ? cell.poiY : cell.gridCenterY`, bold `gridAxis` strokes on `0c` and `majorStepSquares` multiples, click labels (`+5c`, `-5c`, `0c` on Offset `poiY`), and a white `RectOp` mask behind `POI (...)` so `0c` never strikes through it.
- **Patterns to follow:** Shared inch-space op emission in `src/lib/drawOps.ts`; `sanitizePdfText` coverage in `src/lib/pdfGenerator.test.ts`.
- **Test scenarios:**
  - Covers `AE1`, `AE2`, `AE3`, `AE4`: verify exact PDF vector coordinates (`72 pt/in`) match `shootingDist * tan(clickAngle) * clicksPerSquare` within `0.001"`, Offset `25 yd @ 10 yd` anchors `0c` line and label at `cell.poiY`, and top-right scale verification box remains `72 pt` (`1.00"`) or `25 mm`.
  - Edge cases: `100 yd` `1 MOA` `4-Up` emits non-empty axis labels (`-1c`, `+1c`); `5 yd` `0.25 MOA` keeps label spacing `>= 0.48"`; all Click-Calibrated banner strings survive `sanitizePdfText` without stripping characters and fit inside A4 banner width; all 16 `GOLDEN_FIXTURES` pass `pdfGolden.test.ts` and `previewGolden.test.ts` untouched.
- **Verification:** `npm test` passes all existing golden tests (`pdfGolden`, `previewGolden`, `drawOps.conformance`, `lazyBoundary`) plus new Click-Calibrated geometry/conformance tests.

### U3. Storage, URL query codec, and JSON backup compatibility
- **Goal:** Persist `templateId` across `localStorage`, URL query sharing (`tpl`), and `schemaVersion: 1` JSON backups, and enforce safe static validation/fallback in `sanitizeConfig()`.
- **Requirements:** `R4`, `R10`, `R11`, `KTD5`.
- **Dependencies:** `U1`.
- **Files:**
  - `src/lib/storage.ts` (modify — validate `clickValueId` against `CLICK_VALUE_OPTIONS`, validate/sanitize `templateId` with `resolveEffectiveTemplateId`, emit `tpl=click-calibrated` only when non-default in `encodeConfigToQuery`, decode `tpl` in `decodeConfigFromQuery`)
  - `src/lib/storage.test.ts` (modify — add round-trip and fallback tests)
- **Approach:**
  1. In `sanitizeConfig`, resolve `merged.templateId = resolveEffectiveTemplateId(merged)` **first** (so missing, unrecognized, or `click-calibrated` paired with `'none'` or an unrecognized `clickValueId` falls back to `'classic-diamond'` without mutating valid `'none'`), and **then** reset any unrecognized `clickValueId` to `DEFAULT_CONFIG.clickValueId`.
  2. In `encodeConfigToQuery`, set `tpl` only when `config.templateId !== 'classic-diamond'`. In `decodeConfigFromQuery`, read `tpl` if present.
- **Patterns to follow:** Existing enum validation and compact URL parameter handling in `src/lib/storage.ts`.
- **Test scenarios:**
  - Covers `F3`, `AE6`: URL without `tpl`, legacy profile without `templateId`, and `schemaVersion: 1` backup with unknown `templateId` all resolve to `'classic-diamond'`.
  - Covers `R4`, `R11`: URL `?zd=15&tpl=click-calibrated&ck=none` and `?zd=15&tpl=click-calibrated&ck=bogus` resolve to `'classic-diamond'` while keeping `ck=none` intact (or resetting bogus `ck` to default) without errors.
  - Happy path: `Click-Calibrated Grid` round-trips cleanly through `encodeConfigToQuery` / `decodeConfigFromQuery` and `createBackupJson` / `parseBackupJson`.
- **Verification:** `npm test` passes `src/lib/storage.test.ts`.

### U4. Top-level template UI, synced click selector, bidirectional guard, and `TrajectoryChart` alignment
- **Goal:** Expose the Target Template selector and conditional synced Optic Click Value control at the top level of `TargetForm.tsx`, enforce the bidirectional Iron Sights guard cleanly with accessible inline notices, sanitize loaded profiles in `App.tsx`, and keep `TrajectoryChart.tsx` `1 Grid Sq` consistent.
- **Requirements:** `R3`, `R4`, `R8`, `R9`, `KTD6`.
- **Dependencies:** `U1`, `U2`, `U3`.
- **Files:**
  - `src/components/TargetForm.tsx` (modify — Target Template radio selector in Section 2, conditional synced `#template-click-value` `<select>` beneath it when `click-calibrated` is active, bidirectional Iron Sights transition handler + inline `role="status"` notice, unit-aware `handleSightSelect` default)
  - `src/App.tsx` (modify — pass `sanitizeConfig(profile.config)` in `handleLoadProfile`; clear stale template switch notice cleanly if profile/config resets)
  - `src/components/TrajectoryChart.tsx` (modify — compute displayed `1 Grid Sq` click count and size using active template grid spec when `click-calibrated` is active)
- **Approach:**
  1. Add a `<fieldset>` for `Target Template` in Section 2 of `TargetForm.tsx` right above Paper Size / Target Layout (using `TARGET_TEMPLATES`).
  2. When `config.templateId === 'click-calibrated'`, render the synced Optic Click Value `<select id="template-click-value">` directly beneath it (either omitting `'none'` from the promoted list or routing `'none'` through the same guard; keeping `'none'` inside Fine-Tuning `#click-value` ensures both selectors stay cleanly synced without duplicate IDs).
  3. On selecting `click-calibrated` while `clickValueId === 'none'`: auto-switch `clickValueId` to `config.units === 'metric' ? '0.1-mrad' : '1-moa'`, if `sightPresetId === 'iron-sights'` switch `sightPresetId` to `'custom'` preserving `sightHeightIn`, show an inline notice beneath the template controls, and call `onAnnounce` if needed (or `role="status"`).
  4. On any Fine-Tuning change setting `clickValueId === 'none'` (either `#click-value` or `handleSightSelect('iron-sights')`) while on `click-calibrated`: switch `templateId` to `'classic-diamond'` and show an inline notice explaining the switch. Also update `handleSightSelect` so switching away from `'iron-sights'` while `clickValueId === 'none'` defaults to `'0.1-mrad'` in metric mode.
  5. Update `TrajectoryChart.tsx`'s `1 Grid Sq` stat to reflect `computeClickGridSpec` when `config.templateId === 'click-calibrated'`.
- **Patterns to follow:** Radio `<fieldset>` controls, `<label htmlFor>`, and disclosure patterns in `src/components/TargetForm.tsx`; `AGENTS.md` invariant 7.
- **Test scenarios:**
  - Covers `AE5`: verified via automated component/unit tests or Playwright smoke + `build` typecheck confirming switching `Iron Sights` -> `Click-Calibrated Grid` updates `clickValueId` and `sightPresetId` preserving `sightHeightIn`, and switching back to `Iron Sights` reverts to `'classic-diamond'`.
  - Covers `TrajectoryChart`: `10 yd` `1 MOA` Click-Calibrated Grid displays `5 clicks` (`0.52"`) rather than Classic Diamond's `9.5 clicks`.
- **Verification:** `npm run build` succeeds with zero TypeScript errors; `npm test` passes.

### U5. Click-Calibrated Grid raster fixtures, container baselines, and Playwright smoke
- **Goal:** Add deterministic Click-Calibrated Grid raster fixtures, generate pinned `linux/arm64` PNG baselines, visually inspect them, and verify browser UI switching + lazy PDF chunking.
- **Requirements:** `R12`, `R13`, `KTD7`.
- **Dependencies:** `U2`, `U4`.
- **Files:**
  - `src/lib/goldens/matrix.ts` (modify — export `TEMPLATE_RASTER_FIXTURES` and `ALL_RASTER_FIXTURES` while keeping `GOLDEN_FIXTURES` untouched at 16)
  - `fidelity/pdfRaster.test.ts` (modify — iterate `ALL_RASTER_FIXTURES`)
  - `fidelity/update-baselines.ts` (modify — iterate `ALL_RASTER_FIXTURES`)
  - `fidelity/baselines/17-click-direct-25yd-1moa.png` (create via `npm run fidelity:update`)
  - `fidelity/baselines/18-click-direct-10yd-1moa.png` (create via `npm run fidelity:update`)
  - `fidelity/baselines/19-click-offset-25at10-1moa.png` (create via `npm run fidelity:update`)
  - `fidelity/baselines/20-click-metric-25m-01mrad.png` (create via `npm run fidelity:update`)
  - `fidelity/baselines/21-click-color-four-up.png` (create via `npm run fidelity:update`)
  - `fidelity/browserSmoke.spec.ts` (modify — add smoke assertions selecting `Click-Calibrated Grid`, verifying live SVG click-label updates + Iron Sights guard + exact `72 pt/in` PDF download)
- **Execution note:** After generating PNG baselines with `npm run fidelity:update`, inspect every new PNG visually and confirm `git status` shows zero diffs on existing `01`–`16` PNGs and zero diffs on `src/lib/goldens/references/*.pdf.txt`, then run `npm run fidelity:all` separately to prove `0` pixel diff.
- **Test scenarios:**
  - Covers `AE1` (`17-click-direct-25yd-1moa`), `AE2` (`18-click-direct-10yd-1moa`), `AE3` (`19-click-offset-25at10-1moa`), `AE4` (`20-click-metric-25m-01mrad`), and `R7` 4-Up color (`21-click-color-four-up`) at `0` differing pixels inside pinned `linux/arm64`.
  - Covers `R3`, `R8`, `R9`, `NFR-2`: Playwright smoke switches to `Click-Calibrated Grid`, verifies `pdf-lib` remains out of initial chunk, verifies live SVG updates, and confirms valid Letter PDF export.
- **Verification:** `npm run fidelity:typecheck` passes with 0 errors; `npm run fidelity:all` passes all raster tests (16 existing + 5 new at `0` diff pixels) and Playwright smoke tests; `fidelity/guard.test.ts` passes (`16` frozen `.pdf.txt`).

### U6. Documentation updates
- **Goal:** Record the Target Template Registry architecture, schema fields, and `ADR-014` in the project documentation.
- **Requirements:** `R1`, `R10`.
- **Dependencies:** `U5`.
- **Files:**
  - `docs/decisions.md` (modify — append `ADR-014: Curated Target Template Registry & Click-Calibrated Grid`)
  - `docs/architecture.md` (modify — document `src/lib/targetTemplates.ts`, `TargetConfig.templateId`, `tpl` URL param, and POI-anchored Offset click grid geometry)
  - `docs/requirements.md` (modify — update `FR-10`/`FR-11`/`FR-17` or add `FR-19` reflecting shipped Click-Calibrated Grid and move it out of unscheduled future enhancements while keeping Precision Box & NRA B-8 noted as future templates)
- **Test expectation:** none -- documentation-only updates verified by clean Markdown structure and `npm run build` / `npm test` remaining green.
- **Verification:** Updated docs match implemented symbols, query keys, and constraints verbatim.

---

## Verification Contract

| Check | Command | Applicability | Pass Condition |
|---|---|---|---|
| Unit & Golden Suite | `npm test` | All units (`U1`–`U6`) | All Vitest specs pass (`pdfGolden`, `previewGolden`, `lazyBoundary`, `targetTemplates`, `pdfGenerator`, `drawOps.conformance`, `storage`, `ballistics`, `ammoEstimator`) |
| Type-check & Production Build | `npm run build` | `U1`–`U4`, `U6` | `tsc -b` + `vite build` exit 0; `pdf-lib` stays in lazy chunk |
| Fidelity Harness Type-check | `npm run fidelity:typecheck` | `U5` | 0 TypeScript errors in `fidelity/` |
| Pinned `linux/arm64` Raster & Smoke | `npm run fidelity:all` | `U5` | 21/21 raster tests pass at `0` differing pixels (`0` orphans); all Playwright smoke tests pass; `guard.test.ts` passes (`16` frozen `.pdf.txt`) |
| Docker Production Container | `docker compose up -d --build` | Final app check | `docker ps --filter name=zerosheet` shows `healthy`; `curl -sI http://localhost:8080/` returns `HTTP/1.1 200 OK` |

---

## Definition of Done

- All implementation units `U1`–`U6` are complete, reviewed, and committed on `feat/target-template-registry` with zero abandoned experimental code or uncommitted working-tree edits.
- All 16 frozen `.pdf.txt` structural references, all 16 existing raster baselines, and all existing `src/lib/divergenceRegistry.ts` entries remain untouched (`git diff` empty on those files).
- Every newly generated Click-Calibrated Grid baseline PNG in `fidelity/baselines/` has been visually inspected and verified at `0` pixel diff via `npm run fidelity:all` inside the pinned `linux/arm64` container.
- Local Docker container rebuilt cleanly and serving `HTTP/1.1 200 OK` (`healthy`), PR opened against `main`, and CI checks decided green.
