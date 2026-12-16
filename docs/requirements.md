# ZeroSheet — Product Requirements

## 1. Purpose & Target Audience

**ZeroSheet** is a fast, zero-backend web application that generates **exact 1:1 scale printable PDF pistol zeroing targets** and **ballistic holdover tables**.

It is designed for everyday pistol shooters—both casual range shooters (who know their caliber, bullet weight, and target distance) and experienced red-dot/competition shooters (who may also know exact height-over-bore, chronograph velocity, optic click values, and custom loads such as `9mm — 135 gr — Flat Nose — Complete Synthetic Jacket`).

### Core UX Principle
- **Minimal friction by default**: The app must produce an accurate, ready-to-print target with only **Zero Distance** (plus Target Distance in offset mode) and **Caliber & Bullet Weight**.
- **Progressive disclosure for precision**: Only expose pistol-relevant fine-tuning inputs that a shooter would reasonably know or find on an ammo box; keep optional technical overrides tucked out of the way so casual users are never intimidated.

---

## 2. Functional Requirements (v1)

### 2.1 Zeroing Modes
- **FR-1 Direct Zeroing**: Generate a target where Point of Aim equals Point of Impact (`POA = POI`) at the user's chosen zero distance (quick presets `7`, `10`, `15`, `25` plus arbitrary input from `1` to `150` in Imperial or `1` to `135` m on Metric user edits inside the canonical `150 yd` limit).
- **FR-2 Offset (Reduced-Distance) Zeroing**: Allow the user to specify a desired zero distance `Z` and a different shooting/range distance `T` (e.g., zero for `25 yd` while shooting on a `10 yd` indoor lane). The target must print distinct **POA** (aim point) and **POI** (shifted impact zone) markers separated by the exact physical vertical offset `y(T)` calculated by the ballistic solver.
- **FR-2b Alternate Ammo POI Prediction (`Alt Ammo`)**: Allow users with an already-zeroed pistol (zeroed load at Primary Zero Distance `Z`) to select an alternate load and target shooting distance `T` (plus optional one-time 2-axis live **Measured Shift** calibration at `T_test`) to compare trajectories and print a `1:1` 2D confirmation target sheet. Default **Pure G1** predicts vertical displacement while holding fixed bore elevation angle and withholding actionable dial clicks until a live group shift is measured; **Measured** / **Extrapolated** shift unlocks elevation & windage holdovers, `ALT POI`-anchored `Click-Calibrated Grid` (`0c`), and shooting-distance-anchored Return-to-Zero (`RTZ`) clicks.
- **FR-3 Offset Overflow Guard**: If an extreme zero/target combination (or 2D alternate-ammo shift) exceeds the physical grid bounds of the selected layout (e.g., `4-up`), clamp visual rendering cleanly inside the grid (preserving 2D vector direction angle in `Alt Ammo` with `[CLAMPED - NOT TO SCALE]`) and display an explicit warning advising the user to switch to `Single` layout or larger paper.

### 2.2 Ballistics & Ammo Loads
- **FR-4 Built-In Pistol Presets**: Provide realistic factory presets covering common pistol calibers (`9mm Luger`, `.45 ACP`, `.40 S&W`, `10mm Auto`, `.380 ACP`, `.38 Special`, `.357 Magnum`, `5.7×28mm`, `.22 LR`), including `9mm Luger — 100 gr Frangible (FN)` (`9mm-100-frn`).
- **FR-5 G1 External Ballistics**: Compute bullet trajectory using standard sea-level ICAO G1 drag physics (not vacuum-only parabola), modeling both close-range mechanical height-over-bore offset and downrange drag-induced drop (`3–100+ yd`).
- **FR-6 Optional Pistol Fine-Tuning**: Provide a collapsible optional section for:
  - Sight type / Height-over-bore presets (`Iron Sights ~0.50"`, `Direct-Milled Red Dot ~0.80"`, `Adapter Plate / MOS ~0.95"`, `High Mount ~1.15"`) plus custom numeric entry.
  - Optic click value (`1 MOA`, `0.5 MOA`, `0.25 MOA`, `0.1 MRAD`, or `Iron sights / hide clicks`).
  - Muzzle velocity override (ammo box / chronograph value).
  - G1 ballistic coefficient override.
