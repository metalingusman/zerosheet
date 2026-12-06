---
title: Opt-In Printed Aiming-Mark Sizing (25 yd+ POA Marks) - Plan
type: feat
date: 2026-12-06
topic: printed-aiming-mark-sizing
artifact_contract: ce-unified-plan/v1
product_contract_source: ce-brainstorm
execution: code
---

# Opt-In Printed Aiming-Mark Sizing (25 yd+ POA Marks) - Plan

## Goal Capsule

- **Objective:** Enable pistol optic shooters zeroing at 25 yd+ on Direct Zero sheets to print an opt-in enlarged **POA** aiming mark that keeps `3.25–6 MOA` dots visibly framed on paper without guessing center or burning extra verification rounds, while leaving default `Standard` sheets untouched.
- **Means:** Orthogonal physical-size presets (`Standard`, `Large`, `XL (25 yd+)`) in Target Sheet settings across both Direct Zero templates with shared `poaGeometry` sizing/clamping, interior hollow grid continuity, and enlargement-first **Reticle Fit-Check** fixes (`KTD1`–`KTD5`).
- **Authority hierarchy:** Product Contract `R1`–`R13` and labeled `(session-settled: ...)` Key Decisions own product behavior; Planning Contract `KTD1`–`KTD5` own implementation mechanism within those bounds; `AGENTS.md` invariants (`72 pt/in`, emit-once 5-op stream, `0` diff pixels on `01`–`21` baselines) apply throughout. Product Contract unchanged during planning enrichment.
- **Execution profile:** Single pull request containing five dependency-ordered units (`U1`–`U5`), verified via Vitest, TypeScript/Vite build, pinned `linux/arm64` raster reftests + Playwright browser smoke, and local Docker container health check.
- **Stop conditions:** Stop if any existing `01`–`21` raster baseline shifts by `>= 1` pixel, if a settled product decision proves infeasible against `TargetLayout` / `DrawOp` invariants, or if `pdf-lib` leaks into the initial bundle.
- **Open blockers:** None (`Resolve Before Planning` is empty).

---

## Product Contract

### Summary

Add an opt-in aiming-mark size selector (`Standard`, `Large`, `XL (25 yd+)`) to Target Sheet settings that applies across both **Classic Diamond** and **Click-Calibrated Grid** Direct Zero sheets. Enlarged tiers render a bold high-contrast hollow-center diamond with bold outer axis brackets on `1-up`, scale proportionally within cell bounds on `2-up` and `4-up`, and hold at `Standard` whenever a sheet renders as Offset Zero (disabling the selector alongside a brief inline note while preserving any saved selection). **Reticle Fit-Check** evaluates live dot occlusion against the active aiming-mark dimensions and recommends enlarging the aiming mark first before falling back to a closer Offset Zero.

### Problem Frame

On ZeroSheet's current `1-up` Direct Zero sheet, the **POA** diamond measures `0.76"` tip-to-tip (`0.54"` inscribed flat-to-flat) with a `0.32"` tip-to-tip (`0.23"` inscribed flat-to-flat) hollow white center, and shrinks further on `2-up` (`0.85x`) and `4-up` (`0.72x`) layouts. Pistol optic shooters zeroing at `25 yd+` from a rest run common `3.25 MOA` (`0.85"` at `25 yd`) and `6 MOA` (`1.57"` at `25 yd`) dots that completely cover the standard outer diamond.

When the mark disappears behind the dot, shooters either guess where center sits and fire extra rounds to confirm group centering, or leave ZeroSheet to tape an orange paster onto a black Post-It note at `25 yd` so a dimmed dot has a wide dark frame to bracket against. **Reticle Fit-Check** already warns about this occlusion before printing, yet today it can only advise switching to `1-up` or stepping closer with Offset Zero—giving shooters who intentionally want a `25 yd` Direct Zero no on-sheet print remedy.

### Key Decisions

- **Orthogonal physical-size presets over angular auto-sizing or a separate template** — Fixed physical tiers (`Standard`, `Large`, `XL (25 yd+)`) keep aiming-mark size predictable on the `1"`/`25 mm` and click-calibrated grids, stay compatible with both existing Direct Zero templates, and avoid template proliferation (session-settled: user-directed — chosen over Distance-Coupled Angular Presets and Dedicated 25 yd+ Target Template: combines cleanly with Click-Calibrated grids and keeps physical sheet scale predictable; both alternatives remain documented below for downstream review). Governs R1, R2, R5.
- **Bold high-contrast hollow diamond for enlarged marks** — Enlarged tiers keep ZeroSheet's hollow-center diamond identity while widening the dark framing band, enlarging the hollow pocket, and adding bold outer axis brackets so dimmed `3.25–6 MOA` dots stay framed at `25 yd+` (session-settled: user-directed — chosen over lighter-ink Scaled Hollow Diamond and solid Dark Square Frame "Post-It + Paster" after visual sketch comparison: delivers high contrast around 6 MOA dots without abandoning the hollow diamond or heavy square ink blocks). Governs R4, R5, R7.
- **Three named presets (`Standard`, `Large`, `XL (25 yd+)`)** — Three tiers keep `Standard` unchanged, offer a lighter-ink intermediate tier (`Large`) for `2–3.25 MOA` dots and multi-up sheets, and provide full `25 yd+` framing (`XL`) without numeric unit-entry friction (session-settled: user-approved — chosen over a 2-state toggle and custom numeric input: balances ink discipline and 6 MOA reach with minimal UI complexity). Governs R1, R3, R5.
- **Direct Zero only across layouts; Offset Zero stays `Standard`** — Applying `Large`/`XL` across `1-up`/`2-up`/`4-up` Direct Zero while holding Offset Zero at `Standard` matches closer-range (`5–10 yd`) Offset confirmation and eliminates `POA`/`POI` and callout collisions without complex dynamic Offset packing (session-settled: user-approved — chosen over auto-clamping Offset Zero and 1-up-Direct-only: protects Offset legibility while preserving multi-up Direct usefulness). Governs R6, R8, R9.
- **Non-destructive Offset fallback** — Rendering `Standard` on Offset Zero leaves the user's saved `Large`/`XL` preset intact so toggling from Direct Zero to Offset confirmation and back restores their setting without re-selecting it. Governs R8, R9, R12.
- **Enlarge aiming mark before suggesting closer Offset Zero in Reticle Fit-Check** — On occluded Direct Zero sheets, recommending the smallest clearing/improving aiming-mark preset keeps shooters at their chosen `25 yd+` Direct distance and reserves Offset Zero fallback for cases where even `XL` stays fully occluded (session-settled: user-approved — chosen over side-by-side remedies and readout-only status: solves the print-side occlusion directly without steering shooters off 25 yd Direct Zero). Governs R10, R11.
- **Additive baselines and strict v1 compatibility** — Keeping `Standard` byte-identical, omitting it from shared URLs, and keeping `BackupPayload` at `schemaVersion: 1` avoids breaking existing saved profiles, links, backups, or the `21` committed **Raster baselines**. Governs R3, R12, R13.

