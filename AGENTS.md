# AGENTS.md — ZeroSheet Coding Agent Guide

> **Authoritative agent instructions for the ZeroSheet repository.**
> `CLAUDE.md` points here so all coding agents share a single source of truth.

## 1. Project Overview

**ZeroSheet** is a client-side web application (Vite + React + TypeScript + Tailwind CSS v4) that generates **exact 1:1 scale vector PDF** pistol zeroing targets (`72 pt/in`) and calculates external ballistic holdovers using a 4th-order Runge-Kutta (RK4) **G1 drag solver**.

The app runs with zero backend, persists user data in `localStorage` (with portable JSON backup/restore and URL query sharing), and ships as a multi-stage Docker container (`node:22-alpine` -> `nginx:1.27-alpine`).

For full context before making non-trivial changes, read:
- `docs/requirements.md` — Functional/non-functional requirements, v1 non-goals, and future roadmap.
- `docs/decisions.md` — Architecture & Product Decision Records (ADR-001 through ADR-013).
- `docs/architecture.md` — Ballistics equations, sign conventions, `72 pt/in` layout engine, and persistence/URL/backup schemas.

---

## 2. Repository Map

```text
.
├── AGENTS.md                       # Authoritative agent instructions (this file)
├── CLAUDE.md                       # Thin pointer to AGENTS.md
├── README.md                       # User-facing quick start & docs index
├── CONCEPTS.md                     # Shared domain vocabulary (entities, named processes, status concepts) — relevant when orienting to the codebase or discussing domain concepts
├── Dockerfile                      # Multi-stage build (node:22-alpine -> nginx:1.27-alpine)
├── Dockerfile.fidelity             # Pinned linux/arm64 Playwright + Poppler + URW fonts container
├── docker-compose.yml              # Local container service (zerosheet, port ${PORT:-8080}:80)
├── nginx.conf                      # Static SPA server config, gzip, security headers
├── scripts/
│   └── run-fidelity-container.sh   # Local/CI container runner for raster reftests & smoke
├── fidelity/                       # Isolated print-fidelity harness, PNG baselines & Playwright smoke
├── docs/
│   ├── requirements.md             # Product requirements, v1 non-goals, future ideas
│   ├── decisions.md                # ADR log (why things are built the way they are)
│   ├── architecture.md             # Physics math, layout transforms, storage/URL/JSON schemas
│   └── solutions/                  # documented solutions to past problems (bugs, best practices, workflow patterns), organized by category with YAML frontmatter (module, tags, problem_type)
└── src/
    ├── App.tsx                     # Root state, lazy PDF export, profile/custom-load/backup wiring
    ├── index.css                   # Tailwind v4 + native <details>/<dialog> + container-query table CSS
    ├── types/target.ts             # Core domain, ballistic, profile, and backup types
    ├── data/presets.ts             # 18 built-in pistol loads (9 calibers), sight HOB, click & bullet presets
    ├── lib/
    │   ├── ballistics.ts           # G1 Mach-Cd table, RK4 integrator, secant zero solver, holdovers
    │   ├── ballistics.test.ts      # Ballistic accuracy tests vs published pistol tables
    │   ├── ammoEstimator.ts        # Custom load MV/BC interpolation & compact PDF descriptor builder
    │   ├── ammoEstimator.test.ts   # Custom load estimation & formatting tests
    │   ├── targetLayout.ts         # Single source of truth for 1:1 physical-inch sheet geometry
    │   ├── winAnsi.ts              # Pure-TS WinAnsi sanitizer & Helvetica-Bold AFM width/kerning metrics
    │   ├── winAnsi.test.ts         # WinAnsi sanitization & Helvetica-Bold parity vs pdf-lib
    │   ├── poaGeometry.ts          # Single shared Direct/Offset POA diamond geometry source
    │   ├── drawOps.ts              # Emit layer: layout -> ordered 5-op inch stream with Z-pass layering
    │   ├── drawOps.conformance.test.ts # Interpreters conform to the 5-op inch vocabulary & Z-order
    │   ├── drawOps.palette.test.ts # Scheme/optic palette resolution, sheetBg, weightScale, R3 separation
    │   ├── goldens/                # 42-fixture matrix, local sheet invariants, & lazy-boundary checks
    │   ├── pdfGenerator.ts         # Exact 72 pt/in vector PDF interpreter of the draw-op stream (pdf-lib, lazy-loaded)
    │   ├── pdfGenerator.test.ts    # Vector PDF page dimensions & multi-mode generation tests
    │   ├── displayScale.ts         # Pistol display-unit bounds, default ladders, & chart axis contract
    │   ├── displayScale.test.ts    # Unit bounds, toggle preservation, & chart axis tests
    │   ├── mpbr.ts                 # Pistol MPBR corridor near-zero solver & extended horizon math
    │   ├── mpbr.test.ts            # MPBR near-zero, overshoot span, & Metric tolerance tests
    │   ├── reticleFitCheck.ts      # Non-printing 1:1 reticle subtension & diamond occlusion evaluator
    │   ├── reticleFitCheck.test.ts # Inscribed diamond occlusion & 1-click fix shortcut tests
    │   ├── storage.ts              # localStorage persistence, URL query codec, JSON backup v1
    │   ├── storage.test.ts         # URL round-trip & backup merge/replace/validation tests
    │   └── units.ts                # Imperial/metric conversions & unambiguous holdover formatters
    └── components/
        ├── TargetForm.tsx          # Progressive-disclosure sidebar controls
        ├── ReticleFitCheckBar.tsx  # Ephemeral inline reticle subtension & occlusion warning bar
        ├── TargetPreview.tsx       # Live 1:1 SVG interpreter of the draw-op stream (+ optional preview reticle)
        ├── TrajectoryChart.tsx     # Interactive SVG bullet path chart + ephemeral MPBR Zero Advisor
        ├── HoldoverTable.tsx       # Container-responsive accessible table + custom distance editor
        ├── ProfileBar.tsx          # Saved pistol profiles, Share Link, Backup/Restore triggers
        ├── CustomLoadDialog.tsx    # Native <dialog> modal for adding/editing custom pistol loads
        └── BackupDialog.tsx        # Native <dialog> modal for JSON export & Merge/Replace import
```