- **FR-7 Custom Pistol Loads**: Allow users to add, edit, and delete custom ammo loads persisted in browser `localStorage` and shown at the top of the Caliber & Bullet Weight dropdown under **My Custom Loads**.
  - Required fields: **Caliber** (existing caliber selector or *"Other / New caliber…"* custom entry) and **Weight (gr)**.
  - Structured optional fields: **Bullet Profile** (`Round Nose`, `Flat Nose`, `Hollow Point`, `Truncated Cone`, `Semi-Wadcutter`, `Wadcutter`, `Spitzer / Pointed`, or custom), **Jacket / Coating** (`Full Metal Jacket`, `Jacketed`, `Complete Synthetic Jacket`, `Total Metal Jacket`, `Plated Copper`, `Polymer-Coated Lead`, `Uncoated Lead`, `Solid Copper`, `Frangible (Sintered)`, or custom), and optional **Brand / Load Name**.
  - Auto-estimation: When **Muzzle Velocity** or **G1 BC** are left blank on a custom load, auto-estimate realistic values by interpolating known factory loads for that caliber/weight and applying a nose-profile drag factor, displaying live estimates in the modal before saving.

### 2.3 Printable Vector PDF Target
- **FR-8 Exact 1:1 Scale Vector Output**: Generate downloadable and printable vector PDFs in the browser at exact `72 pt/in` geometry so `1.00"` (or `25 mm`) on paper measures identically when printed at `100% / Actual Size`.
- **FR-9 Scale Verification Box**: Print a calibrated `1.00"` (Imperial) or `25 mm` (Metric) scale check box with quarter ticks and an explicit `"PRINT AT 100% / ACTUAL SIZE"` instruction in the top-right header.
- **FR-10 Precision Target Geometry & Curated Template Registry**:
  - Curated **Target Template** selector shipping **Classic Diamond Grid** (`1.00"` Imperial / `25 mm` Metric calibration grid, default) and **Click-Calibrated Grid** (squares sized directly from active shooting distance and optic click value using clean multiples of `{1, 2, 5, 10, 20, 25, 50}` clicks/square, click-labeled axes, bold major lines, POI-anchored `0c` origin in Offset mode, synced top-level Optic Click Value selector, and a bidirectional Iron Sights guard).
  - High-contrast aiming geometry engineered so red/green optic dots do not wash out (hollow white center inside solid diamond frame, alignment wings, `1"` and `2"` reference rings in direct mode; distinct POA diamond + double-ring POI target + leader callouts in offset mode), plus opt-in Direct Zero **Aiming Mark Size** presets (`Standard` `0.76"`, `Large` `1.90"`, and `XL (25 yd+)` `3.20"` with bold outer brackets, subtle band knockout ticks, `2-Up`/`4-Up` cell clamping, and `Standard` held automatically when an Offset Zero sheet separates POA and POI).
  - Click-adjustment key (`1 grid square = X clicks @ Y distance` or click-grid calibration key) and quick adjustment reminder (`Hitting LOW? Dial UP`) when optic clicks are enabled.
