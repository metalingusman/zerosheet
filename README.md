<p align="center">
  <img src="public/logo-wordmark.svg" alt="ZeroSheet — Pistol Zeroing Target & Holdover PDF Generator" width="480" />
</p>

# ZeroSheet — Pistol Zeroing Target & Holdover PDF Generator

Client-side web app that generates exact **1:1 scale vector PDF** pistol zeroing targets (`72 pt/in`) with **direct zeroing**, **offset (reduced-distance) zeroing**, **custom pistol ammo loads**, and **G1 external ballistic holdovers**.

## Features

- **Direct & Offset Zeroing**: Zero directly at your target distance (`POA = POI`) or print a reduced-distance target with separate **POA** (aiming diamond) and **POI** (shifted impact zone) markers—for example, shooting at 10 yards to establish a 25-yard zero.
- **Minimal Required Inputs + Optional Fine-Tuning**: Works immediately with just zero distance and caliber/grain preset; expand *Fine-Tune Sight & Ballistics* to customize sight height-over-bore, optic click value (`1 MOA`, `0.5 MOA`, `0.25 MOA`, `0.1 MRAD`), muzzle velocity, or G1 BC.
- **Custom Ammo Loads & Backup/Restore**: Add, edit, and delete custom pistol loads with structured **Caliber**, **Weight (gr)**, **Bullet Profile** (Flat Nose, Round Nose, Hollow Point, etc.), and **Jacket / Coating** (Complete Synthetic Jacket, FMJ, Plated, Polymer-Coated, etc.), with automatic muzzle velocity & G1 BC estimation when left blank. Export/import both custom loads and saved pistol profiles as a portable `.json` backup file (Merge or Replace).
- **True 1:1 Vector PDFs (`72 pt/in`)**: Built with `pdf-lib` using a shared physical-inch layout engine for 100% parity between the live preview and printed PDF. Includes a `1.00"` / `25 mm` scale verification box.
- **Flexible Print Sheets**: US Letter (`8.5×11"`), A4, and Ledger (`11×17"`), Single / 2-Up / 4-Up layouts, B&W printer-friendly default + High-Vis Cyan/Amber color mode (non-red so red dots stay crisp), Imperial & Metric units.
- **Interactive Trajectory & Holdovers**: Inspect bullet rise/drop at any distance, customize holdover table distances, save pistol profiles in `localStorage`, and share exact setups via URL parameters.

## Run with Docker

```bash
docker compose up -d --build
```

Open [http://localhost:8080](http://localhost:8080) (or override the port with `PORT=8085 docker compose up -d`).

To stop:

```bash
docker compose down
```

## Run on Unraid

Use the [native Docker Manager template](unraid/zerosheet.xml) and follow the [Unraid installation guide](docs/unraid.md) to pull the public GHCR package (`ghcr.io/metalingusman/zerosheet:latest`) without registry authentication, add the container, and manage updates. No Community Applications submission is required.

## Local Development

```bash
npm install
npm run dev
```

Run tests, production typecheck/build, and pinned-container print-fidelity checks:

```bash
npm test
npm run build
npm run fidelity:all
```

## Documentation

- [`docs/requirements.md`](docs/requirements.md) — Product vision, v1 functional/non-functional requirements, non-goals, and potential future enhancements.
- [`docs/decisions.md`](docs/decisions.md) — Architecture & Product Decision Record (ADR) log.
- [`docs/architecture.md`](docs/architecture.md) — G1 RK4 ballistics math, sign conventions, `72 pt/in` layout engine, `localStorage` keys, URL query parameters, and JSON backup v1 schema.
- [`docs/unraid.md`](docs/unraid.md) — Native Unraid template installation, public GHCR pulls, updates, and browser-data migration.
- [`AGENTS.md`](AGENTS.md) — Authoritative coding agent guide, invariants, and strict QA checklist (referenced by [`CLAUDE.md`](CLAUDE.md)).

## License

[MIT](LICENSE)
