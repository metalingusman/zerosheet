---
title: "CI Print-Fidelity Harness - Plan"
type: feat
date: 2026-12-04
topic: ci-print-fidelity-harness
artifact_contract: ce-unified-plan/v1
product_contract_source: ce-brainstorm
execution: code
---

# CI Print-Fidelity Harness - Plan

## Goal Capsule

- **Objective:** Every push and pull request on ZeroSheet mechanically proves that all 16 rendered target PDFs match visually signed-off baselines pixel-for-pixel and that the live web app boots, updates its preview reactively, and lazily downloads a valid exact-scale PDF, retiring manual PDF eyeballing (`AGENTS.md` §5.2).
- **Means:** A private GitHub repository (`metalingusman/zerosheet`) running GitHub Actions on `ubuntu-24.04-arm` with a single pinned `linux/arm64` Docker container for PDF raster reftests and headless Chromium functional smoke alongside the untouched structural golden suite (KTD1, KTD2, KTD5).
- **Authority:** Product Contract R1–R14 and session-settled Key Decisions KD1–KD7 govern scope and behavior; Planning Contract KTD1–KTD7 govern mechanism choices within those bounds. Zero modifications to production drawing/layout code (`src/lib/targetLayout.ts`, `src/lib/drawOps.ts`, `src/lib/pdfGenerator.ts`, `src/components/TargetPreview.tsx`) or frozen structural references (`src/lib/goldens/references/*.pdf.txt`) are permitted in this work.
- **Execution profile:** Code; ships as one pull request against `main` after landing the completed `refactor-one-drawing-architecture` branch onto `main` during repository bootstrap (U1).
- **Stop conditions:** Stop and escalate if `ubuntu-24.04-arm` is unavailable on the private repository's GitHub plan, if local `linux/arm64` container rasters do not match GitHub Actions `ubuntu-24.04-arm` rasters at zero pixel diff, or if any existing structural golden (`npm test`) fails.
- **Remaining work owner:** `ce-work` executes U1–U7, performs the one-time visual baseline signoff, and lands the PR.
- **Product Contract preservation:** Product Contract unchanged from the confirmed `ce-brainstorm` scoping synthesis.

---

## Product Contract

### Summary

Stand up a private GitHub repository (`zerosheet`) with a GitHub Actions CI pipeline that gates every push and pull request on unit tests, fast structural goldens, production build, headless Chromium functional smoke, and bit-identical PDF raster reftests run inside a pinned Linux container. The raster suite covers all 16 existing fixture configurations against visually signed-off PNG baselines, emits diagnostic diff images on any mismatch, and refreshes baselines only through a dedicated update-only workflow separate from comparison — retiring the manual visual PDF inspection step in `AGENTS.md` §5.2.

### Problem Frame

The one-drawing architecture refactor (`ADR-012`) eliminated accidental preview/PDF drift by construction and pinned both surfaces with 16 structural golden fixtures (`src/lib/goldens/references/*.pdf.txt` and `*.preview.txt`). Those structural checks only prove that PDF operators and SSR preview markup did not change from pre-refactor output; they cannot tell whether a rendered PDF draws cleanly without clipped text, broken typography, or visual regressions when layouts intentionally evolve, nor do they exercise the built browser app or lazy PDF export in a real browser.

Today ZeroSheet has no git remote, no CI workflow, no PDF rasterizer, and no browser test harness (`package.json`, `vite.config.ts`). The sole visual safety net is the manual render-and-eyeball ritual in `AGENTS.md` §5.2, which runs by hand after every layout or PDF edit. Because this is an early-stage application that has never been broadly audited across all 16 target modes, confirming and preserving 100% accurate PDF drawing requires mechanical visual verification on every change.

### Key Decisions

