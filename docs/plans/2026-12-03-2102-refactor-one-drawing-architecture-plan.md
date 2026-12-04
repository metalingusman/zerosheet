---
title: "One-Drawing Architecture: Make the Layout Engine Emit One Program Both Surfaces Interpret - Plan"
type: refactor
date: 2026-12-03
topic: one-drawing-architecture
artifact_contract: ce-unified-plan/v1
product_contract_source: ce-brainstorm
execution: code
---

# One-Drawing Architecture: Make the Layout Engine Emit One Program Both Surfaces Interpret

## Goal Capsule

- **Objective:** Accidental preview/PDF drift becomes impossible by construction, because both surfaces consume one ordered drawing description produced by `computeTargetLayout()` instead of each re-implementing the drawing; the known preview/PDF divergences (the four documented ones plus further per-surface values found in review — see R13) are pinned as deliberate golden-test exceptions until the separate divergence-fix follow-up (see KD2). A maintainer changing one sheet section changes it once and both surfaces follow automatically for everything except those pinned exceptions.
- **Means (fixed by session decision):** `computeTargetLayout()` grows from returning geometry data to emitting an ordered list of typed drawing operations in physical inches (lines, circles, rects, text runs). `TargetPreview.tsx` and `pdfGenerator.ts` become thin interpreters of that list, migrated section-by-section, with the current output of both surfaces pinned by golden reference tests before the first migration step.
- **Authority:** The planner may choose the draw-op vocabulary shape, module boundaries, and section migration order within these requirements. The preview/PDF divergences enumerated in the R13 registry (the four documented ones plus the further per-surface values found in review) are deliberately preserved (see Key Decisions) and must not be "fixed" as drive-bys. Deferring the CI fidelity harness and the template registry is settled scope, not a suggestion to revisit.
- **Execution profile:** Code. No product behavior, UI, storage, or backup-schema changes; the refactor is invisible to end users byte-for-byte apart from deliberate changes later.
- **Remaining work owner:** The executor ships Implementation Units U1–U6 as one PR; the deferred divergence-fix backlog and the CI fidelity harness belong to follow-up work.
- **Product Contract preservation:** Enrichment added the Planning Contract, Implementation Units, Verification Contract, and Definition of Done without changing Product Contract meaning. All R/AE/SC/KD IDs keep their numbers and text, with two exceptions resolved in place: R11's draw-order clause now defers to KTD3/KTD4 (the two surfaces' pre-refactor orders already differ from each other and one stream cannot preserve both), and two of the three former Outstanding Questions resolved into KTD2 (string seam) and KTD6 (preview snapshot mechanism); the vocabulary-extension risk remains as guidance to U2.

---

## Product Contract

### Summary

Collapse the sheet's two independent renderers into one: the layout engine emits a single ordered drawing program, and the preview and the PDF each become an interpreter of it. Golden tests freeze today's exact output for both surfaces first, so the refactor is provably pure structure.

### Problem Frame

`docs/decisions.md:31` (ADR-005, "Shared Physical-Inch Layout Engine for 1:1 SVG/PDF Parity") promises "100% WYSIWYG parity" between the live preview and the printed PDF. The mechanism behind that promise is a convention: `targetLayout.ts` computes geometry in inches, and then `TargetPreview.tsx` and `pdfGenerator.ts` each independently translate that geometry into drawing calls. Every visual decision — line weights, offsets, badge sizing, label placement — exists twice, and nothing mechanically keeps the two copies in agreement.

They have already drifted. Live verification found four divergences:

1. The header notes line differs between the two surfaces (`TargetPreview.tsx:340` vs `pdfGenerator.ts:384`).
2. Mode-badge sizing uses different rules: character-count estimate `hdr.modeBadge.length * 0.082 + 0.22` (`TargetPreview.tsx:107`) vs exact font metrics `fontBold.widthOfTextAtSize(badgeText, badgeFontSize) + 14` (`pdfGenerator.ts:164`).
3. The title renders at different sizes: 16 pt (`pdfGenerator.ts:156`) vs `fontSize={0.21}` inches = 15.12 pt (`TargetPreview.tsx:95`).
4. The `layoutWarning` (POI offset exceeding the grid) exists only in the preview (`TargetPreview.tsx:68`); the PDF stays silent.

Round-3 review re-verification found the drift extends past these four documented divergences: the scale-box height (`toPt(0.32)` at `pdfGenerator.ts:194` vs `height={0.31}` at `TargetPreview.tsx:152`), axis/grid line weights, the subtitle size (8 pt vs 7.56 pt at `TargetPreview.tsx:128`), and the POI leader start point also differ per surface. The golden references pin all of them; R13's registry must enumerate them.

Duplicated magic constants confirm the pattern structurally: `0.38 * s` POA diamond at `TargetPreview.tsx:534` and `pdfGenerator.ts:563`, `0.16 * s` at `TargetPreview.tsx:539` and `pdfGenerator.ts:568`, `0.30/0.26 * offsetScale` ring radii at `TargetPreview.tsx:576,603` and `pdfGenerator.ts:598-599`.

The repository's only defense is discipline: AGENTS.md §4.1 declares the lockstep invariant, and AGENTS.md §5.2 mandates rendering sample PDFs and visually inspecting every affected mode after any layout change. That ritual is the heaviest QA step in the repo, it runs per change, and it demonstrably failed to catch the four drifts above. Meanwhile every roadmap target family (template registry, DOPE card, printed calibration marks) currently costs double because it must be drawn twice — which is why all six ideation frames proposed this refactor independently.

### Key Decisions

