# ZeroSheet — Technical Architecture Reference

## 1. System Data Flow

ZeroSheet is a unidirectional client-side React application with a pure TypeScript domain core (`src/lib/`):

```mermaid
flowchart LR
  URL["URL Query Params"] --> Init["App.tsx State Init"]
  LS["localStorage\n(last config, profiles, custom loads)"] --> Init
  Init --> State["TargetConfig State"]
  Form["TargetForm +\nCustomLoadDialog +\nBackupDialog"] --> State
  State --> Solver["solveBallistics()\nsrc/lib/ballistics.ts"]
  State --> Templates["targetTemplates.ts\n(template rules + click grid)"]
  State --> Layout["computeTargetLayout()\nsrc/lib/targetLayout.ts"]
  Templates --> Layout
  Solver --> Layout
  Layout --> DrawOps["drawOps.ts\n(shared draw-op stream)"]
  DrawOps --> Preview["TargetPreview.tsx\n(Live 1:1 SVG)"]
  DrawOps --> PDF["generateTargetPdf()\nsrc/lib/pdfGenerator.ts\n(Lazy-loaded pdf-lib)"]
  Solver --> Chart["TrajectoryChart.tsx"]
  Templates --> Chart
  Solver --> Table["HoldoverTable.tsx"]
  State --> LS
```

### Internal Canonical Units
`TargetConfig` always stores numeric values in canonical Imperial units regardless of the user's selected display unit system:
- Distances (`zeroDistanceYds`, `targetDistanceYds`, `altTargetDistanceYds`, `altTestDistanceYds`, `holdoverDistancesYds`): **yards**
- Sight height & measured shift (`sightHeightIn`, `altMeasuredElevIn`, `altMeasuredWindIn`): **inches**
- Muzzle velocity (`muzzleVelocityFps`, `altMuzzleVelocityFps`): **feet per second (fps)**
- Bullet weight (`bulletWeightGr`): **grains**
- Drag (`bcG1`): dimensionless G1 ballistic coefficient ($\text{lb/in}^2$)

All Imperial/Metric conversions happen exclusively at UI input/output and PDF label boundaries via `src/lib/units.ts`, while pistol display-unit bounds, unit-toggle ladder rules, and chart distance axis ticks live in `src/lib/displayScale.ts`.

---

## 2. G1 External Ballistics Engine (`src/lib/ballistics.ts`)

### 2.1 Atmosphere & Drag Model
The solver uses standard sea-level ICAO atmosphere constants:
- Speed of sound: $a = 1116.45\text{ ft/s}$
- Air density: $\rho_0 = 0.076474\text{ lb/ft}^3$
- Gravity: $g = 32.174\text{ ft/s}^2$

At velocity vector $(v_x, v_y)$ with speed $v = \sqrt{v_x^2 + v_y^2}$ and Mach number $M = v / a$, drag deceleration is:

$$k(v) = \frac{\rho_0 \cdot \pi}{8 \cdot 144} \cdot \frac{C_{d,\text{G1}}(M) \cdot v}{BC_{\text{G1}}}$$

$$\frac{dv_x}{dt} = -k(v)\,v_x, \qquad \frac{dv_y}{dt} = -k(v)\,v_y - g$$

where $C_{d,\text{G1}}(M)$ is linearly interpolated across a 50-point standard G1 reference table spanning $M \in [0.0, 3.0]$.

