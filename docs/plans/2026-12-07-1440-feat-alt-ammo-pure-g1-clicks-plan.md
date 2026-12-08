---
title: Alt Ammo Estimated Clicks - Plan
type: feat
date: 2026-12-07
topic: alt-ammo-pure-g1-clicks
artifact_contract: ce-unified-plan/v1
product_contract_source: ce-brainstorm
execution: code
---

# Alt Ammo Estimated Clicks - Plan

## Goal Capsule

- **Objective:** A shooter switching to an alternate pistol load on a day with no time to fire a confirmation group sees a dial-click prescription for that load on screen and on the printed confirmation target, clearly labeled as an estimate to verify at the match, instead of "confirm live" with no number.
- **Means:** Lift the Pure G1 click suppression at the solver level and surface the G1-derived clicks as labeled estimates across the existing click surfaces.
- **Product authority:** This plan owns estimated optic dial clicks (and the estimated return-to-zero reminder) for the **Alt Ammo** mode's Pure G1 state only. Measured-mode click behavior, Direct Zero, and Offset Zero are untouched. Refining estimates from measured shot groups is not active scope.
- **Product Contract preservation:** Product Contract unchanged — the two Deferred-to-Planning questions are resolved as KTD2-KTD4 below.
- **Execution profile:** One PR. `ce-work` implements; shipping via the standard commit/PR flow.
- **Open blockers:** None.

---

## Product Contract

### Summary

Add estimated optic dial clicks to Alt Ammo mode's Pure G1 state (no measured shift entered). The same click surfaces that serve Measured mode — holdover table, printed footer, instruction banner, return-to-zero reminder — show clicks derived from the G1-predicted point of impact, visibly marked as estimates and paired with the existing barrel-time caveat.

---

### Problem Frame

A shooter with a pistol zeroed for a primary load (e.g. 9mm 135gr CSJ at 25 yd) often has to run a different load (e.g. 100gr frangible) for a match. When there is no time to fire a confirmation group beforehand, the shipped Alt Ammo mode predicts the alternate load's impact in inches but deliberately withholds the dial-click prescription until a measured shift is entered, showing `— (confirm live)` instead.

The shooter is left hand-converting inches to clicks at the bench, or re-zeroing both loads anyway. For the use case the feature exists for — a match day with no practice time — refusing the number is worse than giving a theoretical one: the shooter can dial the estimate, shoot the printed confirmation target, and correct from there.

---

### Key Decisions

- **Show estimated clicks in Pure G1 instead of withholding them** (session-settled: user-directed — chosen over continuing to withhold: a labeled theoretical click count with known uncertainty beats no number when no shots can be fired). Governs R1, R3.
- **Estimates appear on every surface Measured clicks appear, on screen and printed** (session-settled: user-directed — chosen over on-screen-only and table-only: the printed confirmation target taken to a match must carry the numbers). Governs R4.
- **Estimates render at the same precision and formatting as measured clicks, marked as estimates rather than rounded down or shown as ranges.** Ranges were rejected as speculative complexity — Measured mode is the accuracy path. Governs R2, R5.

---

### Requirements

**Estimated clicks in Pure G1**

- R1. In Alt Ammo mode with an optic click value active and no measured shift entered, ZeroSheet computes elevation dial clicks from the G1-predicted point of impact at each displayed distance instead of withholding them.
- R2. Every estimated click is distinguished from a data-backed measured click both visually and in the accessibility tree (the estimate marker is conveyed to assistive technology, not style- or glyph-only), and is presented together with a caveat that barrel-time and recoil-impulse differences still require live confirmation.
- R3. Estimated elevation clicks cover the holdover table rows and the shooting-distance temporary-click plus return-to-zero reminder; windage has no estimate in Pure G1 because no horizontal shift is modeled without a measured group.
- R4. The printed footer and instruction banner in Pure G1 show the same estimated elevation clicks and return-to-zero reminder as the on-screen workbench, replacing today's "clicks withheld" summary text.
- R5. Estimated clicks reuse the existing click formatting (signed direction, fractional clicks, dead-center rounding) with the estimate marker added.

