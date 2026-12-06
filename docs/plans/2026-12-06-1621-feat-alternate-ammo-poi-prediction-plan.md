---
title: Alternate Ammo POI Prediction - Plan
type: feat
date: 2026-12-06
topic: alternate-ammo-poi-prediction
artifact_contract: ce-unified-plan/v1
product_contract_source: ce-brainstorm
execution: code
---

# Alternate Ammo POI Prediction - Plan

## Goal Capsule

- **Objective:** Enable pistol shooters with a zeroed firearm to predict where an alternate ammo load will impact across distances, read exact holds and temporary optic clicks without disturbing their primary zero, and print a 1:1 confirmation target sheet.
- **Means:** Dedicated `Alt Ammo` zeroing mode across `TargetConfig`, decoupled G1/measured-shift solver, isolated 2D layout and `Draw-op stream` emitters, and additive `linux/arm64` raster baselines (KTD1–KTD8).
- **Product authority:** This plan owns **Alternate Ammo POI Prediction** (`Alt Ammo` zeroing mode, two-tier G1 + optional measured-shift modeling, dual-load workbench, 1:1 confirmation target, frangible preset support, and profile/URL persistence). Adjacent deferred capabilities such as camera shot-group analysis and multi-page packets are outside active scope.
- **Execution profile:** Single pull request (`feat/alternate-ammo-poi-prediction`) carrying all seven units (`U1`–`U7`), local unit/build checks, pinned `linux/arm64` PDF raster and Playwright smoke suites, Docker container health verification, code review, and PR creation.
- **Stop conditions:** Stop if any existing `25` committed `linux/arm64` raster baselines differ by `>= 1` pixel, if `pdf-lib` leaks into the initial JS chunk, or if a `session-settled:` decision proves infeasible.
- **Open blockers:** None.

---

## Product Contract

### Summary

Add a dedicated **Alt Ammo** zeroing mode alongside Direct Zero and Offset Zero that holds a pistol's bore angle fixed from a zeroed load and zero distance, then predicts where a chosen alternate load impacts at any shooting distance. By default it calculates pure G1 external ballistics with an explicit barrel-time caveat, and when the user enters a one-time measured elevation and windage shift at a test distance, it projects true holds, temporary dial clicks, return-to-zero clicks, and a clean single-pair 1:1 confirmation target across all distances.

### Problem Frame

Pistol shooters who keep an optic or iron sights zeroed for one regular load—such as `9mm 135gr CSJ` at `25 yd`—frequently have to run a different load for specific events, such as `100gr` frangible ammunition at an indoor steel match shot at shorter distances. Today the only reliable workaround is re-zeroing the pistol on the alternate load before the match and re-zeroing back to the primary load afterward, costing range time, ammunition, and confidence in a proven zero. On days without time for a double re-zero, ZeroSheet offers no way to inspect expected impacts, read temporary click adjustments, or print a verification target for a second load against a fixed zero.

Pure external ballistics also poses a practical trap for handguns: between `135gr` and `100gr` `9mm` at `10–25 yd`, gravity and drag differences alone are tiny (`~0.04"–0.23"`), whereas real pistol recoil impulse and barrel exit time often shift lighter, faster bullets noticeably lower—and sometimes left or right. A useful solution must stay honest when running pure G1 math without range data and turn a single one-time live-fire measurement into reusable match-day data across all distances.

### Key Decisions

- **Dedicated third zeroing mode (`Alt Ammo`) with workbench and printed confirmation target** (session-settled: user-directed — chosen over on-screen workbench only, footer-only, dual-load overlay on one sheet, and overlay with print-target switch: keeps Direct Zero and Offset Zero uncluttered and keeps every printed sheet to a clean single POA and ALT POI pair). Governs R1, R2, R7, R8, R9, R10.
- **Two-tier shift model (Pure G1 default + optional measured shift)** (session-settled: user-directed — chosen over pure-G1-only and measured-shift-only: delivers immediate theoretical flight predictions with a barrel-time caveat when no range data exists, while incorporating real pistol recoil-impulse divergence once measured). Governs R4, R5, R6.
- **Two-axis measured shift entry (elevation + windage at a test distance)** (session-settled: user-directed — chosen over elevation-only and optic-click entry: captures real horizontal recoil-torque shift on paper and drives both 2D target placement and windage dial clicks). Governs R5, R6, R8, R9, R11.
- **Constant angular muzzle-axis divergence projection:** Models the gap between a measured live-fire impact and the pure G1 prediction at the test distance as a constant angular elevation and windage shift at the muzzle combined with G1 gravity and drag at all other distances. Governs R6.
- **Out-of-the-box frangible ammo support:** Adds a built-in `9mm Luger` `100 gr` frangible preset and a frangible custom-load option so indoor steel match setups work without manual velocity or BC lookup. Governs R3.
- **Full profile, URL, and backward-compatible backup persistence:** Persists the alternate-load pairing, shooting distance, and optional measured shift in saved profiles, last-active config, shareable URLs, and `schemaVersion: 1` backups so one-time measurements survive across match days. Governs R13.
- **Consistent printed-sheet guards and workbench boundaries:** Holds aiming-mark sizing at `Standard` while `Alt Ammo` mode is active, applies 2D cell overflow clamping and warnings, hides the MPBR Zero Advisor in `Alt Ammo` mode, and keeps Reticle Fit-Check fixes within `Alt Ammo`. Governs R7, R10, R11, R14.

<!-- ce-section: work-relationships -->
### How This Work Fits Together

This plan owns **Alternate Ammo POI Prediction** as a standalone feature. The surrounding areas below reflect the current understanding of adjacent ZeroSheet work rather than a committed roadmap, and later plans may revise, split, merge, or discard them.

- **Draw-Op v2 Convergence** (`docs/plans/2026-12-06-1106-refactor-draw-op-v2-convergence-plan.md`) — Completed prerequisite; this plan `Depends on` its unified 5-op **Draw-op stream** and `linux/arm64` **Raster baseline** gate.
- **Opt-In Printed Aiming-Mark Sizing** (`docs/plans/2026-12-06-1357-feat-printed-aiming-mark-sizing-plan.md`) — Completed prerequisite; this plan `Shares` the non-destructive `Standard` aiming-mark fallback convention while **Alt Ammo** mode is active (preserving any saved Direct Zero size choice even when **POA** and **ALT POI** coincide).
- **Camera / Photo Target Shot-Group Analysis** (`docs/requirements.md` §5) — `Enables` future automated entry of both zeroing click suggestions and one-time alternate-load measured shifts from a photographed printed target; `Still to decide`.
- **Saved-Profile Editing & Profile Comparison** (`docs/requirements.md` §5) — `Shares` saved pistol profile persistence; `Can proceed independently of` this plan; `Still to decide`.
- **Wide-Holdover Footer Spacing Pass (`09-direct-wide-holdovers`)** (`docs/requirements.md` §5) — `Can proceed independently of` this plan; `Still to decide`.
- **Circular Target Templates & Scoped Clipping** (`docs/requirements.md` §5) — `Can proceed independently of` this plan; `Still to decide`.
- **Multi-Page Range-Day Packets & Dry-Fire Bore-Laser Targets** (`docs/requirements.md` §5) — `Can proceed independently of` this plan; `Still to decide`.

