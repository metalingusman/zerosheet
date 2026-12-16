---
title: Target Color Schemes - Plan
type: feat
date: 2026-12-15
topic: target-color-schemes
artifact_contract: ce-unified-plan/v1
product_contract_source: ce-brainstorm
execution: code
---

# Target Color Schemes - Plan

## Goal Capsule

- **Objective:** A shooter printing ZeroSheet targets picks a palette that makes fresh bullet holes and aiming marks instantly visible at the range, and picks aiming-mark colors that suit a red, green, or gold dot optic.
- **Means:** Two selection axes — a sheet scheme choice and an optic choice (color + contrast/match flavor) — feeding one merged palette shared by preview and PDF.
- **Product authority:** Chris Simpson.
- **Open blockers:** None.

---

## Product Contract

### Summary

Replace the two-mode B&W/High-Vis toggle with selectable print color schemes on two axes. The shooter picks a sheet scheme (B&W, High-Vis, Blackout, Heavy Line Art, Mid-tone) and separately declares their optic (none, red, green, or gold) with a contrast-or-match flavor that recolors the aiming diamond and POI mark. Every combination is valid, both selections save, share, and back up with the target, and the preview always shows exactly what prints.

---

### Problem Frame

At the range, the printed sheet fails the shooter three ways. New bullet holes do not stand out from the light gray grid and small dark marks on white paper. The aiming diamond and POI mark read weak against the grid, especially in poor light. Bright sun washes out the white sheet entirely. Today the app offers exactly two print modes and neither is aimed at that failure: B&W is printer-friendly but low-contrast, and High-Vis adds color accents without changing the white-sheet, gray-grid problem.

The optic mismatch is the second half of the pain. The current High-Vis palette deliberately avoids red so red-dot optics never wash out against the aiming point, which means green-dot and gold-dot shooters get no consideration, and red-dot shooters who *want* an aiming mark matched to their dot have no option at all.

---

### Key Decisions

- **Two selection axes, not a flat scheme lineup** (user-directed): sheet palette and optic are separate selectors, so "Blackout + green dot + match" is two picks instead of a curated entry per combination. Governs R1, R4, R5.
- **Ship three new sheet schemes alongside the existing two** (user-directed): Blackout, Heavy Line Art, and Mid-tone join B&W and High-Vis; the shooter chooses per target rather than one scheme winning. Governs R1.
- **Both contrast and match flavors exist per optic** (user-directed): contrast keeps the mark off the dot color, match prints the mark in the dot color. Governs R4, R5.
- **Contrast is the default flavor** — bet, accepted in synthesis confirmation; match is an explicit opt-in. Governs R5.
- **The red-avoidance invariant is amended, not deleted**: red appears on the printed sheet only when the shooter explicitly selects the red optic in match flavor. The red-dot-washout protection remains the default path. Governs R4, R9.
- **The optional non-printing preview reticle overlay keeps its own colors** and is outside the scheme system.

---

### Requirements

**Sheet schemes**

- R1. The app offers exactly five selectable sheet schemes: B&W and High-Vis (rendered as they are today), Blackout (dark sheet background with light grid and marks), Heavy Line Art (white sheet with bolder black grid and marks), and Mid-tone (light gray sheet background).
- R2. Every scheme keeps all print-scale invariants: true 1.00"/25 mm grid squares and the exact scale verification box; a scheme changes colors and line weights only, never geometry, the meaning of each weight, or line roles.
- R3. The final rendered aiming marks and POI mark — after any optic recolor — stay clearly distinguishable from the selected scheme's grid lines, sheet background, and text in every scheme × optic × flavor combination.

**Optic support**

- R4. The shooter declares an optic color of none (default), red, green, or gold; the aiming diamond and POI mark recolor per the declared optic, while grid, banner, table, and all other sheet elements follow the sheet scheme.
- R5. Each optic color (red, green, or gold) offers two flavors: contrast marks keep away from the dot color so the projected dot stands off the printed mark, and match marks print in the dot's own color. Contrast is the default flavor.
- R6. With optic none (the default), the aiming marks keep the sheet scheme's own colors and no flavor applies.

**Selection, persistence, sharing**

- R7. Scheme and optic selections save with the target config, travel in share links, and are included in JSON backup and restore like any other setting.
- R8. Existing saved configs, share links, and backups that predate this feature load without error: B&W or High-Vis maps from the old color mode, and the optic axis defaults to none.
- R9. Red is never printed unless the shooter explicitly selects the red optic in match flavor.

