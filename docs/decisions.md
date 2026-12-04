# ZeroSheet — Architecture & Product Decisions (ADR Log)

This document records the significant product, engineering, and UX decisions made during the design and implementation of **ZeroSheet**.

---

## ADR-001: Client-Side SPA Packaged in a Multi-Stage Docker Container
- **Status**: Accepted
- **Context**: The app needs live visual target previews, instant exact-scale PDF generation, and simple local execution on Docker Desktop without operational overhead.
- **Decision**: Build a static client-side SPA with **Vite + React + TypeScript + Tailwind CSS v4**, packaged via a multi-stage `Dockerfile` (`node:22-alpine` builder -> `nginx:1.27-alpine` static server) and `docker-compose.yml` exposing `${PORT:-8080}:80`.
- **Consequences**: Zero backend maintenance, instant sub-5ms preview recalculation, works offline once loaded, and builds into a tiny container image ready for local use or future reverse-proxy hosting.

## ADR-002: Support Both Direct Zeroing and Offset (Reduced-Distance) Zeroing
- **Status**: Accepted
- **Context**: Many pistol shooters want a `15 yd` or `25 yd` zero but only have access to a `7–10 yd` indoor lane (or prefer tighter mechanical accuracy at closer range).
- **Decision**: Support two first-class modes: **Direct Zero** (`POA = POI`) and **Offset Zero** (distinct `POA` aiming diamond and `POI` impact ring offset vertically by the exact calculated `y(targetDistance)`).
- **Consequences**: Requires symmetrical vertical centering of the POA/POI pair within each grid cell and an explicit overflow warning when an extreme offset exceeds cell height.

## ADR-003: Step-Integrated G1 External Ballistics (RK4) Over Simple Vacuum Parabola
- **Status**: Accepted
- **Context**: Pistol bullets have low ballistic coefficients (`0.10–0.21`) and slow down significantly between `0` and `50–100 yd`. A vacuum parabola noticeably understates drop beyond `25 yd`.
- **Decision**: Implement a 2D 4th-order Runge-Kutta (RK4) solver with a 50-point standard ICAO sea-level G1 `Cd(Mach)` lookup table (`dt = 0.0005 s`) and a secant-method root finder to solve exact bore elevation angle for `y(zeroDistance) = 0`.
- **Consequences**: Matches published factory pistol tables (e.g., Federal/Hornady 9mm 124gr & .45 ACP 230gr) within ~1% while remaining pure TypeScript with zero runtime dependencies and `< 5 ms` execution time.

## ADR-004: Progressive-Disclosure Pistol-Only Form Design
- **Status**: Accepted
- **Context**: Exposing dozens of ballistic fields (BC, atmospherics, spin drift, sight height) intimidates casual pistol shooters who just know their caliber, grain, and zero distance.
- **Decision**: Keep the primary form minimal (`Zero Mode`, `Zero Distance`, `Target Distance` in offset mode, `Caliber & Bullet Weight`). Tuck optional pistol-relevant overrides (`Sight Type / HOB`, `Optic Click Value`, `Muzzle Velocity`, `G1 BC`) inside a collapsed native `<details>` disclosure panel. Omit rifle-only inputs entirely in v1.
- **Consequences**: Immediate usability for beginners while still allowing advanced shooters to dial in exact chronograph velocities and measured optic heights.

## ADR-005: Shared Physical-Inch Layout Engine for 1:1 SVG/PDF Parity
- **Status**: Accepted
- **Context**: Maintaining separate layout calculations for the browser preview and the exported PDF risks drift, clipped labels, or inaccurate physical scale on paper.
- **Decision**: Centralize all sheet geometry in `src/lib/targetLayout.ts` using top-left **physical inches** as the coordinate system. Both `TargetPreview.tsx` (SVG `viewBox`) and `pdfGenerator.ts` (converted via `72 pt/in`) render from the exact same `TargetSheetLayout` output.
- **Consequences**: Guarantees 100% WYSIWYG parity between screen preview and printed paper. Any layout fix (such as 0.5-square cell snapping and interior-only axis labels) automatically applies to both renderers.