### Requirements

**Mode, inputs & load presets**

- R1. ZeroSheet exposes **Alt Ammo** as a third zeroing mode alongside Direct Zero and Offset Zero, leaving Direct Zero and Offset Zero behavior, controls, and existing `25` printed raster baselines unchanged.
- R2. In **Alt Ammo** mode, the user selects a zeroed load and zero distance alongside an alternate load and shooting distance from built-in presets or custom loads, keeping Sight Height and Optic Click Value shared while scoping Muzzle Velocity, G1 BC Fine-Tune overrides, and custom-load actions independently to each load.
- R3. Built-in ammo presets include a `9mm Luger` `100 gr` frangible load, and custom load creation includes a frangible option so indoor steel match loads require no manual velocity or BC lookup.

**Ballistic modeling & measured shift**

- R4. When no measured shift is entered, **Alt Ammo** mode holds the zeroed load's solved bore elevation angle fixed to compute the alternate load's G1 flight path, displaying an explicit notice that barrel-time and recoil-impulse differences still require live confirmation and withholding actionable optic dial-click prescriptions until a shift is measured.
- R5. **Alt Ammo** mode accepts an optional one-time measured shift (signed elevation and windage relative to **POA** with the primary zero untouched, at a test distance in the active units) bound to `(zeroed load ID/caliber/grain, zero distance, alternate load ID/caliber/grain, sight height)`; entering either axis (including explicit `0`) activates Measured mode with a blank second axis treated as `0`, changing any bound field, editing an active load's caliber/grain, or selecting Clear measured shift clears the shift back to Pure G1 with an inline notice, and tuning only Fine-Tune MV or G1 BC retains the observed paper offset and recomputes angular divergence.
- R6. When a measured shift is entered, ZeroSheet computes the constant angular elevation and windage divergence between the observed impact and the pure G1 prediction at the test distance and projects it plus G1 drag across all distances, flagging distances beyond `2×` the test distance—or any distance strictly beyond a short test distance (`< 10 yd` / `< 9.1 m`, evaluated canonically in yards)—as `Extrapolated` while leaving `d <= testDistance` as `Measured`.

**On-screen workbench (chart, table & click adjustments)**

- R7. In **Alt Ammo** mode, the interactive Trajectory Chart plots both the zeroed load baseline curve and the alternate load vertical trajectory on a shared scale with a clear legend and hover readout comparing both loads, while hiding the **MPBR Zero Advisor**.
- R8. In **Alt Ammo** mode, the Holdover Table displays the alternate load's signed vertical offset, horizontal offset when non-zero, and unambiguous sight hold; when a measured shift is entered and optic clicks are enabled, it also shows temporary elevation and windage dial clicks plus a return-to-zero reminder anchored to the active shooting distance.

**Printed 1:1 confirmation target & footer**

- R9. In **Alt Ammo** mode, the live 1:1 preview and exported `72 pt/in` vector PDF render a single **POA** aiming diamond and a single **ALT POI** mark at the predicted 2D offset for the shooting distance, paired with an alternate-load holdover footer showing compact per-distance horizontal holds whenever measured windage is non-zero and including temporary clicks plus the shooting-distance-anchored return-to-zero summary only when measured shift and optic clicks are active.
- R10. The printed **Alt Ammo** header and instruction banner retain dual-load identification even if **POA** and **ALT POI** coincide, show the `Pure G1`, `Measured`, or `Extrapolated` basis, lock aiming-mark sizing to `Standard` while preserving any saved Direct Zero size choice, and adapt optic guidance to active state: Pure G1 or Iron Sights sheets instruct aiming at **POA** untouched (measuring relative to **POA** to calibrate), while Measured sheets with optic clicks explain both undialed (**ALT POI**) and dialed (**POA**) states and show the active shooting-distance clicks and return-to-zero summary in the banner if the footer table is hidden.
- R11. If the alternate load's combined vertical or horizontal offset exceeds the active target cell bounds, ZeroSheet clamps the rendered **ALT POI** mark proportionally along the **POA**-to-**ALT POI** ray inside the grid and displays an explicit overflow warning in the UI plus an on-sheet `[CLAMPED - NOT TO SCALE]` notice on the printed target.

**Persistence, units & template compatibility**

- R12. Toggling between Imperial and Metric converts shooting distance, test distance, and measured elevation/windage offsets accurately without losing physical values.
- R13. Saved pistol profiles, automatic last-config restoration, and shareable URLs persist the **Alt Ammo** pairing, per-load velocity/BC overrides, shooting distance, and pairing-bound measured shift while remaining backward compatible with existing saved profiles, URLs, and `schemaVersion: 1` JSON backups.
- R14. **Alt Ammo** mode honors the active **Target template** (anchoring both horizontal and vertical `0c` **Click-Calibrated Grid** axes on **ALT POI** when separated and unclamped, or on **POA** when coinciding or clamped, with square size from the shooting distance and optic click value) and **Reticle fit-check** evaluation, keeping one-click fit-check fixes within **Alt Ammo** (`1-up` layout or a closer shooting distance `>= 5 yd/m`) without switching to Offset Zero.

### Key Flows

```mermaid
flowchart TB
  Z["Zeroed Load + Zero Distance"] --> B["Fixed Bore Angle"]
  A["Alternate Load + Shooting Distance"] --> G["Pure G1 Trajectory"]
  B --> G
  M{"Measured Shift Entered?"}
  G --> M
  M -->|No| P["Pure G1 Prediction + Barrel-Time Caveat"]
  M -->|Yes| C["Angular Divergence + G1 Projection (Elev & Windage)"]
  P --> W["Dual-Curve Chart + Holdover Table (Clicks Once Measured)"]
  C --> W
  P --> S["1:1 Confirmation Target (1 POA + 1 ALT POI) + Footer"]
  C --> S
```

- F1. Match-day quick check without prior range data (Pure G1)
  - **Trigger:** Shooter opens an existing zeroed pistol setup (e.g., `9mm 135gr CSJ @ 25 yd`) before an indoor match with no time to re-zero.
  - **Steps:** Shooter switches Zeroing Mode to **Alt Ammo**, chooses `9mm 100gr Frangible` and a `10 yd` shooting distance, and leaves measured shift blank.
  - **Outcome:** Chart compares both trajectories, table displays `100gr` theoretical holds alongside the barrel-time caveat while withholding actionable dial clicks, and preview/PDF show a `1:1` confirmation sheet marked as Pure G1.
  - **Covered by:** R1, R2, R3, R4, R7, R8, R9, R10.

- F2. Recording a one-time range shift and printing a confirmation sheet
  - **Trigger:** Shooter fires a confirmation group with the alternate load at a known distance (e.g., `15 yd`) and measures `-1.25"` low and `+0.25"` right from **POA**.
  - **Steps:** Shooter enters `-1.25"` elevation and `+0.25"` windage at `15 yd`, inspects the updated chart/table and return-to-zero click summary, saves the pistol profile, and exports the `1:1` confirmation target for `10 yd`.
  - **Outcome:** Holds, elevation/windage dial clicks, return-to-zero reminder, and the printed **ALT POI** mark reflect the combined measured divergence and G1 drop across every distance.
  - **Covered by:** R5, R6, R8, R9, R10, R13.