- **FR-11 Sheet Customization**:
  - Units: Imperial default (`yd`, `in`, `fps`, `MOA`) with Metric toggle (`m`, `cm`/`mm`, `m/s`, `MRAD`) that preserves physical zero/target distances, optic click presets, carried-over values, and any user-customized holdover distances (swapping only unmodified default ladders cleanly).
  - Paper sizes: US Letter (`8.5 × 11"`), A4 (`210 × 297 mm`), and Ledger/Tabloid (`11 × 17"`).
  - Target layouts: `Single`, `2-Up`, and `4-Up`.
  - Aiming Mark Size: `Standard` (default), `Large`, or `XL (25 yd+)` selector for Direct Zero targets (disabled with an inline note on rendered Offset Zero sheets while preserving the saved Direct Zero choice).
  - Sheet scheme selector: Printer-friendly **B&W** (default), **High-Vis** (Cyan/Amber), **Blackout**, **Heavy Line Art**, and **Mid-tone**, each resolved through one palette source and keeping all print-scale geometry exact.
  - Dot Optic declaration: `None` (default) or `Red`/`Green`/`Gold`, each with `Contrast` (default, off-dot hue) and `Match` (dot's own color) flavors; the declaration recolors only the aiming diamond and POI marks. Red prints only when the shooter explicitly picks the red optic in `Match` flavor.
  - Scheme and optic selections save with the config, travel in share links, and round-trip through JSON backup/restore; legacy saved configs and links that only carried the old `bw`/`color` mode load unchanged (mapped to B&W/High-Vis).
  - Optional custom sheet title and printable Date / Ammo Lot / Notes footer line.
  - Compact single-line header subtitle including custom load profile/jacket abbreviations (e.g., `9mm Luger 135gr FN CSJ | 1075 fps | HOB 0.95" | 1 MOA / click`).
- **FR-12 Printable Holdover Footer**: Toggleable footer table on the PDF showing distance (with `*` marking zero distance), signed POI offset, unambiguous hold instruction (`HOLD +0.62" HI`, `DEAD ON`, `HOLD -0.28" LO`), and dial clicks (when enabled).

### 2.4 Interactive Web UI, Persistence & Portability
- **FR-13 Live 1:1 Target Preview**: Render a live SVG preview powered by the exact same layout engine as the PDF generator so visual changes update instantaneously with WYSIWYG parity, plus an optional off-by-default non-printing **Reticle Fit-Check** overlay (`1`, `2`, `3.25`, `6 MOA` dots, `32 MOA / 2 MOA` circle-dot, and an approximate `~0.125"` iron front blade) that evaluates inscribed POA diamond occlusion against the active aiming mark size and surfaces explicit 1-click fixes (`Large` / `XL (25 yd+)` aiming mark enlargement first on Direct Zero, then `1-up` layout, with `>= 5 yd/m` Offset Zero as fallback).
- **FR-14 Interactive Trajectory Chart**: Plot bullet path vs. line of sight with zero-crossing and offset-target markers, scaled to round display-unit X-axis intervals (`10`/`20` `yd` or `m`, minimum `50`-unit span), pointer hover inspection showing POI offset, hold instruction, and velocity at any distance, and an optional off-by-default **MPBR Zero Advisor** (`±0.75" / ±1.0" / ±1.5"` Imperial or `±20 / ±25 / ±40 mm` Metric) that previews the recommended rising near zero and applies it in one click.
- **FR-15 Customizable Holdover Table**: Display smart pistol defaults (`3, 5, 7, 10, 15, 25, 50` in the active unit) with inline add/remove/reset controls (`1–200 yd` Imperial, `1–180 m` Metric) that immediately update both the UI table and the printed PDF footer.
- **FR-16 Saved Pistol Profiles**: Save, load, and delete named pistol configurations in `localStorage`, plus automatic restoration of the last active configuration.
- **FR-17 Shareable URLs**: Encode the complete target configuration (including selected template, non-default aiming mark size `am`, custom velocity, BC, and compact load descriptor) into URL query parameters for bookmarking and sharing, safely falling back to Classic Diamond Grid when a shared config has a missing/unknown template or pairs Click-Calibrated Grid with Iron Sights.
- **FR-18 Portable JSON Backup & Restore**: Export both **Custom Ammo Loads** and **Saved Pistol Profiles** into a single versioned `.json` file, and import backups on another browser or computer with **Merge (skip duplicates)** or **Replace** modes and schema validation.

---

## 3. Non-Functional Requirements

- **NFR-1 Client-Side Only**: Zero backend, zero database, zero external API calls at runtime; works offline once loaded.
- **NFR-2 Performance**: Ballistic solve completes in `< 5 ms`; initial JS bundle stays lean by lazy-loading `pdf-lib` on demand when generating/printing PDFs.
- **NFR-3 Accessibility & Modern Web Standards**: Semantic forms, keyboard-navigable controls, visible `:focus-visible` outlines, `aria-live` status announcements, native `<dialog>` modals and `<details>` disclosures, and container-responsive tables.
- **NFR-4 Containerized Packaging**: Ships with a reproducible multi-stage `Dockerfile` and `docker-compose.yml` suitable for running locally via Docker Desktop or deploying behind a reverse proxy. GitHub Actions publishes multi-arch (`linux/amd64`, `linux/arm64`) images to `ghcr.io/metalingusman/zerosheet` after CI and print-fidelity checks pass, and a native Unraid Docker Manager v2 template supports direct deployment from GHCR without Community Applications; installation, updates, and browser-data migration are documented in `docs/unraid.md`.
- **NFR-5 Automated Test Verification**: Core ballistic math, custom load estimation, PDF dimensions, URL codec, and backup merge/replace logic are covered by automated Vitest tests.

---

## 4. Explicit v1 Non-Goals

To keep ZeroSheet focused, fast, and approachable, the following are intentionally **out of scope for v1**:
- **Rifle / Long-Range Ballistics**: No atmospheric inputs (altitude, barometric pressure, temperature, humidity), wind drift / crosswind tables, G7 drag curves, spin drift, or Coriolis effect.
- **User Accounts / Cloud Sync**: No server-side storage, authentication, or telemetry; data stays local in the browser with explicit JSON export/import and URL sharing.
- **Multi-Page Printable Packs / Shot-Group Analysis**: No camera/image upload for measuring shot groups or multi-page target packets in v1.

---

## 5. Potential Future Enhancements

Ideas explicitly deferred beyond v1 (not yet scheduled):
- **Wide-Holdover Footer Spacing Pass (`09-direct-wide-holdovers`)**: Follow-up visual refinement on `10`-column holdover footer text spacing flagged at initial raster baseline signoff (`docs/decisions.md` `ADR-013`).
- **Additional Target Templates & Circular Clipping**: Future curated templates on the Target Template Registry (`src/lib/targetTemplates.ts`)—specifically **Precision Box & Corner** (`0.25"` / `5 mm` fine grid with open square frame and axis pointer triangles) and true-scale **NRA B-8 Repair Center** or circular drill templates (requiring scoped circular clipping primitives across `src/lib/drawOps.ts`, `TargetPreview.tsx`, and `pdfGenerator.ts`)—plus optional drills/cards (`1"` dot torture drills, `6-up` grids on `11×17"`).
- **Saved-Profile Editing & Profile Comparison**: Extend saved pistol profile lifecycle beyond create/load/delete (`src/lib/storage.ts`, `src/components/ProfileBar.tsx`) to support editing saved profiles and comparing profiles.
- **Multi-Page Range-Day Packets & Dry-Fire Bore-Laser Targets**: Expand beyond single-sheet v1 PDF exports (multi-page range-day packets currently out of scope in §4, plus dry-fire bore-laser targets).
- **Photo Target Shot-Group Analysis**: Upload a photo of a shot ZeroSheet target so the app measures group center against POA/grid scale and suggests optic click adjustments (or captures measured alternate-load shifts automatically).
- **Printable Pocket DOPE Card**: Optional credit-card-sized cut-out holdover card (on page 2 or as a standalone export).
- **Rifle / PCC Mode (Opt-In)**: Separate toggleable mode supporting longer distances (`25–300 yd`), higher optics (`1.5"–2.9"` HOB), and rifle calibers without cluttering the pistol default.
- **HTTPS Reverse-Proxy Deployment**: Optional Caddy reverse-proxy deployment using the existing `Dockerfile` image. Native Unraid deployment without a reverse proxy is covered by `docs/unraid.md`.