**Print verification**

- R10. Every scheme (and at least one optic-flavor combination per optic color) gains committed print-fidelity baselines, and the existing baselines for unchanged surfaces keep passing at zero differing pixels.
- R11. Before each new scheme's hues are committed to baselines, it is physically printed and checked at typical range distance for bullet-hole and aiming-mark visibility.

---

### Key Flows

- F1. Choosing a scheme and printing
  - **Trigger:** Shooter in the sidebar changes the sheet scheme or optic selection.
  - **Actors:** Shooter.
  - **Steps:** The live preview recolors immediately to the chosen palette; the shooter prints or exports the PDF, which renders from the same palette; the selections persist as the last config and are embedded in any share link generated afterward.
  - **Covered by:** R1, R4, R5, R7
- F2. Opening legacy content
  - **Trigger:** Someone opens an old share link, or reloads a saved config or backup made before schemes existed.
  - **Actors:** Shooter.
  - **Steps:** The target loads with the scheme mapped from the old color mode and the optic axis unset; nothing errors and nothing is silently recolored.
  - **Covered by:** R8

```mermaid
flowchart LR
  S[sheet scheme] --> P[merged palette]
  O[optic color + flavor] --> P
  P --> PV[SVG preview]
  P --> PDF[vector PDF]
```

The single palette source feeds both interpreters, so preview and print cannot diverge.

---

### Acceptance Examples

- AE1. Legacy config loads unchanged. **Covers R8.** Given a saved config or `cm` share-link value from before this feature, when it loads, then the sheet renders exactly as it does today (B&W or High-Vis) and the optic axis reads none.
- AE2. Match flavor prints the dot color. **Covers R5, R9.** Given optic red in match flavor, when the sheet renders, then the aiming diamond and POI mark are red; given optic red in contrast flavor, no red glyph appears anywhere on the sheet.
- AE3. Blackout shows the inverted sheet. **Covers R1, R3.** Given scheme Blackout, when the PDF renders, then the sheet background prints dark with light grid and marks, and the scale verification box stays exactly 1.00"/25 mm.
- AE4. Optic choice does not touch the sheet. **Covers R4.** Given scheme Mid-tone, switching optic between green and gold changes only the aiming diamond and POI mark; grid, banner, and table colors are identical between the two renders.

---

### Scope Boundaries

- Deferred for later: per-saved-profile (not per-target) scheme defaults; additional schemes beyond the five; tuning match/contrast hues per printer type.
- Outside this work: the optional on-screen reticle overlay keeps its current colors; no wind/lighting simulation; no changes to ballistic content, layout geometry, or the holdover table's data.
- Not a goal: replacing ink restraint as a principle — B&W remains the default and Blackout carries a stated ink cost the shooter accepts per print.

---

### Outstanding Questions

None blocking. All three planning-time deferrals are resolved in the Planning Contract: palette values (KTD3, KTD4 tables), sidebar placement and labels (U3), and fixture-matrix growth (KTD7, U4).

---

### Sources / Research

- `src/lib/drawOps.ts` — `SHEET_COLORS` is the existing per-mode palette record consumed by both interpreters; the scheme feature extends this mechanism.
- `src/lib/storage.ts` — color mode flows through URL (`cm`), localStorage last-config, and backup; R8's compatibility surface.
- `src/lib/goldens/matrix.ts` and `fidelity/baselines/` — the color-mode fixture dimension that R10 grows.
- `AGENTS.md` invariant 6 (red-dot contrast) and `docs/decisions.md` — the red-avoidance rule the amendment ADR updates.
- Direction sketch reviewed during brainstorm (machine-local, disposable): `/tmp/compound-engineering-501/ce-brainstorm-visual/color-schemes/screens/001-color-schemes.html` — if missing, the requirements above govern.
- `docs/solutions/logic-errors/painters-order-gridlines-overwrite-masked-labels.md` — mask rects must stay opaque and behind labels in stream order; the Blackout mask recolor (KTD3) keeps both properties.

---

## Planning Contract

Product Contract preservation: unchanged — no R/A/F/AE ID or meaning edits.

### Key Technical Decisions