- F3. Reusing a saved alternate-load pairing on a future match day
  - **Trigger:** Shooter returns weeks later before another indoor match.
  - **Steps:** Shooter loads the saved profile (or opens a bookmarked shareable URL) and adjusts only the shooting distance or toggles Imperial/Metric if needed.
  - **Outcome:** Both loads and the stored measured shift restore intact with converted physical units and up-to-date holds, clicks, and printable confirmation sheet.
  - **Covered by:** R12, R13, R14.

### Acceptance Examples

- AE1. Pure G1 fallback, withheld clicks, and barrel-time caveat
  - **Covers R1, R2, R4, R8, R10.**
  - **Given** a pistol zeroed with `9mm 135gr CSJ` at `25 yd` in **Alt Ammo** mode with `9mm 100gr Frangible` selected at `10 yd` and no measured shift entered.
  - **When** the ballistic solution renders in the UI and PDF preview.
  - **Then** the solver holds the `135gr` `25 yd` bore angle fixed, computes the `100gr` G1 curve and theoretical holds while withholding actionable dial clicks, and both the UI and printed sheet header display a clear pure-G1 / barrel-time verification notice.

- AE2. Two-axis measured shift projection and anchored return-to-zero clicks
  - **Covers R5, R6, R8, R9.**
  - **Given** the setup in AE1 with a `1 MOA` optic, shooting distance `10 yd`, and a measured shift of `-1.25"` (low) and `+0.25"` (right) entered at `15 yd`.
  - **When** ZeroSheet evaluates the holdover ladder (`7, 10, 15, 25, 50 yd`).
  - **Then** at `15 yd` the predicted offset matches `-1.25"` vertical and `+0.25"` horizontal, `50 yd` is labeled `Extrapolated` beyond `2×` test distance, and both the table and printed PDF footer display temporary clicks plus the exact reverse return-to-zero clicks anchored to `10 yd`.

- AE3. Printed 1:1 confirmation target with 2D offset and two-state banner
  - **Covers R9, R10.**
  - **Given** AE2 configured for a `10 yd` lane on a US Letter `Single` sheet.
  - **When** the user previews and exports the `72 pt/in` PDF.
  - **Then** the sheet renders one **POA** diamond and one **ALT POI** mark offset both vertically and horizontally at true physical scale, labels both loads and `Measured` basis in the header, explains both undialed (`ALT POI`) and dialed (`POA`) optic states, and prints the `100gr` holdover/click footer.

- AE4. Cell overflow guard, proportional clamping, and aiming-mark fallback
  - **Covers R10, R11.**
  - **Given** a `4-up` layout with Direct Zero aiming mark set to `XL (25 yd+)` and an **Alt Ammo** configuration whose combined elevation or windage offset exceeds the cell grid boundary.
  - **When** the sheet renders in **Alt Ammo** mode.
  - **Then** the printed **POA** mark falls back to `Standard` without overwriting the saved `XL` Direct Zero preference, the **ALT POI** mark clamps proportionally along the **POA**-to-**ALT POI** ray inside the grid, and both an overflow warning in the UI and `[CLAMPED - NOT TO SCALE]` on the printed sheet appear.

- AE5. Unit conversion and profile/URL round-trip
  - **Covers R12, R13.**
  - **Given** a saved **Alt Ammo** configuration with a measured shift in Imperial units.
  - **When** the user switches to Metric, exports a shareable URL or JSON backup, and restores it.
  - **Then** distances and measured offsets convert accurately across units, the restored session matches the saved pairing and shift, and legacy single-load profiles and `schemaVersion: 1` backups continue to load without errors.

- AE6. Non-regression and workbench rules
  - **Covers R1, R7, R14.**
  - **Given** an active **Alt Ammo** session with **Click-Calibrated Grid** and **Reticle Fit-Check** enabled.
  - **When** the user inspects the Trajectory Chart and switches back to Direct Zero.
  - **Then** the Trajectory Chart hides the **MPBR Zero Advisor** during **Alt Ammo** mode while displaying both curves, **Click-Calibrated Grid** sizes squares for the active shooting distance, **Reticle Fit-Check** evaluates the **POA** diamond, and switching back to Direct Zero restores standard single-load behavior identically.

### Scope Boundaries

**Deferred for later**

- **Camera / photo shot-group analysis:** Printing a ZeroSheet target, shooting it, uploading a photo, and having the app suggest optic click adjustments or auto-populate an alternate load's measured shift (captured for a future session in `docs/requirements.md` §5).
- **Comparing three or more loads simultaneously:** Keep v1 focused on one zeroed load paired with one active alternate load.
- **Multi-page range-day packets:** Printing separate Zero and Alt Ammo sheets in one multi-page PDF export stays deferred under `docs/requirements.md` §4–§5.

**Outside this work**

- **Three-mark combined grids and dual-row PDF footers:** Plotting POA, Zero Load Offset POI, and Alt Load POI together on one grid is excluded to preserve sheet legibility across `2-up` and `4-up` layouts.
- **Atmospheric, wind-drift, or rifle-only modeling:** Remains excluded per ZeroSheet's pistol-first v1 non-goals (`docs/requirements.md` §4).

### Dependencies & Assumptions

- **Existing ballistic sign conventions (`AGENTS.md` §4):** Positive vertical offset means impact **HIGH** (hold low / dial **DOWN**); negative vertical offset means impact **LOW** (hold high / dial **UP**). Horizontal windage follows the matching intuitive convention: positive means impact **RIGHT** (hold left / dial **LEFT**); negative means impact **LEFT** (hold right / dial **RIGHT**).
- **Angular recoil-shift approximation:** Modeling observed barrel-time and grip/harmonics divergence as a constant angular offset from the muzzle is a practical approximation for pistol distances; shooters still verify critical match setups live.
- **Zero visual regression on existing baselines:** All `25` committed `linux/arm64` raster baselines (`fidelity/baselines/01`–`25`) remain pixel-identical; new `Alt Ammo` coverage adds new additive baselines during implementation.

### Outstanding Questions

**Resolve Before Planning**

- None.

**Deferred to Planning**

- Exact factory defaults (muzzle velocity and G1 BC) for the built-in `9mm Luger` `100 gr` frangible preset and custom-load frangible drag multiplier.
- Exact URL query parameter keys and `TargetConfig` field layout for alternate-load and measured-shift serialization within `schemaVersion: 1` backup compatibility.
- Exact compact per-distance horizontal-offset token formatting in the PDF holdover footer when measured windage is non-zero, and the additive `linux/arm64` raster fixture matrix for `Alt Ammo`.

### Sources