**Preserved behavior**

- R6. Entering a measured shift replaces every estimate with the existing data-backed clicks unchanged; Measured and Extrapolated behavior is not modified by this work.
- R7. Direct Zero and Offset Zero sheets and controls are unchanged, and all print-fidelity baselines outside Alt Ammo Pure G1 fixtures remain pixel-identical; Alt Ammo Pure G1 baselines are refreshed to show the estimates. One added Alt Ammo Pure G1 fixture exercises the banner path (footer suppressed so dial and return-to-zero clicks surface in the instruction banner, with no measured shift), refreshed alongside the existing Pure G1 fixture, so every printed Pure G1 surface the estimates touch is visually checked.
- R8. With the optic click value set to none, Pure G1 continues to show holds only, with no clicks on any surface.

---

### Key Flows

- F1. Match-day dial-in with no shots fired
  - **Trigger:** Shooter has `9mm 135gr CSJ @ 25 yd` zeroed and must run `9mm 100gr frangible` at 10 yd without range time.
  - **Steps:** Shooter opens Alt Ammo mode with the pairing, leaves measured shift blank, reads the estimated elevation clicks at the shooting distance, dials them, and prints the 1:1 confirmation target.
  - **Outcome:** Screen and printed sheet both show the same estimated clicks and return-to-zero reminder, labeled as estimates with the barrel-time caveat; the confirmation target verifies the dial at the match.
  - **Covered by:** R1–R5.

- F2. Later calibration replaces estimates
  - **Trigger:** On a later day the shooter fires a group and enters the measured shift.
  - **Steps:** Shooter enters elevation at the test distance as today.
  - **Outcome:** Every estimate is replaced by the data-backed click prescription; the estimate marker and Pure G1 caveat disappear.
  - **Covered by:** R6.

---

### Acceptance Examples

- AE1. Pure G1 estimated clicks on screen and paper
  - **Covers R1, R2, R3, R4, R5.**
  - **Given** Alt Ammo mode with `9mm 135gr CSJ @ 25 yd` zeroed, `9mm 100gr frangible` at `10 yd`, a `1 MOA` optic, and no measured shift.
  - **When** the solution renders on screen and the PDF is generated.
  - **Then** holdover rows and the shooting-distance temporary-click plus return-to-zero reminder show G1-derived elevation clicks marked as estimates alongside the barrel-time caveat, no windage estimate is shown, and the printed footer and banner carry the same estimated numbers instead of "clicks withheld" text.

- AE2. Measured shift supersedes estimates
  - **Covers R6.**
  - **Given** the AE1 setup with a measured elevation shift entered at a test distance.
  - **When** the solution re-renders.
  - **Then** all clicks are the existing data-backed Measured/Extrapolated prescriptions for each distance, with no estimate marker and no Pure G1 caveat.

- AE3. No optic clicks configured
  - **Covers R8.**
  - **Given** the AE1 setup with click value set to none.
  - **When** the solution renders.
  - **Then** no clicks appear on any surface, matching today's behavior.

- AE4. Everything outside Alt Ammo Pure G1 is unchanged
  - **Covers R7.**
  - **Given** a Direct Zero sheet, an Offset Zero sheet, and an Alt Ammo sheet with a measured shift entered.
  - **When** each renders on screen and its PDF is generated.
  - **Then** output is identical to today's behavior and the print-fidelity baselines outside Alt Ammo Pure G1 fixtures remain pixel-identical.

---

### Scope Boundaries

**Deferred for later**

- **Refining estimates from measured shot groups:** the user's noted future direction — using group data beyond the single one-time measured shift the app already accepts — remains future work.
- **Camera / photo shot-group analysis** stays deferred under `docs/requirements.md` §5.

