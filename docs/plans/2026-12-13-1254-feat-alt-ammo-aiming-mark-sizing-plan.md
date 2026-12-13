---
title: Alt Ammo Aiming Mark Sizing - Plan
type: feat
date: 2026-12-13
topic: alt-ammo-aiming-mark-sizing
artifact_contract: ce-unified-plan/v1
product_contract_source: ce-brainstorm
execution: code
---

## Goal Capsule

- **Objective:** A shooter building an Alt Ammo target can pick any Aiming Mark Size (Standard, Large, XL) and get that mark on the printed sheet, instead of the control being locked to Standard.
- **Means:** Unlock the control and route every Alt Ammo cell — including separated-cell layouts — through the existing size-aware enlarged-preset geometry, with the ALT POI marker repainted on top of diamond ink in emission order (KTD1–KTD3).
- **Product authority:** This plan owns Alt Ammo mark sizing only. The Offset Zero lock is unchanged and not active scope.
- **Execution profile:** One PR. No project rule requires splitting; the fit-check, UI, and raster-fixture parts are not independently shippable ahead of the geometry change.
- **Open blockers:** None.

---

## Product Contract

### Summary

Enable the Aiming Mark Size control when Alt Ammo is the selected mode. The diamond always prints at the chosen size, and the ALT POI impact marker prints on top of it at true 1:1 even when they overlap.

### Problem Frame

The aiming mark sizing feature shipped for Direct Zero sheets, but the Alt Ammo mode hard-locks the control to Standard with a note claiming a bigger diamond would obstruct the shifted impact. On the range, the enlarged mark is exactly what makes a hold readable through a red dot or iron sights, and Alt Ammo sheets are where shooters confirm a second load's impacts — so the least readable targets are the ones where the shooter most wants the bigger mark. The lock was a blanket precaution, not a measured collision problem.

### Key Decisions