### Alternatives Considered

Recorded alongside the chosen direction (Orthogonal Physical-Size Presets) so downstream `ce-doc-review` and multi-model reviews can weigh the rejected product mechanisms:

- **Distance-Coupled Angular Presets (MOA-Targeted Auto-Sizing):** Define enlarged tiers in angular units (for example, mid-width and wide MOA frames) so the diamond scales linearly in physical inches with Direct Zero distance to maintain constant apparent sight picture at `15 yd`, `25 yd`, or `50 yd`. Rejected because changing zero distance silently alters printed mark dimensions and toner load, makes alignment against the `1"`/`25 mm` grid harder to predict, and hits cell-bound clamping beyond `35–50 yd` anyway.
- **Dedicated "25 yd+ Bold Diamond" Target Template:** Introduce a third registered **Target template** dedicated to long-range pistol zeroing rather than adding an orthogonal size setting. Rejected because it forces a mutually exclusive choice against **Click-Calibrated Grid**, requires **Reticle Fit-Check** to switch templates to resolve occlusion, and fragments saved pistol profiles.

<!-- ce-section: work-relationships -->
### How This Work Fits Together

This plan owns **Opt-In Printed Aiming-Mark Sizing (25 yd+ POA Marks)** as a standalone feature. The surrounding areas below reflect the current understanding of adjacent ZeroSheet work rather than a committed roadmap, and later plans may revise, split, merge, or discard them.

- **Draw-Op v2 Convergence** (`docs/plans/2026-12-06-1106-refactor-draw-op-v2-convergence-plan.md`) — Completed prerequisite; this plan `Depends on` its unified 5-op **Draw-op stream**, shared **POA** diamond geometry module, and `linux/arm64` **Raster baseline** gate.
- **Pre-Print Reticle Fit-Check & MPBR Workbench** (`docs/plans/2026-12-06-0043-feat-fit-check-workbench-plan.md`) — Completed prerequisite; this plan `Builds on` its non-printing occlusion evaluator and 1-click fix bar to close the loop on printed mark sizing.
- **Wide-Holdover Footer Spacing Pass (`09-direct-wide-holdovers`)** — `Can proceed independently of` this plan; `Still to decide`.
- **Circular Target Templates & Scoped Clipping (e.g., NRA B-8 Repair Center)** — `Can proceed independently of` this plan; `Shares` the Target Template Registry and **Draw-op stream**; `Still to decide`.
- **Saved-Profile Editing & Profile Comparison** — `Can proceed independently of` this plan; `Shares` saved pistol profile persistence; `Still to decide`.
- **Multi-Page Range-Day Packets & Dry-Fire Bore-Laser Targets** — `Can proceed independently of` this plan; `Still to decide`.

### Requirements

**Aiming-mark presets & controls**

- R1. Target Sheet settings expose an opt-in aiming-mark size control with three named presets (`Standard`, `Large`, `XL (25 yd+)`) that defaults to `Standard`.
- R2. Aiming-mark sizing applies orthogonally across both **Classic Diamond** and **Click-Calibrated Grid** templates whenever Direct Zero is active.

**Printed mark geometry & layout fit**

- R3. Selecting `Standard` preserves existing Direct Zero **POA** diamond dimensions (`0.76"` tip-to-tip outer, `0.32"` tip-to-tip hollow), reference rings, alignment wings, and rendered output with zero visual change.
- R4. Selecting `Large` or `XL (25 yd+)` renders a bold high-contrast hollow-center **POA** diamond with bold outer axis brackets outside the diamond tips, omits both Direct Zero reference circles (`0.5"` and `1.0"` radius), preserves subtle underlying grid and center-axis lines inside the hollow pocket, and adds subtle light-knockout tick notches along the dark framing band at major grid/axis intersections so central inch and click-grid measurement remains usable.
- R5. On `1-up` Direct Zero sheets, `XL (25 yd+)` frames `3.25 MOA` (`0.85"`) and `6 MOA` (`1.57"`) dots at `25 yd` with at least `1.0 MOA` (`~0.26"`) of dark border per flat side (target geometry at least `~3.20"` tip-to-tip / `~2.26"` inscribed flat-to-flat outer and `~1.10"` tip-to-tip / `~0.78"` inscribed flat-to-flat hollow), while `Large` provides an intermediate lighter-ink tier (target geometry around `~1.90"` tip-to-tip / `~1.34"` flat-to-flat outer and `~0.80"` tip-to-tip / `~0.56"` flat-to-flat hollow) that clears `2 MOA` dots and frames `3.25 MOA` dots at `25 yd`.

| Preset (1-up Direct) | Target Outer Tip-to-Tip | Target Inscribed Outer Flat | Target Inscribed Hollow Flat | 2 MOA Dot at 25 yd (`0.52"`) | 3.25 MOA Dot at 25 yd (`0.85"`) | 6 MOA Dot at 25 yd (`1.57"`) |
| --- | --- | --- | --- | --- | --- | --- |
| `Standard` | `0.76"` | `0.54"` | `0.23"` | Partial (fills outer) | Full occlusion | Full occlusion |
| `Large` | `~1.90"` | `~1.34"` | `~0.56"` | Clear (inside hollow) | Partial (framed) | Full occlusion |
| `XL (25 yd+)` | `~3.20"` | `~2.26"` | `~0.78"` | Clear (inside hollow) | Partial (wide dark frame) | Partial (>= 1.0 MOA frame/side) |

- R6. On `2-up` and `4-up` Direct Zero layouts, `Large` and `XL (25 yd+)` scale proportionally with the layout's symbol scale and clamp to a safe fraction of the cell's printable span so outer grid lines and axis labels remain legible on Letter and A4 paper, including when the holdover table is enabled.
- R7. Enlarged aiming marks render identically between the live web preview and exact `72 pt/in` vector PDF export through the single **Draw-op stream**, honoring the printer-friendly B&W default and the red-dot-friendly Cyan **POA** High-Vis palette with a crisp hollow white center.

**Offset Zero protection**

- R8. Whenever a sheet renders as Offset Zero (`layout.isOffsetZero`), the rendered **POA** diamond always remains at `Standard` size so enlarged aiming marks never collide with the **POI** mark or callout tags.
- R9. Whenever a sheet renders as Offset Zero (`layout.isOffsetZero`)—whether `Standard`, `Large`, or `XL (25 yd+)` is stored—the aiming-mark preset control remains visible in a disabled state alongside a concise inline note stating that Offset Zero uses `Standard` aiming-mark sizing and preserves any saved `Large` or `XL (25 yd+)` selection for Direct Zero.

**Reticle Fit-Check integration**