- `src/lib/ballistics.ts` — `solveZeroAngle` and `simulateTrajectoryForAngle` decouple bore-angle solving from trajectory integration.
- `src/data/presets.ts` & `src/lib/ammoEstimator.ts` — `AMMO_PRESETS`, `BULLET_PROFILES`, `JACKET_TYPES`, and `estimatePistolBallistics` interpolation anchors (`!p.id.endsWith('-p')`).
- `src/types/target.ts` & `src/lib/storage.ts` — `TargetConfig`, `BallisticSolution`, URL query codec, and `BackupPayload` (`schemaVersion: 1`).
- `src/lib/targetLayout.ts`, `src/lib/drawOps.ts`, `src/lib/poaGeometry.ts`, & `src/lib/clickCalibratedGrid.ts` — Layout geometry, 5-op Z-ordered stream, POA geometry, and Click-Calibrated Grid emitters.
- `src/lib/reticleFitCheck.ts`, `src/components/TrajectoryChart.tsx`, `src/components/HoldoverTable.tsx`, & `src/components/TargetForm.tsx` — Fit-check evaluator, MPBR local state, container-responsive table, and progressive-disclosure sidebar.
- `docs/solutions/logic-errors/` — Five institutional learnings covering near-crossing collapse, painter's-order Z-pass ordering, 150 DPI ULP/stroke direction invariants, baseline self-compare guard, and Playwright lazy-chunk assertions.
- `docs/requirements.md` & `docs/decisions.md` — v1 non-goals (`§4`), future enhancements (`§5`), and `ADR-013`–`ADR-018`.

---

## Planning Contract

**Product Contract preservation:** Product Contract unchanged (resolved planning-time defaults from `Deferred to Planning` live in `KTD3`, `KTD6`, `KTD8`, `Assumptions`, and `U7`).

### Key Technical Decisions

- KTD1. **Dedicated alternate-load and measured-shift fields on `TargetConfig` with shared shooting-distance helper:** Add optional alternate-load and measured-shift fields (`altTargetDistanceYds`, `altAmmoPresetId`, `altCaliberLabel`, `altBulletWeightGr`, `altMuzzleVelocityFps`, `altBcG1`, `altLoadDescriptor`, `altTestDistanceYds`, `altMeasuredElevIn`, `altMeasuredWindIn`, `altShiftBinding`) and route all distance callers through a single `getShootingDistanceYds(config)` helper so switching modes never overwrites `Offset Zero`'s `targetDistanceYds` or `Direct Zero`'s `aimingMarkSize` (`Governs R1, R2, R12, R13`).
- KTD2. **Fixed-angle G1 integration, secant measured-shift solver, and `0.05 yd` extrapolation tolerance:** Solve the zeroed load's fixed bore elevation via `solveZeroAngle`, run `simulateTrajectoryForAngle` for Pure G1, and when a measured shift is entered solve the exact alternate bore elevation angle matching `altMeasuredElevIn` at `altTestDistanceYds` while projecting horizontal drift linearly (`dx(d) = obsWindIn * d / testDistYds`); evaluate canonical yard extrapolation bounds (`< 10 yd`, `> testDist`, `> 2 * testDist`) with a `0.05 yd` tolerance so Metric rounding never misfires `Extrapolated`, and compute shooting-distance clicks plus RTZ clicks on `BallisticSolution.altSolution` independently of `holdoverDistancesYds` (`Governs R4, R5, R6, R8, R12`).
- KTD3. **Frangible preset & `JACKET_TYPES` isolation in `ammoEstimator.ts`:** Add `9mm Luger` `100 gr` Frangible (`1250 fps`, `0.110` G1 BC, `Frangible Flat Nose`, tagged `isFrangible`) and add `Frangible / Sintered` (`frn`) to `JACKET_TYPES` with jacket velocity/drag adjustment in `estimatePistolBallistics(caliber, grain, bulletProfileId, jacketTypeId)`, excluding frangible presets from lead-core anchor interpolation unless `jacketTypeId === 'frn'` (`Governs R3`).
- KTD4. **Measured-shift binding fingerprint & custom-load slot scoping (`App.tsx`, `storage.ts`):** Persist an `altShiftBinding` snapshot (`zeroPresetId`, `zeroCaliber`, `zeroGrain`, `zeroDistanceYds`, `altPresetId`, `altCaliber`, `altGrain`, `sightHeightIn`) alongside measured shifts and validate it across `updateConfig`, `sanitizeConfig`, `handleSaveCustomLoad`, and `handleDeleteCustomLoad`—clearing the shift with an inline dismissible `role="status"` notice on bound changes while preserving the observed paper shift and recomputing angular divergence on MV/BC-only Fine-Tune edits (`Governs R2, R5, R13`).
- KTD5. **Decoupled 2D layout flags, proportional ray clamping, and dual-axis `0c` grid origin (`targetLayout.ts`, `poaGeometry.ts`, `clickCalibratedGrid.ts`, `drawOps.ts`):** Replace binary `isOffsetZero` coupling with explicit flags (`isAltAmmo`, `isSeparatedAndUnclamped`, `effectiveAimingMarkSize = 'standard'` for any `zeroMode !== 'direct'`, Euclidean coincidence `< 0.02"`), clamp overflowing `(dx, dy)` proportionally along the `POA -> ALT POI` ray inside safe cell margins, emit dynamic 2D `POA (AIM)` / `ALT POI` callout positions (de-conflicting rightward shifts and small `|dy| < 0.18"`), anchor both X and Y `Click-Calibrated Grid` `0c` axes on `ALT POI` when separated and unclamped (or `POA` otherwise), and preserve `PT_TO_IN`, `y1 > y2` vertical line directions, Pass 1 -> Pass 2 Z-order, and all Direct/Offset coordinates untouched (`Governs R9, R10, R11, R14`).
- KTD6. **`Alt Ammo`-scoped header, banner, and 2D footer dimensions (`targetLayout.ts`, `drawOps.ts`):** Allocate `Alt Ammo`-scoped heights (`headerH`, `bannerH`, `tableH`) only when `zeroMode === 'alt-ammo'` to fit dual-load metadata, conditional undialed/dialed + `[CLAMPED - NOT TO SCALE]` banner text (with active clicks/RTZ when footer is hidden), and compact stacked V/H footer tokens plus shooting-distance-anchored RTZ summary (`Governs R8, R9, R10`).
- KTD7. **Isolated `Reticle Fit-Check` and gated `MPBR Zero Advisor` (`reticleFitCheck.ts`, `TrajectoryChart.tsx`):** Branch `evaluateReticleFitCheck` on `zeroMode === 'alt-ammo'` so enlargement fixes stay hidden, distance fixes adjust `altTargetDistanceYds` (`>= 5 yd/m`, without capping below `zeroDistanceYds` or switching `zeroMode`), and `TrajectoryChart.tsx` gates both MPBR UI and `solveMpbrAdvisor` execution on `config.zeroMode !== 'alt-ammo'` while keeping local `mpbrEnabled` state intact (`Governs R7, R14`).
- KTD8. **Backward-compatible URL query codec & `schemaVersion: 1` backup (`storage.ts`):** Extend `encodeConfigToQuery` / `decodeConfigFromQuery` with `zm=a`, `atd`, `aap`, `acal`, `agr`, `amv`, `abc`, `ald`, `atd0`, `ame`, `amw` (carrying full alternate custom-load fallback descriptors) while keeping `schemaVersion: 1` JSON backups and legacy single-load URLs/profiles backward compatible (`Governs R13`).

### High-Level Technical Design