- KTD1. **One palette axis per selector, legacy ids preserved.** `TargetConfig` gains `sheetScheme: SheetScheme`, `opticColor: 'none' | 'red' | 'green' | 'gold'`, and `opticFlavor: 'contrast' | 'match'`, replacing `colorMode`. `SheetScheme` keeps the stored ids `'bw'` and `'color'` (High-Vis retains the `'color'` id so existing localStorage configs, `cm` share links, backups, and the 36 raster fixtures all still resolve) and adds `'blackout'`, `'heavy'`, `'midtone'`. `sanitizeConfig` maps a legacy `colorMode` onto `sheetScheme` when `sheetScheme` is absent. (session-settled: user-directed — chosen over one flat scheme list: the two-axis model was the user's pick; implements the "Two selection axes" Key Decision, Governs R1, R4, R5)
- KTD2. **Single merged-palette resolver feeds the emit layer.** `src/lib/drawOps.ts` exports `resolveSheetColors(config)` returning one palette: the scheme base with optic overrides applied to `poaStroke`/`poaFill`/`poiStroke`. Every emitter (`emitHeaderOps`, `emitBannerOps`, `emitCellOps`, `emitFooterOps`, `emitNotesOps`, `emitClickCalibratedGridOps`) reads this instead of `SHEET_COLORS[config.colorMode]`. Because ops still carry resolved triplets, `TargetPreview.tsx` and `pdfGenerator.ts` stay value-free thin interpreters. (session-settled: user-directed — same decision; Governs R3)
- KTD3. **Blackout is a real dark sheet, not inverted marks.** Each palette gains a `sheetBg` token (white for B&W/High-Vis, `[0.13,0.14,0.16]` for Blackout, `[0.85,0.86,0.88]` for Mid-tone) and a `weightScale` (1 for every scheme except Heavy at 1.6). A new `emitBackgroundOps` prepends a full-page `sheetBg` rect to the stream, so preview and PDF both paint the sheet. Mask fills (`gridMasks`, `calloutMasks`, click-label pills, POI-circle interior) and the footer holdover table's data-cell fills and zero-column `tableZeroBg` move from `colors.white` to `colors.sheetBg` (or a scheme dark variant) so knockouts and table rows match the sheet — on Blackout the light ink pairs against dark cells, never white cells. The `white` token stays reserved for the hollow diamond center, the scale-box interior, and header-row text, preserving the invariant-6 hollow-center rule. Because Blackout/Mid-tone ink is light (or the sheet is gray), the scale-box border and quarter-inch ticks on non-white sheets draw with a fixed dark stroke (`[0.05,0.05,0.06]`) over the reserved white interior so the 100%-print verification stays dark-on-white. Blackout's hole visibility comes from fresh perforations exposing white paper through dark ink. Base hues: Blackout ink `[0.92,0.93,0.95]`, gridLine `[0.36,0.38,0.42]`, gridAxis `[0.64,0.67,0.72]`, gridBorder `[0.88,0.90,0.92]`, bannerBg `[0.18,0.20,0.23]`, tableHeaderBg `[0.06,0.07,0.09]`, muted `[0.70,0.72,0.76]`, bannerBorder `[0.30,0.33,0.38]`, tableZeroBg `[0.22,0.24,0.28]`, poaStroke/poiStroke `[0.88,0.90,0.92]`, poaFill `[0.92,0.93,0.95]`; Mid-tone ink `[0.03,0.03,0.04]`, gridLine `[0.60,0.61,0.65]`, gridAxis `[0.28,0.29,0.33]`, bannerBg `[0.94,0.95,0.97]`, with the remaining tokens (`gridBorder`, `bannerBorder`, `tableHeaderBg`, `tableZeroBg`, `muted`, `poaStroke`/`poaFill`/`poiStroke`) inheriting their B&W values — near-black marks and mid-gray support read on light gray; Heavy inherits B&W on every token except the two darker grid hues and `weightScale`. Governs R1, R2, R3, R11.
- KTD4. **Optic hues are a lookup keyed by optic × flavor × sheet brightness class.** Match prints the dot's own color on any scheme; contrast prints an off-dot hue with a darker variant for light sheets and a lighter variant for Blackout so marks stay visible on dark ink (R3). Each row's light-sheet entry lists stroke then fill (match rows repeat the triplet in both slots); the Blackout entry is the stroke/fill pair used when the sheet is dark. Brightness class is decided from the scheme's `sheetBg` relative luminance (0.2126R+0.7152G+0.0722B < 0.5 → dark), so Blackout alone is dark and a `drawOps.palette` test pins the classification of all five schemes.

  | Optic | Flavor | Light-sheet stroke/fill | Blackout stroke/fill |
  |---|---|---|---|
  | red | match | `[0.83,0.07,0.10]` | `[0.90,0.20,0.22]` |
  | red | contrast | `[0.03,0.48,0.62]` / `[0.05,0.58,0.72]` (proven High-Vis cyan) | `[0.40,0.86,1.00]` |
  | green | match | `[0.08,0.62,0.22]` | `[0.25,0.82,0.40]` |
  | green | contrast | `[0.75,0.16,0.50]` | `[0.97,0.50,0.82]` |
  | gold | match | `[0.86,0.62,0.04]` | `[0.95,0.75,0.25]` |
  | gold | contrast | `[0.10,0.30,0.72]` | `[0.50,0.68,1.00]` |

  Red appears only in the red-match row, so R9 holds structurally. The POI mark and its leader/tag take the same resolved mark color as the diamond. (session-settled: user-approved — chosen over match-as-default: contrast default preserves red-dot safety; Governs R4, R5, R9)
- KTD5. **Heavy Line Art is B&W at `weightScale: 1.6` on grid strokes.** The emitter multiplies grid-line, half-tick, axis-circle, and border stroke widths by `palette.weightScale`, and the aiming-diamond and POI-mark strokes scale with them so the scheme delivers R1's "bolder black grid and marks"; the white knockout band ticks that clear grid lines out of the aiming band scale by the same factor so widened rules never bleed through it. Darker grid hues (`gridLine [0.50,0.50,0.50]`, `gridAxis [0.22,0.22,0.22]`) make fresh holes read against the heavier rules. Weight hierarchy (axis > major > minor) is preserved by scaling all three uniformly, and scale-box geometry never sees the factor. Governs R2.
- KTD6. **Persistence stays additive within v1 schemas.** URL: `cm` keeps carrying the scheme (legacy `bw`/`color` values still decode); `oc` is emitted only when optic ≠ none, `of` only when flavor = match. Last-config and backup payloads gain the three optional fields; `schemaVersion` stays 1. `sanitizeConfig` clamps unrecognized values — scheme → `bw`, optic → `none`, flavor → `contrast` — so unknown input from any surface degrades to today's behavior. Governs R7, R8.
- KTD7. **Six new raster fixtures, 36 → 42 baselines.** New fixtures: `blackout`, `heavy`, `midtone` (default direct config), plus `red-match`, `green-contrast`, `gold-match` — one optic-flavor combination per optic color, covering both flavors across the set (R10). `green-contrast` rides `sheetScheme: 'blackout'` so KTD4's Blackout contrast column gets raster coverage; `red-match` and `gold-match` ride the default B&W config. Baselines are refreshed via the update-only container command after the U4 code lands. Governs R10.

### High-Level Technical Design

```mermaid
flowchart LR
  SS[sheetScheme] --> P[resolveSheetColors]
  OC[opticColor + opticFlavor] --> P
  P --> B[emitBackgroundOps sheet-bg rect]
  P --> E[band and cell emitters]
  B --> S[draw-op stream]
  E --> S
  S --> PV[SVG preview]
  S --> PDF[vector PDF]
```

One resolution point per config change; both interpreters consume the identical stream, so no per-surface overrides are possible.

### Assumptions

- The hue tables in KTD3/KTD4 are starting values fixed by direction, not final range-approved hues; R11's physical check happens during execution, and a failed check is handled by hue tuning plus baseline refresh, not a redesign.
- Mid-tone and Heavy are treated as light-sheet variants for the contrast-hue table (the lighter contrast variants apply only to Blackout).

### Sequencing

U1 (types + persistence) → U2 (palette engine) → U3 (UI) → U4 (fixtures + baselines) → U5 (docs). One PR; no part ships usefully alone.

---

## Implementation Units

### U1. Config model, persistence, and legacy mapping

- **Goal:** Sheet scheme and optic selections exist on `TargetConfig` and round-trip through URL, localStorage, and JSON backup with full legacy compatibility.
- **Requirements:** R6, R7, R8, F2; implements KTD1, KTD6.
- **Dependencies:** none.
- **Files:** `src/types/target.ts`, `src/lib/storage.ts`, `src/data/presets.ts`, `src/lib/storage.test.ts`
- **Approach:**
  1. Add `SheetScheme`/`OpticColor`/`OpticFlavor` types; replace `colorMode` with the three fields on `TargetConfig`; `DEFAULT_CONFIG` gets `sheetScheme: 'bw'`, `opticColor: 'none'`, `opticFlavor: 'contrast'`.
  2. In `sanitizeConfig`, map legacy `colorMode` → `sheetScheme` and clamp unknown values per KTD6.
  3. Encode/decode `oc` and `of` beside the existing `cm` param per KTD6; `cm` keeps emitting scheme values.
  4. Keep `colorMode` as a deprecated optional field on `TargetConfig` and sweep remaining references (presets, components) — components are rewired in U3; intermediate callers get a temporary `config.colorMode ?? config.sheetScheme` shim only if needed so `npm run build` stays green between U1 and U3, and U3 removes the field and shim.
- **Test scenarios** (in `src/lib/storage.test.ts`):
  - Covers AE1. A saved config containing only `colorMode: 'color'` loads as `sheetScheme: 'color'`, `opticColor: 'none'`.
  - URL round-trip: config with `sheetScheme: 'blackout'`, `opticColor: 'green'`, `opticFlavor: 'match'` survives encode→decode unchanged.
  - A legacy URL with `cm=color` and no `oc`/`of` decodes to optic none, flavor contrast.
  - `oc` and `of` are absent from encoded query strings when at defaults; `of` appears only with `match`.
  - Unknown `sheetScheme: 'neon'` clamps to `bw`; `opticColor: 'purple'` clamps to `none`; `opticFlavor: 'x'` clamps to `contrast`.
  - Backup merge and replace paths carry the three fields and still accept schemaVersion-1 payloads without them.
- **Patterns to follow:** existing clamp blocks in `sanitizeConfig` (storage.ts, the `layoutMode`/`colorMode` validations); `am` param's default-omission encoding.
- **Verification:** Full Vitest suite green; no existing storage test changed except where it asserted the old field name.

### U2. Palette engine: schemes, optic override, background op, weights

- **Goal:** The five schemes and optic×flavor overrides resolve to one palette per config and flow into the draw-op stream on both surfaces.
- **Requirements:** R1, R2, R3, R4, R5, R6, R9, AE2, AE3, AE4; implements KTD2, KTD3, KTD4, KTD5.
- **Dependencies:** U1.
- **Files:** `src/lib/drawOps.ts`, `src/lib/clickCalibratedGrid.ts`, `src/lib/drawOps.palette.test.ts`, `src/lib/goldens/sheetInvariants.test.ts`, `src/lib/drawOps.conformance.test.ts`
- **Approach:**
  1. Widen `SHEET_COLORS` to `Record<SheetScheme, Palette>`; add `sheetBg` and `weightScale` tokens with the KTD3 values; keep `bw`/`color` entries byte-identical so the 36 existing baselines stay pixel-perfect.
  2. Add the KTD4 override table and `resolveSheetColors(config)`; every emitter call site in `drawOps.ts` and the `colors` parameter into `emitClickCalibratedGridOps` switches to the resolved palette.
  3. Add `emitBackgroundOps` (full-page `sheetBg` rect) and prepend it in `emitTargetOps` — this makes the new rect the first op of every stream, so update the assertions that key off op position: `sheetInvariants.test.ts`'s first-line `#ffffff` page-rect expectation, its `renderedOpLines[0]` badge-width check, and its first-strokeless-`rect` badge lookup; and `drawOps.conformance.test.ts`'s `emitTargetOps`-equals-composed-emitters equality. The per-cell `cellOps[0]` slicing in the conformance mask-before-label checks is cell-scoped and unaffected.
  4. Replace mask fills (`gridMasks`, `calloutMasks`, click pills, POI-circle interior) with `sheetBg` per KTD3, and move the footer holdover table's data-cell fills and `tableZeroBg` off `white` per the same rule so light-ink table text never lands on white cells on Blackout; leave the hollow-diamond center, scale-box interior, and header-row text on `white`, and give the scale-box border/ticks the fixed dark stroke from KTD3.
  5. Multiply grid/border/tick, aiming-mark, POI-mark, and white knockout-band-tick stroke widths by `weightScale` at emission; leave text sizes, dash lengths, and scale-box geometry unscaled.
- **Technical design** (directional):
  ```
  resolveSheetColors(config):
    base = SCHEMES[config.sheetScheme]
    if config.opticColor == 'none': return base
    hue = OPTIC_TABLE[config.opticColor][config.opticFlavor][isDark(base) ? 'dark' : 'light']
    return { ...base, poaStroke: hue.stroke, poaFill: hue.fill, poiStroke: hue.stroke }
  ```
- **Test scenarios** (new `src/lib/drawOps.palette.test.ts`):
  - Each scheme resolves the expected `sheetBg`; `bw` and `color` palettes deep-equal their pre-change values.
  - `opticColor: 'red'` with `match` resolves the red match triplet onto diamond fill and POI stroke; with `contrast` resolves cyan and contains no red channel-dominant triplet anywhere in a rendered cell stream.
  - Covers AE4. With `sheetScheme: 'midtone'`, streams for green vs gold optics differ only in ops whose original color was a `poa*`/`poiStroke` token — grid, banner, footer triplets identical.
  - `weightScale` multiplies grid-line, aiming-mark, and knockout-tick widths by 1.6 on `heavy` and by 1.0 elsewhere; the knockout tick width is at least the largest scaled grid-line width for every scheme; dash patterns and text sizes unchanged between `bw` and `heavy`.
  - Every fixture config across all five schemes emits the page background rect as the first op.
  - R3 coverage: iterate all 35 scheme × optic × flavor combinations (five schemes × optic none plus red/green/gold × contrast/match) and assert every resolved mark stroke has relative-luminance separation ≥ 0.20 from that scheme's `sheetBg`, `gridLine`, and `gridAxis` tokens — including the Blackout-only lighter contrast hues and gold-match on Mid-tone.
  - The KTD4 brightness classification pins: `blackout` resolves dark; `bw`, `color`, `heavy`, and `midtone` resolve light.
- **Patterns to follow:** the existing 13-token `SHEET_COLORS` shape; the explicit Z-pass layer buckets in `drawOps.ts` (background ops land in `background` layers); `docs/solutions/logic-errors/painters-order-gridlines-overwrite-masked-labels.md` for mask-before-label ordering.
- **Verification:** `npm test` green including updated conformance/invariants tests; preview shows each scheme through the app.

### U3. Sidebar controls and preview sheet background

- **Goal:** The shooter picks scheme and optic/flavor in the sidebar, the preview recolors live, and the non-printing reticle overlay keeps its own colors.
- **Requirements:** R1, R4, R6, F1.
- **Dependencies:** U1, U2.
- **Files:** `src/components/TargetForm.tsx`, `src/components/TargetPreview.tsx`
- **Approach:**
  1. Replace the two-option Print Color radio grid with five options using labels "B&W (Printer-Friendly)", "High-Vis Cyan/Amber", "Blackout (Dark Sheet)", "Heavy Line Art", "Mid-Tone Gray" in the existing 2-column radio-card style; the `bw`/`color` ids stay wired unchanged. When Blackout is selected, show a one-line helper — "Prints the whole sheet dark; uses significantly more toner" — so the ink cost the Product Contract promises is actually stated.
  2. Add a "Dot Optic" fieldset below with radios None (default) / Red / Green / Gold, plus a Contrast (default) / Match sub-toggle rendered only when optic ≠ none, with a one-line helper — "Contrast keeps the mark off your dot's color; Match prints the mark in your dot's color" — so the red-match opt-in required by R9 is informed; selecting None ignores flavor per R6.
  3. Keep semantic markup (`fieldset`/`legend`, `label htmlFor`, native radios) per AGENTS.md invariant 7.
  4. In `TargetPreview.tsx`, remove the hardcoded white page rect so the `emitBackgroundOps` stream rect from U2 is the preview's only page fill (rendered like any other op — no palette value moves into the interpreter); leave the reticle overlay's hex values untouched.
- **Test expectation:** none — pure selector wiring and one background-color source; behavior is proven by U1's round-trip tests, U2's stream tests, and the browser scenarios below.
- **Verification (browser):** choosing each scheme recolors the preview instantly; choosing Red + Match shows a red diamond, Red + Contrast shows none; switching optic green→gold under Mid-tone moves only the marks; the Blackout toner helper and the optic flavor helper render when their option is selected; reticle overlay colors unchanged when enabled.

### U4. Fidelity fixtures, baselines, and print verification

- **Goal:** The matrix and committed baselines cover every new scheme and optic-flavor combination, and legacy surfaces prove unchanged.
- **Requirements:** R10, R11; implements KTD7.
- **Dependencies:** U1–U3.
- **Files:** `src/lib/goldens/matrix.ts`, `fidelity/baselines/`
- **Approach:**
  1. Add the six fixtures from KTD7 with descriptions matching the existing style.
  2. R11 execution gate — before any new baseline is committed: generate a sample sheet per new scheme (and the red-match and Blackout-optic combos), print, mount on a typical range backer, shoot or punch fresh holes, and check hole/mark visibility at typical range distance. A failed scheme gets hue tuning and a re-check until it passes.
  3. Only after the range check passes, refresh baselines exclusively via the update-only container command, visually review every new PNG against the scheme's intent (dark sheet light marks, heavier rules, gray sheet), then rerun raster comparison for 0 differing pixels.
  4. Confirm the 36 pre-existing baselines pass untouched (no accidental op-order or hue drift on `bw`/`color`).
- **Test scenarios:** structural fixture-count and id-uniqueness checks follow the existing matrix conventions; the raster reftest itself is the test — `Test expectation: none` for Vitest beyond the matrix's existing conformance sweep.
- **Patterns to follow:** fixture entries in `src/lib/goldens/matrix.ts`; the update-then-rerun discipline in AGENTS.md §5.2 (never `UPDATE_GOLDENS=1`).
- **Verification:** 42 baselines at 0 differing pixels; the physical range check (with fresh holes) passes for every new scheme before its baselines are committed — hue tuning and a re-check close any failure.

### U5. Invariant amendment and decision record

- **Goal:** Repository doctrine matches the amended red rule and the new scheme system.
- **Requirements:** R9.
- **Dependencies:** U1–U2 (final mechanism known).
- **Files:** `AGENTS.md`, `docs/decisions.md`
- **Approach:**
  1. Amend AGENTS.md invariant 6: red-dot protection remains the default (contrast/none paths never print red); red may appear only when the shooter explicitly selects the red optic in match flavor.
  2. Append an ADR to `docs/decisions.md`: schemes replace the two-mode toggle, the optic axis and flavor model, the amendment rationale, and rejected alternatives (flat scheme lineup, deleting the red rule).
  3. `CONCEPTS.md` already carries the Sheet scheme and Optic declaration entries; add a Flavor entry (contrast keeps the mark off the dot's color, match prints it in the dot's color, contrast is the default) so all three new concepts are documented, and adjust wording if implementation renames anything.
- **Test expectation:** none — documentation only.
- **Verification:** The ADR's mechanism matches the shipped KTDs verbatim; no surviving doc claims red is categorically banned from print.

---

## Verification Contract

| Gate | Command / method | Proves |
|---|---|---|
| Unit suites | `npm test` | U1 persistence/legacy, U2 palette + updated conformance/invariants |
| Typecheck + build | `npm run build` | zero TS errors across the config-field migration |
| Raster + smoke | `npm run fidelity:all` in the pinned container (after `npm run fidelity:update` for the six new baselines) | R10: 42 baselines, 0 differing pixels; unchanged surfaces intact |
| Container | `docker compose up -d --build`, health + `curl -sI http://localhost:8080/` | shipped artifact serves |
| Browser | `ce-test-browser` scenarios from U3 | F1 selection flow, live recolor, optic isolation |
| Physical | Printed samples shot/punched on a typical backer and checked at range (U4 step 2) | R11 passes before baselines are committed |

---

## Definition of Done

- All five schemes selectable and correctly rendered in preview and PDF; optic × flavor recolors only the aiming diamond, POI mark, and their tags/leaders.
- Legacy configs, `cm` links, and schemaVersion-1 backups load with today's visuals (AE1); red never prints outside red-match (AE2); Blackout prints dark with light marks and an exact scale box (AE3); optic switches leave sheet elements identical (AE4).
- `npm test`, `npm run build` green; 42 fidelity baselines at 0 differing pixels with the 36 originals byte-identical after the baseline refresh (git diff shows only the six new PNGs).
- AGENTS.md invariant 6 amended and the ADR appended; no dead shim or temporary compat code left from the `colorMode` → `sheetScheme` migration.
- The physical range-print result (fresh holes, typical backer) for each new scheme is recorded as a pass — with hue tuning and a re-check closing any failure — before its baselines ship.