- R10. **Reticle Fit-Check** evaluates live dot occlusion (`clear`, `partial`, `full`) against the active primary cell's rendered **POA** diamond dimensions for `Standard`, `Large`, and `XL (25 yd+)`.
- R11. When a Direct Zero sheet has `full` dot occlusion, **Reticle Fit-Check** evaluates `Large` then `XL (25 yd+)` on the active layout first, suppresses the standalone `Switch to 1-up` button whenever a same-layout enlarged preset eliminates full occlusion, pairs `1-up` with the smallest resolving preset only when the active multi-up layout cannot, and falls back to closer Offset Zero only when even `1-up` + `XL (25 yd+)` stays fully occluded; `1-up` partial occlusion remains advisory (preserving existing multi-up partial `Switch to 1-up` behavior), and on Direct Zero `1-up` partial occlusion whenever a larger aiming-mark preset is available, the advisory notice suggests trying `Large` or `XL (25 yd+)` before mentioning a manual Offset Zero.

**Persistence, sharing, & visual fidelity**

- R12. Aiming-mark size persists across saved pistol profiles, last-used config, URL query sharing (omitted from query parameters when `Standard`), and `BackupPayload` `schemaVersion: 1` export/import without breaking legacy stored profiles, shared URLs, or v1 backups that omit the field.
- R13. All `21` existing `linux/arm64` 150 DPI **Raster baselines** stay at `0` differing pixels, and enlarged aiming-mark rendering is locked by new additive golden matrix fixtures and baselines.

### Key Flows

```mermaid
flowchart TB
  Start["Shooter sets Direct Zero (e.g., 25 yd) + dot"] --> Eval["Reticle Fit-Check evaluates active POA size"]
  Eval -->|"Full occlusion on Direct"| FixCheck{"Does Large or XL eliminate full occlusion?"}
  FixCheck -->|"Yes"| Enlarge["1-click fix: apply Large or XL on active layout (+ 1-up only if needed)"]
  FixCheck -->|"No (even 1-up + XL full)"| OffsetFix["Fallback fix: suggest closer Offset Zero"]
  Enlarge --> RenderDirect["Render bold hollow diamond via Draw-op stream (preview + PDF)"]
  RenderDirect --> SwitchOffset["Shooter toggles to Offset Zero (5–10 yd confirm)"]
  SwitchOffset --> RenderOffset["Render Standard Offset POA + disable selector with inline note (keep saved preset)"]
```

- F1. Direct 25 yd+ zeroing with manual or Fit-Check enlargement
  - **Trigger:** Shooter configures a `25 yd` `1-up` Direct Zero sheet (Classic Diamond or Click-Calibrated) with a `3.25 MOA` or `6 MOA` dot.
  - **Steps:** **Reticle Fit-Check** flags full occlusion on `Standard` and offers a 1-click fix to `Large` or `XL (25 yd+)` (or the shooter selects a preset directly in Target Sheet settings); the preview and PDF stream update to the bold high-contrast hollow diamond with outer axis brackets and omit interior reference rings.
  - **Outcome:** The live preview shows the dot framed cleanly inside the dark diamond border, **Reticle Fit-Check** updates its occlusion verdict immediately, and the downloaded `72 pt/in` PDF matches the preview.
  - **Covers:** R1, R2, R4, R5, R7, R10, R11
- F2. Switching an enlarged Direct Zero profile to Offset Zero confirmation and back
  - **Trigger:** Shooter loads a saved pistol profile configured with `XL (25 yd+)` Direct Zero and switches Zero Mode to Offset Zero at `7 yd` or `10 yd` to print a confirmation sheet.
  - **Steps:** While the sheet renders as Offset Zero (`layout.isOffsetZero`), ZeroSheet keeps the rendered **POA** diamond at `Standard` Offset size, disables the aiming-mark preset control alongside a concise inline note explaining that Offset Zero uses `Standard` sizing, and retains `XL (25 yd+)` in config.
  - **Outcome:** `POA`, `POI`, and callout tags remain cleanly separated on the Offset sheet with no silent dead clicks, and switching back to Direct Zero re-enables the control and restores `XL (25 yd+)` automatically.
  - **Covers:** R8, R9, R12
- F3. Multi-up Direct Zero sizing with cell-bound protection
  - **Trigger:** Shooter uses a `2-up` or `4-up` Direct Zero sheet (Letter or A4, with or without holdover table) with `Large`, `XL (25 yd+)`, or full occlusion on `Standard`.
  - **Steps:** The layout scales any enlarged diamond by the layout's symbol scale and clamps it within a safe fraction of the cell span; on full occlusion, **Reticle Fit-Check** tries `Large` then `XL (25 yd+)` on the active multi-up layout first (suppressing standalone `Switch to 1-up` if same-layout enlargement resolves it) and pairs `1-up` only when the active layout cannot.
  - **Outcome:** Multi-up cells display noticeably bolder aiming marks without colliding with cell borders, outer grid lines, or axis labels, and Fit-Check avoids redundant layout/size buttons.
  - **Covers:** R6, R10, R11

### Acceptance Examples

- AE1. Default `Standard` parity and backward compatibility
  - **Covers:** R1, R3, R12, R13
  - **Given:** Any existing default or saved `TargetConfig`, shared URL, or `BackupPayload` `schemaVersion: 1` JSON that omits an aiming-mark size field.
  - **When:** The configuration loads, exports to PDF, or generates a shareable URL.
  - **Then:** Aiming-mark size resolves to `Standard`, the shareable URL omits the aiming-mark parameter, and all `21` existing `linux/arm64` **Raster baselines** produce `0` differing pixels.
- AE2. `25 yd` `1-up` Direct Zero framing under `XL (25 yd+)`
  - **Covers:** R4, R5, R7, R10
  - **Given:** A `1-up` Direct Zero sheet at `25 yd` set to `XL (25 yd+)` in either B&W or High-Vis mode.
  - **When:** Rendered in live preview, exported to PDF, and inspected with `3.25 MOA` (`0.85"`) and `6 MOA` (`1.57"`) dots in **Reticle Fit-Check**.
  - **Then:** Both `0.5"` and `1.0"` interior reference circles are omitted, bold outer axis brackets sit clear of the diamond tips, preview and PDF match through the **Draw-op stream**, and neither dot triggers `full` occlusion.
- AE3. **Reticle Fit-Check** prioritizes aiming-mark enlargement over Offset Zero
  - **Covers:** R10, R11
  - **Given:** A `1-up` Direct Zero sheet at `25 yd` on `Standard` with a `3.25 MOA` dot (`0.85"`, fully occluding `0.54"`).
  - **When:** **Reticle Fit-Check** evaluates the configuration and the shooter clicks its primary fix action.
  - **Then:** Fit-Check recommends enlarging to `Large` (the smallest preset whose outer diamond frames `0.85"`) rather than switching to closer Offset Zero, applies `Large` in one click while keeping Direct Zero at `25 yd`, and updates the occlusion readout from `full` to `partial`.