- KD1. **Sequencing: structural guarantee first.** session-settled: user directed 3 → 2 → 1 — this refactor, then the automated fidelity CI harness, then the template registry — with "exceptionally thorough" planning and coding, because the shared drawing stream is the enabler every later item is priced against and the expensive one to retrofit.
- KD2. **Preserve every divergence byte-for-byte.** session-settled: user chose "Preserve all as-is" over fixing them during migration. The refactor is pure structure: outputs must match the pre-refactor golden references under R9/R11's sanctioned comparison rules, divergences included. Fixing a divergence is a separate, deliberate change visible as an intentional diff against the frozen references. This keeps the migration's correctness test crisp — any output change is a bug until someone signs off on it — and keeps the divergence fixes (the four documented plus the registry's further values) available as a small follow-up backlog with full context.
- KD3. **Mechanism: shared draw-ops list, migrated section-by-section.** session-settled: user approved "shared draw-ops list, migrated section-by-section, output frozen by golden tests." The layout engine emits the ordered op list; both renderers interpret it. Migration proceeds one sheet section at a time (header, grid, aiming elements, footer, etc.), each section landing behind green golden tests, rather than one big-bang rewrite of ~700 lines of `pdfGenerator.ts` and ~678 lines of `TargetPreview.tsx`. Rejected alternative: deriving the PDF from the live SVG DOM — rejected because the PDF must stay a vector export behind the lazy `import('./lib/pdfGenerator')` boundary (AGENTS.md §4.2) and DOM-derived output inherits React rendering quirks into print artifacts.
- KD4. **Golden references are the seatbelt.** session-settled: user approved. Before any migration step, capture today's exact output of both surfaces for a fixed matrix of target configurations, and keep those references until the migration completes. They pin current behavior — including the preserved divergences — so "pure refactor" is mechanically checkable rather than asserted.

### Requirements

Shared drawing vocabulary:

- R1. `computeTargetLayout()` (or a stage it feeds) emits an ordered list of typed drawing operations — at minimum lines, circles, rectangles, and text runs, with fill/stroke color, line width, and opacity where the current sheets need them — expressed in the existing physical-inch coordinate system with top-left origin, so AGENTS.md §4.1's single-source-of-truth status extends from geometry to the drawing itself. Operation colors use the PDF float-component triplet form of today's palette (`pdfGenerator.ts:51-66`); the preview interpreter formats to hex via `Math.round(component * 255)`, which reproduces today's hex strings exactly — a hex-canonical color field would emit `0.3490196078431373` where the PDF's current bytes say `0.35` and break the goldens.
- R2. Every visual decision currently duplicated between the two renderers (POA diamond sizing, offset-ring radii, badge geometry, label placement, line weights, and the rest) is represented once in the emitted operations. After migration, no sheet-section drawing constant survives in a renderer. The sole exception is the surface-tagged operations and named rule values enumerated in the R13 divergence registry (text-measurement rules included).
- R3. Operations carry display-ready text as the surfaces need it at render time, keeping the existing inch-coordinate discipline; where the layout output currently bakes formatted strings (`targetLayout.ts:3-11` imports the unit formatters), the plan may either keep that seam as-is or move formatting behind the emit boundary — this plan settles on keeping it as-is (KTD2).
- R13. Operations support explicit per-surface variants: an operation (or a field of one) can be tagged preview-only or PDF-only, and that tagging is the only place per-surface drawing decisions may live. The preserved text/size divergences (header notes line, title size) and the mode badge's per-surface measurement parameters (pdf-lib font metrics vs. the character-count estimate, including each rule's coefficients and padding) are emitted once as intentional surface-tagged variants or named rule values listed in a single divergence registry citing KD2, so R2's "represented once" and R4/R5's logic-free interpreters hold while each surface keeps its pinned output. The tag set is fixed at planning time by a source-level audit of both renderers' drawing decisions — the method that surfaced the review-found values (scale-box height, line weights, subtitle size, POI leader start) beyond the four documented divergences — with the golden pins as confirmation, and nothing beyond what the pinned outputs requires may be added casually. A divergence discovered mid-migration follows a defined path instead of a halt or a silent unification: add it to the registry, extend the R8 matrix with a configuration covering it, and record the addition as an intentional KD2 pin. The `layoutWarning` divergence is carried entirely by R7's preview-chrome exclusion and R9's snapshot, never by a tag, regardless of how the deferred printed-warning product call resolves. The registry is the record of which operations are surface-specific and the deletion point for the follow-up fix, at which the tagging mechanism is removed with it.
- R14. Geometry that depends on measured text width (the mode badge today) is emitted as an operation carrying the text plus a sizing rule (e.g. "measured text width + padding"), which each interpreter resolves at render time with its own font source: pdf-lib metrics inside the lazily loaded PDF interpreter, the existing character-count estimate in the preview. The emit layer never imports pdf-lib, preserving the lazy-boundary invariant. This is a temporary KD2 shim, not the target design: each interpreter's measurement rule matches what that surface does today so both pinned badge outputs survive, the rules themselves are registry entries under R13, and the divergence-fix follow-up collapses them into one shared measurement.

Both surfaces interpret, neither re-decides:

- R4. `TargetPreview.tsx` renders the sheet by translating the emitted operations into SVG elements, holding no sheet-drawing logic of its own for migrated sections.
- R5. `pdfGenerator.ts` renders the sheet by translating the same operations through pdf-lib at `PT_PER_IN = 72`, remaining behind the dynamic `import('./lib/pdfGenerator')` boundary in `App.tsx:89,112` so the initial bundle stays lightweight (AGENTS.md §4.2).
- R6. The PDF interpreter keeps the WinAnsi safety net: any dynamic text reaching pdf-lib still passes through `sanitizePdfText()` semantics (AGENTS.md §4.4), applied in the PDF interpreter rather than in the shared operations, so the preview is unaffected by PDF font constraints.
- R7. Preview-only affordances that are not part of the printed sheet (e.g. the on-screen `layoutWarning` banner) stay in the preview component and are explicitly excluded from the emitted stream — parity covers the drawing, not the app chrome.
- R15. The operation vocabulary carries one written semantics contract both interpreters implement: the coordinate frame (top-left origin, y growing downward, as today), text-run anchor and baseline behavior, alignment handling, rectangle corner convention, and stroke placement relative to the path. A small conformance test exercises a synthetic operation set through both interpreters and asserts each renders per the contract, so interpreter-level drift is caught where the section goldens cannot see it.