```mermaid
flowchart TB
  C["TargetConfig (zeroMode: alt-ammo, zeroed + alt load, optional measured shift)"] --> V["Binding Check (altShiftBinding vs active inputs)"]
  V -->|"Pure G1"| S1["solveZeroAngle(zeroed) -> simulateTrajectoryForAngle(alt)"]
  V -->|"Measured"| S2["solveAngleForOffset(alt, testDist, obsElev) + ray Windage"]
  S1 --> SOL["BallisticSolution + altSolution (curve, ladder, shootingDist clicks/RTZ, basis)"]
  S2 --> SOL
  SOL --> UI["Workbench: TrajectoryChart (dual curve, no MPBR) + HoldoverTable (V/H, RTZ) + ReticleFitCheckBar"]
  SOL --> LAY["targetLayout.ts (Alt Ammo bands, 2D POA/ALT POI, proportional ray clamp, 0c anchor)"]
  LAY --> OPS["drawOps.ts (Pass 1 grid lines -> Pass 2 masks, 2D callouts, stacked V/H footer)"]
  OPS --> SVG["TargetPreview.tsx (SVG)"]
  OPS --> PDF["pdfGenerator.ts (72 pt/in PDF)"]
```

| Mode / State | `effectiveAimingMarkSize` | Printed Marks & Basis | `Click-Calibrated Grid` `0c` Origin | Dial Clicks & RTZ Summary | `MPBR` & `Reticle Fit-Check` Fixes |
|---|---|---|---|---|---|
| `direct` | User `aimingMarkSize` | `POA = POI` | `gridCenterX`, `gridCenterY` | Standard ladder | MPBR shown; Large/XL -> `1-up` -> Offset |
| `offset` | Locked `standard` | `POA` + vertical `POI` | `gridCenterX`, `poiY` (or `POA` if coinciding) | Standard ladder | MPBR shown; `1-up` -> closer Offset |
| `alt-ammo` (Pure G1) | Locked `standard` | `POA` + `ALT POI`, `Pure G1` banner | `ALT POI` if separated & unclamped, else `POA` | Holds only; clicks withheld | MPBR hidden; `1-up` -> closer `Alt Ammo` |
| `alt-ammo` (Measured, unclamped) | Locked `standard` | `POA` + 2D `ALT POI`, `Measured` / `Extrapolated` | `ALT POI` `(poiX, poiY)` (or `POA` if coinciding) | V/H clicks + RTZ anchored to shooting dist | MPBR hidden; `1-up` -> closer `Alt Ammo` |
| `alt-ammo` (Measured, clamped) | Locked `standard` | Ray-clamped `ALT POI` + `[CLAMPED - NOT TO SCALE]` | `POA` `(poaX, poaY)` | V/H clicks + RTZ anchored to shooting dist | MPBR hidden; `1-up` -> closer `Alt Ammo` |

### Assumptions

- Built-in `9mm Luger` `100 gr` frangible defaults to `1250 fps` muzzle velocity and `0.110` G1 BC (`Frangible Flat Nose`), derived from factory Speer/Federal/SinterFire 9mm 100gr RHT data.
- `altTestDistanceYds` bounds are `3–150 yd` (`3–135 m` Metric), and signed measured elevation/windage offset bounds are `-24"` to `+24"` (`-60 cm` to `+60 cm`).
- Signed measured-shift inputs in `TargetForm.tsx` use string draft buffers committing valid finite numbers (`""` + `""` -> Pure G1; one finite number + one `""` -> `0` on the blank axis) so negative/decimal typing never snaps mid-entry.
- Selecting identical presets for Zeroed Load and Alternate Load is allowed (e.g., comparing lot-to-lot chronograph shifts).

### System-Wide Impact & Risks

- **Raster fidelity risk:** Any shared helper touched by Direct or Offset sheets (`drawOps.ts`, `targetLayout.ts`, `clickCalibratedGrid.ts`, `poaGeometry.ts`) can trigger 150 DPI pixel diffs from 1-ULP changes or stroke direction flips; mitigate by gating all new geometry/spacing strictly on `zeroMode === 'alt-ammo'` and verifying `0` diffs across `fidelity/baselines/01`–`25` before adding `Alt Ammo` baselines.
- **Lazy bundle boundary:** Keep `pdf-lib` behind dynamic `import('./lib/pdfGenerator')` in `App.tsx` and out of shared `src/lib/` modules (`lazyBoundary.test.ts` + `browserSmoke.spec.ts`).
- **A4 narrow-column overflow:** `47.4 pt` wide 10-column A4 footers require testing `Alt Ammo` with 10 columns, Measured windage, and hidden-footer banner states inside the `linux/arm64` raster container.

---

## Implementation Units

### U1. Domain types, frangible preset, and `ammoEstimator.ts` isolation

- **Goal:** Extend core types, presets, unit display bounds, and custom-load estimation for dual-load `Alt Ammo` configuration and frangible ammunition without altering existing `9mm` lead-core estimates.
- **Requirements:** R1, R2, R3, R5, R12.
- **Dependencies:** None.
- **Files:**
  - Modify `src/types/target.ts`
  - Modify `src/data/presets.ts`
  - Modify `src/lib/ammoEstimator.ts`
  - Modify `src/lib/displayScale.ts`
  - Test `src/lib/ammoEstimator.test.ts`
  - Test `src/lib/displayScale.test.ts`
- **Approach:**
  1. Add `'alt-ammo'` to `ZeroMode`, add `AltAmmoShiftBinding`, `AltAmmoSolution`, and `AltHoldoverRow` types, and add optional `Alt Ammo` fields on `TargetConfig` (`KTD1`, `KTD4`) plus `getShootingDistanceYds(config)` helper.
  2. Add `isFrangible?: boolean` on `AmmoPreset` / `JacketType`, add `9mm Luger` `100 gr` Frangible (`1250 fps`, `0.110` BC, `Frangible Flat Nose`) to `AMMO_PRESETS`, and add `Frangible / Sintered` (`frn`) to `JACKET_TYPES` (`KTD3`).
  3. Update `estimatePistolBallistics` and `buildCustomAmmoPreset` to accept optional `jacketTypeId`, apply frangible drag/velocity scaling when `'frn'` is selected, and exclude `isFrangible` presets from standard lead-core anchor interpolation (`KTD3`).
  4. Add signed measured-shift bounds (`-24"..+24"` / `-60..+60 cm`) and `testDistance` bounds (`3–150 yd` / `3–135 m`) in `displayScale.ts`.
- **Patterns to follow:** `AmmoPreset` and `JACKET_TYPES` structures in `src/data/presets.ts`, `DEFAULT_CONFIG` in `src/types/target.ts`, and `getEffectiveInputBounds` in `src/lib/displayScale.ts`.
- **Test scenarios:**
  - *Happy path:* `9mm Luger` `100 gr` Frangible preset resolves via `findAmmoPreset`; estimating a custom `9mm` `100 gr` frangible load applies frangible adjustments.
  - *Regression / edge case:* Existing custom `9mm` lead-core (`FMJ`, `CSJ`, `JHP`) MV/BC interpolation results across `90–147 gr` match pre-change outputs identically.
  - *Edge case:* `displayScale.ts` converts signed measured elevation/windage bounds cleanly between Imperial inches and Metric cm.
- **Verification:** `ammoEstimator.test.ts` and `displayScale.test.ts` pass with zero regression on existing `9mm` estimations.

### U2. Alt Ammo ballistic solver and horizontal hold/click formatters