### 2.2 Integration & Zero-Angle Root Finder
1. **Initial state at muzzle**: $x = 0$, $y = -\text{sightHeight}_{\text{ft}}$, $v_x = v_0 \cos \theta_0$, $v_y = v_0 \sin \theta_0$.
2. **RK4 integration**: 4th-order Runge-Kutta time stepping at fixed `dt = 0.0005 s`, with linear sub-step interpolation when crossing any requested target/holdover distance.
3. **Zero solver (`solveZeroAngle`)**: Starts from a vacuum-parabola initial guess and runs secant iteration (up to 12 iterations; typically converges in 2–4) until $|y(x_{\text{zero}})| < 10^{-7}\text{ ft}$.
4. **Single-pass evaluation**: Once $\theta_0$ is solved, a single RK4 pass produces:
   - Dense `curve` points (every `1` or `2` display-unit increments up to the `computeChartDistanceAxis` extent, minimum `50 yd` / `50 m`) for `TrajectoryChart`.
   - Exact `holdovers` rows at all user-configured distances.
   - `targetOffsetIn` at `targetDistanceYds` (forced to `0` in `direct` mode).
   - `maxOrdinateIn` / `maxOrdinateDistYds` and `secondaryZeroYds` (when a second line-of-sight crossing occurs more than `1.0 yd` from primary zero).
   - `clicksPerGridSquare` at the shooting distance (`gridSquareSizeIn` = `1.00"` Imperial or `25 / 25.4"` Metric).

5. **Alternate Ammo POI Prediction (`zeroMode: 'alt-ammo'`)**:
   - **Pure G1** solves the primary zero bore elevation $\theta_0$ for the zeroed load at `zeroDistanceYds`, then simulates the alternate load at the fixed angle $\theta_0$. Elevation dial/`RTZ` clicks are computed from the G1-predicted POI and marked as estimates with the shared ASCII `~` prefix (`formatClickAdjustment` estimate variant; dead-center renders `~0`), paired on screen and paper with the caveat that barrel time & recoil impulse still require live confirmation; windage clicks stay `null` until a measured shift supplies a horizontal signal.
   - **Measured Shift Calibration**: When `altMeasuredElevIn` / `altMeasuredWindIn` are provided at `altTestDistanceYds` matching `altShiftBinding`, `solveTargetOffsetAngle` secant-solves the alternate vertical bore adjustment so $y_{\text{alt}}(T_{\text{test}}) = \text{measuredElevIn}$, projects linear angular windage $y_h(d) = d \cdot \tan(\theta_h)$, computes shooting-distance-anchored `RTZ` clicks back to the primary zero optic setting, and marks distances beyond `testDist + 0.05 yd` (for `testDist < 9.95 yd`) or `2 * testDist + 0.05 yd` as `isExtrapolated`.

### 2.3 Sign Conventions (Critical)
| Quantity | Positive (`+`) | Negative (`-`) |
| --- | --- | --- |
| `poiOffsetIn` | Bullet hits **HIGH** (above POA) | Bullet hits **LOW** (below POA) |
| `windageOffsetIn` | Bullet hits **RIGHT** of POA | Bullet hits **LEFT** of POA |
| Sight Hold (`formatHoldInstruction` / `formatWindageHoldInstruction`) | **HOLD LOW** (`HOLD -X LO`) / **HOLD LEFT** (`HOLD X LEFT`) | **HOLD HIGH** (`HOLD +X HI`) / **HOLD RIGHT** (`HOLD X RIGHT`) |
| `clicksToZero` / `windageClicksToZero` | Dial **UP** / Dial **RIGHT** (`+`) | Dial **DOWN** / Dial **LEFT** (`-`) |
| Offset / Alt Ammo `poiX`, `poiY` (top-left inches) | `poiX > poaX` (right) / `poiY < poaY` (above) | `poiX < poaX` (left) / `poiY > poaY` (below) |

---

## 3. Custom Load Auto-Estimator (`src/lib/ammoEstimator.ts`)