---

## 3. Commands

On macOS with Homebrew, ensure `/opt/homebrew/bin` is on `PATH` when invoking Node/npm/Docker from non-interactive shells.

```bash
# Install dependencies
npm install

# Local dev server (Vite HMR)
npm run dev

# Run full Vitest suite (ballistics, estimator, PDF geometry, storage/backup)
npm test

# Type-check + production static build
npm run build

# Type-check print-fidelity harness
npm run fidelity:typecheck

# Run pinned-container PDF raster reftests, browser smoke, or both
npm run fidelity:raster
npm run fidelity:smoke
npm run fidelity:all

# Refresh committed PDF raster baselines after an intentional visual change
npm run fidelity:update

# Build and start local Docker container (http://localhost:8080)
docker compose up -d --build

# Check container health & HTTP response
docker ps --filter name=zerosheet
curl -sI http://localhost:8080/

# Stop Docker container
docker compose down
```

---

## 4. Critical Engineering & Domain Invariants

Never violate these invariants without an explicit user request and an updated ADR in `docs/decisions.md`:

1. **One Drawing Architecture (emit-once / interpret-twice)**:
   - `src/lib/targetLayout.ts` is the **single source of truth** for all physical sheet geometry (in inches, top-left origin).
   - `src/lib/drawOps.ts` turns layout + config into one canonical 5-op physical-inch stream (`emitHeaderOps`, `emitBannerOps`, `emitCellOps`, `emitFooterOps`, `emitNotesOps`, composed by `emitTargetOps`) using explicit painter Z-pass buckets, WinAnsi sanitization + Helvetica-Bold AFM metrics (`src/lib/winAnsi.ts`), and shared POA diamond geometry (`src/lib/poaGeometry.ts`). Both `src/components/TargetPreview.tsx` (SVG) and `src/lib/pdfGenerator.ts` are **thin interpreters**: they map the 5-op vocabulary to SVG/pdf-lib calls and own **no drawing values** or per-surface overrides.
   - Printed visual fidelity is gated by the `42` committed `linux/arm64` 150 DPI PNG baselines in `fidelity/baselines/` (`0` differing pixels in `fidelity/pdfRaster.test.ts`) paired with fast local Vitest invariants (`src/lib/goldens/sheetInvariants.test.ts` and `src/lib/drawOps.conformance.test.ts`). Legacy `.pdf.txt`/`.preview.txt` stream snapshots and `divergenceRegistry.ts` are retired per `ADR-017`.