**Outside this work**

- **Confidence ranges or uncertainty bands** around estimated clicks (e.g. "2–4 UP"): rejected; Measured mode is the accuracy path.
- **Per-distance dial clicks in the Trajectory Chart:** the chart shows no dial clicks in Measured mode either, so it gains none here.
- **Windage estimates in Pure G1:** no horizontal prediction exists without a measured group.

---

### Dependencies & Assumptions

- **Existing sign conventions (`AGENTS.md` §4):** positive offset means impact HIGH (dial DOWN), negative means LOW (dial UP); estimates follow the same convention through the existing formatters.
- **Estimates inherit the G1 prediction's accuracy:** their direction depends on the modeled drag difference between the two loads, which is only as good as the published BC values — loose for frangible bullets. Planning should include a directional sanity check against a known load pairing before Alt Ammo Pure G1 raster baselines are refreshed.
- **Printed Pure G1 sheet content changes by design:** Alt Ammo Pure G1 raster baselines will differ and must be refreshed through the fidelity update workflow after intentional review.

---

### Outstanding Questions

**Resolve Before Planning**

- None.

**Deferred to Planning**

- None — both items (estimate marker wording/placement, revised Pure G1 caveat and banner copy) are resolved in the Planning Contract at KTD2-KTD4.

---

### Sources

- `docs/plans/2026-12-06-1621-feat-alternate-ammo-poi-prediction-plan.md` — the shipped Alt Ammo feature whose R4 decision (withhold clicks until measured) this plan reverses for Pure G1.
- `src/lib/ballistics.ts` — the single solver chokepoint that nulls clicks in Pure G1; lifting it feeds all surfaces.
- `src/components/HoldoverTable.tsx` and `src/lib/targetLayout.ts` / `src/lib/drawOps.ts` — the on-screen and printed surfaces that re-gate on the nulls and on `hasMeasuredShift`.
- `src/lib/ballistics.test.ts` and `src/lib/pdfGenerator.test.ts` — tests that pin the withheld-clicks behavior and must be updated.
- `docs/plans/2026-12-06-1357-feat-printed-aiming-mark-sizing-plan.md` — sibling Alt Ammo behavior untouched by this work.

---

## Planning Contract

### Key Technical Decisions

