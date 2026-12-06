---
title: Display-Unit Scale Contract - Plan
type: fix
date: 2026-12-05
topic: display-unit-scale-contract
artifact_contract: ce-unified-plan/v1
product_contract_source: ce-brainstorm
execution: code
---

# Display-Unit Scale Contract - Plan

## Goal Capsule

- **Objective:** Metric and Imperial pistol shooters can enter distances, inspect trajectory charts, and switch display units without silent input truncation, fractional yard-derived meter ticks, or lost custom holdover distances.
- **Means:** Consolidate pistol display-unit bounds, default holdover ladders, unit-switching behavior, and trajectory-chart axis scaling into `src/lib/displayScale.ts` (KTD1) while keeping canonical Imperial internal storage and existing PDF outputs unchanged.
- **Product authority:** This Product Contract governs pistol-only display-unit behavior; Rifle/PCC support and surrounding workbench or draw-op initiatives are not active scope here.
- **Execution profile:** `code` (single PR)
- **Who finishes and ships:** `ce-work` -> `ce-simplify-code` -> `ce-code-review` -> `ce-commit-push-pr` -> `ce-babysit-pr`
- **Open blockers:** None.

---

## Product Contract

### Summary

ZeroSheet adopts a single pistol-only display-unit scale contract that governs numeric input ceilings, canonical clamps, default holdover ladders, non-destructive unit switching, and trajectory-chart axis scaling across Imperial and Metric modes. Metric zero and target inputs cap cleanly at `135 m` inside the existing `150 yd` physical ceiling, toggling units preserves physical distances and user-customized holdover lists, and the trajectory chart renders metric X-axis ticks and chart bounds on round meter intervals.

### Problem Frame

Metric pistol shooters currently hit three silent defects across the UI. Zero and target inputs display a maximum of `150` in metric mode while the change handler and storage sanitizer silently clamp values above `137.16 m` (`150 yd`). The trajectory chart computes X-axis ticks in canonical yards (`5/10/20 yd`) and formats them as meters, producing fractional labels (`4.6m`, `9.1m`, `13.7m`) and yard-rounded right-hand bounds (`50.3 m` for a `50 m` holdover ladder). Toggling between Imperial and Metric unconditionally overwrites the holdover distance list, discarding any custom rows the shooter added, while velocity and sight-height input ceilings drift slightly between the sidebar form, the custom-load dialog, and storage clamping. Leaving these conversions scattered across components also forces upcoming chart and holdover-table features to build on inconsistent axis and bound math.

### Key Decisions

- **Pistol-only scope for this contract.** (session-settled: user-directed — chosen over a declarative multi-platform envelope and over shipping opt-in Rifle/PCC mode now: keeps the contract lean and preserves the v1 pistol-only boundary.) Governs R1, R2, R4.
- **Cap metric zero and target inputs at 135 m inside the existing 150 yd ceiling.** (session-settled: user-approved — chosen over widening the canonical limit to 165 yd / 150 m and over using 137 m: mirrors the existing 200 yd / 180 m holdover pattern without widening canonical storage ceilings.) Governs R1, R2.
- **Preserve physical distances and customized holdovers when toggling units.** (session-settled: user-approved — chosen over unconditionally resetting holdovers and over snapping zero, target, or optic clicks to new-unit values: prevents silent loss of custom rows or unintended sight changes mid-session.) Governs R6, R7.
- **Ship standalone ahead of the Fit-Check Workbench and Draw-Op v2 Convergence.** (session-settled: user-directed — chosen over bundling with the Fit-Check Workbench or Draw-Op v2: fixes metric chart and ladder defects cleanly before new overlays land and keeps PDF baselines untouched.) Governs R9, R10.
- **Keep bullet weight in grains for both unit systems.** Pistol ammunition is labeled in grains internationally; avoids low-value gram conversion churn. Governs R4.
- **Align metric velocity and sight-height ceilings across all entry surfaces.** Prevents silent truncation where a form's displayed maximum exceeds the canonical storage clamp. Governs R3.

<!-- ce-section: work-relationships -->
### How This Work Fits Together

This plan covers only the pistol display-unit scale contract; the surrounding work below reflects current prioritization from `docs/ideation/2026-12-05-open-ideation.html` and is not committed scope here.

