---
title: Pre-Print Optical and Ballistic Fit-Check Workbench - Plan
type: feat
date: 2026-12-06
topic: fit-check-workbench
artifact_contract: ce-unified-plan/v1
product_contract_source: ce-brainstorm
execution: code
---

# Pre-Print Optical and Ballistic Fit-Check Workbench - Plan

## Goal Capsule

- **Objective:** Pistol shooters using ZeroSheet can check before printing whether their optic reticle obscures the aiming diamond at the target distance, apply a 1-click layout or closer-offset adjustment when occluded, and identify the zero distance that maximizes flat dead-hold reach on the trajectory chart.
- **Means:** Add two independent, off-by-default pre-print web-UI tools — a 1:1 reticle fit-check on the live target preview (KTD1, KTD3, KTD5) and an MPBR zero advisor on the trajectory chart (KTD2, KTD4, KTD5) — without altering printed PDFs.
- **Product authority:** This Product Contract governs only the web-UI Reticle Fit-Check and MPBR Zero Advisor for pistol zeroing; printed aiming-mark sizing, Draw-Op v2 Convergence, saved-profile editing and comparison, velocity sensitivity bands, and multi-page or dry-fire sheets are not active scope here.
- **Execution profile:** `code` (single PR)
- **Who finishes and ships:** `ce-work` -> `ce-simplify-code` -> `ce-code-review` -> `ce-commit-push-pr` -> `ce-babysit-pr`
- **Product Contract preservation:** Product Contract unchanged.
- **Open blockers:** None.

---

## Product Contract

### Summary

ZeroSheet adds two independent, off-by-default pre-print decision tools strictly to the web UI while keeping all printed PDF outputs unchanged. Inside the live target preview card, shooters can overlay a non-printing 1:1 optic reticle to detect POA diamond occlusion and trigger explicit 1-click fixes to a `1-up` layout or a closer Offset Zero distance. Inside the trajectory chart card, shooters can enable an MPBR Point-Blank Corridor Zero Advisor with selectable vital-zone tolerances, a recommended-zero curve preview, and a 1-click button to apply the recommended near zero.

### Problem Frame

On ZeroSheet's printed targets, the Direct Zero POA diamond measures `0.76"` tip-to-tip (`0.54"` inscribed flat-to-flat) with a `0.32"` tip-to-tip (`0.23"` inscribed) hollow center on `1-up` sheets, and shrinks further on `2-up`, `4-up`, and Offset Zero sheets. At `25 yd` or farther, even a `1 MOA` dot (`0.26"`) slightly exceeds the `0.23"` inscribed hollow center while staying inside the `0.54"` inscribed outer diamond, whereas `3.25 MOA` (`0.85"`) and `6 MOA` (`1.57"`) dots completely obscure the outer diamond, making the mark hard to see on paper. Today shooters discover the mismatch only at the range and spend extra rounds confirming their grouping because they cannot trust a clean aiming hold.

Separately, although the ballistic solver already computes trajectory curves, maximum ordinate, and secondary zero crossings, shooters have no direct way in the browser to evaluate flat dead-hold reach across candidate zero distances before printing a sheet.

### Key Decisions