2. **Exact Physical Scale (`72 pt/in`)**:
   - All PDF coordinates must remain exact physical inches converted via `PT_PER_IN = 72`.
   - Grid squares must stay true `1.00"` (Imperial) or `25 mm` (`25 / 25.4"`) (Metric), and the top-right scale verification box must remain exact `1.00"` / `25 mm`.
   - Keep `pdf-lib` behind dynamic `import('./lib/pdfGenerator')` in `App.tsx` so the initial bundle stays lightweight.
3. **Unambiguous Ballistic Sign Conventions**:
   - `poiOffsetIn > 0` means bullet impacts **HIGH** (above line of sight) -> shooter must **HOLD LOW** (or dial **DOWN**).
   - `poiOffsetIn < 0` means bullet impacts **LOW** (below line of sight) -> shooter must **HOLD HIGH** (or dial **UP**).
   - On an **Offset Zero** target (shooting at distance `T` to establish a zero at distance `Z`), the printed **POI** circle sits at `y(T)` relative to **POA** (negative `poiOffsetIn` places POI physically **below** POA on the sheet).
   - Internal state (`TargetConfig`) always stores distances in **yards**, offsets/heights in **inches**, velocity in **fps**, and weights in **grains**; unit conversion happens only at UI/PDF boundaries via `src/lib/units.ts`.
4. **PDF Font Encoding Safety**:
   - `pdfGenerator.ts` uses PDF `StandardFonts` (WinAnsi encoding). Always pass dynamic text through `sanitizePdfText()` so Unicode glyphs (`×`, `•`, `—`, etc.) never throw WinAnsi encoding errors.
5. **Pistol-Only Progressive-Disclosure UX**:
   - The app must work cleanly out of the box with only **Zero Distance** (plus Target Distance in offset mode) and **Caliber & Bullet Weight**.
   - Keep optional ballistic inputs (`Sight Height`, `Click Value`, `Muzzle Velocity`, `G1 BC`) inside the collapsed `<details>` panel or optional auto-estimated fields in `CustomLoadDialog`. Do not add rifle-only clutter (wind drift, Coriolis, atmospheric density altitude, spin drift) to the v1 UI.
6. **Red-Dot-Friendly Contrast & Ink Restraint** (scheme selector added by ADR-024):
   - Default sheet scheme is printer-friendly **B&W**; the **Sheet scheme** selector (`sheetScheme`) adds High-Vis, Blackout, Heavy Line Art, and Mid-tone, each resolved through the single `resolveSheetColors()` palette source.
   - High-Vis color mode uses **Cyan/Teal (`POA`)** and **Amber/Orange (`POI`)**. Red never prints unless the shooter explicitly opts into the red **Match** flavor of the **Optic declaration** (`opticColor`/`opticFlavor`); every other optic choice keeps the marks on an off-dot hue so the projected dot never washes out against the aiming point.
   - Aiming diamonds keep a crisp hollow white center (the reserved `white` token) on every scheme; knockout masks, table data cells, and the sheet background follow the palette's `sheetBg`, never a hardcoded white.