## ADR-006: Pure Vector PDF Generation via Lazy-Loaded `pdf-lib` + Scale Check Box
- **Status**: Accepted
- **Context**: Rasterizing a canvas/DOM screenshot into a PDF produces blurry lines, large files, and unreliable printer scaling. Meanwhile, bundling `pdf-lib` eagerly adds ~440 KB to the initial page load.
- **Decision**: Draw every grid line, bullseye, and table cell directly as native PDF vector primitives with `pdf-lib` using `StandardFonts` at exact `72 pt/in`, dynamically imported (`import('./lib/pdfGenerator')`) only when the user downloads or opens a PDF. Always print a calibrated `1.00"` / `25 mm` scale verification box in the top-right header.
- **Consequences**: Initial JS bundle stays under `325 KB` (`~97 KB` gzip), generated PDFs are ~4–5 KB razor-sharp vector files, and shooters can physically verify `100% / Actual Size` printing with a ruler.

## ADR-007: Printer-Friendly B&W Default + Non-Red High-Vis Color Mode
- **Status**: Accepted
- **Context**: Home printers are frequently monochrome laser/inkjet, heavy solid fills waste toner, and red aiming targets wash out red-dot optics.
- **Decision**: Default to crisp, low-ink **B&W** with a hollow white center inside a black diamond frame. Offer an optional **High-Vis Color** mode using **Cyan/Teal (`POA`)** and **Amber/Orange (`POI`)**—intentionally avoiding red—while retaining distinct shapes (diamond vs. double-ring circle) so B&W remains unmistakable.
- **Consequences**: High sight-picture contrast for both iron sights and red/green dots across any printer.

## ADR-008: Structured Custom Ammo Loads with Smart Ballistic Auto-Estimation
- **Status**: Accepted
- **Context**: Shooters use specialty loads (e.g., `9mm — 135 gr — Flat Nose — Complete Synthetic Jacket`) not present in built-in presets, and may not have chronograph velocity or G1 BC on hand.
- **Decision**: Provide an Add/Edit/Delete custom load workflow persisted in `localStorage` and listed under **My Custom Loads** at the top of the dropdown. Use structured selectors for **Caliber** (+ *"Other / New caliber…"*), **Weight (gr)**, **Bullet Profile**, and **Jacket / Coating**, while keeping **Muzzle Velocity** and **G1 BC** optional with automatic interpolation from known caliber baselines + nose-profile drag multipliers.
- **Consequences**: Users can enter specialty loads cleanly without needing ballistic tables, and the PDF header stays compact by printing standardized short tags (e.g., `FN CSJ`).

## ADR-009: Compact Single-Line PDF Header Notation for Custom Loads
- **Status**: Accepted
- **Context**: Verbose custom load names (`9mm Luger — 135 gr — Flat Nose — Complete Synthetic Jacket (Federal Syntech)`) can overflow or collide with the top-right scale check box on narrower sheets (Letter/A4).
- **Decision**: Store a compact descriptor (e.g., `FN CSJ`, auto-derived from structured profile/jacket selections) and print it inline in the single-line header subtitle (`9mm Luger 135gr FN CSJ | 1075 fps | HOB 0.95" | 1 MOA / click`).
- **Consequences**: Preserves fixed header height and generous target grid space across Letter, A4, and `11×17"` paper without wrapping or collisions.

## ADR-010: Browser Persistence, URL Sharing, and Single-File JSON Backup/Restore
- **Status**: Accepted
- **Context**: With no backend server, users still need to save multiple pistol setups, share target configs via link, and move their custom loads + profiles between browsers or computers.
- **Decision**: Persist profiles, custom loads, and last-used config in `localStorage`; encode active target state (including custom `ld` descriptor) in URL query params; and provide a versioned (`schemaVersion: 1`) single-file JSON backup containing both `customLoads` and `profiles`, with **Merge (skip duplicates)** and **Replace** import modes.
- **Consequences**: Complete data portability and shareability while preserving zero-backend simplicity and privacy.

## ADR-011: Native HTML Platform Primitives for Modals, Disclosures, and Responsive Tables
- **Status**: Accepted
- **Context**: Custom React modal overlays and JS accordions often break focus management, Escape handling, or scroll containment.
- **Decision**: Follow **Modern Web Guidance**: use native `<dialog>` with `showModal()` and `closedby="any"` (+ Safari pointer-bounds fallback) for `CustomLoadDialog` and `BackupDialog`, native `<details>`/`<summary>` for optional fine-tuning, and CSS `@container` queries + sticky headers for `HoldoverTable`.
- **Consequences**: Built-in accessibility, top-layer rendering, automatic focus return on close, and zero third-party modal/accordion dependencies.