- **Goal:** Implement `Alt Ammo` Pure G1 and measured-shift ballistic solving, shooting-distance clicks + anchored return-to-zero calculations, extrapolation classification, and horizontal hold/click formatting.
- **Requirements:** R4, R5, R6, R8, R12.
- **Dependencies:** U1.
- **Files:**
  - Modify `src/lib/ballistics.ts`
  - Modify `src/lib/units.ts`
  - Test `src/lib/ballistics.test.ts`
- **Approach:**
  1. Keep Direct and Offset `solveBallistics` paths untouched. In `'alt-ammo'`, solve the zeroed load's fixed `boreAngleRad` via `solveZeroAngle`, simulate the zeroed load's `zeroCurve` for chart comparison, and run `simulateTrajectoryForAngle` for the alternate load (`KTD2`).
  2. When measured shift is active (at least one finite offset, blank axis treated as `0`), solve the exact bore elevation angle reproducing `observedElevIn` at `testDistanceYds` via secant root-finding and project horizontal windage linearly along the muzzle ray (`KTD2`).
  3. Compute `isExtrapolated` per distance and for the active shooting distance using canonical yards with `0.05 yd` rounding tolerance (`d > testDist + 0.05` when `testDist < 9.95`, or `d > 2 * testDist + 0.05`) (`KTD2`).
  4. Compute `shootingDistance` temporary clicks and anchored return-to-zero clicks directly on `BallisticSolution.altSolution`, and suppress actionable dial clicks in Pure G1 mode (`KTD2`).
  5. Add signed horizontal offset, hold (`Hold X LEFT/RIGHT`), and dial click (`X L/R`) formatters in `src/lib/units.ts` matching `Hitting LEFT? Dial RIGHT`.
- **Patterns to follow:** `solveZeroAngle` / `simulateTrajectoryForAngle` in `src/lib/ballistics.ts` and `formatHoldInstruction` / `formatClicksShort` in `src/lib/units.ts`.
- **Test scenarios:**
  - *Covers F1 / AE1:* `9mm 135gr CSJ @ 25 yd` zeroed + `100gr Frangible @ 10 yd` Pure G1 produces fixed bore angle, positive/negative vertical curve matching G1 drop, and `clicksToZero === null` / withheld clicks.
  - *Covers F2 / AE2:* Measured shift `-1.25"` low, `+0.25"` right at `15 yd` reproduces `-1.25"` / `+0.25"` at `15 yd`, marks `50 yd` as `Extrapolated`, and produces shooting-distance clicks + exact inverse RTZ clicks anchored to `10 yd`.
  - *Edge cases:* Explicit `0, 0` measured shift stays `Measured` (not Pure G1); `15 m` test distance at `30 m` holdover stays `Measured` (not `Extrapolated` from `0.01 yd` rounding); `7 yd` at `7 yd` stays `Measured`, while `10 yd` from `7 yd` test distance marks `Extrapolated`; single-axis entry treats blank second axis as `0`.
- **Verification:** `ballistics.test.ts` verifies Pure G1 parity, exact secant convergence at `testDistanceYds`, extrapolation boundaries across Imperial/Metric, and sign conventions.

### U3. Persistence, URL codec, and pairing-binding validation

- **Goal:** Persist `Alt Ammo` configurations, custom-load fallback descriptors, and measured-shift binding fingerprints across `localStorage`, URLs, profiles, and `schemaVersion: 1` backups while preserving full backward compatibility.
- **Requirements:** R2, R5, R12, R13.
- **Dependencies:** U1.
- **Files:**
  - Modify `src/lib/storage.ts`
  - Test `src/lib/storage.test.ts`
- **Approach:**
  1. Add `computeAltShiftBinding(config)` and `isAltShiftBindingValid(config)` helpers checking `(ammoPresetId, caliberLabel, bulletWeightGr, zeroDistanceYds, altAmmoPresetId, altCaliberLabel, altBulletWeightGr, sightHeightIn)` (`KTD4`).
  2. Extend `sanitizeConfig` to validate/clamp `Alt Ammo` fields and clear invalid/stale measured shifts when bound fields disagree (`KTD4`).
  3. Extend `encodeConfigToQuery` and `decodeConfigFromQuery` with `zm=a`, `atd`, `aap`, `acal`, `agr`, `amv`, `abc`, `ald`, `atd0`, `ame`, `amw` (`round3` for `abc`, `ame`, `amw`, `atd0`); inside `decodeConfigFromQuery`, resolve base pairing defaults first and synthesize `altShiftBinding` via `computeAltShiftBinding` whenever `ame` or `amw` is present before final `sanitizeConfig` validation (`KTD8`).
  4. Keep `BackupPayload` at `schemaVersion: 1` and verify legacy single-load profiles, URLs, and backups hydrate unchanged (`KTD8`).
- **Patterns to follow:** `sanitizeConfig`, `encodeConfigToQuery`, `decodeConfigFromQuery`, and `importBackupJson` in `src/lib/storage.ts`.
- **Test scenarios:**
  - *Covers F3 / AE5:* Imperial and Metric `Alt Ammo` configs (including custom alternate load descriptors and measured shifts) round-trip cleanly through `encodeConfigToQuery`/`decodeConfigFromQuery` and `createBackupJson`/`importBackupJson`.
  - *Edge cases:* Legacy single-load URLs, `localStorage` configs without `alt*` keys, and `schemaVersion: 1` backups import identically; out-of-range measured offsets clamp cleanly; stale `altShiftBinding` clears measured shift on `sanitizeConfig`.
- **Verification:** `storage.test.ts` passes all legacy and `Alt Ammo` round-trip assertions.

### U4. 2D layout engine, proportional clamping, Click-Calibrated Grid, and `drawOps.ts`

- **Goal:** Extend sheet layout, POA/POI geometry, `Click-Calibrated Grid` 2D `0c` origin, and `drawOps.ts` to render `Alt Ammo` 1:1 confirmation sheets cleanly without altering any Direct or Offset pixel output.
- **Requirements:** R1, R8, R9, R10, R11, R14.
- **Dependencies:** U2.
- **Files:**
  - Modify `src/lib/targetLayout.ts`
  - Modify `src/lib/poaGeometry.ts`
  - Modify `src/lib/clickCalibratedGrid.ts`
  - Modify `src/lib/targetTemplates.ts`
  - Modify `src/lib/drawOps.ts`
  - Test `src/lib/drawOps.conformance.test.ts`
  - Test `src/lib/pdfGenerator.test.ts`
- **Approach:**
  1. Update `targetTemplates.ts` (`resolveClickGridForConfig`) and `targetLayout.ts` to use `getShootingDistanceYds(config)` and introduce `isAltAmmo`, `isSeparatedAndUnclamped`, `clickGridAnchorX/Y`, `clamped` state, and `Alt Ammo`-only band heights (`headerH`, `bannerH`, `tableH`) (`KTD5`, `KTD6`).
  2. Compute symmetric 2D `(poaX, poaY)` and `(poiX, poiY)` placement inside safe cell margins, applying proportional ray clamping along `(dxIn, dyIn)` when either axis exceeds cell bounds (`KTD5`).
  3. Update `poaGeometry.ts` so `effectiveAimingMarkSize` locks to `'standard'` whenever `zeroMode !== 'direct'` and 2D compact offset checks `Math.hypot(poiX - poaX, poiY - poaY)` (`KTD5`).
  4. Update `clickCalibratedGrid.ts` (`emitClickCalibratedGridOps`) to accept `originX` alongside `originY`, anchoring both `0c` axes on `ALT POI` when separated and unclamped (or `POA` when coinciding or clamped) while keeping Pass 1 lines -> Pass 2 masks/labels Z-order (`KTD5`).
  5. Update `drawOps.ts` for `Alt Ammo`: dual-load header + basis badge (`Pure G1` / `Measured` / `Extrapolated`), conditional two-state banner (with active clicks/RTZ when footer hidden, and `[CLAMPED - NOT TO SCALE]` when clamped), dynamic 2D `POA (AIM)` / `ALT POI` callouts avoiding collisions on rightward or near-zero shifts, and stacked V/H footer cells + anchored RTZ summary when Measured + optic clicks are active (`KTD5`, `KTD6`). Keep `PT_TO_IN`, `y1 > y2`, and Direct/Offset paths byte-identical.