- AE4. **Reticle Fit-Check** falls back to closer Offset Zero when `XL` cannot clear full occlusion
  - **Covers:** R10, R11
  - **Given:** A `1-up` Direct Zero sheet at `50 yd` with a `6 MOA` dot (`3.14"`, exceeding `XL`'s `~2.26"` inscribed outer width).
  - **When:** **Reticle Fit-Check** evaluates the configuration.
  - **Then:** Because even `XL (25 yd+)` remains fully occluded, Fit-Check falls back to recommending a closer Offset Zero distance (matching existing full-occlusion fallback behavior).
- AE5. Non-destructive Offset Zero protection
  - **Covers:** R8, R9
  - **Given:** A Direct Zero sheet set to `Standard` or `XL (25 yd+)`.
  - **When:** The shooter switches Zero Mode to an Offset Zero distance with `>= 0.02"` offset (`layout.isOffsetZero`) and later switches back to Direct Zero.
  - **Then:** Offset Zero renders the `Standard` Offset diamond with clean `POA`/`POI` separation, disables the aiming-mark preset inputs alongside the concise inline note, and returning to Direct Zero re-enables the control and restores any saved `XL (25 yd+)` selection without user re-selection.
- AE6. `4-up` cell-bound clamping and Click-Calibrated compatibility
  - **Covers:** R2, R6, R7
  - **Given:** A `4-up` Direct Zero sheet on A4 with holdover table enabled, or a `1-up` **Click-Calibrated Grid** Direct Zero sheet, set to `XL (25 yd+)`.
  - **When:** Rendered in live preview and exported to PDF.
  - **Then:** Both templates render the enlarged diamond cleanly while preserving subtle interior grid/center-axis lines inside the hollow pocket and light-knockout major-grid ticks across the dark band; on `4-up` A4, the diamond and outer brackets clamp inside cell bounds so outer grid lines and axis labels remain unclipped and readable.

### Success Criteria

- At `25 yd` on a `1-up` Direct Zero sheet, `XL (25 yd+)` eliminates full occlusion for both `3.25 MOA` (`0.85"`) and `6 MOA` (`1.57"`) dots while preserving at least `1.0 MOA` (`~0.26"`) of visible dark border per flat side so an optics shooter can bracket a dimmed dot off a rest without mental center estimation or external Post-It/paster workarounds.
- All `21` committed `linux/arm64` 150 DPI **Raster baselines** remain at `0` differing pixels, and new additive fixtures pass both preview/PDF structural invariants and `0`-diff raster checks.
- Legacy `localStorage` entries, shared URLs, and `schemaVersion: 1` JSON backups import without migration errors or altered default behavior.
- Downstream `ce-doc-review` and `ce-plan` can evaluate the chosen approach (and the two documented alternatives) and author an implementation plan without inventing product behavior, layout rules, or Fit-Check priority.

### Scope Boundaries

- **Deferred for later:** Enlarged aiming marks on Offset Zero (including dynamic `POA`/`POI` separation packing); custom numeric aiming-mark widths (`in`/`mm`); distance-coupled angular (MOA) auto-sizing; non-diamond aiming shapes (dark square blocks, circular bullseyes); and separate long-range target templates.
- **Outside this plan's scope:** Changes to default `Standard` geometry or existing `21` raster baselines; rifle-only ballistic inputs (wind drift, Coriolis, spin drift); and the four independent backlog areas noted in `How This Work Fits Together`.

### Dependencies / Assumptions

- **Merged Draw-Op v2 pipeline (verified):** Both **Classic Diamond** and **Click-Calibrated Grid** templates route Direct Zero aiming marks through `src/lib/poaGeometry.ts` and `src/lib/drawOps.ts`, and `src/lib/reticleFitCheck.ts` reads `POA` metrics from `computePoaDiamondGeometry`.
- **Pistol-only progressive disclosure:** Aiming-mark sizing stays a single unobtrusive control inside Target Sheet settings and never blocks immediate zeroing with just Distance + Caliber/Weight.
- **B&W and High-Vis contrast:** Enlarged solid diamond fills in B&W (black) and High-Vis (Cyan **POA**, zero red) preserve a hollow white center large enough to avoid washing out dimmed red, green, or gold dots.

### Outstanding Questions

**Resolve Before Planning:** None.

**Deferred to Planning:**

1. Exact physical radii, bracket length/gap, interior hollow grid-line weight, and light-knockout tick dimensions for `Large` and `XL (25 yd+)` within R4–R5's targets, plus the exact cell-span clamp ceiling for `2-up`/`4-up` across Letter and A4 with holdover tables enabled (`R4`, `R5`, `R6`).
2. Exact `TargetConfig` field name, short URL query key/tokens, and omission rule when `Standard` (`R12`).
3. Exact additive fixture set in `src/lib/goldens/matrix.ts` and `fidelity/baselines/` (for example: `1-up` Direct B&W `XL`, `1-up` Click-Calibrated High-Vis `XL`, and `4-up` Direct `Large`/`XL`) to lock both templates, layouts, and color modes (`R13`).
4. Exact microcopy for the inline Offset Zero `Standard`-sizing note, the **Reticle Fit-Check** 1-click enlargement button, and the Direct Zero `1-up` partial-occlusion advisory text (`R9`, `R11`).

### Sources / Research

- `docs/decisions.md` (`ADR-016` reticle fit-check & sizing deferral; `ADR-017` Draw-Op v2 single 5-op stream + `linux/arm64` raster baselines).
- `docs/plans/2026-12-06-0043-feat-fit-check-workbench-plan.md` (existing `0.76"`/`0.54"`/`0.23"` diamond measurements, dot occlusion baselines, and Fit-Check fix flows).
- `docs/plans/2026-12-06-1106-refactor-draw-op-v2-convergence-plan.md` (Draw-Op v2 architecture and active backlog work relationships).
- `docs/solutions/logic-errors/poppler-150dpi-ulp-and-stroke-direction-aa.md` (150 DPI Poppler AA parity guidance for printed stroke/polygon geometry).
- `src/lib/poaGeometry.ts`, `src/lib/drawOps.ts`, `src/lib/targetLayout.ts`, `src/lib/targetTemplates.ts` (current Direct/Offset diamond geometry, reference circles, wings, layout `symbolScale`, and registered templates).
- `src/lib/reticleFitCheck.ts`, `src/components/ReticleFitCheckBar.tsx` (inscribed flat-to-flat occlusion classification and current 1-click fix actions).
- `src/types/target.ts`, `src/data/presets.ts`, `src/lib/storage.ts` (`TargetConfig`, `DEFAULT_CONFIG`, `localStorage` keys, URL query codec, `BackupPayload` `schemaVersion: 1`).
- `src/lib/goldens/matrix.ts`, `fidelity/pdfRaster.test.ts`, `fidelity/baselines/` (21 pinned `linux/arm64` 150 DPI raster baselines).


---

## Planning Contract

Product Contract preservation: **Product Contract unchanged** (`R1`–`R13`, `F1`–`F3`, `AE1`–`AE6`, and all `(session-settled: ...)` entries preserved verbatim).

### Key Technical Decisions

- KTD1. **Unified POA geometry constants and cell-span clamping in `src/lib/poaGeometry.ts`** — Define `AimingMarkSize = 'standard' | 'large' | 'xl'` and extend `computePoaDiamondGeometry` to accept `cell` dimensions (`width`, `height`, `symbolScale`, `poaY`, `poiY`), `isOffsetZero`, and `aimingMarkSize`. Keep `Standard` and `isOffsetZero === true` byte-identical to today (`0.38"`/`0.16"` Direct, `0.30"`/`0.13"` Offset) so `01`–`21` baselines cannot drift. Use `0.95"` outer / `0.40"` hollow (`1.90"` tip-to-tip / `1.34"` flat outer, `0.57"` flat hollow; bracket gap `0.09"`, length `0.28"`, stroke `2.4 pt`) for `Large` and `1.60"` outer / `0.55"` hollow (`3.20"` tip-to-tip / `2.26"` flat outer, `0.78"` flat hollow; bracket gap `0.11"`, length `0.34"`, stroke `3.0 pt`) for `XL (25 yd+)`, uniformly clamping total outer extent (`outerRadiusIn + bracketGap + bracketLen`) to `min(cell.width, cell.height) / 2 - 0.32` when scaled by `symbolScale` on tight cells. Governs `R3`, `R4`, `R5`, `R6`, `R8` (instantiates settled bold hollow-diamond and three-preset product decisions).
- KTD2. **Emit interior hollow grid lines, dark-band light-knockout ticks, and bold outer brackets as `LineOp`s in `layers.aiming`** — Because `PathOp` is a single closed polygon and `layers.aiming` paints after `layers.gridLines`, keep `poaDiamondOps` emitting exactly 2 `PathOp`s (outer dark diamond + inner white hollow diamond) so existing `pathOps.length === 2` invariants hold, omit Standard's `0.5"` and `1.0"` reference circles, `0.45"`–`0.75"` alignment wings, and `0.06"` micro-crosshair when `Large` or `XL` is active on Direct Zero, and emit clipped interior grid/axis `LineOp`s (`|dx| + |dy| <= hollowRadiusIn`) plus subtle white knockout tick `LineOp`s across the dark band at major grid/axis intersections strictly after the hollow white `PathOp`. Preserve existing IEEE-754 `pt()` grouping and bottom-to-top (`y1 > y2`) vertical stroke directions on every `LineOp` per `docs/solutions/logic-errors/poppler-150dpi-ulp-and-stroke-direction-aa.md`. Governs `R3`, `R4`, `R7`, `R13`.
- KTD3. **Shared `isSheetOffsetZero(config, solution)` predicate across layout, geometry, Fit-Check, and `TargetForm`** — Export `isSheetOffsetZero(config, solution)` from `src/lib/targetLayout.ts` (`zeroMode === 'offset'`, distance delta `> 0.05 yd`, and `|targetOffsetIn| >= 0.02"`) so `computeTargetLayout`, `TargetForm.tsx` (disabling the 3 aiming-mark radios and showing the `aria-describedby` inline note), and `reticleFitCheck.ts` cannot disagree at near-zero crossings (`docs/solutions/logic-errors/offset-zero-near-crossing-layout-collapse.md`). Governs `R8`, `R9`, `R10`.
- KTD4. **Enlargement-first full-occlusion evaluation ladder in `src/lib/reticleFitCheck.ts`** — Add `aimingMarkAction: ReticleFixAction | null` to `ReticleFitResult` and evaluate Direct Zero `full` occlusion in order: (1) presets strictly larger than `config.aimingMarkSize` (`large`, then `xl`) on the active `layoutMode` (suppressing standalone `oneUpAction` when same-layout enlargement eliminates `full`); (2) on multi-up when active layout fails, `single` at the active `config.aimingMarkSize` (`oneUpAction`) first, then `single` paired with strictly larger presets (`large`/`xl` as `combinedAction`, suppressing standalone `oneUpAction`); (3) closer Offset Zero fallback (`resolveFullOcclusionFix`) only when even `single` + `xl` stays `full` or when `layout.isOffsetZero` is already true. Keep `1-up` partial occlusion advisory while branching `ReticleFitCheckBar.tsx`'s Direct Zero partial notice by active preset (`standard` suggests `Large` or `XL (25 yd+)`, `large` suggests `XL (25 yd+)` only) before manual Offset Zero. Governs `R10`, `R11`.
- KTD5. **Backward-compatible `aimingMarkSize` storage, `am` URL key, and 4 additive `linux/arm64` raster fixtures** — Add `aimingMarkSize` defaulting to `'standard'` on `TargetConfig`/`DEFAULT_CONFIG`, validate via allow-list in `sanitizeConfig` (preserving `localStorage` keys and `BackupPayload` `schemaVersion: 1`), serialize as short URL param `am` (`large` / `xl`, omitted when `standard` matching `tpl`), and add four fixtures (`22`–`25`) in `src/lib/goldens/matrix.ts` covering `1-up` `Large` B&W, `1-up` `XL` B&W, `1-up` Click-Calibrated `XL` High-Vis Color, and `4-up` Metric A4 `XL` with holdover table. Governs `R1`, `R2`, `R12`, `R13`.

### High-Level Technical Design

```mermaid
flowchart TB
  Cfg["TargetConfig (aimingMarkSize: standard | large | xl)"] --> Form["TargetForm.tsx (disabled + note when isSheetOffsetZero)"]
  Cfg --> Storage["storage.ts (sanitizeConfig, URL ?am=, v1 backup)"]
  Cfg --> Layout["targetLayout.ts (isSheetOffsetZero + TargetCell width/height/symbolScale)"]
  Layout --> Poa["poaGeometry.ts (Standard / Large / XL + cell-span clamp + bracket geometry)"]
  Poa --> Draw["drawOps.ts (2 PathOps + clipped hollow grid LineOps + knockout band ticks + bold brackets)"]
  Draw --> Preview["TargetPreview.tsx (SVG)"]
  Draw --> Pdf["pdfGenerator.ts (72 pt/in PDF)"]
  Poa --> Fit["reticleFitCheck.ts (live metrics + Large/XL -> 1-up+Large/XL -> Offset ladder)"]
  Fit --> FitBar["ReticleFitCheckBar.tsx (1-click aimingMarkAction + Direct partial advisory)"]
```

### Assumptions

- Existing tests in `src/lib/reticleFitCheck.test.ts` and `fidelity/browserSmoke.spec.ts` that previously expected `25 yd` `6 MOA` Direct Zero to fall back directly to `5 yd` Offset Zero will be updated to assert the new `XL (25 yd+)` enlargement fix at `25 yd`, while keeping `50 yd` `6 MOA` coverage for Offset Zero fallback (`AE4`).
- No `CONCEPTS.md` glossary additions are needed because all domain terms (**POA**, **POI**, **Draw-op stream**, **Target template**, **Click-calibrated grid**, **Reticle fit-check**, **Raster baseline**) are already defined there.

### Risks & Mitigations

- **Subpixel AA drift on `01`–`21` baselines (`docs/solutions/logic-errors/poppler-150dpi-ulp-and-stroke-direction-aa.md`):** Guard by leaving the `Standard` branch in `poaGeometry.ts` and `drawOps.ts` mathematically untouched (exact `pt()` grouping, existing vertical `y1 > y2` directions) and verifying `0` diff pixels on all `21` existing PNGs via `npm run fidelity:raster`.
- **Tightest `2-up`/`4-up` Metric A4 cells (`2.9528"` height with holdover table):** Mitigated by `KTD1`'s `min(cell.width, cell.height) / 2 - 0.32` uniform clamp and locked by additive fixture `25-direct-xl-four-up-a4` plus visual PNG review.
- **Painter's order and `PathOp` invariant breakage (`docs/solutions/logic-errors/painters-order-gridlines-overwrite-masked-labels.md`):** Mitigated by `KTD2` emitting interior hollow grid lines and knockout band ticks as `LineOp`s inside `layers.aiming` after the hollow white `PathOp`, keeping `pathOps.length === 2` and `gridLines` -> `gridMasks` -> `gridLabels` Z-order intact.

### Deferred to Follow-Up Work

- Pre-existing PR #5 non-blocking cleanup residuals (`src/lib/goldens/pdfStream.ts` unused helpers and `src/lib/winAnsi.ts` NBSP regex literal) remain separate from this feature PR.

---

## Implementation Units

### U1. Aiming-Mark Config Type, Defaults, Storage, & URL Codec

- **Goal:** Add `aimingMarkSize` to `TargetConfig` with backward-compatible persistence across `localStorage`, URL sharing, and `BackupPayload` `schemaVersion: 1`.
- **Requirements:** `R1`, `R12` (`AE1`, `KTD5`)
- **Dependencies:** None
- **Files:**
  - Modify: `src/types/target.ts`, `src/data/presets.ts`, `src/lib/storage.ts`
  - Test: `src/lib/storage.test.ts` (catches missing defaults, unknown-value coercion, URL round-trip/omission, and legacy v1 backup import; misses visual rendering)
- **Approach:**
  1. Export `AimingMarkSize = 'standard' | 'large' | 'xl'` in `src/types/target.ts` and add `aimingMarkSize: AimingMarkSize` to `TargetConfig`.
  2. Default `aimingMarkSize: 'standard'` in `DEFAULT_CONFIG` (`src/data/presets.ts`).
  3. Update `sanitizeConfig` in `src/lib/storage.ts` to allow-list `'standard' | 'large' | 'xl'` with fallback `'standard'`.
  4. Update `encodeConfigToQuery` / `decodeConfigFromQuery` in `src/lib/storage.ts` to serialize `am` only when `aimingMarkSize !== 'standard'` and parse `am` back via the same allow-list.
- **Patterns to follow:** `templateId` / `tpl` omit-on-default handling in `src/lib/storage.ts`.
- **Test scenarios:**
  - Covers `AE1`: `sanitizeConfig` on a legacy object omitting `aimingMarkSize` resolves to `'standard'`, and invalid strings fall back to `'standard'`.
  - Covers `AE1`: `encodeConfigToQuery` omits `am` when `aimingMarkSize === 'standard'`, and round-trips `am=large` and `am=xl` cleanly via `decodeConfigFromQuery`.
  - Covers `AE1`: `parseBackupJson` imports a legacy `schemaVersion: 1` backup without `aimingMarkSize` and exports/re-imports a profile with `aimingMarkSize: 'xl'` intact.
- **Verification:** `npm test -- src/lib/storage.test.ts` passes with all existing and new tests green.

### U2. Shared POA Geometry, Cell-Span Clamping, & Draw-Op Stream Emission

- **Goal:** Implement `Large` and `XL (25 yd+)` bold hollow-diamond geometry, cell-span clamping, interior hollow grid continuity, light-knockout band ticks, and bold outer axis brackets in the single **Draw-op stream** while keeping `Standard` and Offset Zero untouched.
- **Requirements:** `R2`, `R3`, `R4`, `R5`, `R6`, `R7`, `R8` (`AE2`, `AE5`, `AE6`, `KTD1`, `KTD2`, `KTD3`)
- **Dependencies:** `U1`
- **Files:**
  - Modify: `src/lib/targetLayout.ts`, `src/lib/poaGeometry.ts`, `src/lib/drawOps.ts`
  - Test: `src/lib/drawOps.conformance.test.ts`, `src/lib/goldens/sheetInvariants.test.ts`, `src/lib/pdfGenerator.test.ts` (catches geometry parity between `poaGeometry` and `drawOps`, Z-order/5-op conformance, cell-bound clamping, and exact `72 pt/in` vector PDF export; misses pixel-level AA which `U5` verifies)
- **Approach:**
  1. Export `isSheetOffsetZero(config, solution)` in `src/lib/targetLayout.ts` and call it from `computeTargetLayout` (`KTD3`).
  2. Extend `PoaDiamondGeometry` and `computePoaDiamondGeometry(cell, isOffsetZero, aimingMarkSize)` in `src/lib/poaGeometry.ts` to compute `Standard` (unchanged), `Large`, and `XL` dimensions, outer bracket start/end/stroke metadata, and uniform clamping against `min(cell.width, cell.height) / 2 - 0.32` whenever `!isOffsetZero && aimingMarkSize !== 'standard'` (`KTD1`).
  3. Update Direct Zero aiming emission in `src/lib/drawOps.ts` (`emitCellOps`) so `Standard` emits the exact existing ops untouched, while `Large` and `XL`: omit Standard's `0.5"` and `1.0"` reference circles, `0.45"`–`0.75"` alignment wings, and `0.06"` micro-crosshair; emit the 2 `PathOp`s via `poaDiamondOps`; emit clipped interior hollow grid and center-axis `LineOp`s (`|dx| + |dy| <= hollowRadiusIn`) for both Classic and Click-Calibrated grid spacings; emit subtle white knockout tick `LineOp`s across the dark band at major grid/axis intersections; and emit the 4 bold outer axis bracket `LineOp`s (all verticals `y1 > y2` per `KTD2`).
- **Patterns to follow:** `computePoaDiamondGeometry` in `src/lib/poaGeometry.ts`, `CellOpLayers` Z-pass ordering and `pt()` helper in `src/lib/drawOps.ts`.
- **Test scenarios:**
  - Covers `AE1`: `Standard` Direct Zero and Offset Zero produce identical `DrawOp` streams to pre-change output (including both `0.5"` and `1.0"` reference circles on `1-up` Direct).
  - Covers `AE2`: `1-up` Direct `XL (25 yd+)` emits `3.20"` tip-to-tip outer (`~2.26"` inscribed flat) and `1.10"` tip-to-tip hollow (`~0.78"` inscribed flat), omits `0.5"` and `1.0"` circles, keeps `pathOps.length === 2`, and renders identical geometry across `TargetPreview` and `pdfGenerator`.
  - `1-up` Direct `Large` emits `1.90"` tip-to-tip outer (`~1.34"` inscribed flat) and `0.80"` tip-to-tip hollow (`~0.57"` inscribed flat), omits both reference circles, and emits bold outer brackets clear of the diamond tips.
  - Covers `AE5`: Offset Zero with `aimingMarkSize: 'xl'` renders exact `Standard` Offset geometry (`0.30 * offsetScale`).
  - Covers `AE6`: `4-up` Metric A4 Direct `XL` with holdover table clamps outer diamond + brackets inside `min(cell.width, cell.height) / 2 - 0.32` with zero out-of-bounds endpoints; Click-Calibrated `1-up` `XL` emits clipped interior click grid lines inside the hollow pocket and light-knockout ticks on major grid intersections while passing all Z-order conformance assertions.
- **Verification:** `npm test` passes for `drawOps.conformance.test.ts`, `sheetInvariants.test.ts`, and `pdfGenerator.test.ts`.

### U3. Reticle Fit-Check Enlargement-First Ladder & Partial Advisory Copy

- **Goal:** Wire `reticleFitCheck.ts` and `ReticleFitCheckBar.tsx` to read active aiming-mark dimensions, prioritize `Large`/`XL (25 yd+)` 1-click fixes on Direct Zero full occlusion before `1-up` or Offset Zero fallback, and update Direct Zero `1-up` partial-occlusion advisory copy.
- **Requirements:** `R10`, `R11` (`F1`, `F3`, `AE2`, `AE3`, `AE4`, `KTD4`)
- **Dependencies:** `U2`
- **Files:**
  - Modify: `src/lib/reticleFitCheck.ts`, `src/components/ReticleFitCheckBar.tsx`
  - Test: `src/lib/reticleFitCheck.test.ts` (catches occlusion classification across all 3 presets, `Large`/`XL` priority, `oneUpAction` suppression, multi-up combined fix, 50 yd Offset fallback, and partial advisory gating; misses full DOM click flow which `U5` smoke covers)
- **Approach:**
  1. Pass `config.aimingMarkSize` into `computePoaDiamondMetrics` (`src/lib/reticleFitCheck.ts`) so `poaInscribedHollowIn` and `poaInscribedOuterIn` reflect the active clamped diamond.
  2. Add `aimingMarkAction: ReticleFixAction | null` to `ReticleFitResult` and implement the `KTD4` full-occlusion escalation ladder on Direct Zero (`!layout.isOffsetZero`): presets strictly larger than `config.aimingMarkSize` on the active layout (suppressing standalone `oneUpAction`) -> multi-up `1-up` at active `config.aimingMarkSize` (`oneUpAction`) -> `1-up` paired with strictly larger presets (`combinedAction`, suppressing `oneUpAction`) -> Offset Zero fallback only when even `1-up` + `XL` stays `full`.
  3. Render `fit.aimingMarkAction` in `src/components/ReticleFitCheckBar.tsx` alongside existing fix buttons, and branch the `status === 'partial' && !fit.oneUpAction` Direct Zero advisory text by active preset (`standard` -> suggest `Large` or `XL (25 yd+)`, `large` -> suggest `XL (25 yd+)` only) before mentioning manual Offset Zero.
  4. Update existing `25 yd` `6 MOA` unit tests in `src/lib/reticleFitCheck.test.ts` to assert the new `XL (25 yd+)` priority and add dedicated `50 yd` `6 MOA` Offset fallback coverage.
- **Patterns to follow:** `ReticleFixAction` patch/announcement pattern in `src/lib/reticleFitCheck.ts` and primary button styling in `src/components/ReticleFitCheckBar.tsx`.
- **Test scenarios:**
  - Covers `AE2`: `25 yd` `1-up` Direct `XL (25 yd+)` classifies both `3.25 MOA` and `6 MOA` as `partial` (never `full`), and `2 MOA` on `Large` classifies as `clear`.
  - Covers `AE3`: `25 yd` `1-up` Direct `Standard` with `3.25 MOA` recommends `Large` (`aimingMarkAction`, `patch: { aimingMarkSize: 'large' }`), and `6 MOA` recommends `XL (25 yd+)`, with `offsetAction: null`.
  - Covers `AE4`: `50 yd` `1-up` Direct `Standard` with `6 MOA` (`3.14" > 2.26"`) falls back to closer Offset Zero (`offsetAction` populated, `aimingMarkAction: null`).
  - Covers `F3`: On `4-up` Direct `Standard`, when `Large`/`XL` on `4-up` eliminates `full` occlusion (e.g., `25 yd` `3.25 MOA`), `aimingMarkAction` is offered and standalone `oneUpAction` is suppressed; when `4-up` clamped `XL` still fails (`25 yd` `6 MOA`), `combinedAction` offers `1-up + XL (25 yd+)` rather than Offset Zero.
  - `1-up` partial occlusion triggers no 1-click enlargement button (no two-click nag loop) while preserving multi-up partial `Switch to 1-up` and gating the Direct Zero partial advisory suggestion on `!layout.isOffsetZero && config.aimingMarkSize !== 'xl'`.
- **Verification:** `npm test -- src/lib/reticleFitCheck.test.ts` passes with zero regressions.

### U4. TargetForm Aiming-Mark Selector & Offset Zero Disabled State

- **Goal:** Add the accessible `Standard` / `Large` / `XL (25 yd+)` aiming-mark selector to `TargetForm.tsx` Section 2 with disabled state and inline explanation whenever `isSheetOffsetZero(config, solution)` is true.
- **Requirements:** `R1`, `R8`, `R9` (`F1`, `F2`, `AE5`, `KTD3`)
- **Dependencies:** `U1`, `U2`
- **Files:**
  - Modify: `src/components/TargetForm.tsx`, `src/App.tsx` (verify `updateConfig` preserves `aimingMarkSize` across zero-mode/template transitions)
  - Test: Verified via TypeScript compile (`npm run build`) and Playwright end-to-end assertions in `U5` (`fidelity/browserSmoke.spec.ts`)
- **Approach:**
  1. Add a semantic `<fieldset>` titled `Aiming Mark Size` in `TargetForm.tsx` Section 2 (`Target Sheet & Print`) using the single-column radio-card stack (`Target Template` / `Sight Type` pattern) for `Standard` (`Default 0.76" diamond`), `Large` (`1.90" bold diamond · 2–3.25 MOA`), and `XL (25 yd+)` (`3.20" bold diamond · 3.25–6 MOA`).
  2. Compute `const isOffsetZero = isSheetOffsetZero(config, solution);` (`KTD3`). When `isOffsetZero` is true, set `disabled` on the radio inputs, apply muted disabled card styling, wire `aria-describedby="aiming-mark-size-note"` on the fieldset/inputs, and render the concise inline note stating Offset Zero uses `Standard` sizing (and noting that any saved `Large` / `XL (25 yd+)` preset is preserved for Direct Zero).
  3. Confirm `App.tsx` and `targetTemplates.ts` do not clear `aimingMarkSize` when toggling `zeroMode` or `templateId`.
- **Patterns to follow:** `Target Template` and `Sight Type` single-column radio-card stacks in `src/components/TargetForm.tsx`.
- **Test scenarios:**
  - Covers `AE5`: Selecting `XL (25 yd+)` on Direct Zero, toggling to Offset Zero (`10 yd` for `25 yd` zero) disables the 3 radio inputs and displays the inline note while preserving `XL`, and toggling back to Direct Zero re-enables the inputs with `XL (25 yd+)` still selected.
  - Near-crossing Offset Zero (`|targetOffsetIn| < 0.02"`, `isSheetOffsetZero === false`) keeps the aiming-mark selector enabled so UI and rendered sheet stay truthful.
- **Verification:** `npm run build` succeeds and Playwright smoke in `U5` exercises Direct -> Offset -> Direct transitions.

### U5. Additive Golden Matrix Fixtures, Raster Baselines, Browser Smoke, & Docs

- **Goal:** Lock enlarged aiming-mark visual fidelity with 4 additive `linux/arm64` 150 DPI raster baselines, update Playwright browser smoke coverage, and document `ADR-018` plus architecture/requirement updates.
- **Requirements:** `R3`, `R13` (`AE1`, `AE2`, `AE3`, `AE4`, `AE5`, `AE6`, `KTD5`)
- **Dependencies:** `U2`, `U3`, `U4`
- **Files:**
  - Modify: `src/lib/goldens/matrix.ts`, `fidelity/browserSmoke.spec.ts`, `docs/decisions.md`, `docs/architecture.md`, `docs/requirements.md`
  - Create: `fidelity/baselines/22-direct-large-bw.png`, `fidelity/baselines/23-direct-xl-bw.png`, `fidelity/baselines/24-click-xl-color.png`, `fidelity/baselines/25-direct-xl-four-up-a4.png`
- **Approach:**
  1. Add fixtures `22`–`25` to `ALL_RASTER_FIXTURES` in `src/lib/goldens/matrix.ts` (never mutating `01`–`21`).
  2. Run `npm run fidelity:update` in the pinned `linux/arm64` container to generate the 4 new PNG baselines, visually inspect all 4 PNGs (confirming bold diamond proportions, clean outer brackets, omitted circles, subtle hollow interior grid lines, light-knockout ticks, and unclipped `4-up` A4 labels) and confirm `git status` shows zero diffs on `01`–`21`.
  3. Update `fidelity/browserSmoke.spec.ts` so `25 yd` `6 MOA` asserts the `XL (25 yd+)` 1-click fix (plus `50 yd` `6 MOA` Offset fallback, Direct -> Offset disabled selector & restoration, and `?am=xl` URL round-trip).
  4. Run `npm run fidelity:all` (`fidelity:raster` + `fidelity:smoke`) to confirm `0` differing pixels across all `25` baselines and green Playwright smoke.
  5. Append `ADR-018` to `docs/decisions.md` and update `docs/architecture.md` (POA geometry & `?am=` URL codec) and `docs/requirements.md`.
- **Patterns to follow:** Existing `TEMPLATE_RASTER_FIXTURES` entries in `src/lib/goldens/matrix.ts`, two-step baseline refresh per `docs/solutions/logic-errors/update-goldens-self-compare-vacuous-green.md`, deferred `readAssetJsBodies()` in `fidelity/browserSmoke.spec.ts`.
- **Test scenarios:**
  - Covers `AE1`: `git diff -- fidelity/baselines/0*.png fidelity/baselines/1*.png fidelity/baselines/20-*.png fidelity/baselines/21-*.png` is empty and `npm run fidelity:raster` passes at `0` diff pixels across all `25` baselines.
  - Covers `AE2`–`AE5`: Playwright browser smoke verifies `25 yd` `6 MOA` -> 1-click `XL (25 yd+)`, `50 yd` `6 MOA` -> Offset fallback, Offset Zero disabled selector + inline note + Direct Zero restoration, `?am=xl` share URL reload, and lazy `pdf-lib` chunk boundary.
- **Verification:** `npm run fidelity:typecheck`, `npm run fidelity:all`, and local Docker container health check (`docker compose up -d --build`, `healthy`, HTTP 200) all pass.

---

## Verification Contract

| Gate | Command | Required Outcome |
| --- | --- | --- |
| Unit & invariant tests | `npm test` | All Vitest suites pass (`storage`, `poaGeometry`/`drawOps` conformance, `sheetInvariants`, `pdfGenerator`, `reticleFitCheck`) |
| Type-check & production build | `npm run build` | `tsc -b` and `vite build` exit `0` with `pdf-lib` kept in its lazy chunk |
| Fidelity harness type-check | `npm run fidelity:typecheck` | Zero TypeScript errors in `fidelity/` |
| Additive raster baseline generation (update-only) | `npm run fidelity:update` | Generates only `22`–`25` PNGs; `01`–`21` remain byte-unchanged; visual inspection confirms clean geometry |
| Pinned-container visual & browser smoke | `npm run fidelity:all` | `25/25` raster baselines pass at `0` diff pixels and all Playwright smoke tests pass |
| Container deployment check | `docker compose up -d --build && docker ps --filter name=zerosheet && curl -sI http://localhost:8080/` | Container `zerosheet` reports `healthy` and returns `HTTP/1.1 200 OK` |

---

## Definition of Done

- All five implementation units (`U1`–`U5`) are complete and verified against `R1`–`R13`, `F1`–`F3`, and `AE1`–`AE6`.
- All `21` pre-existing `linux/arm64` raster baselines (`01`–`21`) are untouched with `0` differing pixels, and the `4` new baselines (`22`–`25`) are visually inspected and pass `npm run fidelity:raster` at `0` differing pixels.
- `npm test`, `npm run build`, `npm run fidelity:typecheck`, `npm run fidelity:all`, and local Docker container health checks all pass.
- `docs/decisions.md` (`ADR-018`), `docs/architecture.md`, and `docs/requirements.md` reflect the shipped design.
- No abandoned experimental code, scratch PDFs, or `fidelity/test-results/` artifacts remain in the working tree.