7. **Modern Web Platform & Accessibility Standards**:
   - Use native `<dialog>` with `showModal()`, `aria-labelledby` pointing to an `<h1>`, `closedby="any"` + Safari pointer-bounds fallback, and `overscroll-behavior: contain` on `dialog:modal` and `dialog::backdrop` (never add `role="dialog"`, `aria-modal`, or body scroll locks).
   - Use native `<details>`/`<summary>` for disclosure (no headings inside `<summary>`).
   - Keep semantic `<form>`, `<fieldset>`/`<legend>`, `<label htmlFor>`, `type="button"` on non-submit buttons, and container-responsive `<table>` markup (`tabIndex={0}`, `role="region"`, `aria-labelledby`).
8. **Backward-Compatible Persistence & Backup Schemas**:
   - Do not break existing `localStorage` keys (`pistol-zero-profiles-v1`, `pistol-zero-last-config-v1`, `pistol-zero-custom-loads-v1`), URL query parameters (`storage.ts`), or `BackupPayload` `schemaVersion: 1`. If a breaking backup schema change is ever needed, bump `schemaVersion` and keep a v1 importer.

---

## 5. Strict QA & Verification Workflow

Every code change must complete the applicable checks below before declaring work done:

1. **Automated Tests & Production Build (Always Required)**:
   - Run `npm test` — all unit tests must pass. Add or update Vitest coverage whenever changing physics (`ballistics.ts`), estimation (`ammoEstimator.ts`), layout/PDF (`pdfGenerator.ts`), or persistence/backup (`storage.ts`).
   - Run `npm run build` — `tsc -b` and `vite build` must succeed with zero TypeScript errors and zero unexpected bundle regressions.
2. **Automated Print-Fidelity & Browser Smoke Verification (Required for Any Layout, Typography, Color, Draw-Op, or Export Change)**:
   - Manual scratch-PDF eyeballing is retired. Whenever modifying `src/lib/targetLayout.ts`, `src/lib/drawOps.ts`, `src/lib/pdfGenerator.ts`, `src/components/TargetPreview.tsx`, or upstream formatting/presets that affect sheet output, run `npm run fidelity:all` (or `npm run fidelity:raster` + `npm run fidelity:smoke`) inside the pinned `linux/arm64` container.
   - If an intentional visual change fails raster comparison, inspect the generated `[expected | actual | diff]` PNGs and `summary.png` in `fidelity/test-results/pdf-diffs/`, refresh PNG baselines via the update-only command `npm run fidelity:update`, visually review the updated PNGs, and run `npm run fidelity:raster` separately to confirm `0` differing pixels.
   - Never reuse `UPDATE_GOLDENS=1` for raster baselines; refresh `fidelity/baselines/*.png` exclusively through `npm run fidelity:update` after an intentional visual change.
   - Never commit `fidelity/test-results/` or scratch PDFs into the repository.
3. **Docker Container Verification (Required Before Wrapping Up User-Facing Changes)**:
   - Rebuild and start the container with `docker compose up -d --build`.
   - Confirm container health (`docker ps --filter name=zerosheet` shows `healthy`) and `curl -sI http://localhost:8080/` returns `HTTP/1.1 200 OK`.
4. **Documentation Hygiene**:
   - If you add a new requirement, architectural change, schema field, or design trade-off, update `docs/requirements.md`, `docs/architecture.md`, and append a new ADR entry to `docs/decisions.md`.
5. Write every report, summary, or handoff to the user through the `ce-noslop` skill. This applies when you are the top-level agent writing to the user, not when you are a subagent reporting to its caller. Do not apply it to code, config, verbatim quotes, or text the user asked to post as written.
6. After a solved, verified problem, automatically invoke the `ce-compound` skill with `mode:non-interactive` at the completion checkpoint when the work corrected a wrong belief about how something behaves: an approach that failed, a review finding that exposed a real defect, or an assumption, document, or first diagnosis that turned out wrong. A naming, style, or preference change does not count. Work that went as first planned does not need it. Do not judge whether the lesson deserves a document: `ce-compound` decides whether it qualifies and what holds it (a test, a lint rule, a coding standard, or a learning), and writes nothing when nothing qualifies. Capture at the checkpoint so what it writes can ship in the PR that produced it, and only where the repository treats captured learnings as tracked, committed knowledge.