Freeze before you move:

- R8. Before the first section migrates, golden reference tests capture the current output of both surfaces over a fixed matrix of target configurations (covering direct and offset modes, B&W and high-vis color, single and multi-up, Imperial and metric, a custom-load header, a configuration with non-WinAnsi glyphs such as `×` and `—` in header text, one whose POI offset exceeds the grid so the `layoutWarning` case is pinned, and one whose header carries a genuinely non-WinAnsi glyph (e.g. `中` U+4E2D — note `×` and `—` are WinAnsi-encodable and would exercise nothing, pinning only their unchanged rendering)) with today's code, and those references are committed. PDF captures must neutralize pdf-lib's per-save metadata stamping — `PDFDocument.create({ updateMetadata: false })` or fixed creation/modification dates set before save — because two saves of an identical document separated in wall-clock time otherwise differ in the embedded `/ModDate` and every byte comparison would flake from the second run onward. Neutralizing metadata belongs in the golden-capture harness rather than the production save path; moving it into production changes shipped PDF bytes while the existing `pdfGenerator.test.ts` asserts only a `byteLength` floor (`toBeGreaterThan(1500)`) that no such change would trip — precisely why neutralization belongs in the harness. Re-recording references uses a documented harness mechanism (e.g. an `UPDATE_GOLDENS`-style flag), and re-recorded references land in commits separate from the code change that motivated them, so an intentional visual change stays a reviewable diff.
- R9. The golden tests pin both surfaces separately, so every divergence in the R13 registry remains visible and pinned after migration: a passing suite means each surface's output matches its own pre-refactor capture under the sanctioned comparison rules — the PDF's structure-aware rule defined in R11, and the preview's normalized structural snapshot covering both the sheet region and the preview-only `layoutWarning` banner, which renders outside the sheet's `<svg>` element and would otherwise sit unpinned — including where the two surfaces disagree with each other.
- R10. The existing `pdfGenerator.test.ts` page-dimension and multi-mode generation tests keep passing throughout; the golden matrix extends the suite rather than replacing it.

Section-by-section migration:

- R11. Migration proceeds one sheet section at a time in a plan-chosen order; each step lands with the full golden suite green and no other section's renderer code touched. Draw order is not preserved per-surface: the two renderers' current intra-cell orders already differ, so one stream cannot preserve both — emission order follows the single canonical order and per-surface recipes fixed by KTD3/KTD4. Exact numeric reproduction is impossible through inch-stored operations and must not be attempted as a byte rule: the current generator accumulates grid and aiming endpoints in point space, and measured on real layout values, routing them through inch expressions shifts 36 of 124 sampled coordinates by 1 ULP — and pdf-lib writes coordinates with raw `toString()`, so `273.6` and `273.59999999999997` are different bytes. The sanctioned comparison for the PDF golden is therefore structure-aware, never whole-file byte equality: decompress each content stream (`FlateDecode`; the harness runs in Node), tokenize its operators, allow parsed coordinate operands and inch-derived sizing numerics (line widths, font sizes, radii, rectangle dimensions) to differ from the reference by at most 1 ULP of the point value, compare all remaining decompressed stream content — colors, dash arrays, operator names, and text operands exactly — and the non-stream object model (object count, types, order, dictionary values) exactly, and exempt only the derived fields that are functions of stream length (each stream's `/Length` and the xref offset entries it shifts). The preview golden compares a normalized serialization of the rendered output — attribute-order- and insignificant-whitespace-insensitive via a snapshot serializer, covering the sheet region plus the banner — so a migrated section's incidental markup structure can pass while any visual or textual difference fails. No other exception hatch exists. The final step deletes the last remaining duplicated drawing code path and audits both interpreters for the ownership SC2's mutation check cannot prove: no sheet-section constants, per-section adjustments, or fallback drawing paths may remain in renderer code, except the registry-enumerated rules R14 deliberately keeps interpreter-resident until the divergence-fix follow-up.
- R12. No step in the migration changes user-facing behavior: the app's inputs, outputs, `localStorage` keys, URL query parameters, and `BackupPayload` `schemaVersion: 1` (AGENTS.md §4.8) are untouched throughout.

### How This Work Fits Together

<!-- ce-section: work-relationships -->

The three workstreams the ideation artifact grouped as the "one-drawing architecture program" were deliberately split, and the split is load-bearing:

- This plan (the structural guarantee) makes the drawing single-sourced. It is the enabler: the fidelity CI harness is meaningful once drift is impossible by construction and only the interpreter layers need testing, and the template registry is cheap once a template is a module that emits operations rather than a second drawing in two places.
- The CI fidelity harness (golden-raster reftests replacing the §5.2 eyeball ritual) is deferred out of this scope because it is a harness-construction problem (rasterization determinism, fixture management) that would entangle with the refactor and obscure its "pure structure" proof. It follows this plan.
- The template registry is deferred because its right shape depends on what the settled draw-op vocabulary turns out to support. It follows both.
- The preserved divergences relate to all three: they are the visible evidence that convention-based parity failed, they are what the golden references pin, and the deliberate divergence fixes (a small, well-scoped follow-up) should ride the new single-source structure so each fix lands once for both surfaces.

### Scope Boundaries

Deferred to follow-up work (planned, separate efforts):

- The automated print-fidelity/CI reftest harness (AGENTS.md §5.2 stays as the manual ritual it is today until a follow-on replaces it).
- The template registry or any new target family; roadmap templates get the shared stream later, for free.
- Fixing any divergence in the R13 registry (the four documented — notes line, badge sizing, title size, PDF `layoutWarning` silence — plus the further per-surface values) — preserved deliberately per KD2; the follow-up fixes them as visible intentional diffs.
- Print-scaling defenses (`PrintScaling=/None`, calibration marks) — that is the separate Print Trust Protocol idea.

Outside this refactor:

- Any change to ballistics solving, persistence, URL sharing, backup schemas, or the progressive-disclosure UI.

### Acceptance Examples

- AE1. Covers R1, R2, R11.
  - **Given** a sheet section (e.g. the aiming elements) has migrated to the shared operation stream,
  - **When** a maintainer changes that section's visual constants once in the emit layer,
  - **Then** preview and PDF both reflect the change with no renderer edit, and the golden tests fail until the new references are deliberately re-recorded — so an intentional visual change is a visible, reviewable diff, never a silent one.
- AE2. Covers R8, R9, KD2.
  - **Given** the notes-line divergence between `TargetPreview.tsx:340` and `pdfGenerator.ts:384`,
  - **When** the header section's migration completes and the full golden suite runs,
  - **Then** both surfaces' outputs still match their own pre-refactor captures under R9/R11's sanctioned comparison rules (preview still shows its notes, PDF still shows its own), and the suite passes — the refactor changed structure, not output, divergence preserved.
- AE3. Covers R5, R6.
  - **Given** a target configuration whose header text contains a genuinely non-WinAnsi glyph like `中`,
  - **When** the PDF is exported from the migrated pipeline,
  - **Then** export succeeds with the glyph sanitized exactly as today and the preview is untouched by PDF font handling.

### Success Criteria

- SC1. With the migration complete, the golden suite passes: both surfaces' outputs for the full configuration matrix match the pre-refactor references under R9/R11's sanctioned comparison rules (structure and content exact, except the PDF's parsed-coordinate 1-ULP tolerance and its derived length/offset exemptions).
- SC2. A deliberate one-line change to a drawing constant in the emit layer — any constant except the R13 registry's listed exception values, which intentionally affect only one surface — produces a detected output change on both surfaces (proving the structure is real, not vestigial duplicate code paths that still run). A two-surface reaction proves wiring, not single ownership; R11's final-step interpreter audit covers the ownership half.
- SC3. `npm test` and `npm run build` are green at every migration step and at completion; every divergence enumerated in the R13 registry (the four documented plus the review-found per-surface values) is still present, each documented as intentional in the golden-test fixtures.
- SC4. The AGENTS.md §5.2 manual PDF inspection ritual still applies to the final result of this plan as it does today (the CI harness that would replace it is out of scope), and the final visual inspection confirms the sheets look exactly as they did pre-refactor.
- SC5. AGENTS.md §4.1 is updated at completion to the post-refactor reality — one emitted operation stream, two thin interpreters, the R13 registry as the only place per-surface decisions live — so future coding agents follow the new architecture instead of the stale two-copy lockstep discipline.

### Outstanding Questions

- **Vocabulary extension failure mode.** If the deferred template registry or a future sheet needs a primitive the settled vocabulary lacks, the fallback is extending the op types plus both interpreters plus fixtures — acceptable, and U2 sizes the initial vocabulary against the known roadmap items (DOPE card, calibration marks, template families) to minimize how often it happens.

### Sources / Research

- `docs/decisions.md:31` — ADR-005 "Shared Physical-Inch Layout Engine for 1:1 SVG/PDF Parity", the parity promise this plan makes mechanically true.
- Verified divergence and duplication citations: `TargetPreview.tsx:68,95,107,340,534,539,576,603`; `pdfGenerator.ts:156,164,384,563,568,598-599`; `App.tsx:89,112`; `pdfGenerator.test.ts` (53 lines: byteLength/page-count/dimensions only); `vite.config.ts` (`test: { environment: 'node' }`).
- Quote dossier from the grounding scout: `/tmp/compound-engineering-501/ce-brainstorm/drawops-001/grounding.md` (~140 lines: layout shapes, duplicated drawing code, divergences, font/text constraints, ADR-005 and AGENTS.md invariant text).
- `docs/ideation/2026-12-03-open-ideation.html` — "One-drawing architecture", survivor #1 (Confidence 90%, Complexity High), six-frame convergence.

---

## Planning Contract

### Key Technical Decisions

- KTD1. **Emit stage beside the layout math, not a rewrite of it.** `src/lib/drawOps.ts` exports the typed op union and `emitTargetOps()`, which consumes today's `computeTargetLayout()` result (inches, top-left origin) and returns the ordered stream; section emit functions are added there as migration proceeds. `targetLayout.ts` keeps its AGENTS.md §4.1 single-source status; interpreters consume only the op stream. Instantiates KD3.
- KTD2. **Operations carry display-ready formatted strings.** Resolves the string seam: `targetLayout.ts:3-11` already imports the unit formatters, so keeping formatting at the emit boundary reproduces both surfaces' text exactly with zero new drift risk. A number-carrying seam with one shared formatter is the cleaner route for future dual-unit/i18n work and belongs to that follow-up.
- KTD3. **One canonical draw order (the PDF's grouped order) plus a single sanctioned preview re-record.** The two renderers' intra-cell orders already differ — the preview interleaves half-grid ticks per row/column (`TargetPreview.tsx:437-446,487-496`), the PDF groups them in trailing passes (`pdfGenerator.ts:499-522`) — so no single stream preserves both. The emitted stream adopts the PDF's grouped order, established in the preview **before** that section migrates: its emission is reordered to the grouped order with no other change and its preview goldens are re-recorded once, in a dedicated signoff commit against still-unmigrated code so the diff is provably order-only (ticks and grid lines overlapping nothing is confirmed by the U1 audit); the migration then runs with all goldens frozen and must pass untouched. The U1 audit also diffs header and footer element order between the renderers; every section whose orders differ joins the same reorder-then-migrate treatment, so no later unit faces a red preview golden with no sanctioned remedy. The PDF goldens stay untouched throughout. This is the KD2 signoff path exercised, not a divergence fix. (session-settled: user-directed — inherits KD2's "any output change is a bug until signed off"; chosen over an order-tolerant preview serializer: grouping sibling primitives is fragile and would mask real order bugs.)
- KTD4. **The R15 semantics contract includes a per-op-type PDF emission recipe.** The written contract pins, for every op type, how each interpreter must emit: line → `drawLine` with explicit endpoint assignment (ops store geometry top-/left-first, matching the preview; the PDF recipe maps to today's bottom-to-top and left-to-right operand order — a declared interpreter rule, not a divergence), diamond → the existing `drawSvgPath` M/L/Z template, circle → `drawCircle` (primitive choice is byte-visible in the pdf-lib output), text anchor/baseline/alignment and font identity (a text op carries a named font role; the PDF recipe maps it to the four embedded fonts and the preview emits the matching `fontFamily`/`fontWeight` — font selection must not live in either interpreter), rectangle corners, stroke placement, and dash arrays as registry values (preview `"0.04 0.03"` inches vs PDF `[3, 2]` points — 0.04 in ≠ 3 pt, so per-surface, per R13). Without the recipe table, the first migrated section dies by a wall of unexplained token diffs.
- KTD5. **Emit arithmetic mirrors the preview's inch math.** The preview snapshot has zero numeric tolerance, so the emit stage computes the way the preview does today (layout values first, multiply late, e.g. `cell.gridCenterX + i * cell.gridStepIn`); only the PDF interpreter's `toPt` application may use the point-space grouping whose ULP drift R11 already sanctions.
- KTD6. **Preview golden = whole-component SSR snapshot, zero new dependencies.** The test environment is `environment: 'node'` with no jsdom or testing-library, so `renderToStaticMarkup(<TargetPreview .../>)` is the only dependency-free way to cover the sheet plus the out-of-`<svg>` `layoutWarning` banner R9 requires. A custom serializer normalizes attribute order and insignificant whitespace (R11) and additionally makes grouping containers transparent: the snapshot is a flattened, ordered list of drawable elements with their geometry, paint, and text, so an interpreter may wrap ops in its own `<g>` nesting while any visual or textual difference still fails. `lucide-react` stays pinned in `package-lock` for the migration window; if wrapper-class or icon-path churn appears despite the pin, the resolution is reverting the dependency change — never a re-record (KTD8).
- KTD7. **Migration unit = renderer function boundary, and doc construction is frozen.** Grid, ticks, labels, border, and aiming share `TargetCellSvg` / `drawTargetCell` on both surfaces, so the cell migrates as one step; the remaining units are the header/notes text block, the footer table, and final cleanup. Document construction (metadata strings, Helvetica/Helvetica-Bold/Courier/Courier-Bold embed order, `save()` flags — `pdfGenerator.ts:133-145`) copies verbatim into the PDF interpreter at golden-capture time and is never a migration unit, because it lives inside the exact object-model comparison. (session-settled: user-approved — inherits KD3's section-by-section migration; chosen over finer section names, which the shared functions cannot honor.)
- KTD8. **`UPDATE_GOLDENS` is fenced during migration.** A golden failure mid-migration is fixed by reverting the step's commit — goldens predate the migration and stay untouched. `UPDATE_GOLDENS` may run only for the sanctioned reorder signoff re-records (KTD3) and for adding fixtures under R13's discovered-divergence path, never to re-record existing references; a fixture added mid-migration is captured by running the harness against the U1 golden commit (e.g. a git worktree of it) so it records pre-refactor truth, and only the new reference files land on the migration branch. Without this fence the path of least resistance after two red runs is re-recording, which kills the KD2 property.
- KTD9. **The fixture matrix is fixed at 16 configurations, run against both surfaces.** Branch coverage from `types/target.ts:49-88` and the renderers: (1) direct/imperial/letter/single/B&W baseline; (2) direct/color; (3) direct/metric; (4) direct/A4; (5) direct/ledger; (6) direct/two-up; (7) direct/four-up; (8) direct with `clickValueId: 'none'` (3-row footer variant); (9) direct with >7 holdover columns (font-size branch); (10) direct with a custom title containing `×` and `—`; (11) direct with a title containing `中`; (12) direct with a custom-load header; (13) direct with `layoutWarning` (offset past grid — small paper, large sight height); (14) offset/imperial/letter/single/B&W; (15) offset/color/four-up (drives the R14 badge-width clamp); (16) offset/metric with the holdover table disabled. Both `zeroMode`s must appear in every migrated section's fixtures because direct and offset draw different primitive sets.
- KTD10. **The divergence registry is a tracked artifact created during golden capture.** `src/lib/divergenceRegistry.ts` holds the surface-tagged values and named rules as importable constants (its sole reader is `emitTargetOps()` — interpreters never import it; they receive per-surface values on the ops, and only R14's font-metric call runs interpreter-side; R13's deletion point). It is seeded by the source-level audit run at U1 — expected entries: badge sizing rules, title size, scale-box height, subtitle size, notes-line strings (today hardcoded per renderer, not in the layout object), axis/grid line weights, POI-leader endpoint formulas (different formulas, not just coefficients: `poiX + 0.31 * s` vs `poiX + poiRadius + 2` pt), footer baseline math (`+0.032` in vs `-2.8` pt variants), dash arrays, and metadata sanitization scope (R6 covers the PDF metadata title, not only stream text). A lazy-boundary source test asserts no `pdf-lib` import in `src/lib` outside `pdfGenerator.ts`, mechanically verifying R5/KTD1's boundary.

### Assumptions

- One PR: U1–U6 land on a single branch; no `Waits on:` groups. The golden-reference commits stay separate within the branch per R8.
- The U4 preview re-record's "signoff" in an unattended pipeline is the PR review the user performs — the diff is one isolated commit with the visual-no-change argument in its message.
- pdf-lib stays at 1.17.1 for the migration; a version bump during the window requires re-capturing goldens and is separate work.
- Node's `zlib` inflates pdf-lib's `FlateDecode` content streams for the golden harness (R11's decompression step); no new dependency.

### High-Level Technical Design

Two triggers apply: a data flow with distinct stages, and the op vocabulary as a small DSL surface. The sketch names both; the vocabulary's exact fields live in U2.

```mermaid
flowchart TB
  L[computeTargetLayout: inches, top-left origin] --> E[emitTargetOps: ordered draw-op stream]
  R[divergenceRegistry: surface-tagged values] --> E
  E --> P[Preview interpreter: ops to SVG]
  E --> D[PDF interpreter: ops to pdf-lib via emission recipes]
  P --> G[(Preview goldens: SSR snapshot)]
  D --> H[(PDF goldens: structure-aware compare)]
```

The registry feeds the emit layer, not the interpreters — interpreters stay logic-free (R4/R5), and per-surface values exist exactly once (R13). Goldens pin the two outputs independently (R9); the golden harness never touches production save paths.

### Sequencing

U1 (freeze) → U2 (vocabulary + conformance) → U3 (header/notes) → U4 (cell, includes the sanctioned re-record) → U5 (footer table) → U6 (cleanup + audit + docs). Each step lands with `npm test` and `npm run build` green before the next begins; a red step reverts whole per KTD8.

---

## Implementation Units

### U1. Golden harness and frozen references

- **Goal:** Freeze both surfaces' current output across the KTD9 matrix with pre-migration code, and create the divergence registry and lazy-boundary test it depends on.
- **Requirements:** R8, R9, R10, R13 (seed), R6 (metadata-sanitize scope pin).
- **Dependencies:** none.
- **Files:** `src/lib/goldens/matrix.ts`, `src/lib/goldens/pdfStream.ts` (zlib decompress + operator tokenizer + object-model snapshot), `src/lib/goldens/previewSerializer.ts`, `src/lib/goldens/pdfGolden.test.ts`, `src/lib/goldens/previewGolden.test.ts`, `src/lib/goldens/references/` (committed captures), `src/lib/goldens/lazyBoundary.test.ts`, `src/lib/divergenceRegistry.ts` (seeded, unwired).
- **Approach:** PDF side: `pdfGolden.test.ts` intercepts metadata stamping with `vi.spyOn(PDFDocument, 'create')` injecting `{ updateMetadata: false }` and restoring in `afterEach` — R8 neutralization with `pdfGenerator.ts` untouched; compare structure-aware per R11 — decompressed tokens with 1-ULP parsed-coordinate tolerance, exact remainder, `/Length`/xref offsets exempt. Preview side: `renderToStaticMarkup` over the whole `<TargetPreview>` (KTD6). `UPDATE_GOLDENS=1` rewrites references; KTD8 fences when it may run. Run the source-level audit now (KTD10) and seed the registry; the audit must catch per-surface values the review rounds enumerated plus footer baselines and the notes-line strings. The audit also diffs header, cell, and footer element order between the two renderers and records every section whose orders differ — that set, not just the cell, gets KTD3's reorder-then-migrate treatment. The lazy-boundary test exempts `src/lib/goldens/` harness files, which may import pdf-lib to inspect the object model.
- **Execution note:** Golden-only step — zero production behavior change; the registry file exists but nothing imports it yet. Commit references separately from harness code (R8).
- **Patterns to follow:** existing `src/lib/*.test.ts` vitest style; `pdfGenerator.test.ts` smoke assertions per fixture keep running alongside (R10).
- **Test scenarios:**
  - Two consecutive harness runs with no code change produce byte-identical references (metadata neutralization holds).
  - Mutating one tokenized coordinate operand by 1 ULP still passes; 2 ULP or a changed operator token fails; a non-exempt dictionary change fails.
  - A precheck sweeps every PDF coordinate and inch-derived sizing operand across all 16 fixtures through both today's generator path and the KTD5 inch-first expression and asserts maximum deviation ≤ 1 ULP; if any operand exceeds it, the PDF interpreter must reproduce the point-space grouping before U3 begins.
  - All 16 fixtures produce a PDF golden and a preview golden; the `layoutWarning` fixture's preview capture contains the banner markup and its PDF capture pins the silence.
  - The lazy-boundary test fails if any `src/lib` module except `pdfGenerator.ts` imports `pdf-lib`.
- **Verification:** `npm test` and `npm run build` green on unmodified renderers; references committed.

### U2. Draw-op vocabulary, semantics contract, conformance

- **Goal:** Define the op types, write the R15 semantics contract including KTD4's emission recipes, and prove both interpreters implement it on a synthetic op set before any real section migrates.
- **Requirements:** R1, R2 (foundation), R13, R14 (measurement-rule hook shape), R15.
- **Dependencies:** U1.
- **Files:** `src/lib/drawOps.ts` (op union + `emitTargetOps()` skeleton), `src/lib/drawOps.conformance.test.ts`, op-to-SVG helper in `TargetPreview.tsx`, op-to-pdf-lib helper in `pdfGenerator.ts`, `src/lib/divergenceRegistry.ts` (wired).
- **Approach:** Vocabulary-minimal for today's sheets with roadmap headroom: `line`, `circle`, `rect`, `path` (point list — the POA diamond's `drawSvgPath` template maps here), `text` (anchor, alignment, size as inches, named font role), fill/stroke as PDF float triplets (R1), opacity, dash pattern via registry, and per-surface variant fields that reference registry entries rather than inline literals. The badge's measured-width op carries text plus a named sizing rule and the per-surface coefficients, which the emit layer reads from the registry (KTD10) — the rule names are what R14 keeps interpreter-resident; interpreters receive the parameters on the op. Interpreters gain translate helpers only — no section owns a constant.
- **Execution note:** Conformance test is the gate; no sheet section may consume ops until it passes.
- **Test scenarios:**
  - Synthetic op set through both interpreters renders per the written contract: coordinate frame, text baseline/anchor, rect corners, stroke placement, and the recipe-mapped pdf-lib calls (conformance, R15).
  - Each palette triplet formats to the preview's exact today-hex string and to the same triplet in the PDF stream (R1 round-trip).
  - A `path`-based diamond and a `circle` emit the same pdf-lib operators as today's `drawSvgPath`/`drawCircle` usage (primitive-pinning, KTD4).
  - Badge rule hook: preview resolves via character-count estimate, PDF via `fontBold.widthOfTextAtSize`, coefficients read from the registry (R14).
  - Every registry entry cites KD2 and its source file:line; an unregistered per-surface literal in `drawOps.ts` fails review (checklist, not automated).
- **Verification:** `npm test` (conformance + goldens still green — no section moved yet) and `npm run build`.

### U3. Migrate header and page-text section

- **Goal:** Title, subtitle, mode badge (with R14 measurement), scale box, divider, and notes line emit from the shared stream; both renderers' header code paths for it are deleted.
- **Requirements:** R1–R6, R13, R14; AE2, AE3.
- **Dependencies:** U2.
- **Files:** `src/lib/drawOps.ts` (`emitHeaderOps`), `src/components/TargetPreview.tsx`, `src/lib/pdfGenerator.ts`, `src/lib/divergenceRegistry.ts` (badge/title/notes/scale-box/subtitle values move in if audit missed any).
- **Approach:** Ops emit with the PDF's draw order (KTD3); the notes-line divergence survives as two registry-tagged strings. `sanitizePdfText()` semantics stay PDF-side (R6), covering both stream text and the metadata title.
- **Test scenarios:**
  - AE2: after this step the preview still shows its notes line and the PDF its own, goldens green (divergences pinned, not fixed).
  - AE3: the `中` fixture exports successfully with the glyph sanitized exactly as today; preview capture untouched by PDF sanitization.
  - Fixture 15 exercises the badge-width clamp through the measured-size rule on both surfaces.
  - Full golden matrix green; this section needs a reorder signoff commit only if the U1 order audit recorded header order divergence.
- **Verification:** `npm test`, `npm run build`; no header constants remain in either renderer except registry values.

### U4. Migrate the target cell

- **Goal:** Migrate the whole cell — labels, grid lines, half-grid ticks, border, aiming elements, POA diamond, offset rings, POI leader — in one step, including the single sanctioned preview golden re-record.
- **Requirements:** R1–R5, R11, R13, R15; AE1; KTD3, KTD5, KTD7.
- **Dependencies:** U3.
- **Files:** `src/lib/drawOps.ts` (`emitCellOps`), `src/components/TargetPreview.tsx` (`TargetCellSvg` body deleted), `src/lib/pdfGenerator.ts` (`drawTargetCell` body deleted), one preview-references-only re-record commit.
- **Approach:** Two commits. First, reorder the still-unmigrated `TargetCellSvg` to the PDF's grouped order with no other change and re-record the preview cell goldens once, in a dedicated signoff commit — against untouched code, so the diff is provably order-only (KTD3). Then migrate the cell to ops and both surfaces' goldens must pass untouched for the rest of the migration. POI-leader endpoint formulas and dash arrays come from the registry at emit time (KTD10); op arithmetic stays in inch-first preview form (KTD5).
- **Execution note:** Golden-gated per KD4. If PDF goldens fail on anything except ULP-exempt coordinates, the step is wrong — revert whole (KTD8). The re-record commit contains reference files only.
- **Test scenarios:**
  - Direct and offset fixtures (both branches of the aiming block) green pre/post.
  - The re-record diff is order-only: same token multiset per fixture, different sequence; no numeric or textual delta outside position ordering.
  - Single- and multi-up fixtures draw identical cell ops per cell position.
  - POI leader reproduces each surface's distinct endpoint formula from the registry.
- **Verification:** `npm test`, `npm run build`; `TargetCellSvg` and `drawTargetCell` no longer draw.

### U5. Migrate the footer holdover table

- **Goal:** Footer table header, rows, columns, click-row variant, and per-surface baseline math emit from the shared stream.
- **Requirements:** R1–R5, R13; KTD5.
- **Dependencies:** U4.
- **Files:** `src/lib/drawOps.ts` (`emitFooterOps`), `src/components/TargetPreview.tsx`, `src/lib/pdfGenerator.ts`, `src/lib/divergenceRegistry.ts` (baseline math values).
- **Approach:** Text ops with the registry's baseline rules reproduce each surface's vertical placement; the >7-column font-size branch and the 3-vs-4-row click variant are layout-side op choices, not interpreter logic.
- **Test scenarios:**
  - `clickValueId: 'none'` fixture pins the 3-row variant on both surfaces.
  - >7-column fixture pins the smaller-font branch; metric and Imperial formatting byte-stable.
  - Table-disabled fixtures (16) emit no footer ops; PDF object model and preview snapshot match goldens.
- **Verification:** `npm test`, `npm run build`.

### U6. Final cleanup, interpreter audit, documentation

- **Goal:** Delete the last duplicated drawing helpers, prove single ownership, and land the docs so the new architecture is the recorded discipline.
- **Requirements:** R11 (final step), R2 (no surviving constants), SC2, SC4, SC5.
- **Dependencies:** U5.
- **Files:** `src/components/TargetPreview.tsx`, `src/lib/pdfGenerator.ts`, `AGENTS.md` (§4.1), `docs/decisions.md` (ADR).
- **Approach:** Delete `getPalette`/`getSvgPalette`, `drawDiamond`, `drawCenteredText`, `drawRightText`, and any remaining per-section constants that became dead; run the R11 audit as a human checklist (no sheet-section constants, per-section adjustments, or fallback paths in renderer code, except the R14 font-metric invocation KTD4 keeps in the PDF interpreter); append the one-drawing-architecture ADR to `docs/decisions.md` with KD1–KD4 as its decision context; update AGENTS.md §4.1 to describe the emit-once/interpret-twice architecture with the registry as the sole per-surface decision point; run the AGENTS.md §5.2 manual visual pass over the affected modes (SC4).
- **Execution note:** The audit and visual pass are checklists in the PR description, not invented automated proofs.
- **Test scenarios:**
  - SC2 mutation check: changing one emit-layer constant outside the registry fails goldens on both surfaces; changing a registry value fails only its tagged surface.
  - Full golden matrix green; lazy-boundary test green; no `pdf-lib` symbol outside `pdfGenerator.ts` in `src/lib`.
  - Existing `pdfGenerator.test.ts` suite green unchanged (R10).
- **Verification:** `npm test`, `npm run build`, `docker compose up -d --build` + health + `curl -sI http://localhost:8080/` 200, manual §5.2 visual pass confirmed.

---

## Verification Contract

| Check | Command / gate | Proves | When |
|---|---|---|---|
| Full suite | `npm test` | Goldens (both surfaces, 16 fixtures), conformance, registry wiring, lazy boundary, existing `pdfGenerator.test.ts` (R10) | Every U step and at completion |
| Types + build | `npm run build` | `tsc -b` clean; pdf-lib stays behind the lazy import (AGENTS.md §4.2, KTD10 test) | Every U step and at completion |
| Golden integrity | Diff review of reference files | Reference files change only in U1's capture commit, KTD3's reorder signoff re-records, and R13 fixture additions captured from the U1 baseline (KTD8); no existing reference is ever re-recorded | At PR review |
| Container | `docker compose up -d --build`; `docker ps --filter name=zerosheet`; `curl -sI http://localhost:8080/` | Shipped artifact healthy, `200 OK` (AGENTS.md §5.3) | At completion |
| Visual | AGENTS.md §5.2 manual render + inspect of Direct B&W single, offset color 4-up, custom-load header | Sheets look exactly as pre-refactor (SC4); the ritual stays until the deferred CI harness replaces it | At completion |
| Mutation probe | SC2 one-line emit-layer change + registry change, reverted after | Wiring and single ownership (SC2) | U6 |

No `release:validate` equivalent and no CI pipeline exist in this repo; browser-level smoke of preview render and PDF export belongs to the deferred CI fidelity harness follow-up, so completion coverage here is the container check plus the §5.2 manual visual pass.

## Definition of Done

- **Global:**
  - SC1: full golden matrix passes against the pre-refactor references under R9/R11's comparison rules; reference files change only in U1's capture commit, KTD3's reorder signoff re-records, and R13 fixture additions made from the U1 baseline (KTD8).
  - SC2: mutation probe shows both-surface reaction to emit-layer constants and one-surface reaction to registry values.
  - SC3: `npm test` and `npm run build` green at every step and at completion; every R13 registry divergence still present and labeled intentional in fixtures.
  - SC4: manual §5.2 visual pass confirms pre-refactor appearance.
  - SC5: AGENTS.md §4.1 updated in this PR.
  - Unit completion: for each of U1–U6, its Verification line ran green.
  - No dead code from abandoned attempts survives in the diff (failed-step reverts leave nothing behind; KTD8).
  - `src/lib/divergenceRegistry.ts` is the only place per-surface drawing values live, read only by the emit layer; no sheet-section constants remain in either renderer except the R14 font-metric invocation in the PDF interpreter (R11 audit checklist completed in the PR description).
  - `docs/decisions.md` gains an ADR for the one-drawing architecture (the refactor's own record, per AGENTS.md's ADR practice); this plan's KD1–KD4 supply its decision context.

---

## Deferred / Open Questions

Entries below are review items left for the author; they do not block implementation.

### From 2026-12-03 review

- **Printed-sheet grid-overflow warning needs a product call** — Requirements R7 (preview-only affordances excluded from the emitted stream) vs Scope Boundaries (P2, product-lens cross-model peer, confidence 75)

  The on-screen banner that warns when the impact point lands past the grid is classed as preview chrome outside the shared stream, while the boundaries list the PDF's silence about the same case as one of four divergences to fix later. If it is chrome, the follow-up has nothing to fix; if it is a divergence, the exclusion shuts it out of the single-source structure the fix would use — and it is the divergence with real consequence: a printed sheet whose impact point falls off the grid currently says nothing on paper. The answer (should the printed PDF ever show the warning?) decides whether it becomes a stream operation or stays preview chrome.