When a user creates a custom load without specifying muzzle velocity or G1 BC:
1. **Same-caliber interpolation**: Filters built-in standard-pressure presets matching the selected caliber (excluding `+P` spikes), sorts by grain, and piecewise-linearly interpolates `muzzleVelocityFps` and baseline `bcG1` between bracketing weights. Outside the bracket, extrapolates gently using constant-energy scaling ($v \propto \sqrt{m_{\text{anchor}} / m}$).
2. **Unknown custom caliber fallback**: Scales from a 9mm 124gr baseline (`1150 fps`, `0.145 BC`) using power-law grain scaling (`(124 / grain)^0.25` for velocity, `(grain / 124)^0.45` for BC) and flags `matchedCaliber: false` so the UI prompts the user to enter box velocity if available.
3. **Nose-profile BC multiplier**: Multiplies baseline BC by the selected `BulletProfile`'s drag factor:
   - `Round Nose (RN)`: `1.00`
   - `Truncated Cone (TC)` / `Hollow Point (HP)`: `0.95`
   - `Flat Nose (FN)`: `0.90`
   - `Semi-Wadcutter (SWC)`: `0.85`
   - `Wadcutter (WC)`: `0.72`
   - `Spitzer / Pointed (PT)`: `1.12`
4. **Compact PDF descriptor (`buildCompactDescriptor`)**: Combines short profile and jacket codes (e.g., `FN` + `CSJ` -> `FN CSJ`), or derives uppercase initials/prefixes for custom text entries, capped cleanly for single-line PDF header rendering.

---

## 4. 1:1 Target Layout & Vector PDF Pipeline

### 4.1 Shared Coordinate System (`src/lib/targetLayout.ts`)
- All coordinates in `TargetSheetLayout` are **physical inches** from the **top-left** corner of the page (`(0, 0)` to `(pageWidthIn, pageHeightIn)`).
- **Paper dimensions**:
  - `letter`: `8.5 × 11.0 in` (`612 × 792 pt`)
  - `a4`: `210 × 297 mm` (`8.268 × 11.693 in`, `595.28 × 841.89 pt`)
  - `ledger`: `11.0 × 17.0 in` (`792 × 1224 pt`)
- **Margins & vertical bands**: `0.40"` safe printer margin on all edges; fixed-height Header (`0.82"`), Instruction Banner (`0.44"`), optional Footer Holdover Table (`0.96"`–`1.18"`), and bottom Notes line (`0.26"`). The remaining vertical area is allocated to `Single` (`1×1`), `2-Up` (`1×2`), or `4-Up` (`2×2`) target cells.
- **Cell snapping**: Each cell width/height snaps to exact `0.5 × gridStepIn` increments (`halfCols = floor(availW / gridStepIn) / 2`, clamped to `>= 1` half-square on Classic Diamond and `>= 0.5` when Click-Calibrated Grid is active) so the center axes lie on exact grid intersections while maximizing usable space on `2-Up` and `4-Up` sheets. Axis labels render strictly inside cell bounds to prevent border/corner collisions.
- **Target Template Registry (`src/lib/targetTemplates.ts`)**: `TargetConfig.templateId` selects `'classic-diamond'` (default, `1.00"` / `25 mm` grid) or `'click-calibrated'`. For `'click-calibrated'`, `computeClickGridSpec()` computes `singleClickIn = shootingDistYds * 36 * tan(clickAngleRad)` at the active shooting distance (`targetDistanceYds` in Offset mode, `zeroDistanceYds` in Direct mode), selects the smallest click multiple in `[1, 2, 5, 10, 20, 25, 50]` reaching `>= 0.25"`, draws bold major lines every `5` or `10` squares (minimum `>= 0.50"` separation), and labels axes in clicks (`+5c`, `-5c`). In Offset mode, horizontal click gridlines and the bold `0c` axis anchor directly to `cell.poiY` so vertical click labels measure dialing offsets straight from POI, with white `RectOp` masks emitted in a second pass after grid lines (and behind `POI (...)`) to prevent line strikethrough. `resolveEffectiveTemplateId()` falls back deterministically to `'classic-diamond'` if Click-Calibrated Grid is paired with `'none'` (Iron Sights) or an unrecognized `clickValueId`, while `resolveTemplateUiTransition()` manages interactive bidirectional Iron Sights transitions in `TargetForm.tsx`.
- **Offset / Alt Ammo centering**: In offset mode, `poaY = gridCenterY + effectiveOffset / 2` and `poiY = gridCenterY - effectiveOffset / 2`, keeping both symbols balanced around cell center. In `'alt-ammo'` mode (`Alt Ammo`), `(poaX, poaY)` and `(poiX, poiY)` center symmetrically in 2D with proportional ray clamping (`[CLAMPED - NOT TO SCALE]`) when either axis exceeds safe margins, `Standard` aiming marks remain locked (preserving saved Direct sizes), non-colliding `POA (AIM)` / `ALT POI` callouts render cleanly, and `Click-Calibrated Grid` anchors both `0c` axes on `ALT POI` `(poiX, poiY)` when separated (`>= 0.02"`) and unclamped (or `POA` when coinciding or clamped). When 2D separation `< 0.65"`, symbol radii scale down slightly (`0.78×`) to preserve clear separation.