- **Patterns to follow:** `emitHeaderOps`, `emitBannerOps`, `emitCellOps`, `emitFooterOps` in `src/lib/drawOps.ts` and two-pass emission in `src/lib/clickCalibratedGrid.ts`.
- **Test scenarios:**
  - *Covers AE3:* `Alt Ammo` 2D sheet renders 1 `POA` + 1 `ALT POI` at true `72 pt/in` physical coordinates (`dx, dy` in inches), dual-load header, two-state banner, and V/H footer + RTZ summary.
  - *Covers AE4:* `4-up` layout with saved `XL` aiming mark locks printed `POA` to `Standard`, clamps large 2D offset proportionally preserving `(dx, dy)` angle ratio, and emits `[CLAMPED - NOT TO SCALE]` on the sheet.
  - *Covers AE6 / R14:* `Click-Calibrated Grid` in `Alt Ammo` anchors both `0c` axes on `ALT POI` when unclamped and separated, and on `POA` when coinciding (`< 0.02"`) or clamped; `drawOps.conformance.test.ts` passes Z-order assertions on `Alt Ammo` fixtures too.
  - *Edge case:* `dx > 0` (rightward shift) and `|dy| < 0.18"` do not overlap `POA (AIM)` and `ALT POI` callout labels; hidden footer still surfaces shooting-distance clicks/RTZ in the banner when Measured + clicks are active; Direct/Offset `drawOps` streams remain unchanged.
- **Verification:** `drawOps.conformance.test.ts` and `pdfGenerator.test.ts` pass (validating 1:1 `72 pt/in` geometry and WinAnsi safety for `Alt Ammo` PDFs).

### U5. Isolated `Reticle Fit-Check` for `Alt Ammo` mode

- **Goal:** Keep `Reticle Fit-Check` evaluation accurate and confined to `Alt Ammo` mode (no aiming-mark enlargement options, no switching to `Offset Zero`, and candidate distances independent of `zeroDistanceYds`).
- **Requirements:** R10, R14.
- **Dependencies:** U4.
- **Files:**
  - Modify `src/lib/reticleFitCheck.ts`
  - Test `src/lib/reticleFitCheck.test.ts`
- **Approach:**
  1. Replace the local `getShootingDistanceYds(config)` helper in `reticleFitCheck.ts` with an import of the shared `getShootingDistanceYds(config)` helper introduced in U1 (`KTD1`, `KTD7`).
  2. In `evaluateReticleFitCheck` and `resolveFullOcclusionFix`, when `config.zeroMode === 'alt-ammo'`, suppress only `aimingMarkAction` and `evaluateReticleFitCheck`'s aiming-mark `combinedAction` while preserving `resolveFullOcclusionFix`'s `1-up + closer altTargetDistanceYds` `combinedAction`; update `precomputeCandidateOffsets` to simulate the alternate load's MV, BC, weight, active bore angle, and proportional windage at each candidate distance (`< currentShootDisp` down to `5 yd/m`, allowing `candDist > zeroDistanceYds` when applicable); patch `altTargetDistanceYds` while keeping `zeroMode: 'alt-ammo'`, and update `partialAdvisoryText` and `noPracticalFixNote` copy for `Alt Ammo` instead of `Offset Zero` (`KTD7`).
- **Patterns to follow:** Existing `evaluateReticleFitCheck` and `findBestOffsetCandidate` structure in `src/lib/reticleFitCheck.ts`.
- **Test scenarios:**
  - *Covers AE6 / R14:* Full occlusion in `Alt Ammo` (`4-up` at `25 yd`) never suggests `Large`/`XL` aiming marks and never changes `zeroMode` to `'offset'`; distance reduction scans candidates below `25 yd` even when `zeroDistanceYds === 10 yd`, and `1-up` fix stays in `'alt-ammo'`.
  - *Edge case:* Coinciding `Alt Ammo` (`< 0.02"` offset) still keeps `Aiming Mark Size` enlargement locked out.
- **Verification:** `reticleFitCheck.test.ts` passes all Direct, Offset, and `Alt Ammo` cases.

### U6. Interactive UI (`App.tsx`, `TargetForm.tsx`, `CustomLoadDialog.tsx`, `TrajectoryChart.tsx`, `HoldoverTable.tsx`, `TargetPreview.tsx`)

- **Goal:** Wire `Alt Ammo` controls, signed measured-shift draft inputs, per-load Fine-Tune MV/BC overrides & custom-load scoping, dual-curve TrajectoryChart (hiding MPBR), HoldoverTable with RTZ banner, and reactive `TargetPreview` / PDF export.
- **Requirements:** R1, R2, R3, R4, R5, R7, R8, R9, R10, R11, R12, R13, R14.
- **Dependencies:** U3, U4, U5.
- **Files:**
  - Modify `src/App.tsx`
  - Modify `src/components/TargetForm.tsx`
  - Modify `src/components/CustomLoadDialog.tsx`
  - Modify `src/components/TrajectoryChart.tsx`
  - Modify `src/components/HoldoverTable.tsx`
  - Modify `src/components/TargetPreview.tsx`