- **Pre-Print Optical & Ballistic Fit-Check Workbench** — `Depends on` clean display-unit chart axis scaling and shared holdover-ladder logic from this plan before adding MPBR corridors and profile comparison overlays.
- **Draw-Op v2 Convergence** — `Can proceed independently of` this plan; targets PDF and preview rendering parity and raster baselines, which this plan does not modify.
- **Multi-Page Range-Day Packets & Dry-Fire Bore-Laser Targets** — `Still to decide` after the work above; `Can proceed independently of` this plan.

### Requirements

**Distance and numeric bounds**

- R1. Zero and target distance inputs enforce display-unit-aware ceilings of `1..150 yd` in Imperial mode and `1..135 m` on Metric user edits, keeping canonical storage clamping at `1..150 yd`.
- R2. Holdover distance entry enforces `1..200 yd` in Imperial mode and `1..180 m` on Metric user edits, keeping canonical storage filtering at `1..200 yd`.
- R3. Muzzle velocity (`300..3500 fps`), sight height (`0.2..3.5 in`), and G1 BC (`0.03..1.5`) inputs across the sidebar form and custom-load dialog share storage's canonical envelope, keeping metric UI ceilings rounded inside those limits.
- R4. Bullet weight remains in grains (`15..500 gr`) across both unit systems, and all bounds stay scoped to pistol zeroing with no Rifle/PCC UI or multi-platform abstraction.

**Default holdover ladders and unit switching**

- R5. One canonical helper defines the default holdover ladder (`3, 5, 7, 10, 15, 25, 50` in the active display unit) for both unit switching and the holdover table's Reset Defaults action.
- R6. Toggling between Imperial and Metric preserves the exact physical zero distance, target distance, and optic click value without rounding or changing click presets, keeping carried-over Imperial values above `135 m` or `180 m` valid for display until edited.
- R7. Toggling between Imperial and Metric swaps the holdover list to the new unit's default ladder only when the current list matches the previous unit's unmodified defaults; any customized holdover list stays intact in place.

**Trajectory chart display-unit scaling**

- R8. In Metric mode, the trajectory chart enforces a `50 m` minimum span rounded up to the active `5m`, `10m`, or `20m` tick step covering the furthest active distance (zero, target, or holdover), extending curve sampling to that metric extent without altering PDF outputs.

**Compatibility and non-regression**

- R9. Canonical internal state (`TargetConfig` in yards, inches, fps, and grains), `localStorage` keys, URL query parameters, and `BackupPayload` schema v1 remain backward-compatible.
- R10. All existing PDF and preview golden outputs (`src/lib/goldens/` and `fidelity/baselines/`) remain byte-identical and pixel-identical.

```mermaid
flowchart TB
  Contract[Display-Unit Scale Contract]
  Contract --> Form[Sidebar Form Inputs & Unit Toggle]
  Contract --> Dialog[Custom Load Dialog Bounds]
  Contract --> Table[Holdover Table Cap & Reset Defaults]
  Contract --> Storage[Storage Sanitizer Clamps]
  Contract --> Chart[Trajectory Chart Axis Ticks & Extent]
```

### Acceptance Examples

- AE1. Metric zero-distance ceiling without silent truncation
  - **Covers R1.**
  - **Given:** ZeroSheet is in Metric mode.
  - **When:** A shooter edits the zero-distance or target-distance input.
  - **Then:** The input ceiling is `135 m`, values from `1..135 m` persist accurately without silent clamping, and values above `135 m` clamp cleanly to `135 m` (`147.64 yd`, inside the `150 yd` canonical cap).
- AE2. Unit toggle on unmodified default holdovers
  - **Covers R5, R6, R7.**
  - **Given:** ZeroSheet is in Imperial mode with a `15 yd` zero, `1 MOA` clicks, and the unmodified default holdover list `[3, 5, 7, 10, 15, 25, 50] yd`.
  - **When:** The shooter switches units to Metric.
  - **Then:** Zero distance remains `15 yd` (`13.7 m` displayed), optic click value remains `1 MOA`, and the holdover list switches to the clean Metric defaults `[3, 5, 7, 10, 15, 25, 50] m`.
- AE3. Unit toggle with customized holdovers
  - **Covers R6, R7.**
  - **Given:** ZeroSheet is in Imperial mode with a custom holdover distance (`35 yd`) added to the table.
  - **When:** The shooter switches units to Metric.
  - **Then:** The `35 yd` entry (`32 m` displayed) and all other rows remain intact rather than resetting; clicking Reset Defaults afterwards restores `[3, 5, 7, 10, 15, 25, 50] m`.