- **Strictly web-UI only with zero PDF changes.** (session-settled: user-approved — chosen over adding an opt-in larger printed POA mark now or printable summary data: preserves all `21` raster baselines and `16` golden fixture pairs while deferring printed aiming-mark sizing until after Draw-Op v2 cleans up the drawing pipeline.) Governs R1, R11, R12.
- **Scope this release to Reticle Fit-Check (primary) and MPBR Zero Advisor (secondary).** (session-settled: user-directed — chosen over bundling saved-profile editing controls and side-by-side profile comparison: prioritizes the live dot-occlusion pain first while keeping the release focused.) Governs R2, R3, R4, R7, R8, R9.
- **Pair both tools as independent inline card controls, off by default.** (session-settled: user-approved — chosen over a unified sidebar drawer, always-on defaults, reticle-only shipping, and a coupled cross-card reticle-to-MPBR loop: keeps the left sidebar strictly for printed target inputs and avoids cross-card state coupling.) Governs R1, R2, R7, R10.
- **Use advisory overlays with explicit 1-click Apply actions.** (session-settled: user-approved — chosen over read-only warnings and over MPBR-only Apply: never mutates the shooter's target setup automatically while making verified fixes one click away.) Governs R5, R6, R9.
- **Support curated red-dot presets plus an approximate iron front blade.** (session-settled: user-approved — chosen over red-dot-only presets and over adding a custom MOA or sight-radius input: covers common pistol optics and irons without adding sidebar complexity.) Governs R2, R3, R4.
- **Keep pistol-only v1 scope.** (session-settled: user-directed — chosen over multi-platform Rifle/PCC support: aligns with the Display-Unit Scale Contract and prevents rifle-only UI clutter.) Governs R7, R8, R11.
- **Keep workbench settings ephemeral in browser UI state.** Reticle and MPBR toggles start off by default and never affect exported PDFs, so persisting them adds schema surface without user benefit. Governs R10, R11.
- **Render multi-cell reticle overlays on the primary target cell only.** Keeps `2-up` and `4-up` previews unobstructed while checking the sheet's true POA geometry. Governs R3.
- **Gate the closer Offset Zero shortcut to full occlusion only.** Switching a `1–2 MOA` Direct Zero shooter to a closer Offset Zero shrinks the POA diamond and magnifies angular zeroing error unnecessarily when the outer diamond is still visible; `1-up` layout upgrades remain available for both partial and full occlusion. Governs R6.
- **Defer the velocity sensitivity band (`±100 fps` / `±30 m/s`) out of this release.** At common pistol zeroing distances velocity variation shifts POI only `~0.05"`–`0.15"` and is not required for dead-hold reach selection; because workbench state is ephemeral UI-only, adding it later carries zero migration cost.

<!-- ce-section: work-relationships -->
### How This Work Fits Together

This plan covers only the web-UI Reticle Fit-Check and MPBR Zero Advisor; the surrounding work below reflects current prioritization from `docs/ideation/2026-12-05-open-ideation.html` and is not committed scope here.

- **Display-Unit Scale Contract (`docs/plans/2026-12-05-2247-fix-display-unit-scale-contract-plan.md`)** — `Depends on` the completed display-unit chart axis scaling and pistol distance bounds from that plan so Metric and Imperial MPBR sweeps align with chart ticks and caps.
- **Draw-Op v2 Convergence** — `Can proceed independently of` this plan; targets preview/PDF rendering parity and raster baselines, and `Enables` future printed aiming-mark sizing once the legacy drawing bridge is retired.
- **Saved-Profile Editing & Profile Comparison** — `Still to decide` as a separate web-UI follow-on; `Can proceed independently of` this plan.
- **Multi-Page Range-Day Packets & Dry-Fire Bore-Laser Targets** — `Still to decide` after the work above; `Can proceed independently of` this plan.

### Requirements

**Card placement and non-printing boundary**

- R1. Both pre-print tools live inline inside their respective workspace cards — Reticle Fit-Check on the live target preview card and MPBR Zero Advisor on the trajectory chart card — default to `Off`, and never emit into exported PDFs.

**Reticle fit-check overlay and occlusion guidance**

- R2. The Reticle Fit-Check control offers selectable presets for `Off`, `1 MOA`, `2 MOA`, `3.25 MOA`, `6 MOA` dots, a `32 MOA` circle with `2 MOA` center dot, and an approximate iron front sight blade modeled at `0.125"` blade width and `26"` eye-to-front-sight distance with an explicit approximate label.
- R3. When active inside the preview's inch-space SVG, red-dot reticles render centered on the primary target cell's POA while the approximate iron front sight blade renders as an opaque rising front post from the primary cell's bottom border up to POA, all at exact 1:1 angular subtension clipped to the primary cell's bounding box, with a visible "Preview only — does not print" indicator and a compact inline note whenever the `32 MOA` outer ring or iron blade extends past cell bounds.
- R4. For dot and circle-dot reticles, the Reticle Fit-Check computes occlusion by comparing the active dot diameter against the primary cell's rendered 45-degree POA diamond inscribed flat-to-flat outer and hollow-center widths (tip-to-tip width divided by `√2`) across Direct Zero, Offset Zero including compact offset scaling, all sheet layouts, and all target templates; the approximate iron front blade displays its approximate subtension beside the diamond as an informational scale check without dot occlusion alerts.
- R5. For dot and circle-dot reticles, the Reticle Fit-Check displays the dot's physical subtension alongside the active POA diamond inscribed outer and inscribed hollow-center widths in the active display unit and classifies visibility as clear when strictly smaller than the inscribed hollow center, partial occlusion when equal to or larger than the inscribed hollow center and smaller than the inscribed outer diamond, or full occlusion when covering or exceeding the inscribed outer diamond.
- R6. Explicit 1-click occlusion fixes never fire automatically: for both partial and full red-dot occlusion on `2-up` or `4-up`, offer a 1-click switch to `1-up` layout whenever `1-up` improves occlusion (treating `1-up` partial occlusion as an informational framing notice); for full red-dot occlusion, also offer a 1-click Offset Zero shortcut using a `5 yd` (`5 m` in Metric) practical minimum shooting-distance floor — selecting the furthest distance at or above that floor achieving clear visibility against the resulting Offset Zero inscribed hollow center, or falling back to the furthest distance at or above that floor eliminating full occlusion against the resulting Offset Zero inscribed outer diamond (labeled as reducing to partial occlusion) while preserving the active zero distance — and when full occlusion occurs on `2-up` or `4-up` where neither `1-up` alone nor Offset Zero in the current layout eliminates full occlusion at or above that floor, offer one combined 1-click action switching to `1-up` plus the furthest qualifying Offset Zero distance (labeled with both changes), omitting the Offset Zero shortcut with a short note only when even `1-up` at the floor cannot eliminate full occlusion.

**MPBR point-blank corridor zero advisor**

- R7. The MPBR Zero Advisor lets shooters enable a point-blank corridor overlay on the trajectory chart with three pistol vital-zone tolerances — `±0.75"`, `±1.0"`, and `±1.5"` in Imperial mode, or `±20 mm`, `±25 mm`, and `±40 mm` in Metric mode, defaulting to the middle tolerance (`±1.0"` / `±25 mm`) — and while active transiently extends the plotted curve, chart X/Y axis bounds (capped at the active pistol holdover distance ceiling and clipped cleanly to the plot area), and the trajectory card's `Max Rise Above LOS` and `2nd Zero Crossing` stats strip across that same extended active horizon without modifying saved holdover distances or PDF outputs.
- R8. For the active ballistic configuration and selected tolerance, the advisor solves for the optimal pistol bore angle keeping trajectory ordinate within `+tolerance`, recommends the practical rising near zero crossing rounded to the closest whole display unit staying inside `+tolerance`, renders a muted dashed preview curve for the recommended zero whenever it differs from the active zero, reports the conjugate far zero computed from that rounded recommended zero, and reports both the active zero's and recommended zero's continuous dead-hold spans `[near .. far]` — each starting at `0` (or the rising `-tolerance` entry when sight height exceeds tolerance) and terminating at the first exit from `[-tolerance, +tolerance]`, with a brief mid-range overshoot note whenever the active zero's span is capped early by rising above `+tolerance`.
- R9. The MPBR advisor provides an explicit 1-click "Apply recommended zero" action that updates the active zero distance — preserving Offset Zero mode and target distance only when the recommended zero is strictly farther than the active target distance, and switching to Direct Zero at the recommended zero (explicitly stated on the action label) when Offset Zero is active with a target distance at or beyond the recommended zero — and renders disabled as "At recommended zero" whenever the active zero already matches the recommended zero.

**State boundaries and non-regression**

- R10. Reticle Fit-Check and MPBR Zero Advisor selections stay in ephemeral browser UI state and do not modify `TargetConfig`, `localStorage` keys, URL query parameters, or `BackupPayload` schema v1.
- R11. Existing pistol-only bounds, template transition rules for Click-Calibrated Grid when a 1-click Apply changes layout or shooting distance, and lazy-loaded PDF export boundaries remain intact.
- R12. All `16` frozen golden fixture pairs in `src/lib/goldens/references/` and all `21` committed PDF raster baselines in `fidelity/baselines/` remain byte-identical and pixel-identical.

```mermaid
flowchart TB
  Sidebar["Left Sidebar (Printed Target Inputs Only)"] --> State["TargetConfig + Ballistic Solve"]
  State --> Preview["Live 1:1 Target Preview Card"]
  State --> Chart["Trajectory Chart Card"]
  Preview --> ReticleBar["Inline Reticle Fit-Check (Default Off)"]
  ReticleBar -->|"Preview-only 1:1 Clipped SVG Overlay"| Preview
  ReticleBar -->|"Explicit 1-Click Apply (1-up / Full-Occlusion Offset >= 5 yd/m)"| State
  Chart --> MpbrBar["Inline MPBR Zero Advisor (Default Off)"]
  MpbrBar -->|"Corridor + Extended Horizon + Near-Zero Preview"| Chart
  MpbrBar -->|"Explicit 1-Click Apply Recommended Zero"| State
```

### Key Flows

- F1. Pre-print reticle occlusion check and 1-click fix
  - **Trigger:** Shooter configures a target and enables a reticle preset on the live target preview card.
  - **Steps:** Preview overlays the 1:1 reticle clipped to the primary cell's bounding box (per R2, R3). For dots and circle-dots, it evaluates inscribed flat-to-flat diamond clearance (per R4) and reports clear, partial, or full occlusion with inscribed outer and hollow widths (per R5); for the approximate iron front blade, it renders a rising front post as an informational scale check only. When partial or full occlusion occurs on `2-up`/`4-up`, shooter can click `1-up` if it improves occlusion; when full occlusion occurs, shooter can also click the verified Offset Zero shortcut at or above `5 yd` / `5 m` (or the combined `1-up` plus Offset Zero fallback on multi-cell sheets) to update the target configuration (per R6, R11).
  - **Outcome:** Shooter catches aiming-diamond occlusion before printing and can switch to an improved or unobstructed sheet configuration in one click without nudging `1–2 MOA` Direct Zero shooters into unnecessary Offset Zero switches or altering PDF generation.
- F2. MPBR near-zero selection and corridor inspection
  - **Trigger:** Shooter enables the MPBR advisor on the trajectory chart card and uses the default middle tolerance or picks another vital-zone tolerance.
  - **Steps:** Chart transiently expands X and Y bounds and the card's `Max Rise Above LOS` / `2nd Zero Crossing` stats strip across the extended active horizon (per R7), renders a muted dashed preview curve for the recommended rising near zero when it differs from the active zero, and displays active versus recommended first-exit `[near .. far]` dead-hold spans (flagging any active mid-range `+tolerance` overshoot) plus the rounded recommended zero's conjugate far zero (per R8). Shooter optionally clicks "Apply recommended zero", which updates the zero distance (preserving Offset Zero only when the recommended zero stays strictly farther than the target distance, or switching to Direct Zero otherwise) and transitions the button to disabled "At recommended zero" (per R9).
  - **Outcome:** Active zero distance updates to the practical near zero without creating inverted colliding Offset Zero sheets, and both the stats strip and live target preview stay consistent immediately.

### Acceptance Examples

- AE1. Full dot occlusion at 25 yd Direct Zero with 5 yd practical floor fallback
  - **Covers R2, R3, R4, R5, R6, R11.**
  - **Given:** Imperial mode, `25 yd` Direct Zero, `1-up` layout (`0.54"` inscribed outer POA diamond).
  - **When:** The shooter selects the `6 MOA` dot in Reticle Fit-Check.
  - **Then:** The preview overlays a `1.57"` diameter dot centered on the primary POA with a "Preview only — does not print" indicator, flags full occlusion against the `0.54"` inscribed outer diamond, and — because strict hollow-center clearance is unreachable at or above `5 yd` — offers a 1-click Offset Zero shortcut at `5 yd` (`0.31"` dot vs. `0.33"` compact Offset Zero inscribed outer diamond), labeled as reducing full occlusion to partial occlusion while preserving the `25 yd` zero.
- AE2. Multi-cell layout shrink triggers 1-up shortcut without nudging Direct Zero to Offset Zero
  - **Covers R3, R4, R5, R6.**
  - **Given:** Imperial mode, `10 yd` Direct Zero, `4-up` layout (`0.39"` inscribed outer POA diamond, `0.16"` inscribed hollow center).
  - **When:** The shooter selects the `2 MOA` dot (`0.21"` subtension).
  - **Then:** The reticle overlays only Target 1's POA, flags partial occlusion against `4-up`'s `0.16"` inscribed hollow center, offers a 1-click shortcut to switch to `1-up` layout (`0.23"` inscribed hollow center) without offering an Offset Zero switch, and clears cleanly once switched to `1-up`.
- AE3. Approximate iron front blade informational scale check with cell clipping
  - **Covers R2, R3, R4, R5.**
  - **Given:** Any active pistol target configuration (including `4-up` sheets where the blade width exceeds cell width).
  - **When:** The shooter selects the iron front sight blade preset.
  - **Then:** The preview renders an opaque rising front post from the primary cell's bottom border to POA at approximate `0.125"` / `26"` angular scale clipped to the primary cell, displays an explicit approximate disclaimer (plus a cell-bounds note if clipped), and suppresses red-dot occlusion warnings and closer-offset shortcuts.
- AE4. MPBR practical near zero, extended horizon stats, and Offset Zero safety
  - **Covers R7, R8, R9.**
  - **Given:** Imperial mode, `1.25"` sight height, `15 yd` Offset Zero shot at a `7 yd` target, and MPBR enabled at its default `±1.0"` tolerance.
  - **When:** The advisor evaluates the load and the shooter clicks "Apply recommended zero".
  - **Then:** The chart transiently expands its X-axis past `50 yd` to show the full dead-hold corridor, previews the practical rising near zero (not the conjugate `60+ yd` far zero) as a muted dashed curve, displays active versus recommended first-exit `[near .. far]` spans starting where the rising bullet enters `-1.0"` rather than `0 yd`, and clicking Apply updates `zeroDistanceYds` while keeping Offset Zero mode at the `7 yd` target distance (since the recommended zero exceeds `7 yd`), matches the trajectory card's `2nd Zero Crossing` stat to the reported conjugate far zero, and disables the button as "At recommended zero".
- AE5. Metric mode tolerances, ephemeral state, and PDF non-regression
  - **Covers R1, R7, R10, R12.**
  - **Given:** Metric mode with both Reticle Fit-Check and MPBR advisor active.
  - **When:** The shooter inspects the MPBR controls, exports a share link or JSON backup, and downloads a PDF.
  - **Then:** MPBR offers `±20 mm`, `±25 mm` (default), and `±40 mm` tolerances; share links, `localStorage`, and backups exclude workbench toggles; exported PDFs contain no reticle or MPBR graphics; and all `16` golden fixture pairs and `21` raster baselines pass unchanged.

### Scope Boundaries

- Printed PDF layout changes, opt-in larger printed POA marks, structural golden changes, and raster baseline changes are excluded; printed aiming-mark sizing waits for after Draw-Op v2 Convergence.
- Velocity sensitivity band (`±100 fps` / `±30 m/s`) overlay on the trajectory chart is excluded from this release and deferred as an optional follow-on.
- Saved-profile editing controls (`Update`, `Save as New`, `Rename`, `Revert`) and side-by-side "Compare Against Profile" overlays on the chart and holdover table are excluded from this release.
- Cross-card coupling between reticle selection and MPBR zero recommendations is excluded.
- Custom numeric MOA dot entry and shooter sight-radius or eye-relief inputs are excluded.
- Persisting reticle or MPBR UI selections into `TargetConfig`, `localStorage`, URL query links, or JSON backups is excluded.
- Rifle/PCC platform expansion and deferred ideation Options 3 and 5 are excluded.

### Dependencies / Assumptions

- **Completed dependency:** Builds on the pistol display-unit scale contract (`docs/plans/2026-12-05-2247-fix-display-unit-scale-contract-plan.md`, `ADR-015`) for Metric and Imperial chart axis scaling and distance bounds.
- **Iron front blade approximation:** Modeling the iron front sight as a `0.125"` blade at `26"` eye-to-front-sight distance is an approximation across handguns and shooter arm lengths; it is labeled approximate and used solely as a rising-post visual scale check rather than adding a sight-radius input.
- **MPBR near-zero discretization:** Optimal bore angle is solved directly against `+tolerance` and mapped to the practical rising near zero crossing rounded to the closest whole display unit (`1 yd` Imperial, `1 m` Metric) that stays within `+tolerance`, avoiding far-crossing discretization bias while keeping browser recalculation synchronous.
- **Implementation ordering preference:** Reticle Fit-Check and its 1-click fixes are priority #1; MPBR Zero Advisor is priority #2 and structurally independent so they can land as sequential units in one plan.

### Sources / Research

- `docs/ideation/2026-12-05-open-ideation.html` — Option 1 ideation framing (untracked machine-local artifact; remains untracked).
- `docs/plans/2026-12-05-2247-fix-display-unit-scale-contract-plan.md` — Completed Option 4 plan establishing `src/lib/displayScale.ts` and the `Depends on` relationship for Option 1.
- `src/components/TargetPreview.tsx` (`:162-224`) — Exact physical-inch SVG `viewBox` (`0 0 layout.pageWidthIn layout.pageHeightIn`) and existing `layout.layoutWarning` alert container.
- `src/lib/drawOps.ts` (`:510-517, :698-732, :790-826`) and `src/lib/targetLayout.ts` (`:220-231`) — Authoritative 45-degree POA diamond sizing (`0.38 * symbolScale` Direct, `0.3 * offsetScale` Offset with `0.78` compact scaling when `|poiY - poaY| < 0.65`, `symbolScale` `1.0 / 0.85 / 0.72`), shared identically by `classic-diamond` and `click-calibrated`.
- `src/components/TrajectoryChart.tsx` (`:15-48, :271-379`) — Current single-curve chart, axis scaling via `computeChartDistanceAxis`, hover crosshair, and quick stats strip.
- `src/lib/ballistics.ts` (`:246-407`) — Synchronous RK4 solver (`solveBallistics`, `solveZeroAngle`) producing `boreAngleRad`, `maxOrdinateIn`, `secondaryZeroYds`, and `curve`.
- `src/App.tsx` (`:53-63, :94, :117, :330-381`) — Root state, `updateConfig` routed through `resolveTemplateUiTransition`, lazy dynamic import of `./lib/pdfGenerator`, and card layout for preview and chart.
- `src/lib/storage.ts` (`:10-12, :129-350`) and `src/types/target.ts` (`:64-105, :156-162`) — Canonical `TargetConfig`, `localStorage`, URL query codec, and `BackupPayload` v1 boundaries left unchanged.
- `fidelity/baselines/` (`21` PNG baselines) and `src/lib/goldens/references/` (`32` text references across `16` fixtures) — Unchanged print-fidelity baseline inventory.
- `docs/requirements.md` (`:10-11, :52-55`) and `docs/decisions.md` (`ADR-012`–`ADR-015`) — Progressive-disclosure rules, One-Drawing parity, container raster oracle, and display-unit contract.

---

## Planning Contract

### Key Technical Decisions

- KTD1. Pure-TS reticle geometry & occlusion evaluator (`src/lib/reticleFitCheck.ts`). (session-settled: user-approved — chosen over putting subtension and layout-simulation math inside React components: keeps geometry pure, unit-testable, and isolated from `pdf-lib`.) Governs R2, R3, R4, R5, R6, R10, R11. Defines `RETICLE_PRESETS`, exact angular MOA subtension (`shootingDistYds * 36 * Math.tan(((moa / 60) * Math.PI) / 180)`), approximate iron blade (`(0.125 / 26) * shootingDistYds * 36`), 45-degree POA diamond inscribed flat-to-flat widths (`(2 * radius) / Math.SQRT2` matching `drawOps.ts` Direct `0.38 * s` / `0.16 * s` and Offset `0.3 * offsetScale` / `0.13 * offsetScale` where `compactOffset = Math.abs(cell.poiY - cell.poaY) < 0.65`, `offsetScale = compactOffset ? s * 0.78 : s`), dot visibility classification (`clear < inscribedHollow`, `partial >= inscribedHollow && < inscribedOuter`, `full >= inscribedOuter`), iron-blade informational exemption, and verified 1-click fix computation (`1-up` on partial/full when it improves occlusion; Offset Zero `>= 5 yd / 5 m` gated strictly to full occlusion with clear-first then full-to-partial fallback; combined `1-up + Offset Zero` fallback on multi-cell full occlusion when neither single-axis change eliminates full occlusion). Zero React or `pdf-lib` imports.
- KTD2. Pure-TS MPBR near-zero solver and extended-horizon simulator (`src/lib/mpbr.ts` + reusable RK4 helper in `src/lib/ballistics.ts`). (session-settled: user-approved — chosen over whole-unit brute-force sweeps across `1..150 yd` without near-crossing filtering: avoids far-crossing discretization bias while keeping browser recalculation synchronous.) Governs R7, R8, R9, R10, R11. Extracts and exports `simulateTrajectoryForAngle` in `src/lib/ballistics.ts` without changing `solveBallistics(config)` outputs. Solves optimal `boreAngleRad` monotonically via binary search so `maxOrdinateIn <= toleranceIn`, extracts its rising near zero crossing, picks the best whole display-unit rising near zero (`1 yd` Imperial / `1 m` Metric) staying within `+tolerance`, computes first-exit continuous dead-hold spans `[near .. far]` with mid-range `+tolerance` overshoot detection, computes the rounded recommended zero's conjugate far zero, extends the active curve and `Max Rise Above LOS` / `2nd Zero Crossing` stats across the extended `computeChartDistanceAxis` horizon (capped at the display holdover ceiling `200 yd` / `180 m`), and guards `applyPatch` so Offset Zero switches to Direct Zero whenever `recommendedZero <= activeTargetDistance`. Zero React or `pdf-lib` imports.
- KTD3. Golden-preserving `TargetPreview` overlay split (`src/components/ReticleFitCheckBar.tsx` + optional `reticlePreset` prop on `src/components/TargetPreview.tsx`). Governs R1, R3, R4, R5, R6, R10, R12. `TargetPreview` renders zero extra DOM/SVG nodes when `reticlePreset` is `undefined` or `'off'` so all `16` `.preview.txt` snapshots remain byte-identical. When active, renders `<defs><clipPath id="reticle-primary-cell-clip">` bounded to `layout.cells[0]` and overlays centered red-dot/circle-dot geometry or an opaque rising iron front post from `cell0.y + cell0.height` up to `cell0.poaY`. `ReticleFitCheckBar` renders inline inside the `Live 1:1 Target Preview` `<section>` in `src/App.tsx` above `<TargetPreview />`.
- KTD4. Inline MPBR Zero Advisor & clipped extended plot in `src/components/TrajectoryChart.tsx`. Governs R1, R7, R8, R9, R10, R11. Holds ephemeral `mpbrEnabled` (`false` default) and `mpbrToleranceId` (`'standard'` default = `±1.0"` / `±25 mm`), transiently switches plot curve, axis ticks, Y-axis bounds, and stats strip to the extended MPBR horizon when enabled, clips corridor and curves to `<clipPath id="trajectory-plot-clip">`, draws a muted dashed preview curve for the recommended zero when different, displays active vs. recommended spans plus conjugate far zero, and disables Apply as `"At recommended zero"` when matched.
- KTD5. Ephemeral workbench state & polite toast announcements in `src/App.tsx`. Governs R1, R6, R9, R10, R11. Keeps `reticlePreset` in `src/App.tsx` React state only (never in `TargetConfig`, `localStorage`, URL params, or `BackupPayload`) and routes all 1-click Apply callbacks through `updateConfig(patch)` (preserving `resolveTemplateUiTransition`) plus `announce(msg, true)`.

### High-Level Technical Design

```mermaid
flowchart TB
  App["App.tsx (ephemeral reticlePreset + updateConfig + announce)"] --> Bar["ReticleFitCheckBar.tsx"]
  App --> Preview["TargetPreview.tsx (optional reticlePreset)"]
  App --> Chart["TrajectoryChart.tsx (ephemeral mpbrEnabled + mpbrToleranceId)"]
  Bar --> ReticleLib["src/lib/reticleFitCheck.ts"]
  Preview --> ReticleLib
  ReticleLib --> Layout["src/lib/targetLayout.ts"]
  ReticleLib --> Ballistics["src/lib/ballistics.ts"]
  Chart --> MpbrLib["src/lib/mpbr.ts"]
  MpbrLib --> Ballistics
  MpbrLib --> Scale["src/lib/displayScale.ts"]
```

### System-Wide Impact & Risks

- `pdf-lib` lazy boundary (`src/lib/goldens/lazyBoundary.test.ts`) stays intact because `reticleFitCheck.ts`, `mpbr.ts`, `ballistics.ts`, and `displayScale.ts` import zero PDF modules, and `drawOps.ts` / `pdfGenerator.ts` are untouched.
- `previewGolden.test.ts` and `pdfGolden.test.ts` remain byte-identical because `TargetPreview` only adds overlay SVG markup when `reticlePreset` is non-`'off'`, while `previewGolden.test.ts` renders `<TargetPreview config={...} solution={...} />` with `reticlePreset` omitted.
- When a 1-click Apply switches layout or shooting distance while `Click-Calibrated Grid` is active, routing through `App.tsx`'s `updateConfig()` preserves `resolveTemplateUiTransition()` and recalculates click grid spacing automatically.

---

## Implementation Units

### U1. Create `src/lib/reticleFitCheck.ts` and unit test suite

- **Goal:** Implement pure-TS 1:1 reticle subtension math, inscribed `√2` POA diamond clearance classification, iron-blade informational scale check, and verified 1-click fix search (`1-up`, `>= 5 yd/m` Offset Zero gated to full occlusion, and combined `1-up + Offset Zero` fallback).
- **Requirements:** R2, R3, R4, R5, R6, R10, R11.
- **Dependencies:** None.
- **Files:** Create `src/lib/reticleFitCheck.ts`, `src/lib/reticleFitCheck.test.ts`.
- **Approach:** Define `RETICLE_PRESETS` and `computePoaDiamondMetrics(cell, isOffsetZero)` mirroring `src/lib/drawOps.ts` radii divided by `Math.SQRT2`. In `evaluateReticleFitCheck()`, exempt `'iron-blade'` (`status: 'informational'`, zero fixes); for dot presets, classify `clear` / `partial` / `full`, evaluate `1-up` improvement on `partial` or `full`, and run `findBestOffsetCandidate` strictly on `full` occlusion down to `5` display units (`5 yd` / `5 m`), falling back to `1-up + Offset Zero` on multi-cell sheets when neither single-axis fix eliminates full occlusion.
- **Patterns to follow:** `src/lib/displayScale.ts` (pure TS module with zero React/`pdf-lib` imports) and `src/lib/targetLayout.ts` (`computeTargetLayout`).
- **Test scenarios:**
  - Exact MOA subtension (`1 / 2 / 3.25 / 6 / 32 MOA`) and iron blade (`0.125"` @ `26"`) dimensions.
  - Inscribed `√2` diamond dimensions across Direct Zero, Offset Zero standard, Offset Zero compact, `1-up`, `2-up`, `4-up`, and `click-calibrated`.
  - Covers AE1: `25 yd` Direct Zero `1-up` with `6 MOA` dot -> `1.57"` full occlusion against `0.54"` inscribed outer, surfaces `5 yd` Offset Zero fallback (`0.31"` vs `0.33"` compact outer) labeled `reducesFullToPartial: true`, and applying yields `partial` while preserving `25 yd` zero.
  - Covers AE2: `10 yd` Direct Zero `4-up` with `2 MOA` dot (`0.21"`) -> `partial` against `0.16"` hollow, surfaces `1-up` shortcut (and NO Offset Zero shortcut), switching yields `clear`.
  - Covers AE3: Iron front blade -> `informational` status, `isApproximate: true`, zero occlusion alerts/shortcuts, `exceedsCellBounds: true` on `4-up` at `15 yd`.
  - Combined fallback on `25 yd` Direct Zero `4-up` with `6 MOA` dot -> surfaces combined `1-up + 5 yd Offset Zero` action; Metric `5 m` floor and boundary equality (`=== inscribedHollow` -> `partial`; `=== inscribedOuter` -> `full`).
- **Verification:** `npm test -- src/lib/reticleFitCheck.test.ts` passes.

### U2. Wire Reticle Fit-Check UI into `ReticleFitCheckBar.tsx`, `TargetPreview.tsx`, and `App.tsx`

- **Goal:** Add inline Reticle Fit-Check controls, non-printing 1:1 clipped SVG overlay on Target 1, occlusion readouts/1-click buttons, and polite toast announcements without mutating preview goldens.
- **Requirements:** R1, R2, R3, R4, R5, R6, R10, R11, R12.
- **Dependencies:** U1.
- **Files:** Create `src/components/ReticleFitCheckBar.tsx`; modify `src/components/TargetPreview.tsx`, `src/App.tsx`.
- **Approach:** Add optional `reticlePreset?: ReticlePresetId` to `TargetPreview.tsx`, returning identical markup when `undefined`/`'off'` and rendering `<clipPath id="reticle-primary-cell-clip">` + centered dot/ring or opaque rising iron post on `layout.cells[0]` when active. Render `ReticleFitCheckBar` inside the `Live 1:1 Target Preview` card in `src/App.tsx` backed by ephemeral `useState<ReticlePresetId>('off')`, routing Apply clicks through `updateConfig(patch)` and `announce(announcement, true)`.
- **Patterns to follow:** `src/components/TargetPreview.tsx` (`layoutWarning` alert styling and inch-space SVG `viewBox`) and `src/App.tsx` (`announce(..., true)` + `updateConfig`).
- **Test scenarios:**
  - Covers R12: Existing `src/lib/goldens/previewGolden.test.ts` (`16/16` fixtures) and `src/lib/goldens/lazyBoundary.test.ts` pass unchanged with `reticlePreset` omitted.
  - `npm run build` type-checks `ReticleFitCheckBar.tsx`, `TargetPreview.tsx`, and `App.tsx` cleanly.
- **Verification:** `npm test` and `npm run build` pass.

### U3. Extract reusable RK4 simulator in `src/lib/ballistics.ts` and implement `src/lib/mpbr.ts` + tests

- **Goal:** Solve optimal pistol MPBR bore angle and practical rising near-zero recommendation, first-exit `[near .. far]` spans with `+tolerance` overshoot detection, extended active-horizon simulation, and Offset Zero inversion safety.
- **Requirements:** R7, R8, R9, R10, R11.
- **Dependencies:** None (can proceed independently of U1–U2).
- **Files:** Modify `src/lib/ballistics.ts`; create `src/lib/mpbr.ts`, `src/lib/mpbr.test.ts`.
- **Approach:** Export `simulateTrajectoryForAngle` in `src/lib/ballistics.ts` sharing the exact RK4 integration loop without altering `solveBallistics(config)`. In `src/lib/mpbr.ts`, define `MPBR_TOLERANCES_IMPERIAL` (`±0.75"`, `±1.0"`, `±1.5"`) and `MPBR_TOLERANCES_METRIC` (`±20 mm`, `±25 mm`, `±40 mm`), binary-search `boreAngleRad` for `maxOrdinateIn <= toleranceIn`, select the best whole display-unit rising near zero staying inside `+tolerance`, compute first-exit spans via `computeFirstExitCorridorSpan`, derive conjugate far zero from the rounded recommended zero, extend `computeChartDistanceAxis` cleanly up to the holdover cap (`200 yd` / `180 m`), and set `switchesOffsetToDirect` whenever Offset Zero target distance is `>=` recommended zero.
- **Patterns to follow:** `src/lib/ballistics.ts` (`solveZeroAngle` / RK4 loop) and `src/lib/displayScale.ts` (`computeChartDistanceAxis`, `getDisplayBounds`).
- **Test scenarios:**
  - Default 9mm `124 gr` across all three Imperial tolerances recommends rising near zeros (`~9–13 yd`, never `54–104 yd` far zeros), peak `<= tolerance`, and conjugate far zero matches `solveBallistics` extended `secondaryZeroYds` after Apply.
  - Covers AE4: `1.25"` HOB, `15 yd` Offset Zero @ `7 yd` target, `±1.0"` tolerance -> `nearYds > 0`, extended horizon > `50 yd`, `applyPatch` preserves Offset Zero @ `7 yd`, and after applying `applyPatch`, `isAtRecommendedZero` is `true` and `activeSecondaryZeroYds` equals `recommendedFarZeroYds`.
  - Offset Zero inversion guard: `10 yd` Offset Zero with load whose recommended zero `<= 10 yd` -> `switchesOffsetToDirect: true`, switches to `zeroMode: 'direct'`.
  - Active-zero overshoot termination: `7 yd` zero at `±1.0"` sets `cappedByOvershoot: true` and stops `farYds` at first `+1.0"` breach without bridging to far island.
  - Covers AE5 (Metric): Metric tolerances (`±20 / ±25 / ±40 mm`), whole-meter near zero, and extended meter axis ticks.
- **Verification:** `npm test -- src/lib/mpbr.test.ts` passes.

### U4. Wire MPBR Zero Advisor & extended plot into `src/components/TrajectoryChart.tsx` and `src/App.tsx`

- **Goal:** Add off-by-default inline MPBR Zero Advisor controls, clipped corridor fill, recommended near-zero dashed preview curve, extended X/Y axis & stats strip, and explicit 1-click Apply button with toast feedback.
- **Requirements:** R1, R7, R8, R9, R10, R11.
- **Dependencies:** U3.
- **Files:** Modify `src/components/TrajectoryChart.tsx`, `src/App.tsx`.
- **Approach:** Add optional `onApplyZero` prop to `TrajectoryChart.tsx` with local `mpbrEnabled` (`false` default) and `mpbrToleranceId` (`'standard'` default). When enabled, render inline tolerance toggles, active vs. recommended `[near .. far]` spans (with overshoot note if capped), informational far zero, and Apply button (`disabled` as `"At recommended zero"` when matched). Switch chart SVG data to `mpbr.activeExtendedCurve` + `mpbr.extendedAxis`, expand `yMin`/`yMax` for tolerance & preview curve, clip corridor/curves with `<clipPath id="trajectory-plot-clip">`, and drive the stats strip from `mpbr.activeMaxOrdinateIn` / `mpbr.activeSecondaryZeroYds`. Keep `mpbrEnabled === false` rendering identical to current chart.
- **Patterns to follow:** `src/components/TrajectoryChart.tsx` existing SVG coordinate helpers, live pointer readout, and quick stats strip.
- **Test scenarios:**
  - `npm test` and `npm run build` pass with zero TypeScript errors.
- **Verification:** `npm test` and `npm run build` succeed cleanly.

### U5. Update repo docs and add Playwright end-to-end smoke coverage

- **Goal:** Verify AE1–AE5 end-to-end in Chromium inside the fidelity container (plus share-URL/PDF non-regression and lazy `pdf-lib` boundary) and sync project docs (`AGENTS.md`, `docs/architecture.md`, `docs/requirements.md`, `docs/decisions.md` `ADR-016`).
- **Requirements:** R1–R12 (full end-to-end verification and ADR documentation).
- **Dependencies:** U2, U4.
- **Files:** Modify `fidelity/browserSmoke.spec.ts`, `AGENTS.md`, `docs/architecture.md`, `docs/requirements.md`, `docs/decisions.md`.
- **Approach:** Add a dedicated Playwright test in `fidelity/browserSmoke.spec.ts` exercising Reticle Fit-Check defaults, AE1 (`25 yd` `6 MOA` -> `5 yd` Offset Zero partial fallback), AE2 (`10 yd` `4-up` `2 MOA` -> `1-up` clear), AE3 (iron blade rising post + no occlusion alert), AE4 (MPBR extended chart, dashed preview, Apply -> disabled `"At recommended zero"`, stats match), AE5 (Metric tolerances, URL share non-persistence, lazy `pdf-lib` PDF download). Update repo map and ADR-016.
- **Patterns to follow:** `fidelity/browserSmoke.spec.ts` existing `attachTrackers` and Metric/Click-Calibrated smoke tests; `docs/decisions.md` `ADR-014`/`ADR-015` format.
- **Test scenarios:**
  - Covers AE1–AE5 in headless Chromium (`npm run fidelity:all`) alongside all `21` zero-diff PDF raster baselines.
- **Verification:** `npm run fidelity:typecheck`, `npm run fidelity:all`, and local Docker healthcheck pass.

---

## Verification Contract

- `npm test` — all unit tests (including `reticleFitCheck.test.ts` and `mpbr.test.ts`), `16` `.pdf.txt` and `16` `.preview.txt` structural goldens, and `lazyBoundary.test.ts` pass.
- `npm run build` — `tsc -b` and `vite build` pass with zero errors.
- `npm run fidelity:typecheck` — Playwright & fidelity TypeScript check passes.
- `npm run fidelity:all` — all `21` PDF raster baselines match at `0` pixel diff and all Playwright browser smoke tests pass inside the `linux/arm64` container.
- `docker compose up -d --build`, `docker ps --filter name=zerosheet`, and `curl -sI http://localhost:8080/` — container `healthy`, HTTP `200 OK`.

---

## Definition of Done

- All Implementation Units (`U1`–`U5`) complete and all Verification Contract commands pass after the final edit.
- Zero mutations to `src/lib/goldens/references/*.pdf.txt`, `src/lib/goldens/references/*.preview.txt`, or `fidelity/baselines/*.png`.
- `docs/ideation/2026-12-05-open-ideation.html` remains untracked outside the PR.
- No dead-end or unused helper code left in the diff.