- **Approach:**
  1. In `App.tsx`, handle `altShiftBinding` validation on config updates (surfacing a dismissible `role="status"` notice when switching back or editing bound fields clears a measured shift), target the active slot (`'zeroed' | 'alternate'`) when opening `CustomLoadDialog` or applying newly-created loads while syncing or resetting both `ammoPresetId` and `altAmmoPresetId` in `handleSaveCustomLoad` (edits) and `handleDeleteCustomLoad` whenever either slot references the modified custom load ID, and update `buildPdfFilename()` for `'alt-ammo'` (`KTD4`).
  2. In `TargetForm.tsx`, add `Alt Ammo` to Zeroing Method, expose Zeroed Load + Zero Distance, Alternate Load + Shooting Distance, and an inline Section 1 Measured Shift sub-card (matching Offset Zero's target-distance sub-card) displaying an active `Pure G1` vs `Measured` status badge and hosting the dismissible `altShiftBinding` invalidation `role="status"` notice directly above `testDistance`, signed `elev`, and signed `wind` inputs; display explicit impact-sign hints (`+ High / - Low`, `+ Right / - Left`), validate `-24..+24 in` (`-60..+60 cm`) and `3–150 yd` (`3–135 m`) with `role="alert"` and `aria-invalid`/`aria-describedby`, revert incomplete tokens on blur to last committed values, resync drafts on unit toggles/profile loads/Clear/invalidation, disable `Clear measured shift` in Pure G1, disable `Aiming Mark Size` with explanatory note while preserving `config.aimingMarkSize`, and scope MV/BC Fine-Tune overrides per load inside `<details>` (`KTD1`, `KTD4`).
  3. In `CustomLoadDialog.tsx`, expose `Frangible / Sintered` in the Jacket/Coating selector and factor `jacketTypeId` into live auto-estimation (`KTD3`).
  4. In `TrajectoryChart.tsx`, gate MPBR UI and `solveMpbrAdvisor` execution on `config.zeroMode !== 'alt-ammo'`, extend `furthestActiveYds` with `altTestDistanceYds`, anchor the non-hover inspector readout to `altTargetDistanceYds`, plot `Target` (and `Test` when Measured) markers on the alternate curve while de-conflicting with the `Zero` marker, plot both zeroed and alternate vertical curves on shared axes with comparative hover readout, label quick-stats for the alternate load, and display `Below LOS` for `2nd Zero Crossing` when the alternate curve stays below line of sight (`KTD7`).
  5. In `HoldoverTable.tsx`, replace the emerald `Zero` badge in `Alt Ammo` mode with a neutral `Primary Zero` tag (retaining `Target` highlight priority when distances match), stack non-zero horizontal offsets and wind clicks inside the existing `POI Offset`, `Sight Hold`, and `Dial Clicks` cells to preserve `data-label` responsive cards, render `— (confirm live)` in `Dial Clicks` with a Pure G1 caveat banner when optic clicks are enabled without a measured shift, show `Extrapolated` badges, and render the shooting-distance-anchored RTZ summary bar (`KTD2`).
  6. In `TargetPreview.tsx`, read `layout.isAltAmmo` / `clamped` for overflow alerts and ensure `ReticleFitCheckBar` uses `Alt Ammo` fixes seamlessly (`KTD5`, `KTD7`).
- **Patterns to follow:** Native `<dialog>` / `<details>` / `<fieldset>` accessibility in `TargetForm.tsx` & `CustomLoadDialog.tsx`, container-responsive `data-label` table cells in `HoldoverTable.tsx`, and `recPathD` secondary curve rendering in `TrajectoryChart.tsx`.
- **Test scenarios:**
  - *Execution note:* Cover interactive multi-component flows (`Mode switch -> Pure G1 -> Measured Shift -> Invalidation -> Profile/URL -> PDF export`) through unit tests on state helpers plus `fidelity/browserSmoke.spec.ts` (U7).
- **Verification:** `npm run build` succeeds with zero TypeScript errors and `pdf-lib` stays outside the initial bundle.

### U7. Additive `linux/arm64` raster baselines, browser smoke tests, and documentation sync

- **Goal:** Verify zero pixel regressions across all `25` existing baselines, add `Alt Ammo` raster fixtures and Playwright smoke coverage, verify Docker production container health, and sync repo docs.
- **Requirements:** R1–R14.
- **Dependencies:** U6.
- **Files:**
  - Modify `src/lib/goldens/matrix.ts`
  - Modify `src/lib/goldens/sheetInvariants.test.ts`
  - Create additive PNGs in `fidelity/baselines/` (26+)
  - Modify `fidelity/browserSmoke.spec.ts`
  - Modify `docs/requirements.md`
  - Modify `docs/architecture.md`
  - Modify `docs/decisions.md`
  - Modify `AGENTS.md`
- **Approach:**
  1. Add deterministic `Alt Ammo` fixtures to `ALL_RASTER_FIXTURES` in `src/lib/goldens/matrix.ts` covering: (a) Pure G1 `10 yd` Letter Single, (b) Measured 2D shift (`-1.25" / +0.25"` @ `15 yd`) Letter Single with footer clicks + RTZ, (c) `Click-Calibrated Grid` 2D `0c` origin in `Alt Ammo`, (d) `4-up` proportional ray-clamped overflow (`[CLAMPED - NOT TO SCALE]`), and (e) A4 Metric with 10-column footer & hidden-footer banner variant.
  2. Run `npm run fidelity:raster` first to confirm all `25` existing baselines still have `0` differing pixels, generate the new additive PNGs via `npm run fidelity:update`, visually inspect every new PNG, and re-run `npm run fidelity:raster` (`0` diffs across all baselines).
  3. Add Playwright smoke tests in `fidelity/browserSmoke.spec.ts` verifying `Alt Ammo` Pure G1 vs Measured UI flow, measured-shift invalidation notice, `Direct` `XL` preservation on mode round-trip, lazy `pdf-lib` chunk isolation, and PDF download stream parity.
  4. Update `docs/requirements.md`, `docs/architecture.md`, `docs/decisions.md` (append `ADR-019` for `Alt Ammo`), and fix the baseline count (`25` -> updated count) in `AGENTS.md` and `sheetInvariants.test.ts`.
- **Patterns to follow:** `AIMING_MARK_RASTER_FIXTURES` in `src/lib/goldens/matrix.ts`, `fidelity/browserSmoke.spec.ts` pull-based `readAssetJsBodies()`, and `ADR-018` in `docs/decisions.md`.
- **Test scenarios:**
  - *Covers AE1–AE6:* End-to-end Playwright smoke assertions + pixel-exact 150 DPI `linux/arm64` raster baselines for all `Alt Ammo` variants.
- **Verification:** `npm test`, `npm run build`, `npm run fidelity:typecheck`, `npm run fidelity:all`, and `docker compose up -d --build` (`healthy` + `200 OK`) all pass cleanly.

---

## Verification Contract

| Gate | Command / Mechanism | Pass Criterion |
|---|---|---|
| Unit & invariant suite | `npm test` | All existing + new Vitest suites (`ballistics`, `ammoEstimator`, `displayScale`, `storage`, `drawOps.conformance`, `pdfGenerator`, `reticleFitCheck`, `sheetInvariants`, `lazyBoundary`) pass with 0 failures or skipped assertions |
| Type-check & production bundle | `npm run build` | `tsc -b` and `vite build` exit 0 cleanly |
| Fidelity harness type-check | `npm run fidelity:typecheck` | Exits 0 cleanly |
| Print-fidelity raster regression | `npm run fidelity:raster` (inside `linux/arm64` container) | `0` differing pixels across all `25` pre-existing baselines (`01`–`25`) + all new additive `Alt Ammo` baselines |
| Browser E2E & lazy-chunk smoke | `npm run fidelity:smoke` (inside `linux/arm64` container) | All Playwright smoke assertions pass; `pdf-lib` stays excluded from initial bundle |
| Production Docker container | `docker compose up -d --build` + `docker ps` + `curl -sI http://localhost:8080/` | Container status `healthy` and `HTTP/1.1 200 OK` |

---

## Definition of Done

- All seven units (`U1`–`U7`) are implemented, tested, and committed on a feature branch.
- Zero pixel regressions on `fidelity/baselines/01`–`25` and visually inspected `0`-diff additive `Alt Ammo` PNG baselines committed.
- No abandoned experimental code or temporary scratch artifacts left in the repository diff.
- `docs/requirements.md`, `docs/architecture.md`, `docs/decisions.md` (`ADR-019`), and `AGENTS.md` reflect the shipped behavior.
- All Verification Contract gates pass after the final edit.