- AE4. Metric trajectory chart ticks and right-hand bound
  - **Covers R8, R10.**
  - **Given:** ZeroSheet is in Metric mode with default Metric holdovers (`3..50 m`).
  - **When:** The trajectory chart renders.
  - **Then:** X-axis ticks display clean meter values (`0m, 10m, 20m, 30m, 40m, 50m`) with the right edge aligned to `50 m` rather than `50.3 m` or fractional yard-derived labels, and exported PDFs pass all existing golden and raster checks unchanged.

### Scope Boundaries

- Opt-in Rifle/PCC mode (`25–300 yd`, `1.5–2.9"` HOB) and speculative multi-platform abstractions are excluded.
- Metric bullet-weight entry in grams is excluded.
- Pre-Print Optical & Ballistic Fit-Check Workbench features (reticle overlay, MPBR corridor advisor, profile dirty-tracking and comparison) and Draw-Op v2 Convergence (`divergenceRegistry.ts`, `drawOps.ts`, `pdfGenerator.ts`) are excluded.
- Changes to printed PDF layout, structural golden references, or raster baselines are excluded.

### Sources / Research

- `docs/ideation/2026-12-05-open-ideation.html` — Option 4 seed and sequencing decision ahead of Options 1 and 2.
- `src/components/TargetForm.tsx` (`:86-98, :138-148, :240-242, :282-284, :674-682, :723-731`) — Hardcoded `max={150}`, `150 yd` clamp, unconditional holdover reset, and MV/HOB bounds.
- `src/components/HoldoverTable.tsx` (`:29-37, :54-61`) — Existing `200 yd / 180 m` cap and duplicated metric default holdover ladder.
- `src/components/TrajectoryChart.tsx` (`:26, :62-66, :245`) — Yard-stepped X-axis ticks formatted as meters.
- `src/lib/ballistics.ts` (`:245-275, :336-344, :399`) — Solver clamps and `maxDistYds` 5-yard rounding (`solution.curve` consumed only by `TrajectoryChart`).
- `src/lib/storage.ts` (`:55-66, :156-173`) — Canonical `sanitizeConfig` clamps and custom-load validation.
- `src/components/CustomLoadDialog.tsx` (`:147, :206-218, :444-464`) — Metric MV/BC validation bounds and grains-only bullet weight.
- `src/data/presets.ts` (`:273-274`) — Unused `DEFAULT_HOLDOVER_DISTANCES_M` alongside `DEFAULT_HOLDOVER_DISTANCES_YDS`.
- `docs/requirements.md` (`:18, :43, :54, :71-76`) and `docs/architecture.md` (`:27-35`) — Pistol-only v1 scope and canonical Imperial state invariants.

---

## Planning Contract

### Key Technical Decisions

- KTD1. Single pure-TS display-unit contract module (`src/lib/displayScale.ts`). Governs R1, R2, R3, R4, R5, R9. Exports `PISTOL_CANONICAL_BOUNDS` (`zeroDistanceYds: 1..150`, `targetDistanceYds: 1..150`, `holdoverDistanceYds: 1..200`, `muzzleVelocityFps: 300..3500`, `sightHeightIn: 0.2..3.5`, `bcG1: 0.03..1.5`, `bulletWeightGr: 15..500`), `getDisplayBounds(units)` (Metric limits: `1..135 m` zero/target, `1..180 m` holdover, `95..1065 m/s` MV, `5.5..88.5 mm` HOB, `0.03..1.5` BC, `15..500 gr` grain — all rounding strictly inside canonical Imperial limits), and pure helpers with zero React or `pdf-lib` imports.
- KTD2. Carried-over value HTML bound relaxation with edit-time display clamping. Governs R1, R2, R3, R6. `getEffectiveInputBounds(bound, displayValue)` sets `<input>` `min`/`max` to include preserved values (`Math.min(bound.min, displayValue)` / `Math.max(bound.max, displayValue)`) and fractional distance step (`0.1` when `displayValue` is non-integer, `1` when integer) so preserved `135.1..137.2 m` / `180.1..182.9 m` Imperial values remain valid for display until edited, while Metric edits clamp to `bound.min..bound.max` before converting to canonical units.
- KTD3. Tolerance-matched default holdover ladder transition. Governs R5, R6, R7. `getDefaultHoldoverDistancesYds(units)` derives Metric defaults from `DEFAULT_HOLDOVER_DISTANCES_M` in `src/data/presets.ts`; `isDefaultHoldoverLadder(distancesYds, units)` compares length and element-wise delta (`<= 0.02 yd`, surviving URL `round2` round-trips without misclassifying user edits); `resolveUnitSwitchPatch(config, nextUnits)` replaces `holdoverDistancesYds` only when unmodified and preserves `zeroDistanceYds`, `targetDistanceYds`, and `clickValueId`.
- KTD4. Display-unit chart axis and curve sampling inside `solveBallistics`. Governs R8, R10. `computeChartDistanceAxis(furthestActiveYds, units)` normalizes `furthestActiveDisplay` via `formatDistanceValue(furthestActiveYds, units)` (avoiding `60.0029 m` float overshoot to `70 m`), enforces a `50`-unit floor, selects `stepDisplay` (`20` if `> 80`, `10` if `> 40`, else `5`), computes `maxDistDisplay = Math.ceil(rawSpan / stepDisplay) * stepDisplay`, and returns `maxDistYds` plus labeled ticks; `solveBallistics()` samples `solution.curve` in `1`-unit (`<= 100`) or `2`-unit (`> 100`) display increments up to `axis.maxDistYds` while leaving `holdovers`, `targetOffsetIn`, `clicksPerGridSquare`, and all PDF/preview outputs untouched.