### 4.2 Dual Renderers (Draw-Op v2)
- **Single Inch Stream (`src/lib/drawOps.ts`, `src/lib/winAnsi.ts`, `src/lib/poaGeometry.ts`)**: `emitTargetOps()` composes `background -> header -> banner -> cells -> footer -> notes` (`emitBackgroundOps()` first paints the resolved scheme's full-page `sheetBg` rect) using 5 pure physical-inch primitives (`LineOp`, `RectOp`, `CircleOp`, `PathOp`, `TextOp`) flattened from explicit Z-pass layering buckets. All text runs are WinAnsi-sanitized before emission via `sanitizePdfText()`, mode-badge pill widths use pure-TS Standard-14 Helvetica-Bold glyph widths and AFM kerning pairs (`measureHelveticaBoldWidthIn()`), and sheet/optic colors resolve once through `resolveSheetColors()` (scheme palette + optic declaration merged into one `SheetPalette`, including `weightScale` stroke weights and `sheetBg`), POA diamond dimensions share one source (`computePoaDiamondGeometry()`) between `drawOps.ts` and `reticleFitCheck.ts`—resolving Direct Zero `Standard` (`0.76"`), `Large` (`1.90"`), and `XL (25 yd+)` (`3.20"`) marks with `min(cell.width, cell.height) / 2 - 0.32"` cell-span clamping on `2-Up`/`4-Up` while holding `isSheetOffsetZero()` sheets at `Standard`.
- **Live SVG (`TargetPreview.tsx`)**: Sets `<svg viewBox="0 0 pageWidthIn pageHeightIn">` and renders the shared draw-op stream directly in inch units while keeping `layout.layoutWarning` as browser-only React alert chrome outside `<svg>`. When the ephemeral **Reticle Fit-Check** (`ReticleFitCheckBar.tsx` + `src/lib/reticleFitCheck.ts`) is enabled in the browser, `TargetPreview` overlays a non-printing 1:1 reticle clipped to `layout.cells[0]` outside the draw-op stream; when `Off`, zero extra SVG elements are emitted.
- **MPBR Zero Advisor (`src/lib/mpbr.ts` + `TrajectoryChart.tsx`)**: Ephemeral browser-only chart mode (default `Off`) that solves optimal bore elevation angle via `simulateTrajectoryForAngle()`, recommends the practical rising near zero within `±0.75" / ±1.0" / ±1.5"` (`±20 / ±25 / ±40 mm`), transiently extends chart X/Y bounds and quick stats across the extended horizon, and applies recommended zeros while guarding Offset Zero against target-distance inversion.
- **Vector PDF (`pdfGenerator.ts`)**: Lazy-loaded via dynamic `import()`. Converts every inch coordinate and dash array to PDF points (`PT_PER_IN = 72`) with bottom-left Y inversion:
  - `px(xIn) = xIn * 72`
  - `py(yIn) = pageHeightPt - yIn * 72`
  - Uses `pdf-lib` `StandardFonts` (`Helvetica`, `HelveticaBold`, `Courier`, `CourierBold`) on the converged WinAnsi-sanitized stream.

---

## 5. Persistence, URL Sharing & Backup Schemas (`src/lib/storage.ts`)

### 5.1 `localStorage` Keys
| Key | Contents |
| --- | --- |
| `pistol-zero-last-config-v1` | Last active `TargetConfig` (auto-saved on change) |
| `pistol-zero-profiles-v1` | `SavedProfile[]` (named pistol configurations) |
| `pistol-zero-custom-loads-v1` | `AmmoPreset[]` (`isCustom: true` user-created loads) |

On app startup (`loadInitialState` in `App.tsx`), resolution precedence is:
1. Valid URL query parameters (`decodeConfigFromQuery`)
2. Last saved `localStorage` config (`loadLastConfig`)
3. Built-in `DEFAULT_CONFIG` (`15 yd` direct zero, `9mm Luger 124 gr`, MOS optic `0.95"`, `1 MOA/click`, US Letter B&W)

### 5.2 Shareable URL Query Parameters
| Param | Field | Encoding / Example |
| --- | --- | --- |
| `t` | `title` | Optional sheet title |
| `u` | `units` | `i` (imperial) or `m` (metric) |
| `zm` | `zeroMode` | `d` (direct), `o` (offset), or `a` (alt-ammo) |
| `zd` | `zeroDistanceYds` | Yards, up to 2 decimals (`15`, `25`) |
| `td` | `targetDistanceYds` | Yards (included when `zm=o`) |
| `atd` | `altTargetDistanceYds` | Yards (included when `zm=a`) |
| `ap` | `ammoPresetId` | Preset ID (`9mm-124` or `custom-...`) |
| `aap` | `altAmmoPresetId` | Alternate preset ID (`9mm-100-frn` or `custom-...`, when `zm=a`) |
| `amv`, `abc`, `agr`, `acal`, `ald` | `altMuzzleVelocityFps`, `altBcG1`, `altBulletWeightGr`, `altCaliberLabel`, `altLoadDescriptor` | Alternate load fields (when `zm=a`) |
| `atd0`, `ame`, `amw` | `altTestDistanceYds`, `altMeasuredElevIn`, `altMeasuredWindIn` | Optional measured shift test distance + signed offsets (when `zm=a` & Measured; synthesizes `altShiftBinding` on decode) |
| `mv` | `muzzleVelocityFps` | Integer fps (`1075`) |
| `bc` | `bcG1` | Up to 3 decimals (`0.152`) |
| `gr` | `bulletWeightGr` | Integer grains (`135`) |
| `cal` | `caliberLabel` | Caliber string (`9mm Luger`) |
| `ld` | `loadDescriptor` | Compact PDF tag (`FN CSJ`) |
| `sp` | `sightPresetId` | Sight preset ID or `custom` |
| `hob` | `sightHeightIn` | Inches, up to 3 decimals (`0.95`) |
| `ck` | `clickValueId` | `1-moa`, `0.5-moa`, `0.25-moa`, `0.1-mrad`, `none` |
| `ps` | `paperSize` | `letter`, `a4`, `ledger` |
| `lm` | `layoutMode` | `single`, `two-up`, `four-up` |
| `cm` | `sheetScheme` | `bw`, `color` (High-Vis), `blackout`, `heavy`, `midtone` (legacy `colorMode` payloads map via `sanitizeConfig`) |
| `oc` | `opticColor` | `red`, `green`, `gold` (omitted for default `none`) |
| `of` | `opticFlavor` | `match` (omitted for default `contrast`) |
| `tpl` | `templateId` | `click-calibrated` (omitted for default `classic-diamond`) |
| `am` | `aimingMarkSize` | `large`, `xl` (omitted for default `standard`) |
| `ht` | `includeHoldoverTable` | `1` or `0` |
| `hd` | `holdoverDistancesYds` | Comma-separated yards (`3,5,7,10,15,25,50`) |

### 5.3 Portable JSON Backup Schema (`schemaVersion: 1`)
Export filename: `zerosheet-backup-YYYY-MM-DD.json`

```json
{
  "schemaVersion": 1,
  "app": "ZeroSheet",
  "exportedAt": "2026-12-03T19:40:00.000Z",
  "customLoads": [
    {
      "id": "custom-...",
      "caliber": "9mm Luger",
      "label": "9mm Luger — 135 gr — Flat Nose — Complete Synthetic Jacket",
      "grain": 135,
      "muzzleVelocityFps": 1075,
      "bcG1": 0.152,
      "compactDescriptor": "FN CSJ",
      "isCustom": true,
      "bulletProfileId": "fn",
      "bulletProfileLabel": "Flat Nose",
      "jacketTypeId": "csj",
      "jacketTypeLabel": "Complete Synthetic Jacket",
      "brandNote": "",
      "isEstimatedVelocity": true,
      "isEstimatedBc": true
    }
  ],
  "profiles": [
    {
      "id": "...",
      "name": "Glock 19 MOS — 124gr HST",
      "updatedAt": 1700000000000,
      "config": { "...": "TargetConfig" }
    }
  ]
}
```

Import validation (`parseBackupJson`) verifies `app === "ZeroSheet"`, `schemaVersion === 1`, sanitizes every load/profile through `sanitizeCustomLoad` and `sanitizeConfig`, and supports:
- **`merge`**: Keeps all existing items and appends incoming items whose `id` and case-insensitive `label`/`name` do not already exist.
- **`replace`**: Replaces both `customLoads` and `profiles` with the sanitized imported payload.

---

## 6. Packaging & Runtime (`Dockerfile`, `nginx.conf`, `docker-compose.yml`)

- **Build stage (`--platform=$BUILDPLATFORM node:22-alpine`)**: Runs `npm ci` and `npm run build` (`tsc -b && vite build`), producing platform-independent static files in `/app/dist` natively during multi-arch builds.
- **Serve stage (`nginx:1.27-alpine`)**: Serves `/usr/share/nginx/html` on port `80` with:
  - Gzip compression for HTML, CSS, JS, JSON, and SVG.
  - Immutable 1-year caching on hashed `/assets/*`.
  - SPA fallback (`try_files $uri $uri/ /index.html`).
  - Security headers (`X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, `Referrer-Policy: strict-origin-when-cross-origin`).
  - Built-in container `HEALTHCHECK` polling `http://127.0.0.1/` every 30s.
- **CI Publishing (`CI & Container Image`)**: `.github/workflows/ci.yml` gates the `image` job on the `fidelity` job (`npm test`, `npm run fidelity:typecheck`, `npm run build`, raster reftests, and browser smoke). Pull requests run a multi-arch (`linux/amd64`, `linux/arm64`) build check without pushing; pushes to `main`, `v*` tags, and `workflow_dispatch` runs publish multi-arch manifests to `ghcr.io/metalingusman/zerosheet` (`latest` on `main`, `sha-<short>`, semver on `v*`, OCI labels, provenance/SBOM disabled). `docker-compose.yml` continues building locally for development and QA.

### 6.1 Native Unraid Docker Manager

`unraid/zerosheet.xml` defines a v2 user template for `ghcr.io/metalingusman/zerosheet:latest`. Because the GHCR package is public, Unraid pulls the image directly without registry authentication.

The template uses bridge networking with a configurable host port (default `8080`) mapped to container TCP port `80`. Its WebUI URL, `http://[IP]:[PORT:80]/`, lets Docker Manager resolve the selected host port. It requests no privileged mode, volumes, devices, or application environment variables. Unraid's Auto-Start control manages startup independently of Compose.

Unraid's native **Update** / **Force Update** actions pull new images directly, and rebuilding the Docker image store restores cleanly from the saved template. Profiles and loads remain browser-side, and changing the hostname, port, or scheme requires JSON export/import to move them to the new origin. See [the installation guide](unraid.md), ADR-021, and ADR-022.