- **Full size always, impact marker overlays** (session-settled: user-directed — chosen over auto-fit shrink and center-anchored gating: the shooter's chosen size is the contract, and a printed impact point may legitimately land on ink). Governs R1, R2, R3.
- **Offset Zero keeps its Standard lock.** This change is Alt Ammo only. Governs R7.
- **Placement math is untouched; separated-cell sizing is new work.** The symmetric POA/ALT POI split keeps its current math. But on sheets where the aiming point and shifted impact print in separate cells, the diamond is currently hardwired to the compact offset-zero shape and ignores the chosen size entirely — releasing the UI lock changes nothing there until those cells move onto the size-aware enlarged-preset path. The cell-edge size clamp also never fires on Alt Ammo today; it newly applies once separated cells honor the chosen size. Governs R4.

### Requirements

**Control unlocking**

- R1. When Alt Ammo is selected, the Aiming Mark Size control is enabled and shows Standard, Large, and XL with the chosen size reflected on the live preview and the printed sheet.
- R2. The lock note ("Alt Ammo prints the Standard diamond at POA…") is removed for Alt Ammo; it stays for Offset Zero.
- R3. A saved or shared `aimingMarkSize` value is honored in Alt Ammo mode instead of being overridden to Standard.

**Print behavior**

- R4. The diamond prints at the chosen size on every Alt Ammo sheet — including the separate-cell layouts, which must be moved onto the size-aware enlarged-preset path — subject to the same cell-edge clamp that caps enlarged marks on Direct Zero, now newly in force for Alt Ammo. The ALT POI marker prints afterward, on top, at its true 1:1 offset, including when it lands inside the diamond ring or its hollow center.
- R5. Where the ALT POI marker overlaps diamond ink, the marker stays legible — a white backing keeps the impact circle and crosshair readable against the filled ring. The backing extends no farther than the impact marker's own footprint: at near-dead-on shifts it must protect the marker without painting the aiming diamond's outline away. A marker inside the enlarged hollow center may cover the hollow's interior grid lines but never the hollow outline.
- R6. The dead-on case (predicted shift under 0.02″) keeps its "ALT POI = POA" annotation, printed over the chosen mark size as annotation only (no impact marker circle), anchored clear of the enlarged mark's ink.

**Advisory surfaces**

- R7. Offset Zero remains locked to Standard, with its existing note.
- R8. The reticle fit-check advisor evaluates Alt Ammo using the configured mark size like other modes. Today the check silently measures Standard geometry and suppresses every mark-size fix in Alt Ammo — it never recommended switching to Standard — so measuring the configured size is new behavior, not a rewording of an existing recommendation.

### Key Flows

- F1. Choosing a size for an Alt Ammo target
  - **Trigger:** Shooter selects Alt Ammo mode and picks Large or XL.
  - **Steps:** Control accepts the selection; preview updates; sheet exports with the enlarged diamond and overlaid ALT POI marker.
  - **Covered by:** R1, R3, R4, R5

### Acceptance Examples

- AE1. **Covers R4, R5.** Given an Alt Ammo prediction of 0.8″ low / 0.2″ right and XL selected, when the sheet prints, then the XL diamond appears at the POA position and the ALT POI circle is drawn on top of the diamond's ink, readable through its white backing.
- AE2. **Covers R6.** Given a dead-on alt prediction, when the sheet prints at Large, then the diamond prints at Large with the ALT POI = POA tag visible.
- AE3. **Covers R2, R7.** Given Offset Zero mode, the aim-mark note and Standard lock remain; given Alt Ammo, neither appears.
- AE4. **Covers R5.** Given a near-dead-on alt prediction of 0.15″ low and XL selected, when the sheet prints, then the ALT POI marker and its white backing stay within their own footprint and the XL diamond's outline remains visible around them.
- AE5. **Covers R4.** Given XL selected and a four-up Alt Ammo sheet whose clamped shift is large (POA offset near the shift-clamp limit), when the sheet prints, then the enlarged mark including its outer brackets stays clear of the cell border and cell label on the side toward and away from the ALT POI.
- AE6. **Covers R6.** Given a dead-on alt prediction at XL, when the sheet prints, then the "ALT POI = POA" tag is present, anchored outside the XL mark's brackets, and its white mask punches no hole in the ring or hollow outline.
- AE7. **Covers R4, R5.** Given XL selected on a separated-cell Alt Ammo sheet, when the sheet prints, then the POA and ALT POI callout labels sit outside the enlarged mark's bracket reach and remain legible against white mask rects, and no wing strokes cross the diamond face.
- AE8. **Covers R8.** Given XL selected on an Alt Ammo sheet with a dot that fully occludes the hollow, the advisor's offered fixes (same-layout enlargement when it clears, `1-up` combinations, or a shooting-distance fix) are computed against XL hollow geometry — never a recommendation contradicting the configured size.

### Scope Boundaries

- Deferred: unlocking mark size for Offset Zero.
- Excluded: new mark sizes, changes to **POA/ALT POI placement or Alt Ammo shift-clamp math** (the symmetric split and proportional ray clamp are untouched; the enlarged-mark cell-edge clamp does gain Alt-Ammo-aware room — see KTD1, which resolves the dependency flagged below), and any persistence or URL schema change (the value already round-trips through profiles, URL shares, and JSON backups).
- Considered and not built: auto-shrinking the mark near cell edges or gating the marker (rejected at product level — KTD rationale in the Key Decision above); a new draw-op kind or Z-index field (the existing 5-op vocabulary and emission order within the `aiming` bucket already provide layering — KTD3).

**Product Contract preservation:** restructured, no scope change — added AE5–AE8 to pin decisions research flagged, tightened R5 (hollow-interior clause) and R6 (annotation-only, anchor-clear clause), and narrowed the Excluded bullet per KTD1. R1–R4, R7–R8, F1, AE1–AE4, and the three Key Decisions keep their original meaning and IDs.

### Dependencies / Assumptions

- The cell-edge clamp on enlarged marks does not fire on Alt Ammo today — separated-cell Alt Ammo never reaches the enlarged-preset path. Once it does, the clamp applies on two-up and four-up cells, so an XL may print smaller there than on a single-cell sheet. The clamp sizes against the cell center while the Alt Ammo POA sits offset from it; planning resolved this interaction in KTD1 (POA-anchored clamp room).
- Persistence is verified ready: `aimingMarkSize` already round-trips through `localStorage`, URL `am` param, and `BackupPayload` v1 in Alt Ammo mode untouched — only render and advisor paths ignore it. No schema work is needed.

### Outstanding Questions

One resolved: the deferred fit-check advisory question is answered in KTD5 — the existing Alt Ammo shooting-distance fixes and the no-practical-fix note remain the fallbacks, mark-size enlargement fixes are re-enabled for Alt Ammo, and distance candidates evaluate against the configured size.

Two open, to settle during implementation (both deferred to the point where evidence exists, not blocking U1–U4):
- On two-up/four-up Alt Ammo cells where the clamp shrinks the printed mark below the chosen preset, does the fit-check advisor measure the as-printed clamped geometry or the nominal preset size? The advisor is non-printing, so either answer is shippable; the plan's KTD5 metrics re-pointing passes cell dimensions, which implies as-printed — confirm the fit-check suite asserts that same reading.
- At mid-range shifts, the footprint-bounded white ALT POI backing can straddle the enlarged XL hollow outline, interrupting the ring ink. Accepted as legitimate overlay ink (the settled decision permits the impact point on ink), unless U5's near-dead-on and new raster fixtures show the clip reading as a broken ring — then revisit the backing radius, not the overlay decision.

### Sources / Research

- `src/components/TargetForm.tsx` — lock condition and note text; `src/lib/reticleFitCheck.ts` — Alt Ammo forced-standard logic; `src/lib/targetLayout.ts` — symmetric POA/ALT POI placement and clamping; `src/lib/drawOps.ts` — diamond and ALT POI marker rendering order; `src/lib/poaGeometry.ts` — enlarged presets and cell-edge clamp.
- Prior shipped plans: `docs/plans/2026-12-06-1357-feat-printed-aiming-mark-sizing-plan.md`, `docs/plans/2026-12-06-1621-feat-alternate-ammo-poi-prediction-plan.md`; ADR-018, ADR-019, ADR-020 in `docs/decisions.md` (this plan partially supersedes ADR-019's Alt Ammo Standard lock — new ADR required).
- Institutional learnings applied: `docs/solutions/logic-errors/painters-order-gridlines-overwrite-masked-labels.md` (stream index is Z-order; new Z-order assertions must not slice multi-up cells from `cellOps[0]`), `docs/solutions/logic-errors/poppler-150dpi-ulp-and-stroke-direction-aa.md` (`PT_TO_IN` multiplication, bottom-to-top vertical strokes, exact IEEE-754 grouping), `docs/solutions/logic-errors/offset-zero-near-crossing-layout-collapse.md` (fit-check must assert resolved layout state, not config inputs), `docs/solutions/logic-errors/pure-g1-estimate-copy-gate-consistency.md` (mark size is a new gate multiplying across Alt Ammo states), `docs/solutions/logic-errors/update-goldens-self-compare-vacuous-green.md` (baseline refresh discipline).
- Print-fidelity note: enabling these combinations is an intentional visual change, so `fidelity` baselines covering Alt Ammo × mark size are refreshed as part of the work (`npm run fidelity:update`, then `npm run fidelity:raster` at 0 differing pixels per AGENTS.md).

---

## Planning Contract

### Key Technical Decisions

- KTD1. **POA-anchored clamp room for Alt Ammo enlarged marks** — In `poaGeometry.ts`, the enlarged-preset clamp currently measures `maxExtent = min(cell.width, cell.height) / 2 - 0.32` from the cell center, but Alt Ammo places the POA off-center by half the clamped shift (`targetLayout.ts` symmetric split), so on the side away from the ALT POI the bracket tip can reach past the clearance and breach the cell border when the half-shift exceeds the margin (four-up shifts of the size in fixture 29 qualify). For Alt Ammo cells the clamp room instead measures from the POA to the **nearer** cell edge minus the same `CELL_LABEL_CLEARANCE_IN`, and that room is a **hard cap**: the clamped extent may never exceed it, and `MIN_CLAMPED_EXTENT_IN` applies only when the POA room still allows it — near the shift-clamp limit the enlarged mark shrinks below today's 0.45″ floor rather than breaching (the floor silently overriding the cap would re-open the exact ink-on-border defect this KTD rejects and make AE5 unsatisfiable). Direct Zero math is byte-identical (POA is the grid center there, so the formulas coincide). Chosen over: keeping the center-anchored clamp (guaranteed border breaches) and accepting breaches pinned by an AE (prints ink on the cell edge — a print-quality defect a shooter notices). Governs R4.
- KTD2. **Alt-Ammo-aware geometry API** — `computePoaDiamondGeometry` gates the enlarged branch on `!isOffsetZero`, and separated Alt Ammo today passes `isOffsetZero: true`, making the enlarged path unreachable by construction. Separate the conflated meanings: the geometry call takes an explicit "offset-zero compact shape" signal distinct from "POA and POI are separated" (e.g. an options-style third argument replacing the boolean's dual meaning at Alt Ammo call sites), so separated Alt Ammo cells take the enlarged-preset path at the configured size while Offset Zero keeps the compact `0.30"/0.13" × offsetScale` shape untouched. `isCellSeparated`'s existing threshold logic is preserved. Standard-size Alt Ammo and all Direct/Offset emissions stay byte-identical. Governs R3, R4, R8.
- KTD3. **Layering and backing reuse emission order within `layers.aiming`; no new vocabulary** — `DrawOp` has no Z field; both interpreters paint the flattened stream in array order, and the diamond and ALT POI marker already share the `aiming` bucket. The separated Alt Ammo branch emits the enlarged diamond ops first and the ALT POI marker ops strictly after, within the same bucket, with no per-surface overrides. The existing footprint-bounded white-filled ALT POI outer circle is the backing — it already erases underlying ink within its own radius (covering enlarged hollow-interior grid lines where the marker lands in the hollow, which R5 permits). Callout masks are unchanged in the higher `calloutMasks` bucket but their leaders/anchors re-place outside the enlarged mark's bracket reach (AE7). Wing strokes are dropped for enlarged Alt Ammo marks, matching ADR-018's enlarged-mark ornament restraint (wings physically invert across an XL face). Governs R4, R5.
- KTD4. **Dead-on annotation survives the enlarged branch** — The "ALT POI = POA" tag and its mask rect are emitted inside the standard-size branch today, so they silently vanish at Large/XL dead-on. Move tag emission so it runs for any effective mark size. At Large/XL, anchor from the resolved geometry (`outerRadius`/bracket extent plus margin, not a fixed `0.56 × s` offset) so the anchor lands outside enlarged ink; **at Standard, keep today's `0.56 × s` anchor byte-identically** — the geometry-derived anchor replaces it only for enlarged effective sizes, preserving the Standard-size Alt Ammo characterization snapshots and the 31-baseline 0-diff gate. Dead-on stays annotation-only (no ALT POI circle), matching current behavior. Governs R6.
- KTD5. **Fit-check measures the resolved configured size; enlargement fixes return** — Three fixes in `reticleFitCheck.ts`: (a) the metrics call sites pass the separated boolean as `isOffsetZero`, which re-forces standard radii regardless of the configured size — re-point them through the KTD2 semantics; (b) `findBestDistanceCandidate` hardcodes `'standard'` — evaluate candidates at the configured size so distance fixes reflect the XL hollow; (c) drop the `!layout.isAltAmmo` gates on `aimingMarkAction` and the enlarged `combinedAction` so same-layout enlargement and `1-up` + size fixes re-engage (enlargement does clear the hollow), while the existing Alt Ammo shooting-distance fixes and no-practical-fix note remain the fallback ladder (resolves the deferred product question); (d) update the partial-occlusion advisory's `isAltAmmo` copy branch so that below XL it offers the same mark-size suggestion the other modes give (the configured size is now actionable), keeping the frame-the-diamond-edges-at-distance text only as the XL fallback — otherwise Alt Ammo gets different advice than a visually identical Direct Zero sheet. Tests must assert resolved-layout state per the near-crossing learning. Governs R8.
- KTD6. **Persistence and TargetForm: removal-only change** — `TargetForm.tsx` drops `isAltAmmo` from `isAimingMarkLocked` and removes the Alt Ammo note variant (the Offset Zero note stays); `config.aimingMarkSize` was never rewritten by the UI, so profiles/URL/backups keep round-tripping unchanged (invariant 8 untouched). Governs R1, R2, R3.
- KTD7. **Additive raster fixtures for the new gate combinations** — The golden matrix has zero Alt Ammo × non-Standard coverage. Add fixtures: XL separated `1-up` B&W, XL separated `1-up` High-Vis color, XL four-up with clamped shift (pins KTD1/AE5), dead-on XL (pins KTD4/AE6), and near-dead-on XL (AE4); follow the existing `ALT_AMMO_RASTER_FIXTURES` shape including `computeAltShiftBinding`. These intentionally change raster output only for the new fixtures; existing 31 baselines must stay at 0 differing pixels. Also correct the AGENTS.md/doc-string fixture counts (they say 30/21; the matrix holds 31 and will hold 31 + new). Governs R4, R5, R6, AE coverage.

### Assumptions

- The KTD1 clamp resolution (POA-anchored room) is the planning answer to the Product Contract dependency; it changes the enlarged-mark clamp formula for Alt Ammo only, not POA/ALT POI placement or the Alt Ammo shift clamp. The Excluded scope bullet was narrowed accordingly rather than leaving a flagged interaction unconfirmed.
- ALT POI marker radius keeps its current formula (the compact `offsetScale` continues to apply to the marker on separated cells); only the diamond gains the enlarged-preset path. This keeps the impact marker's 1:1 footprint independent of mark size, as R5 requires.
- High-Vis color legibility of the white backing transfers from Direct Zero (same `colors.white` backing in both palettes); the new color fixture confirms it rather than re-deriving it.

### Sequencing

U1 (geometry API + clamp) → U2 (draw-op emission, backing ordering, dead-on tag) → U3 (fit-check) and U4 (control unlock, independent) → U5 (fixtures, baselines, ADR/docs). One PR, dependency-ordered commits.

---

## Implementation Units

### U1. Alt-Ammo-Aware POA Geometry API and POA-Anchored Clamp

- **Goal:** Let separated Alt Ammo cells reach the enlarged-preset path at the configured size, with clamp room measured from the POA.
- **Requirements:** R3, R4 (mechanism for R8's metrics) — KTD1, KTD2.
- **Dependencies:** None.
- **Files:** `src/lib/poaGeometry.ts`, `src/lib/poaGeometry.test.ts` (new), `src/lib/targetLayout.ts` (only if call-site plumbing is needed).
- **Approach:**
  1. Decouple "render compact offset shape" from "POA/POI separated" in `computePoaDiamondGeometry` so an Alt Ammo separated cell can pass a configured `aimingMarkSize` through to the enlarged branch.
  2. Make clamp room POA-relative for Alt Ammo: distance from `poaX`/`poaY` to the nearer cell edge minus `CELL_LABEL_CLEARANCE_IN`, treated as a hard cap on clamped extent — `MIN_CLAMPED_EXTENT_IN` applies only when that room allows it, so the mark shrinks below the floor rather than breaching near the shift-clamp limit; Direct/Offset formulas untouched.
  3. Preserve `PT_TO_IN`, exact arithmetic grouping, and `compactOffset`/`offsetScale` outputs unchanged (Poppler parity learning).
- **Patterns to follow:** Existing enlarged-preset block in `poaGeometry.ts`; `sheetInvariants.test.ts` exact-`toBe` pins for mark-size ladder expressions.
- **Test scenarios:**
  - Alt Ammo separated cell with `aimingMarkSize: 'xl'` returns `effectiveAimingMarkSize: 'xl'` with enlarged radii, not the `0.30"`/`0.13"` compact shape.
  - Alt Ammo separated cell with `'standard'` returns today's compact offset radii byte-identically.
  - Offset Zero cell at any configured size keeps the locked compact shape (no regression path).
  - Clamp math: POA at grid center yields the identical clamp as today; POA offset toward one edge reduces `clampScale` from the POA-side room and keeps the bracket extent clear of the nearer border at a fixture-29-scale shift.
  - Direct Zero enlarged clamp results unchanged at every `symbolScale`.
- **Verification:** Unit suite green with zero changes to existing Direct/Offset invariant assertions in `sheetInvariants.test.ts`.

### U2. Draw-Ops: Enlarged Separated Alt Ammo Cells, Marker-On-Top, Dead-On Tag

- **Goal:** Emit the chosen-size diamond on every Alt Ammo cell, the ALT POI marker after it in the same bucket, and the dead-on annotation at any size.
- **Requirements:** R4, R5, R6 — KTD3, KTD4; Covers AE1, AE2, AE4, AE6, AE7.
- **Dependencies:** U1.
- **Files:** `src/lib/drawOps.ts`, `src/lib/drawOps.conformance.test.ts`, `src/lib/goldens/sheetInvariants.test.ts`.
- **Approach:**
  1. Route separated Alt Ammo cells through the enlarged emission path (diamond, hollow grid, brackets) when the effective size is enlarged; Standard Alt Ammo and Offset Zero keep today's compact emissions untouched.
  2. Drop wing strokes for enlarged Alt Ammo marks (ADR-018 restraint; wings invert across an XL face); keep the dashed leader, callouts, `0c` origin logic, and ALT POI marker formula unchanged.
  3. Emit ALT POI marker ops strictly after all diamond/bracket ops within `layers.aiming`; the existing white-filled outer circle is the backing — no new op kind, no per-surface overrides.
  4. Move the "ALT POI = POA" tag out of the standard-only branch; at Large/XL anchor from resolved geometry outside bracket extent so its mask punches no ring/hollow hole, while Standard keeps today's `0.56 × s` anchor byte-identically.
  5. Re-anchor `POA (AIM)` / `ALT POI` callout leaders outside enlarged bracket reach so their mask rects clear the ring band.
- **Patterns to follow:** `emitEnlargedDirectAimingOps` ordering; existing footprint-bounded white backing (`ALT POI` outer circle, band ticks, mask rects); `makeMaskRect` + `measureHelveticaBoldWidthIn` tag placement.
- **Test scenarios:**
  - Covers AE1: separated Alt Ammo XL — marker circle/crosshair ops appear after every diamond path op in the flattened stream; white-filled marker backing present.
  - Covers AE4: 0.15″ shift XL — backing circle radius unchanged by mark size; no rect op spans the diamond outline.
  - Covers AE2: dead-on Large — tag text + mask ops present, anchored beyond the Large bracket extent.
  - Covers AE6: dead-on XL — tag text + mask ops present, anchored beyond bracket end.
  - Covers AE7: XL separated — no wing `line` ops; callout mask rects positioned outside bracket reach.
  - Standard Alt Ammo and Offset Zero cell op streams unchanged versus pre-change snapshots (characterization).
  - Z-order test slicing multi-up cells accounts for `cellOps[0]` being the outer label (painters-order learning).
- **Verification:** Conformance suite passes on all fixtures including existing 31; both `TargetPreview` and PDF interpreters render identical ordering with no per-surface code.

### U3. Reticle Fit-Check at the Configured Mark Size

- **Goal:** The advisor measures and fixes Alt Ammo using the resolved configured size.
- **Requirements:** R8 — KTD5; Covers AE8.
- **Dependencies:** U1.
- **Files:** `src/lib/reticleFitCheck.ts`, `src/lib/reticleFitCheck.test.ts`, `src/components/ReticleFitCheckBar.tsx` (copy only if advisory branches need the Alt Ammo enlarged case).
- **Approach:**
  1. Pass the configured size (and the KTD2 non-offset signal) at the `computePoaDiamondMetrics` call sites that today conflate separated with offset-zero.
  2. Remove `effectiveMarkSize`'s `layout.isAltAmmo → 'standard'` forcing.
  3. Drop the `!layout.isAltAmmo` gates on `aimingMarkAction` and enlarged `combinedAction`; keep Alt Ammo distance fixes and the no-practical-fix note as the fallback ladder.
  4. Evaluate `findBestDistanceCandidate` at the configured size.
  5. Update the partial-occlusion advisory's Alt Ammo copy branch: offer the mark-size suggestion below XL like other modes; framing-at-distance text remains only the XL fallback.
  6. Assert resolved layout state in tests, never config inputs (near-crossing learning).
- **Patterns to follow:** Existing Direct Zero enlargement ladder (`findNonFullEnlargedPreset`); `resolveFullOcclusionFix` Alt Ammo distance branch.
- **Test scenarios:**
  - XL Alt Ammo occlusion classifies against XL hollow/outer metrics, not Standard (rewrites the existing lock assertion at `reticleFitCheck.test.ts` around the old "locks Standard mark size" expectation).
  - Full occlusion with `'standard'` selected offers same-layout enlargement; with `'xl'` selected offers the distance-fix ladder instead (never a "bigger mark" contradicting the selection).
  - Distance candidates differ between Standard and XL Alt Ammo on a load where the hollow clears at a different candidate distance.
  - Offset Zero fit-check behavior unchanged; Alt Ammo fixes never change `zeroMode`.
  - Near-crossing Alt Ammo config resolves through the layout the check actually sees.
- **Verification:** Fit-check suite green; no Alt Ammo recommendation references a size the user didn't ask for.

### U4. Unlock the Control in TargetForm

- **Goal:** The Aiming Mark Size control is enabled for Alt Ammo; only Offset Zero keeps lock + note.
- **Requirements:** R1, R2, R3, R7 — KTD6; Covers AE3.
- **Dependencies:** U1, U2 (so an unlocked selection prints correctly).
- **Files:** `src/components/TargetForm.tsx`.
- **Approach:**
  1. Remove `isAltAmmo` from `isAimingMarkLocked`; keep `isOffsetZero`.
  2. Remove the Alt Ammo note variant; the Offset Zero note remains.
  3. No state changes — saved/shared values already survive mode switches (verified in research).
- **Test scenarios:**
  - Alt Ammo: radios enabled, no note; Offset Zero: disabled + note (AE3).
  - Saved `xl` preserved when toggling Alt Ammo → Offset Zero → Alt Ammo.
- **Verification:** Existing component behavior verified in the browser smoke pass (U5 step) and via the unlocked-control preview.

### U5. Golden Matrix Fixtures, Baseline Refresh, and Docs

- **Goal:** Lock the new visual states in the raster gate and record the decision trail.
- **Requirements:** R4, R5, R6, R8 coverage — KTD7.
- **Dependencies:** U1–U4.
- **Files:** `src/lib/goldens/matrix.ts`, `fidelity/baselines/` (via the update-only workflow), `docs/decisions.md` (new ADR partially superseding ADR-019's Alt Ammo Standard lock), `AGENTS.md` and doc-string fixture counts.
- **Approach:**
  1. Add the five Alt Ammo × mark-size fixtures enumerated in KTD7, following the `ALT_AMMO_RASTER_FIXTURES` binding pattern.
  2. Run the pinned-container raster suite; the only intentional pixel changes are the new fixtures — investigate any diff on the existing 31 as a regression, not churn.
  3. Refresh baselines via `npm run fidelity:update` only after confirming the intended diffs, visually review the new/updated PNGs, then run `npm run fidelity:raster` separately to confirm 0 differing pixels (never trust the update invocation's own comparison).
  4. Append the ADR and correct stale fixture counts.
- **Execution note:** This unit is the verification deliverable — prefer container raster + browser smoke over additional unit coverage here.
- **Test scenarios:** `Test expectation: none` for new unit tests — coverage is the new raster fixtures themselves plus the orphan-baseline guard that pairs every fixture with a PNG.
- **Verification:** `fidelity:raster` reports 0 differing pixels across all fixtures from a run separate from the baseline refresh; browser smoke passes on an Alt Ammo XL sheet.

---

## Verification Contract

| Gate | Command | Proves |
|---|---|---|
| Unit | `npm test` | U1–U3 geometry/Z-order/fit-check/persistence invariants |
| Build | `npm run build` | `tsc -b` + bundle unchanged |
| Fidelity | `npm run fidelity:all` (pinned container) | 31 existing baselines at 0 diff; new Alt Ammo fixtures intended-only changes reviewed |
| Baseline refresh | `npm run fidelity:update` → visual review → separate `npm run fidelity:raster` | New PNGs are the reviewed intent; 0-diff confirmation is a separate invocation |
| Container | `docker compose up -d --build`; health + `curl -sI http://localhost:8080/` | Shipping artifact serves the change |

---

## Definition of Done

- Every Alt Ammo sheet — coinciding or separated, any layout, any template — prints the POA diamond at the configured size, clamped POA-anchored clear of cell borders and labels (AE1–AE7).
- The ALT POI marker renders above diamond ink in both preview and PDF from a single op stream, with footprint-bounded backing; dead-on prints the annotation-only tag outside enlarged ink.
- The fit-check measures the configured size and its offered fixes never contradict the selection (AE8); Offset Zero is visually and behaviorally untouched (AE3).
- All unit gates green; all pre-existing raster baselines at 0 differing pixels; new fixtures baselined and visually reviewed; ADR appended; doc counts corrected; no scratch artifacts or abandoned-attempt code in the diff.