### High-Level Technical Design

```mermaid
flowchart TB
  Scale["src/lib/displayScale.ts"]
  Scale --> Storage["storage.ts & ammoEstimator.ts (canonical clamps)"]
  Scale --> Ballistics["ballistics.ts (display-unit curve sampling)"]
  Scale --> Chart["TrajectoryChart.tsx (clean m/yd X ticks)"]
  Scale --> Forms["TargetForm.tsx, CustomLoadDialog.tsx, HoldoverTable.tsx"]
```

### System-Wide Impact & Risks

- `pdf-lib` lazy boundary (`src/lib/goldens/lazyBoundary.test.ts`) stays intact because `src/lib/displayScale.ts` imports only `src/types/target`, `src/data/presets`, and `src/lib/units`.
- `drawOps.ts`, `targetLayout.ts`, `pdfGenerator.ts`, `TargetPreview.tsx`, `src/lib/goldens/`, and `fidelity/baselines/` are untouched, eliminating PDF raster regression risk.

---

## Implementation Units

### U1. Create `src/lib/displayScale.ts` and unit test suite

- **Goal:** Establish the single pure-TS pistol display-unit contract (`PISTOL_CANONICAL_BOUNDS`, `getDisplayBounds`, `getEffectiveInputBounds`, `getDefaultHoldoverDistancesYds`, `isDefaultHoldoverLadder`, `resolveUnitSwitchPatch`, `computeChartDistanceAxis`).
- **Requirements:** R1, R2, R3, R4, R5, R6, R7, R8, R9.
- **Files:** Create `src/lib/displayScale.ts`, `src/lib/displayScale.test.ts`.
- **Approach:** Implement KTD1–KTD4 cleanly using `src/lib/units.ts` and `src/data/presets.ts`. Ensure every Metric display bound converts strictly inside `PISTOL_CANONICAL_BOUNDS`, test `computeChartDistanceAxis` across `25 m`, `50 m`, `60 m` (float boundary), `85 m`, `135 m`, `180 m`, and Imperial spans, and test `resolveUnitSwitchPatch` with unmodified and custom holdovers plus URL-rounded (`round2`) Metric defaults.
- **Test Scenarios:** Metric bounds stay inside canonical bounds; carried-over `137.2 m` relaxes effective input `max`; unit toggle swaps unmodified ladders and preserves custom rows; chart axis aligns `50 m` floor and `5/10/20` steps without float overshoot.
- **Verification:** `npm test -- src/lib/displayScale.test.ts` passes.

### U2. Wire canonical bounds and display-unit curve sampling into core libs