- KD1. **Sequence the structural refactor, then the CI fidelity harness, then the template registry.** (session-settled: user-directed — chosen over building CI or templates first: single-sourced drawing makes visual verification test the renderers rather than convention parity.) Carried forward from `docs/plans/2026-12-03-2102-refactor-one-drawing-architecture-plan.md`.
- KD2. **Preserve all existing preview/PDF divergences as-is.** (session-settled: user-directed — chosen over fixing divergences now: initial raster baselines pin today's exact outputs so divergence fixes stay a separate, visible follow-up.) Governs R4, R7.
- KD3. **Create a private GitHub repository (`zerosheet`) and wire GitHub Actions CI now.** (session-settled: user-directed — chosen over local-first without remote CI or local-only: every push and PR needs automated gating immediately.) Governs R1, R2.
- KD4. **Use a pinned Linux container for bit-identical PDF rasterization locally and in CI.** (session-settled: user-approved — chosen over CI-authoritative-only baselines or embedding custom fonts in PDFs: preserves `StandardFonts` and frozen `.pdf.txt` references while eliminating macOS vs Linux rendering drift.) Governs R3, R4.
- KD5. **Keep headless browser verification strictly functional smoke with no preview PNG baselines.** (session-settled: user-approved — chosen over curated or full 16-fixture preview PNGs: avoids doubling visual baseline churn while SSR preview goldens already pin preview markup.) Governs R9, R10, R11.
- KD6. **Keep both verification tiers and retire manual `AGENTS.md` §5.2 eyeballing.** (session-settled: user-approved — chosen over deleting structural `.pdf.txt` goldens or keeping manual PDF opening for intentional visual changes: keeps sub-second non-Docker checks in `npm test` while diff PNGs replace manual PDF inspection.) Governs R5, R6, R12, R13.
- KD7. **Gate every push and pull request on strict pixel-diff raster reftests with one-time initial visual signoff.** (session-settled: user-approved — chosen over adding prepress scale/margin preflight heuristics or path-filtered CI: prevents path-filter blind spots from indirect text-formatting changes while keeping carrying cost low.) Governs R2, R4, R7, R8.

### Requirements

**Remote Repository & CI Pipeline**

- R1. Create a private GitHub repository named `zerosheet` under the authenticated account (`metalingusman`) with `main` initialized from the completed `refactor-one-drawing-architecture` branch while keeping `tsconfig.tsbuildinfo`, `docs/ideation/`, and `docs/plans/` excluded from git.
- R2. Run a GitHub Actions workflow on every push and pull request without path filters that gates on `npm test`, `npm run build`, the pinned-container PDF raster reftests, and the headless browser functional smoke suite.

**Deterministic PDF Raster Reftests**

- R3. Rasterize and compare all 16 configurations from `src/lib/goldens/matrix.ts` inside one pinned Linux container image so local macOS runs and CI runs produce bit-identical PNG pixels against a single committed baseline set.
- R4. Compare rendered fixture PNGs at strict zero pixel tolerance against committed baselines pinning current outputs (KD2 preserved divergences included), failing on any pixel difference, dimension mismatch, multi-page overflow, missing baseline, or orphan baseline PNG not in `GOLDEN_FIXTURES`.
- R5. Emit visual diagnostic PNG artifacts on every raster failure (composite expected/actual/diff on pixel mismatch, padded expected/actual on dimension mismatch, or actual PNG on missing baseline) into a gitignored directory and upload them as directly viewable GitHub Actions artifacts.
- R6. Provide a dedicated update-only baseline refresh command inside the same pinned container that writes only raster PNG baselines, never touches `src/lib/goldens/references/*.pdf.txt` or `*.preview.txt`, never compares against what it wrote, and never emits a passing test verdict.
- R7. Complete a one-time visual audit of all 16 initial raster PNG baselines before committing them, recording any pre-existing layout defect as a follow-up item rather than editing renderer code or frozen `.pdf.txt` references in this PR.
- R8. Enforce the harness's refusal and non-vacuous-update invariants with automated tests verifying that missing, drifted, dimension-mismatched, multi-page, and orphan baselines fail loudly and that baseline refresh neither reports a passing comparison nor mutates frozen `.pdf.txt` files.

**Headless Browser Functional Smoke**

- R9. Serve the built `dist/` bundle inside the pinned container and verify in headless Chromium that the app renders the initial live preview SVG with zero `console.error` events and zero uncaught `pageerror` events.
- R10. Verify reactive UI-to-preview updates in headless Chromium (switching configuration controls updates the rendered preview SVG) while confirming no lazy PDF chunk has been fetched before export.
- R11. Trigger PDF export through the header `"Download PDF"` control and verify that a lazy JS chunk loads on demand, a `.pdf` file downloads with valid `%PDF-` magic bytes, and `pdf-lib` parses 1 page with exact `72 pt/in` dimensions matching the selected paper size.

**Existing Invariants & Documentation**

- R12. Keep `npm test`, `npm run build` (`tsc -b && vite build`), `src/lib/goldens/lazyBoundary.test.ts`, and all 32 existing structural golden references (`src/lib/goldens/references/*`) untouched and green on the host without requiring Docker for `npm test`.
- R13. Update `AGENTS.md` §5.2 to retire manual scratch-PDF eyeballing in favor of the pinned-container raster reftest and diff-review workflow, and record the harness design in `docs/decisions.md` as `ADR-013`.
- R14. Update `.gitignore` and `.dockerignore` so generated raster diff artifacts and Playwright outputs stay untracked and new harness, CI, and baseline directories never bloat or invalidate the production `Dockerfile` build context.

<!-- ce-section: work-relationships -->
### How This Work Fits Together

This plan owns Step 2 of the KD1 `3 → 2 → 1` one-drawing architecture program — the automated CI print-fidelity harness — and leaves surrounding areas as contextual candidates rather than active scope. The breakdown below reflects current understanding and is not a committed roadmap.

- **One-Drawing Architecture refactor** (`docs/plans/2026-12-03-2102-refactor-one-drawing-architecture-plan.md`): *Depends on* its single draw-op stream and 16-fixture `GOLDEN_FIXTURES` matrix; lands on `main` during repository bootstrap (U1).
- **Divergence fixes** (`src/lib/divergenceRegistry.ts`): *Enabled by* this harness; fixing KD2 divergences will be the first intentional visual PR that exercises diff-PNG review and defines the post-refactor policy for updating `.pdf.txt` structural references.
- **Print Trust Protocol** (`PrintScaling=/None`, measured printer calibration loop): *Can proceed independently of* this harness; owns physical printer scaling on paper, whereas this harness owns digital PDF drawing fidelity before printing.
- **Template registry** (KD1 step 1): *Depends on* both the completed refactor and this harness so every new target family automatically inherits visual PDF regression gating.

### Acceptance Examples

- AE1. Covers R4, R5.
  - **Given** all 16 raster baselines are committed and green,
  - **When** a drawing offset or stroke width shifts by 1 pixel on a single fixture,
  - **Then** the raster reftest fails loudly naming that fixture, writes a composite `[expected | actual | diff]` PNG to `fidelity/test-results/pdf-diffs/`, and GitHub Actions uploads the PNG artifact directly on failure.
- AE2. Covers R6, R8, R12.
  - **Given** committed raster baselines and frozen `src/lib/goldens/references/*.pdf.txt` files,
  - **When** a developer runs the dedicated raster baseline update command,
  - **Then** only `fidelity/baselines/*.png` files are written, no `.pdf.txt` or `.preview.txt` file changes, and the command exits without comparing against what it wrote or claiming a passing test verdict.
- AE3. Covers R4, R5.
  - **Given** a fixture PDF that unexpectedly produces 2 pages or switches paper dimensions (such as Letter to A4),
  - **When** the raster reftest runs,
  - **Then** the harness fails cleanly with an explicit page-count or `WxH` dimension error and emits diagnostic PNG output instead of crashing inside `pixelmatch` or silently dropping page 2.
- AE4. Covers R9, R10, R11.
  - **Given** a built `dist/` bundle served in headless Chromium,
  - **When** the app loads, switches to Offset Zero and High-Vis color, and clicks the header `"Download PDF"` button,
  - **Then** zero console or page errors occur, no lazy PDF chunk loads before clicking export, a new `/assets/*.js` chunk responds `200` on click, and the downloaded `.pdf` parses in `pdf-lib` as 1 page at exact `72 pt/in` dimensions.

### Success Criteria

- SC1. Every push and pull request on private repository `metalingusman/zerosheet` executes `.github/workflows/ci.yml` on `ubuntu-24.04-arm` and passes green across `npm test`, `npm run build`, all 16 PDF raster reftests at zero pixel diff, and headless Chromium functional smoke.
- SC2. Running the pinned-container raster verification locally on Apple Silicon macOS produces `0` differing pixels against the exact same committed PNG baselines verified by GitHub Actions `ubuntu-24.04-arm`.
- SC3. All 16 initial baseline PNGs pass one-time visual signoff before commit, and `git diff` confirms zero changes to `src/lib/goldens/references/*` or production drawing/layout source files.

### Scope Boundaries

**Deferred to Follow-Up Work**

- Fixing the preserved KD2 preview/PDF divergences in `src/lib/divergenceRegistry.ts` and amending the post-refactor update policy for frozen `.pdf.txt` references.
- Print Trust Protocol (`PrintScaling=/None`, measured printer calibration loop for physical printer scaling on paper).
- Target template registry (KD1 step 1).
- Any pre-existing visual layout defects noticed during the one-time audit of the 16 initial PNG baselines (recorded as follow-up issues rather than modified inside this PR).
- Untracking and gitignoring `tsconfig.tsbuildinfo` repo-wide (currently tracked from `b43fb81`; left unstaged during this work per existing branch hygiene).

**Considered and Not Built (Non-Goals)**

- Programmatic layout, collision, and scale-box preflight assertions — excluded by user scope selection and KD7; revisit only if new templates repeatedly miss layout overlaps before initial baseline signoff.
- Browser-rendered SVG preview PNG baselines — excluded by KD5; SSR preview markup goldens plus the shared draw-op stream cover preview structure without doubling PNG churn. Revisit if CSS or browser SVG rendering regressions slip past SSR goldens and functional smoke.
- Path-filtered CI triggers — excluded by KD7; upstream formatting changes in `src/lib/units.ts`, `src/lib/ammoEstimator.ts`, or `src/data/presets.ts` can alter PDF text wrapping without touching renderer files. Revisit only if private-repo Actions minutes approach monthly limits.
- ESLint setup and production nginx container runtime checks in CI — outside print-fidelity CI scope; nginx container verification stays in `AGENTS.md` §5.3. Revisit if lint drift or nginx config regressions recur.
- Native `amd64` baseline parity — unnecessary while pinning `linux/arm64` natively on both Apple Silicon and GitHub `ubuntu-24.04-arm`; revisit only if an `amd64`-only CI host is adopted.

---

## Planning Contract

### Key Technical Decisions

- KTD1. **Single pinned `linux/arm64` container (`Dockerfile.fidelity`) built on `mcr.microsoft.com/playwright:v<exact>-noble` + `poppler-utils` + `fonts-urw-base35`.** Governs R3, R9, R11. Uses Microsoft's official multi-arch Playwright Noble image (pinned to the exact `@playwright/test` version in `package.json` and its `linux/arm64` digest) with `poppler-utils`, `fonts-urw-base35`, `fontconfig`, and `LANG=C.UTF-8` / `LC_ALL=C.UTF-8` layered on top. `fonts-urw-base35` supplies deterministic Nimbus Sans and Nimbus Mono PS metrics for `pdf-lib`'s non-embedded `StandardFonts`. Rejected `node:22-bookworm-slim` + `playwright install chromium --with-deps` (heavier cold builds and 80+ unpinned Chromium OS packages) and rejected `pdfjs-dist` + `node-canvas` (native Cairo build churn and slower JS rendering).
- KTD2. **Pin `linux/arm64` natively and run GitHub Actions on `ubuntu-24.04-arm`.** Governs R2, R3. Research verified that `pdftoppm` output drifts across `amd64` vs `arm64` (FPU/FMA/FreeType rounding on `0.5pt` hairlines) and confirmed `ubuntu-24.04-arm` (2 vCPUs) is available on Free private GitHub repositories under included monthly minutes. Pinning `--platform linux/arm64` (enforced by an architecture assertion inside the container harness) delivers native speed with zero emulation on Apple Silicon and bit-identical pixels in CI. Rejected `--platform linux/amd64` on `ubuntu-latest` because it forces Rosetta/QEMU emulation for Chromium and Poppler on every local run.
- KTD3. **Isolate all harness code outside `src/` under `fidelity/` with dedicated Vitest, TypeScript, and Playwright configs.** Governs R8, R12, R14. `tsconfig.json` compiles all of `src/` with no `@types/node`, default `vite.config.ts` runs Vitest on the macOS host, and `src/lib/goldens/lazyBoundary.test.ts` bans `pdf-lib` imports in `src/lib/` outside `pdfGenerator.ts`/`goldens/`. Keeping harness scripts, raster tests, Playwright specs, and PNG baselines under `fidelity/` (scoping host `npm test` in `vite.config.ts` to `src/**/*.test.ts` and `fidelity/guard.test.ts` + `fidelity/rasterEngine.test.ts`) preserves clean `tsc -b`, fast non-Docker host tests, and zero production Docker context bloat.
- KTD4. **Rasterize at 150 DPI via `pdftoppm -png -r 150` (without `-singlefile`) and compare with `pixelmatch@8` (`threshold: 0, includeAA: true`) + `pngjs@7`.** Governs R4, R5. At 150 DPI, US Letter renders at `1275 × 1650 px` (`1.00"` scale box = `150 px`), keeping all 16 flat vector-art PNGs compact (~1–2 MB total) while resolving `0.5pt` hairlines and `7.5pt` callout text cleanly. Omitting `-singlefile` lets the harness assert strictly 1 rendered page file per PDF alongside `pdfDoc.getPageCount() === 1`, catching multi-page regressions that `-singlefile` would drop silently. `threshold: 0, includeAA: true` prevents anti-aliasing heuristics from hiding 1px hairline or glyph shifts inside a single pinned container; explicit pre-checks handle missing baselines, `WxH` mismatches, and orphan PNGs cleanly before calling `pixelmatch`.
- KTD5. **Bind-mount workspace with isolated `/app/node_modules` and separate update-only baseline CLI (`fidelity/update-baselines.ts`).** Governs R3, R6, R8. `scripts/run-fidelity-container.sh` builds/runs the pinned `linux/arm64` image with `npm ci` baked into `/app/node_modules`, mounts the repo root while shadowing `/app/node_modules` with an anonymous volume (`-v /app/node_modules`) plus `--init --ipc=host`, preventing macOS native binary clashes while writing `fidelity/baselines/*.png` and `fidelity/test-results/` back to the host cleanly. `npm run fidelity:update` runs `fidelity/update-baselines.ts` (never reusing `UPDATE_GOLDENS=1`, never touching `src/lib/goldens/references/*`, never comparing against what it wrote, per `docs/solutions/logic-errors/update-goldens-self-compare-vacuous-green.md`).
- KTD6. **Single-workflow GitHub Actions using `@v7` actions, `archive: false` single-file diff summary plus zipped full artifacts, and `mode=min` Buildx cache.** Governs R2, R5. Uses `actions/checkout@v7`, `actions/setup-node@v7`, `docker/setup-buildx-action@v4`, `docker/build-push-action@v7` (`load: true`, `cache-from: type=gha`, `cache-to: type=gha,mode=min`), and `actions/upload-artifact@v7` (`if: failure()`): one single-file `archive: false` upload for `fidelity/test-results/pdf-diffs/summary.png` (since `archive: false` rejects directories) so diffs render directly in the GitHub UI, plus a zipped upload of `fidelity/test-results/` for per-fixture PNGs and Playwright traces. Avoids retired `@v3` upload actions and prevents `mode=max` layer caches from exhausting the 10 GB private-repo cache cap.
- KTD7. **Verify Playwright lazy chunking via post-click `/assets/*.js` loads and scope export clicks to the header `"Download PDF"` button.** Governs R9, R10, R11. `src/App.tsx` renders two `"Download PDF"` buttons (header and preview section), so the test targets the banner button (`getByRole('banner').getByRole('button', { name: 'Download PDF' })`). Recording loaded `/assets/*.js` URLs before click and asserting a new `200` `/assets/*.js` response on click alongside `page.waitForEvent('download')`, `%PDF-` header check, and `PDFDocument.load(bytes)` dimension assertions verifies lazy loading without brittle chunk-filename coupling. Runs against `vite preview --host 127.0.0.1 --port 4173 --strictPort` with `--disable-dev-shm-usage`.

### High-Level Technical Design

#### System Topology & Dual-Mode Execution

```mermaid
flowchart TB
  Dev["Local Mac (Apple Silicon) / Coding Agent"] --> Wrap["scripts/run-fidelity-container.sh (--platform linux/arm64)"]
  GHA["GitHub Actions (ubuntu-24.04-arm, every push & PR)"] --> Fast["Host Job Steps: npm test + npm run build"]
  Fast --> Img["Pinned Container: Dockerfile.fidelity (Playwright Noble + poppler-utils + fonts-urw-base35)"]
  Wrap --> Img
  Img --> Mode{"Mode"}
  Mode -->|"Verify (CI & local)"| Raster["fidelity/pdfRaster.test.ts (16 GOLDEN_FIXTURES)"]
  Mode -->|"Verify (CI & local)"| Smoke["fidelity/browserSmoke.spec.ts (Chromium + vite preview dist/)"]
  Mode -->|"Explicit refresh only"| Update["fidelity/update-baselines.ts (write-only, no verify)"]
  Raster -->|reads| Baselines["fidelity/baselines/*.png (committed)"]
  Raster -->|on failure| Diffs["fidelity/test-results/pdf-diffs/*.png (gitignored, GHA artifact archive:false)"]
  Update -->|writes & prunes| Baselines
```

#### Raster Comparison & Failure-Artifact State Flow

```mermaid
flowchart TB
  Start["Fixture in GOLDEN_FIXTURES"] --> Arch{"linux + arm64?"}
  Arch -- No --> FailArch["Fail fast: wrong architecture"]
  Arch -- Yes --> Gen["generateTargetPdf() + PDFDocument.load()"]
  Gen --> Pages{"PDF pageCount == 1?"}
  Pages -- No --> FailPages["Fail loudly: multi-page overflow"]
  Pages -- Yes --> Ppm["pdftoppm -png -r 150 (no -singlefile)"]
  Ppm --> OutCount{"Exactly 1 PNG emitted?"}
  OutCount -- No --> FailPages
  OutCount -- Yes --> Exists{"Baseline PNG exists?"}
  Exists -- No --> EmitActual["Write <id>.actual.png + fail loudly"]
  Exists -- Yes --> Dims{"actual WxH == baseline WxH?"}
  Dims -- No --> EmitDim["Write padded [expected | actual] PNG + fail loudly"]
  Dims -- Yes --> Diff["pixelmatch (threshold: 0, includeAA: true)"]
  Diff --> Zero{"diffPixels == 0?"}
  Zero -- No --> EmitDiff["Write [expected | actual | diff] PNG + fail loudly"]
  Zero -- Yes --> Orphan{"Any orphan PNG in baselines?"}
  Orphan -- Yes --> FailOrphan["Fail loudly naming orphan files"]
  Orphan -- No --> Pass["Pass (0 differing pixels)"]
```

### Output Structure

```text
.
├── .github/
│   └── workflows/
│       └── ci.yml                       # GitHub Actions pipeline (ubuntu-24.04-arm)
├── Dockerfile.fidelity                  # Pinned linux/arm64 Playwright + Poppler + URW fonts image
├── scripts/
│   └── run-fidelity-container.sh        # Local/CI container wrapper (--platform linux/arm64, isolated node_modules)
└── fidelity/
    ├── baselines/                       # 16 committed visually signed-off PNG baselines
    │   ├── 01-direct-imperial-letter-single-bw.png
    │   └── ... (through 16-offset-metric-no-table.png)
    ├── tsconfig.json                    # TypeScript check config for Node/Playwright harness files
    ├── vitest.raster.config.ts          # Container-only Vitest config for pdfRaster.test.ts
    ├── playwright.config.ts             # Chromium-only Playwright config against vite preview
    ├── rasterEngine.ts                  # Architecture check, PDF->PNG via pdftoppm, pixelmatch & diff composites
    ├── rasterEngine.test.ts             # Host-runnable pure unit tests for comparator & composite logic
    ├── pdfRaster.test.ts                # Container-executed 16-fixture raster reftest suite + orphan check
    ├── update-baselines.ts              # Explicit update-only PNG generator (never compares, never touches .pdf.txt)
    ├── guard.test.ts                    # Host-runnable guard tests (non-vacuous update, Playwright version sync, UPDATE_GOLDENS fence)
    ├── browserSmoke.spec.ts             # Headless Chromium functional smoke (preview, reactive toggle, lazy PDF export)
    └── test-results/                    # Gitignored diagnostic PNGs & Playwright failure artifacts
```

### System-Wide Impact

- `vite.config.ts`: Explicitly scopes default Vitest discovery (`include: ['src/**/*.test.ts', 'fidelity/guard.test.ts', 'fidelity/rasterEngine.test.ts']`) so `npm test` on macOS runs fast unit, structural golden, conformance, comparator unit, and guard tests without invoking Docker or Playwright.
- `.gitignore` & `.dockerignore`: Keeps `fidelity/test-results/` and `playwright-report/` out of git, and excludes `fidelity/`, `scripts/`, `.github/`, and `Dockerfile.fidelity` from the production `Dockerfile` build context so baseline refreshes never invalidate nginx image builds.
- `AGENTS.md`, `docs/decisions.md`, `CONCEPTS.md`: Retires the manual §5.2 inspection step once live CI is proven green, adds `ADR-013`, updates the §1 ADR range, and defines `Raster baseline` in `CONCEPTS.md`.

### Risks & Dependencies

| Risk / Dependency | Impact | Decision / Mitigation |
|---|---|---|
| `ubuntu-24.04-arm` availability or billing restriction on the private repo | CI workflow fails to queue or run | Verify on the first PR push in U6; Goal Capsule stop condition escalates before falling back to `--platform linux/amd64` on `ubuntu-latest`. |
| Unpinned `apt-get` updates (`poppler-utils`, `fonts-urw-base35`) after 7-day GHA cache eviction | Subtle font or raster pixel drift across cache rebuilds | Pin base image by `@sha256:` digest, log installed `pdftoppm -v` and `fonts-urw-base35` versions in CI output, and pin apt versions if supported by Noble's repo or refresh deliberately when upstream packages roll. |
| Pre-existing visual defect spotted during initial 16-baseline visual audit | Could tempt renderer edits that violate KD2 and frozen `.pdf.txt` references | Per R7/KD2, commit the faithful current-state baseline PNG and record any discovered defect as a follow-up issue without altering renderer code. |
| Bind-mount `node_modules` clash or root-owned PNG outputs from container | Breaks macOS host builds or leaves uneditable files after `fidelity:update` | Isolate container `node_modules` with `-v /app/node_modules`, write `0644` PNGs, and verify clean host write-back on macOS Docker Desktop in U2/U4. |
| `@playwright/test` npm version drifting from `mcr.microsoft.com/playwright` image tag | Chromium launch failure in container | Pin exact `@playwright/test` version without `^` in `package.json` and enforce tag parity in `fidelity/guard.test.ts`. |

### Assumptions & Deferred Implementation Notes

- **Verified assumptions:** `gh` CLI is authenticated as `metalingusman` with `repo` scope and SSH git protocol; Docker Desktop is installed locally; `pixelmatch@8.0.0`, `pngjs@7.0.0`, `@types/pngjs`, and `@playwright/test@1.65.2` work under Node 22 ESM + Vitest 3.
- **Deferred to implementation:** Exact `linux/arm64` `@sha256:` digest for `mcr.microsoft.com/playwright:v<exact>-noble` (resolved via `docker buildx imagetools inspect` during U2); exact `apt` version pins if available on Ubuntu Noble mirrors; whether `ci.yml` splits host tests and Docker fidelity checks into one job or parallel jobs.

### Sources & Research

- `docs/plans/2026-12-03-2102-refactor-one-drawing-architecture-plan.md` — KD1 (`3 → 2 → 1`), KD2 (preserve divergences), `work-relationships` (line 85), and deferred browser smoke (line 291).
- `docs/solutions/logic-errors/update-goldens-self-compare-vacuous-green.md` — non-vacuous baseline update invariant and subprocess guard requirement.
- `src/lib/goldens/matrix.ts`, `src/lib/goldens/pdfGolden.test.ts`, `src/lib/goldens/lazyBoundary.test.ts` — 16-fixture matrix, frozen `.pdf.txt` guard, and `pdf-lib` import boundary.
- `src/App.tsx`, `src/components/TargetForm.tsx`, `src/components/TargetPreview.tsx` — duplicate `"Download PDF"` buttons, `<a download>` flow, reactive controls, and preview SVG `aria-label`.
- `CONCEPTS.md`, `AGENTS.md`, `docs/decisions.md` (`ADR-012`), `tsconfig.json`, `vite.config.ts`, `.dockerignore`.

---

## Implementation Units

### U1. Bootstrap private GitHub repository `zerosheet` and land `refactor-one-drawing-architecture` on `main`

- **Goal:** Create private GitHub repository `metalingusman/zerosheet`, land the completed `refactor-one-drawing-architecture` branch onto `main` cleanly without staging excluded local paths, and open a clean working branch for the CI print-fidelity harness PR.
- **Requirements:** R1, R12.
- **Dependencies:** none.
- **Files:** Git/remote configuration only (no source file edits); checkout working branch `feat/ci-print-fidelity-harness` from updated `main`.
- **Approach:**
  1. Confirm working tree holds only the deliberately uncommitted paths (`tsconfig.tsbuildinfo`, `docs/ideation/`, `docs/plans/`, and the draft `CONCEPTS.md` `Raster baseline` entry) and zero staged changes.
  2. Stash `CONCEPTS.md` (it does not exist on `main` at `35a01b9` and would block checkout), fast-forward/merge `refactor-one-drawing-architecture` (`1279e75`) into local `main`.
  3. Create private repository `metalingusman/zerosheet` via `gh`, configure `origin`, push `main`, branch `feat/ci-print-fidelity-harness` from `main`, and pop the `CONCEPTS.md` stash so the glossary update stays ready for U7.
- **Execution note:** Operational repository bootstrap; verify repository visibility is `private` and excluded local paths are absent from `main` before proceeding.
- **Patterns to follow:** Path-limited git staging convention in `AGENTS.md` and prior handoff hygiene.
- **Test scenarios:** `Test expectation: none -- repository and remote bootstrap with no code behavior change; verified by remote visibility and branch commit inspection.`
- **Verification:** `metalingusman/zerosheet` exists on GitHub as a private repository, `origin/main` points to `1279e75` without `tsconfig.tsbuildinfo`, `docs/ideation/`, or `docs/plans/`, and local HEAD is on `feat/ci-print-fidelity-harness`.

### U2. Pin `linux/arm64` fidelity container, harness dependencies, and repo isolation

- **Goal:** Establish the pinned `linux/arm64` container image (`Dockerfile.fidelity`), container runner script, exact harness devDependencies, Vitest test scoping, and `.gitignore`/`.dockerignore` boundaries.
- **Requirements:** R3, R12, R14 (KTD1, KTD2, KTD3, KTD5).
- **Dependencies:** U1.
- **Files:** Create `Dockerfile.fidelity`, `scripts/run-fidelity-container.sh`, `fidelity/vitest.raster.config.ts`, `fidelity/tsconfig.json`; modify `tsconfig.json`, `package.json`, `package-lock.json`, `vite.config.ts`, `.gitignore`, `.dockerignore`.
- **Approach:**
  1. Install devDependencies with exact `@playwright/test` pin (no `^`), plus `pixelmatch@8`, `pngjs@7`, `@types/pngjs`, `@types/node` (for `fidelity/tsconfig.json`), and `tsx` (for executing `fidelity/update-baselines.ts`), and set `"types": []` in root `tsconfig.json` `compilerOptions` so `tsc -b` does not auto-load `@types/node` or `@types/pngjs` into `src/`.
  2. Author `Dockerfile.fidelity` from the matching `mcr.microsoft.com/playwright:v<exact>-noble` image pinned by `linux/arm64` digest, installing `poppler-utils`, `fonts-urw-base35`, `fontconfig`, setting `LANG=C.UTF-8` and `LC_ALL=C.UTF-8`, and baking `npm ci` into `/app/node_modules`.
  3. Author `scripts/run-fidelity-container.sh` enforcing `--platform linux/arm64`, `--init`, `--ipc=host`, bind-mounting repo root while isolating `/app/node_modules` via anonymous volume (`-v /app/node_modules`), and dispatching `raster`, `update`, `smoke`, and `all` modes.
  4. Wire npm scripts (`fidelity:raster`, `fidelity:update`, `fidelity:smoke`, `fidelity:all`) in `package.json`.
  5. Configure `vite.config.ts` `test.include` to `['src/**/*.test.ts', 'fidelity/guard.test.ts', 'fidelity/rasterEngine.test.ts']`, add `fidelity/test-results/` and `playwright-report/` to `.gitignore`, and exclude `fidelity/`, `scripts/`, `.github/`, `Dockerfile.fidelity`, `playwright-report/`, and `test-results/` in `.dockerignore`.
- **Execution note:** Packaging and environment unit; verify container architecture (`aarch64`), `pdftoppm`, and `fonts-urw-base35` font resolution immediately after building the image.
- **Patterns to follow:** `Dockerfile` layer discipline and `.dockerignore` root exclusions.
- **Test scenarios:**
  - Happy path: host `npm test` runs all existing `src/**/*.test.ts` suites without invoking Docker or Playwright.
  - Happy path: host `npm run build` (`tsc -b && vite build`) passes cleanly without type errors from Node or Playwright harness packages.
  - Error path: `scripts/run-fidelity-container.sh` exits non-zero with a clear usage message on an unknown subcommand.
  - Integration scenario: inside the built `linux/arm64` container, `uname -m` prints `aarch64`, `pdftoppm -v` succeeds, `fc-match Helvetica` resolves to Nimbus Sans, and `src/lib/goldens/lazyBoundary.test.ts` stays green.
- **Verification:** `Dockerfile.fidelity` builds cleanly for `linux/arm64`, `npm test` and `npm run build` succeed on host, and production `docker compose build` excludes `fidelity/` from its context.

### U3. Implement PDF rasterization engine, strict pixel-diff comparator, and visual diff emitter

- **Goal:** Build the reusable PDF-to-PNG rasterizer and strict zero-tolerance comparator (`fidelity/rasterEngine.ts`), pure host-runnable comparator tests (`fidelity/rasterEngine.test.ts`), and the container-executed 16-fixture raster suite (`fidelity/pdfRaster.test.ts`).
- **Requirements:** R3, R4, R5, R8 (KTD4, KD2, KD4, KD7).
- **Dependencies:** U2.
- **Files:** Create `fidelity/rasterEngine.ts`, `fidelity/rasterEngine.test.ts`, `fidelity/pdfRaster.test.ts`.
- **Approach:**
  1. Implement `fidelity/rasterEngine.ts` per KTD4: assert `process.platform === 'linux' && process.arch === 'arm64'` for container rasterization, validate `PDFDocument.load(bytes)` has `getPageCount() === 1`, shell out to `pdftoppm -png -r 150` (without `-singlefile`), and assert strictly 1 emitted PNG page (`*-1.png`).
  2. Implement pure PNG comparison helpers (`comparePngBuffers`, `composeSideBySideDiff`, `composeDimensionMismatch`, `findOrphanBaselines`) using `pngjs` and `pixelmatch` (`threshold: 0, includeAA: true`, `diffColor: [255, 0, 0]`, `diffColorAlt: [0, 0, 255]`, `alpha: 0.2`) with explicit pre-checks before calling `pixelmatch` so missing baselines and `WxH` mismatches never throw unhandled errors.
  3. Implement `fidelity/pdfRaster.test.ts` iterating `GOLDEN_FIXTURES` and `solutionFor` from `src/lib/goldens/matrix.ts` via `generateTargetPdf` from `src/lib/pdfGenerator.ts`, writing per-fixture diagnostic PNGs plus a combined vertical contact sheet (`fidelity/test-results/pdf-diffs/summary.png`) whenever one or more fixtures fail, and asserting zero orphan PNGs in `fidelity/baselines/`. Include zero baseline-writing or update-flag paths in `pdfRaster.test.ts`.
- **Patterns to follow:** `src/lib/goldens/pdfGolden.test.ts` fixture iteration and `src/lib/goldens/matrix.ts` exports.
- **Test scenarios:**
  - Covers AE1. Happy path and 1px mismatch: identical PNG buffers return `diffPixels === 0` with no diff file written; flipping 1 pixel returns `diffPixels === 1` and produces a `[expected | actual | diff]` PNG with width `3 × expected.width`.
  - Covers AE3. Edge case (dimension mismatch): comparing a `100 × 120` PNG against a `100 × 140` PNG returns a dimension-mismatch failure naming both dimensions and emits a padded `[expected | actual]` PNG without throwing inside `pixelmatch`.
  - Covers AE3. Error path (multi-page PDF): passing a 2-page PDF fails before raster comparison with an explicit page-count error rather than silently ignoring page 2.
  - Error path (missing baseline): comparing when the baseline file does not exist returns a missing-baseline failure and writes `<id>.actual.png`.
  - Error path (orphan baseline): passing a baselines directory containing `99-orphan.png` returns `['99-orphan.png']` from `findOrphanBaselines` and fails verification.
  - Error path (architecture guard): invoking container rasterization when platform/arch is not `linux/arm64` throws a clear architecture-guard error.
  - Integration scenario: running `fidelity/pdfRaster.test.ts` inside the pinned container before baselines exist exercises all 16 `GOLDEN_FIXTURES` (including Letter, A4, Ledger, sanitized CJK title `11-direct-nonlatin-title`, and `13-offset-grid-overflow-warning`), fails with 16 missing-baseline errors, and emits 16 `<id>.actual.png` files.
- **Verification:** `fidelity/rasterEngine.test.ts` passes on host under `npm test`, and running `npm run fidelity:raster` before initial baseline capture fails loudly on all 16 missing baselines while emitting diagnostic PNGs.

### U4. Build update-only baseline refresh CLI, enforce guard tests, and visually sign off initial 16 baselines

- **Goal:** Create the dedicated update-only baseline refresh script (`fidelity/update-baselines.ts`), lock non-vacuous and version-sync invariants in `fidelity/guard.test.ts`, generate and visually audit all 16 initial PNG baselines, and prove 16/16 pass in a separate verification run.
- **Requirements:** R4, R6, R7, R8, R12 (KTD5, KD2, KD6, KD7).
- **Dependencies:** U3.
- **Files:** Create `fidelity/update-baselines.ts`, `fidelity/guard.test.ts`, and `fidelity/baselines/01-direct-imperial-letter-single-bw.png` through `fidelity/baselines/16-offset-metric-no-table.png`.
- **Approach:**
  1. Implement `fidelity/update-baselines.ts` calling the shared `rasterEngine.ts` PDF-to-PNG renderer inside `linux/arm64`, writing only `<targetDir>/<id>.png` (`0644`), pruning orphan `*.png` files in `<targetDir>`, never reading or writing `src/lib/goldens/references/*`, never executing pixel comparison, and printing a visual-review reminder instead of a test-pass verdict. Support an optional target-dir override only for isolated guard testing.
  2. Implement `fidelity/guard.test.ts` (run under host `npm test`) verifying: (a) `fidelity/pdfRaster.test.ts` contains no baseline write path or `UPDATE_GOLDENS` reference, (b) `package.json` exact `@playwright/test` version matches `Dockerfile.fidelity`'s `mcr.microsoft.com/playwright` tag, (c) `UPDATE_GOLDENS=1` invoked in a subprocess against `src/lib/goldens/pdfGolden.test.ts` fails loudly with all 16 `.pdf.txt` files unchanged (closing the prevention item in `docs/solutions/logic-errors/update-goldens-self-compare-vacuous-green.md`), and (d) `update-baselines` writes only PNGs and prunes an orphan PNG in an isolated temp directory when invoked on synthetic output.
  3. Run `npm run fidelity:update` via the pinned container to generate all 16 PNGs in `fidelity/baselines/`, visually inspect all 16 rendered PNGs (checking scale box, grid alignment, POA/POI clarity, badges, header/footer text; logging any pre-existing defect as a follow-up without touching renderer code per R7/KD2), then run `npm run fidelity:raster` in a separate container invocation to verify 16/16 pass at `0` pixel diff.
- **Patterns to follow:** `docs/solutions/logic-errors/update-goldens-self-compare-vacuous-green.md` create/update-only separation and subprocess guard verification.
- **Test scenarios:**
  - Covers AE2. Subprocess guard: invoking `UPDATE_GOLDENS=1 npx vitest run src/lib/goldens/pdfGolden.test.ts` exits non-zero and leaves all 16 `src/lib/goldens/references/*.pdf.txt` files untouched.
  - Covers AE2. Static & unit guard: `fidelity/pdfRaster.test.ts` has no baseline-writing path; update helper writes only `.png` files under its output directory, prunes an injected orphan `.png`, and returns write metadata rather than a pass verdict.
  - Guard test: `@playwright/test` exact version in `package.json` matches the `mcr.microsoft.com/playwright:v<ver>-noble` tag in `Dockerfile.fidelity`.
  - Integration scenario: after `npm run fidelity:update` populates all 16 baselines, a separate `npm run fidelity:raster` run passes all 16 fixtures at `diffPixels === 0` with zero files emitted to `fidelity/test-results/pdf-diffs/`.
- **Verification:** All 16 PNG baselines in `fidelity/baselines/` are visually audited and present, `npm run fidelity:raster` passes 16/16, `npm test` passes (including `fidelity/guard.test.ts`), and `git diff -- src/lib/goldens/references/` is empty.

### U5. Implement headless Chromium functional smoke suite

- **Goal:** Add Playwright Chromium functional smoke tests running inside the pinned container against `vite preview` of built `dist/` to verify live preview rendering, reactive state changes, lazy PDF chunk loading, valid exact-scale PDF download, and zero console/page errors.
- **Requirements:** R9, R10, R11 (KTD3, KTD7, KD5).
- **Dependencies:** U2.
- **Files:** Create `fidelity/playwright.config.ts`, `fidelity/browserSmoke.spec.ts`.
- **Approach:**
  1. Configure `fidelity/playwright.config.ts` with Chromium-only project, `--disable-dev-shm-usage`, `webServer` starting `npx vite preview --host 127.0.0.1 --port 4173 --strictPort` against pre-built `dist/`, and failure traces/outputs directed to `fidelity/test-results/playwright/`.
  2. In `fidelity/browserSmoke.spec.ts`, follow KTD7: attach `console` (`error`), `pageerror`, and `response` listeners before `page.goto('/')`; assert initial preview SVG `aria-label` (`Live 1-to-1 preview of PISTOL ZEROING TARGET, 15 YD DIRECT ZERO`) renders with positive bounding box; record initial `/assets/*.js` responses.
  3. Switch zero mode to `"Offset Zero"` and color mode to High-Vis; assert preview SVG `aria-label` updates and `#target-distance` becomes visible with zero new lazy PDF chunk fetches.
  4. Register `page.waitForEvent('download')` before clicking `page.getByRole('banner').getByRole('button', { name: 'Download PDF' })`; assert a new `200` `/assets/*.js` chunk loaded on click, the polite status region announces the download, `download.suggestedFilename()` ends in `.pdf`, downloaded bytes begin with `%PDF-`, and `PDFDocument.load(bytes)` confirms 1 page at `612 × 792 pt` (Letter).
  5. Add a second scenario switching Paper Size to A4 and verifying the downloaded PDF parses as 1 page at A4 dimensions (`595.28 × 841.89 pt`).
- **Patterns to follow:** `src/App.tsx` header download flow and `src/lib/pdfGenerator.test.ts` `PDFDocument.load` dimension assertions.
- **Test scenarios:**
  - Covers AE4. Happy path: initial load renders the 15 yd Direct Zero preview SVG with non-zero bounding box, zero `console.error`, zero `pageerror`, and no lazy PDF chunk fetched.
  - Covers AE4. Integration scenario (reactive UI + lazy boundary): selecting `"Offset Zero"` and High-Vis color updates the preview SVG `aria-label` and shows `#target-distance` without loading the lazy PDF chunk.
  - Covers AE4. Integration scenario (lazy chunk + Letter PDF download): clicking the header `"Download PDF"` trigger loads a new `200` `/assets/*.js` chunk, updates `[role="status"]`, downloads a `.pdf` with `%PDF-` magic bytes, and parses in `pdf-lib` as 1 page measuring `612 × 792 pt`.
  - Edge case (alternate paper size): switching Paper Size to A4 and clicking header `"Download PDF"` downloads a valid 1-page PDF measuring `595.28 × 841.89 pt`.
- **Verification:** `npm run build && npm run fidelity:smoke` passes inside the pinned `linux/arm64` container with zero browser errors.

### U6. Add GitHub Actions CI workflow and verify live bit-identical CI run

- **Goal:** Create `.github/workflows/ci.yml` on `ubuntu-24.04-arm`, push the PR branch to private `metalingusman/zerosheet`, and verify live CI passes green with zero pixel drift against the Apple Silicon baselines.
- **Requirements:** R2, R3, R5, R12 (KTD2, KTD6, KD3, KD7).
- **Dependencies:** U4, U5.
- **Files:** Create `.github/workflows/ci.yml`.
- **Approach:**
  1. Configure triggers on `push` and `pull_request` (no path filters per KD7/R2) with PR concurrency cancellation.
  2. Run on `ubuntu-24.04-arm` using `actions/checkout@v7`, `actions/setup-node@v7` (Node 22, npm cache), `npm ci`, `npm test`, and `npm run build`.
  3. Build `Dockerfile.fidelity` for `linux/arm64` via `docker/setup-buildx-action@v4` and `docker/build-push-action@v7` (`load: true`, `cache-from: type=gha`, `cache-to: type=gha,mode=min`), then execute both PDF raster reftests and Playwright browser smoke inside the pinned container (logging `pdftoppm -v` and `fonts-urw-base35` version for traceability).
  4. On `if: failure()`, upload `fidelity/test-results/pdf-diffs/summary.png` via `actions/upload-artifact@v7` with `archive: false` and `if-no-files-found: ignore` for direct GitHub UI viewing, and upload the full `fidelity/test-results/` directory in a second `actions/upload-artifact@v7` step with default zip archiving (`archive: true`).
  5. Push `feat/ci-print-fidelity-harness`, open the PR against `main` on `metalingusman/zerosheet`, and confirm the live GitHub Actions workflow passes green on `ubuntu-24.04-arm`.
- **Execution note:** Live CI verification unit; confirm both fast checks and pinned-container raster/smoke checks pass on `ubuntu-24.04-arm`, confirming SC2 cross-environment bit-identity.
- **Patterns to follow:** Current `@v7` GitHub Actions conventions (KTD6).
- **Test scenarios:**
  - Happy path: pushing `feat/ci-print-fidelity-harness` triggers `.github/workflows/ci.yml` on `ubuntu-24.04-arm` and passes `npm test`, `npm run build`, all 16 PDF raster reftests (`0` pixel diffs), and Playwright browser smoke.
  - Error path (failure-artifact upload contract): workflow defines a single-file `actions/upload-artifact@v7` step with `if: failure()` and `archive: false` targeting `fidelity/test-results/pdf-diffs/summary.png`, plus a zipped `archive: true` step targeting `fidelity/test-results/`.
- **Verification:** Live GitHub Actions PR check on `metalingusman/zerosheet` succeeds green on `ubuntu-24.04-arm` with zero pixel diffs against local macOS baselines.

### U7. Retire manual §5.2 inspection in `AGENTS.md`, record `ADR-013`, and update docs

- **Goal:** Update project instructions and architecture decisions so future work uses the automated raster/smoke harness and diff-review flow instead of manual scratch-PDF eyeballing.
- **Requirements:** R13 (KD6).
- **Dependencies:** U6.
- **Files:** Modify `AGENTS.md`, `docs/decisions.md`, `CONCEPTS.md`, `README.md`.
- **Approach:**
  1. Rewrite `AGENTS.md` §5.2 to retire the manual scratch-PDF eyeballing ritual in favor of `npm run fidelity:raster`, `npm run fidelity:smoke`, and the diff-review + `npm run fidelity:update` workflow for intentional visual changes; update `AGENTS.md` §1 ADR range (`ADR-001 through ADR-013`) and §3 commands.
  2. Append `ADR-013: Automated CI Print-Fidelity Harness (Pinned ARM64 Container + Raster Reftests + Browser Smoke)` to `docs/decisions.md`, noting that `fidelity:update` refreshes PNGs only and that amending frozen `.pdf.txt` structural references stays governed by `ADR-012` until a future intentional visual-change PR.
  3. Confirm `CONCEPTS.md` contains the `Raster baseline` entry linked to **Golden matrix** and **Frozen reference**, and add the fidelity verification commands to `README.md` if commands are indexed there.
- **Patterns to follow:** `docs/decisions.md` `ADR-012` format and `AGENTS.md` §3/§5 structure.
- **Test scenarios:** `Test expectation: none -- documentation update only; verified by command accuracy and final CI green check.`
- **Verification:** `AGENTS.md` §5.2 reflects the automated harness workflow, `docs/decisions.md` includes `ADR-013`, `CONCEPTS.md` defines `Raster baseline`, and the updated PR passes GitHub Actions CI green.

---

## Verification Contract

| Check | Command | Applies To | Expected Outcome |
|---|---|---|---|
| Host unit, structural golden, conformance, comparator & guard suite | `npm test` | U2, U3, U4, U6, U7 | All Vitest suites in `src/**/*.test.ts`, `fidelity/rasterEngine.test.ts`, and `fidelity/guard.test.ts` pass on host without Docker. |
| Type-check & production bundle build | `npm run build` | U2–U7 | `tsc -b` and `vite build` exit 0 with zero TypeScript errors and lazy `pdfGenerator` chunk preserved. |
| Pinned-container PDF raster reftests | `npm run fidelity:raster` | U3, U4, U6, U7 | All 16 `GOLDEN_FIXTURES` pass inside `linux/arm64` container with `0` differing pixels, `0` orphans, and `0` emitted diff artifacts. |
| Pinned-container update-only baseline refresh | `npm run fidelity:update` | U4 | Writes only `fidelity/baselines/*.png`, prints visual-review reminder (no pass verdict), leaves `src/lib/goldens/references/*` untouched. |
| Pinned-container Playwright browser smoke | `npm run fidelity:smoke` | U5, U6, U7 | Initial preview, reactive toggle, lazy chunk load, Letter & A4 PDF download checks pass in headless Chromium with zero console/page errors. |
| Production container build & health check | `docker compose up -d --build` + `curl -sI http://localhost:8080/` | U2, U7 | Container healthy (`AGENTS.md` §5.3), `HTTP/1.1 200 OK`, production build context excludes `fidelity/`. |
| Live GitHub Actions CI gate | `gh pr checks --watch` on `metalingusman/zerosheet` | U6, U7 | `ubuntu-24.04-arm` workflow passes green across all steps with zero pixel diffs against local Apple Silicon baselines. |

---

## Definition of Done

| Scope | Completion Criteria |
|---|---|
| Global | Private GitHub repo `metalingusman/zerosheet` hosts `main` (with `refactor-one-drawing-architecture` merged) and the CI Print-Fidelity Harness PR passes all GitHub Actions checks green on `ubuntu-24.04-arm`. |
| Visual fidelity | All 16 initial PNG baselines in `fidelity/baselines/` are visually audited and committed; local Apple Silicon runs and CI `ubuntu-24.04-arm` runs produce `0` differing pixels against those baselines. |
| Integrity & invariants | Zero edits to production drawing/layout code or `src/lib/goldens/references/*`; `fidelity/guard.test.ts` proves non-vacuous update separation, Playwright version parity, and the `UPDATE_GOLDENS=1` freeze on `.pdf.txt`. |
| Documentation | `AGENTS.md` §5.2 retires manual PDF eyeballing, `docs/decisions.md` records `ADR-013`, and `CONCEPTS.md` defines `Raster baseline`. |
| Cleanup | No abandoned or experimental files remain in the diff; `fidelity/test-results/` is gitignored and clean; `tsconfig.tsbuildinfo`, `docs/ideation/`, and `docs/plans/` remain unstaged and excluded from commits. |