- KTD1. **Lift the suppression at the single solver chokepoint, elevation only.** `computeMeasuredClicks` (`src/lib/ballistics.ts:628-641`) returns `{elev: null, wind: null}` when `!hasMeasured`; relax the guard's elevation arm so Pure G1 computes `elev` from the alt trajectory's `pt.moa`/`pt.mrad` exactly as the main table's `clicksToZero` does (lines 556-561), while windage stays null when `!hasMeasured` (Pure G1 `obsWindIn` is 0, so there is no horizontal signal — R3). Alt rows, `shootingElevClicks`, and the `rtzElevClicks` negation (lines 674-678) then all flow from this one change; no surface re-derives estimates on its own. This is the clicks-bearing instantiation of the session-settled decision behind R1/R3 (`session-settled: user-directed` — chosen over per-surface gating: one lifted guard cannot drift across five consumers).
- KTD2. **One shared estimate marker, ASCII-safe on print (resolves the deferred marker question).** Add an estimate variant to `formatClickAdjustment` (`src/lib/units.ts:175-188`) that prefixes `~` to the identical signed text (`~3.5 U`, compact `~3.5U`); every surface calls the same variant so table, RTZ bar, footer, and banner can't disagree (R5). `≈` is off the table for print: `sanitizePdfText` (`src/lib/winAnsi.ts`) silently strips U+2248, which would render in the SVG preview and vanish from the PDF — a preview/print divergence the raster gates would only catch by luck. When the estimate rounds to dead-center, the marker wraps the zero (`~0`, and the RTZ bar's dead-on string keeps the marker): a Pure G1 zero is still an estimate (R2). Instantiates the session-settled formatting decision behind R2/R5 (`session-settled: user-approved` — chosen over ranges and rounded display: one formatter, one marker, everywhere).
- KTD3. **Accessibility via shared word-in-text, no new live region (resolves the deferred marker-placement question).** On screen the marker reaches assistive technology through a Pure G1 column-header variant (`Dial Clicks (est.)`), cell `aria-label` text naming the value as estimated, and the RTZ basis badge gaining an `Estimated` variant — the repo's existing word-in-text badge precedent (`Measured`/`Extrapolated` pills). The rewritten Pure G1 `role="note"` caveat (KTD4) carries the barrel-time sentence (R2). No new `aria-live` region: basis transitions are unannounced today, and per-cell visually-hidden suffixes would spam verbosity.
- KTD4. **Rewrite every stale copy surface in the same change.** After the lift these strings are factually wrong and must change together: the HoldoverTable Pure G1 note ("withheld … until you enter a measured group shift"), the TargetForm Pure G1 hint and the "Enter actual paper POI vs POA to **unlock** optic dial & RTZ clicks" promise (`src/components/TargetForm.tsx:857-886`), the printed footer summary line (`src/lib/targetLayout.ts:488-491`) and Pure G1 banner secondary text (line 382), and the App.tsx measured-shift invalidation toast (line 103 — "use the Pure G1 estimate" now means numbers appear immediately). The RTZ bar gate relaxes from `hasMeasuredShift` to `hasClicks` (elevation-only parts), so clearing a measured shift returns the shooter to marked estimates with the badge and caveat restored — no silent provenance change.
- KTD5. **The banner keeps its 0.02-inch shift gate; table and banner may legitimately differ below it.** `showBannerClicks` (`src/lib/targetLayout.ts:255-262`) requires `altShiftMag >= 0.02`; keep that gate for Pure G1 as for Measured. In the thin band where the table shows a small estimate but the banner stays on its no-Dial line, that is stated behavior, not a defect. New fixture 31 must be configured so the Pure G1 predicted shift exceeds 0.02" — otherwise the banner path it exists to check renders nothing (vacuously green).
- KTD6. **Explicit 0/0 measured shifts stay Measured.** `hasActiveMeasuredShift` uses a finite-number test (`src/lib/ballistics.ts:449-457`) so an entered 0/0 shift is data-backed dead-on, not Pure G1; implementation must not "simplify" it into the estimate path or it would strip the marker from a real measurement (R6). Pinned by the existing test at `ballistics.test.ts:~288`.

### High-Level Technical Design

One flag, four surfaces, two interpreters — the lift changes one solver output and every consumer follows without independent gating (the shape of the past offset-zero divergence defect, inverted):

```mermaid
flowchart LR
  S[computeMeasuredClicks\nelev lifts in Pure G1] --> T[HoldoverTable rows + RTZ bar]
  S --> L[targetLayout gates:\nshowFooterClicks / showBannerClicks\nscoped to alt && !hasMeasuredShift]
  L --> O[drawOps stream\nno new values]
  O --> V[SVG preview]
  O --> P[PDF via pdf-lib]
  T -.same marker via formatClickAdjustment variant.-> L
```

Print geometry consequence: lifting `showFooterClicks` moves Pure G1 footers from the 3-row (1.14/1.32") to the 4-row (1.38/1.66") ladder (`targetLayout.ts:243`), and lifting `showBannerClicks` moves the table-disabled banner from 0.44" to 0.58" (line 266). Both shifted geometries must be raster-checked — fixture 26 covers the footer ladder (`includeHoldoverTable: true`), new fixture 31 the banner ladder.

### Assumptions

Resolved from repo evidence without user confirmation (pipeline run); flagging any for a different answer only costs a copy/marker swap:

- The on-screen marker is the same `~` prefix as print rather than an "Est." badge, so the two interpreters never diverge visually; screen readers get words via header/`aria-label`/badge (KTD2, KTD3).
- The invalidation toast and TargetForm unlock copy get reworded rather than left as-is (KTD4).
- A Pure G1 estimate rounding to 0 keeps its marker (KTD2).

### Sequencing

U1 (solver + shared marker formatter) lands first and is the only upstream dependency; U2 (screen) and U3 (print) both read U1's output and the formatter it lands, and are independent of each other; U4 (fixtures/baselines) requires U3's string and gate changes; U5 (docs) lands alongside.

---

## Implementation Units

### U1. Solver: Pure G1 elevation clicks from the lifted chokepoint

- **Goal:** Alt Ammo Pure G1 solutions carry non-null estimated elevation clicks (rows, shooting distance, RTZ) with windage still null.
- **Requirements:** R1, R3, R5, R6 (via KTD6 pin), AE1, AE2.
- **Dependencies:** None.
- **Files:** `src/lib/ballistics.ts` (`computeMeasuredClicks` elevation arm), `src/types/target.ts` (update the `clicksToZero`/`windageClicksToZero` doc comments — windage stays "null if clicks disabled or Pure G1"; elevation becomes null only when clicks disabled), `src/lib/ballistics.test.ts` (flip the `:168` "clicks withheld" test), `src/lib/units.ts` (estimate variant of `formatClickAdjustment` per KTD2 — the one shared formatter every later surface consumes).
- **Approach:** KTD1 exactly — relax only the `!hasMeasured` elevation arm. `reticleFitCheck.ts` mirrors the basis expression but consumes no clicks; leave it alone. Also land the KTD2 formatter variant here (prefix `~`, ASCII-safe, dead-center `~0`) so U2 and U3 stay independent while reading one marker source.
- **Test scenarios:**
  - Pure G1 rows: `clicksToZero` non-null for every row; `windageClicksToZero` still null for every row; `shootingElevClicks` non-null; `rtzElevClicks === -shootingElevClicks`.
  - Directional sanity check (gate before U4 baseline refresh): for the `135gr CSJ @ 25 yd → 100gr frangible @ 10 yd` pairing, the estimated click direction matches an independent hand calculation from published drop data for both loads; record both numbers in the PR. A mismatch stops for re-analysis, not a baseline refresh.
  - Measured and Extrapolated fixtures/tests unchanged; explicit 0/0 shift still basis `measured` (KTD6).
  - Formatter (KTD2): estimate variant emits `~3.5 U` and wraps dead-center as `~0`; measured-path output byte-unchanged.
  - Click value `none`: all elevation clicks still null (R8).
  - Vacuous-green guard: the flipped assertions must fail against pre-change code (run old test expectations against new code and vice versa, per the `update-goldens-self-compare-vacuous-green` learning).
- **Verification:** `npm test` green.

### U2. On-screen: estimated clicks in table, RTZ bar, and form copy

- **Goal:** Screen surfaces show marked estimates with the rewritten caveat; no stale "withheld/unlock" promises.
- **Requirements:** R2, R3, R5, R6, AE1, AE2; flows F1, F2.
- **Dependencies:** U1.
- **Files:** `src/components/HoldoverTable.tsx` (cell render `:327-344`, RTZ bar gate `:37-45` + badge `:173-188`, note `:164-171`, stacked-table cell labels driven from the header text), `src/components/TargetForm.tsx` (hint + unlock copy `:857-886`), `src/App.tsx` (toast copy `:103`), `fidelity/browserSmoke.spec.ts` (`:520`, `:538` flip; `:549` stays as the marker-leak guard).
- **Approach:** KTD2/KTD3/KTD4. Table cells render elevation alone with windage null (matching measured rows without wind shift — no partial `—` windage placeholder). Dead-center rows show `~0`. Header variant and `aria-label` per KTD3 — the header variant must also drive the stacked-table cell labels (the `data-label` attributes the container-query CSS renders), so the estimate marker reaches assistive technology in the narrow-viewport stacked layout too.
- **Test scenarios:**
  - Pure G1 cell shows `~<value> UP/DN` with the word "estimated" in the accessibility tree (header variant / aria-label); measured rows show unmarked values; measured rows never carry the marker.
  - RTZ bar in Pure G1: `Dial ~x.x U` + RTZ part, badge reads `Estimated`; gate no longer requires `hasMeasuredShift`.
  - Dead-center estimate renders `~0`, not bare `0`.
  - Smoke: `browserSmoke.spec.ts` asserts the estimated text appears in Pure G1 and never on measured rows.