- **Goal:** Eliminate duplicate clamp constants in `storage.ts` / `ammoEstimator.ts` and align `ballistics.ts` `solution.curve` sampling with `computeChartDistanceAxis`.
- **Requirements:** R1, R2, R3, R4, R8, R9, R10.
- **Files:** Modify `src/lib/storage.ts`, `src/lib/ammoEstimator.ts`, `src/lib/ballistics.ts`, `src/lib/storage.test.ts`, `src/lib/ballistics.test.ts`.
- **Approach:** Replace inline clamp literals in `sanitizeCustomLoad` and `sanitizeConfig` (`storage.ts`) and `estimatePistolBallistics` / `buildCustomAmmoPreset` (`ammoEstimator.ts`, aligning BC max `1.0 -> 1.5`) with `PISTOL_CANONICAL_BOUNDS`. Update `solveBallistics()` (`ballistics.ts`) to compute `axis = computeChartDistanceAxis(...)`, integrate to at least `Math.max(axis.maxDistYds, maxHoldover, zeroYds, targetYds)`, and build `curve` along the display-unit step grid up to `axis.maxDistYds` without changing `holdovers`, `targetOffsetIn`, or `clicksPerGridSquare`.
- **Test Scenarios:** Storage clamping for out-of-range zero/target/holdover/MV/HOB/BC/grain; Metric `solveBallistics` curve extends to `50 m` when holdovers end at `25 m` and ends at `60 m` when holdovers include `60 m` without changing holdover values.
- **Verification:** `npm test` passes (all 13 Vitest suites green; frozen `.pdf.txt` and `.preview.txt` goldens unchanged).

### U3. Wire display-unit contract into UI components

- **Goal:** Fix Metric input truncation, carried-over HTML validity, unit-toggle preservation, duplicated holdover ladders, and Metric chart ticks across all React components.
- **Requirements:** R1, R2, R3, R4, R5, R6, R7, R8.
- **Files:** Modify `src/components/TargetForm.tsx`, `src/components/CustomLoadDialog.tsx`, `src/components/HoldoverTable.tsx`, `src/components/TrajectoryChart.tsx`.
- **Approach:** Wire `getDisplayBounds` + `getEffectiveInputBounds` into `TargetForm.tsx` (clamping Metric edits to display bounds before converting to canonical units; dynamic `0.1`/`1` distance step) and `CustomLoadDialog.tsx`; replace `TargetForm.tsx`'s `handleUnitsChange` with `resolveUnitSwitchPatch`; wire `holdoverDistance` max and `getDefaultHoldoverDistancesYds` into `HoldoverTable.tsx`; update `TrajectoryChart.tsx` to render `computeChartDistanceAxis` ticks (`tick.label` at `xOf(tick.distanceYds)`) and domain `axis.maxDistYds`.
- **Test Scenarios:** Type-check + build clean; unit toggle preserves custom holdovers; carried-over `150 yd` -> Metric input stays valid (`137.2 m`); Metric chart shows `0m, 10m, 20m, 30m, 40m, 50m`.
- **Verification:** `npm run build` passes with zero TypeScript errors.

### U4. Update architecture/agent docs and add browser smoke coverage

- **Goal:** Document `src/lib/displayScale.ts` in repo docs and verify end-to-end Metric bounds, unit toggling, and chart ticks in Chromium inside the fidelity container.
- **Requirements:** R1, R6, R7, R8, R10.
- **Files:** Modify `AGENTS.md`, `docs/architecture.md`, `fidelity/browserSmoke.spec.ts`.
- **Approach:** Add `src/lib/displayScale.ts` and `src/lib/displayScale.test.ts` to the repo map in `AGENTS.md` and note `displayScale.ts` beside `units.ts` in `docs/architecture.md`. Add a Playwright smoke test in `fidelity/browserSmoke.spec.ts` verifying Metric `135 m` cap, `150 yd -> Metric` non-clamping validity, custom holdover preservation on unit toggle, and `0m..50m` chart ticks.
- **Test Scenarios:** Full Playwright smoke + 21 PDF raster baselines pass at 0 pixel diff.
- **Verification:** `npm run fidelity:typecheck` and `npm run fidelity:all` pass cleanly.

---

## Verification Contract

- `npm test` — all unit, structural golden, and lazy-boundary tests pass.
- `npm run build` — `tsc -b` and `vite build` pass with zero errors.
- `npm run fidelity:typecheck` — Playwright & fidelity TypeScript check passes.
- `npm run fidelity:all` — all 21 raster PDF baselines match at `0` pixel diff and all Playwright browser smoke tests pass inside the `linux/arm64` container.
- `docker compose up -d --build`, `docker ps --filter name=zerosheet`, and `curl -sI http://localhost:8080/` — container `healthy`, HTTP `200 OK`.

---

## Definition of Done

- All Implementation Units (`U1`–`U4`) complete and all Verification Contract commands pass after the final edit.
- Zero mutations to `src/lib/goldens/references/*.pdf.txt`, `src/lib/goldens/references/*.preview.txt`, or `fidelity/baselines/*.png`.
- No dead-end or unused helper code left in the diff; `docs/ideation/2026-12-05-open-ideation.html` remains untracked outside this PR.