- **Verification:** `npm test`, `npm run build`.

### U3. Print: footer, banner, and geometry ladders for Pure G1 estimates

- **Goal:** Printed Pure G1 sheets carry the same estimated clicks and return-to-zero line as screen, with replaced summary strings.
- **Requirements:** R2, R4, R5, R7 (string scope), AE1; flow F1.
- **Dependencies:** U1 (the shared `~` estimate formatter in `src/lib/units.ts` lands with the solver unit, so U3 builds against U1 alone).
- **Files:** `src/lib/targetLayout.ts` (`showFooterClicks:235`, `showBannerClicks:255-262`, footer labels `:462-486`, footer summary `:488-491`, banner secondary `:382` — the lift is scoped to `isAltAmmo && !hasMeasuredShift` branches only), `src/lib/pdfGenerator.test.ts` (rewrite `:379` test; reuse the `widthOfTextAtSize` proof at `:503-516`).
- **Approach:** KTD2 (ASCII marker), KTD5 (0.02" gate kept). `drawOps.ts` needs no new values — it interprets labels; any new banner/mask text lands in the existing text Z-pass bucket (no interleaving, per `painters-order-gridlines-overwrite-masked-labels`). Do not touch existing `pt()` float algebra or stroke directions anywhere (`poppler-150dpi-ulp-and-stroke-direction-aa`). Width-proof every replacement string against the banner/footer budgets (footer summary ~518 pt at pt 7.0, no auto-shrink).
- **Test scenarios:**
  - Pure G1 layout: `footerTable.hasClicks === true`, DIAL row carries `~`-marked labels; footer summary no longer contains "withheld"; banner secondary text replaced by the estimate-bearing line.
  - Table-disabled Pure G1 with predicted shift ≥ 0.02": `showBannerClicks` true, banner tertiary `Dial for alt: ~… • RTZ …`.
  - Predicted shift below 0.02": banner stays on its no-Dial line (KTD5 stated behavior).
  - Measured/Direct/Offset layouts: strings, gates, and geometry byte-identical to today (R6, R7).
  - Replacement strings pass the existing width-of-text bound.
- **Verification:** `npm test`, `npm run build`.

### U4. Fixtures, baselines, and the banner-path fixture

- **Goal:** Fixture 31 makes the Pure G1 banner path pixel-checked; refreshed Alt Ammo Pure G1 baselines show estimates; every other baseline is 0-diff.
- **Requirements:** R7, AE4.
- **Dependencies:** U1 (directional check passed), U3.
- **Files:** `src/lib/goldens/matrix.ts` (append `'31-alt-ammo-pure-g1-banner-clicks'` to `ALT_AMMO_RASTER_FIXTURES`, mirroring fixture 30 — A4, metric, `includeHoldoverTable: false` — minus `altTestDistanceYds`/`altMeasuredElevIn`/`altMeasuredWindIn` and without `computeAltShiftBinding`; update fixture 26's "clicks withheld" description), `fidelity/baselines/26-*.png`, `fidelity/baselines/31-*.png` (regenerated).
- **Approach:** Verify fixture 31's Pure G1 predicted shift is ≥ 0.02" before recording (a unit-level check or console assertion during fixture authoring — KTD5's vacuous-green guard). Confirm fixture 26 keeps `includeHoldoverTable: true` so both changed ladders are covered. Refresh exclusively via `npm run fidelity:update` in the pinned container, visually review both PNGs, then `npm run fidelity:raster` separately for 0 differing pixels; never `UPDATE_GOLDENS=1`. The orphan-baseline guard requires `31-*.png` committed.
- **Test scenarios:**
  - `sheetInvariants.test.ts` band assertions pass on the new 4-row footer geometry for fixture 26 (verify rather than assume it follows automatically).
  - All 31 fixtures raster-compare at 0 differing pixels after refresh; baselines outside 26/31 untouched (git diff shows only the two PNGs changed).
  - New baseline genuinely contains the estimated dial/RTZ banner line (visual review).
- **Verification:** `npm run fidelity:typecheck`, `npm run fidelity:all` (raster + smoke) in the pinned container.

### U5. Documentation: ADR for the reversed withhold decision

- **Goal:** The decision history records why Pure G1 now estimates instead of withholding.
- **Requirements:** supports all; `AGENTS.md` §5.4 doc hygiene.
- **Dependencies:** U1-U4 (record final copy/marker choices).
- **Files:** `docs/decisions.md` (append a new ADR reversing the withhold-clicks decision of the 2026-12-06 Alt Ammo feature for Pure G1, with the accuracy caveat and marker mechanism), `docs/architecture.md` (update click-suppression and Pure G1 copy where it describes withheld clicks); `CONCEPTS.md` already defines "Estimated clicks" — verify, don't duplicate.
- **Approach:** Keep the ADR short: context, decision, consequences (estimates inherit BC accuracy; measured mode remains the accuracy path).
- **Test scenarios:** `Test expectation: none -- documentation-only unit.`
- **Verification:** `npm run build` unaffected; docs diff review.

---

## Verification Contract

| Check | Command | Proves |
|---|---|---|
| Unit suite | `npm test` | Solver flips, formatter marker, layout gates, KTD6 pin |
| Types + build | `npm run build` | `tsc -b` clean, no bundle regression (`pdf-lib` still lazy) |
| Print fidelity | `npm run fidelity:all` in the pinned `linux/arm64` container | 31 fixtures; 0-diff on all but 26/31; smoke assertions flipped |
| Baseline refresh | `npm run fidelity:update` → visual review → `npm run fidelity:raster` | Refresh path is the sanctioned one; 0 differing pixels |
| Container | `docker compose up -d --build`, `docker ps --filter name=zerosheet`, `curl -sI http://localhost:8080/` | Ships healthy, HTTP 200 |
| Directional sanity | Hand calc from published drop data vs solver estimate for the CSJ/frangible pairing | Estimated click direction is physically plausible before baselines lock it in |

Quality gates: `AGENTS.md` §4 invariants (one-drawing, WinAnsi safety via ASCII marker, sign conventions, lazy pdf-lib) and §5 QA workflow apply unchanged.

## Definition of Done

- **Global:** All of R1–R8 true on screen and print; `npm test` and `npm run build` green; `npm run fidelity:all` green in the pinned container with exactly two baseline PNGs changed; container verification green; directional sanity check recorded; ADR appended; no scratch PDFs, `fidelity/test-results/`, or dead experimental code in the diff; flipped tests verified against pre-change code (no vacuous green).
- **U1:** Solver returns marked-path-ready elevation estimates; windage nulls preserved; doc comments updated.
- **U2:** No surface anywhere says "withheld" or "unlock … clicks" for Pure G1; a11y marker present; smoke flips in.
- **U3:** Footer/banner strings replaced, width-proofed; Measured/Direct/Offset output byte-identical.
- **U4:** Fixture 31 renders the banner tertiary line; baselines 26/31 refreshed via `fidelity:update` and visually reviewed; all others 0-diff.
- **U5:** ADR + architecture notes land in the same PR.
