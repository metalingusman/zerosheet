---
title: Per-surface sheet-copy gates diverged for Alt Ammo Pure G1 estimates
date: 2026-12-07
category: logic-errors
module: src/lib
problem_type: convention
component: frontend
severity: medium
applies_when:
  - "Editing banner, footer, or on-screen copy in computeTargetLayout or the Alt Ammo components"
  - "Adding or reformatting any estimated click string"
  - "Changing the Pure G1 / Measured / Extrapolated basis classification or click gating"
tags: [alt-ammo, pure-g1, estimate-marker, target-layout, instruction-banner, formatter, gate-consistency]
---

# Per-surface sheet-copy gates diverged for Alt Ammo Pure G1 estimates

## Context

Alt Ammo sheets gate their copy on three independent predicates: whether the optic has a click value at all (`hasClicks`, driven by `clickValueId`), whether the predicted shift clears the 0.02" banner threshold (`showBannerClicks` in `computeTargetLayout`), and the basis classification (`pure-g1` vs measured/extrapolated). During the Pure G1 estimated-clicks feature, code review found two ways this gate family drifted even though ADR-020 in `docs/decisions.md` already declares one shared estimate-marker formatter and forbids surfaces re-deriving estimate copy on their own.

First, two new call sites re-implemented the dead-center marker by hand (`estimated ? '~0' : '0'` in the `formatDualClickInstruction` fallback in `src/lib/targetLayout.ts`, and the RTZ bar's `'~0 (dead-on)'` ternary in `src/components/HoldoverTable.tsx`) instead of routing through `formatClickAdjustment`'s estimated variant in `src/lib/units.ts`, which already returns `~0` below the 0.05-click gate. The dead-center representation ended up in three places.

Second, and more user-visible: the Pure G1 banner branch in `computeTargetLayout` set its `secondaryText` — `"Estimates (~): barrel time & recoil-impulse differences still require live confirmation ..."` — unconditionally, with no `hasClicks` check. With `clickValueId: 'none'` (iron sights) the solver returns null clicks everywhere and the on-screen note is suppressed, but the printed banner still advertised `~` dial estimates that appear nowhere on the sheet. This was verified by execution: a Pure G1 A4 config with `clickValueId: 'none'` produced a correct footer summary yet a banner claiming estimates. As of this writing the fix is an open review finding, not yet applied.

## Guidance

- Route every estimated click string, including dead-center zeros, through `formatClickAdjustment(clicks, axis, compact, estimated)` in `src/lib/units.ts`. Do not write `estimated ? '~0' : '0'`-style conditionals in consumers; pass the click count (even `0`) to the formatter and let it produce `~0` or `0`.
- Gate any copy that references estimate markers or dial clicks on the same predicate the screen uses: basis `pure-g1` **and** `hasClicks`. When a printed branch must survive the no-click case, give it click-free wording with no `~` reference instead of reusing the estimate caveat verbatim.
- After changing gate logic, check the matrix, not just the happy path: each basis (Pure G1 / Measured / Extrapolated) crossed with each click state (`clickValueId: 'none'` vs a real click value) crossed with the 0.02" banner threshold must render banner, footer, and on-screen copy that agree with each other.

## Why This Matters

The gates are independent variables in different files, so a branch that is correct for every click-bearing config can silently assert estimates in the one config where no clicks exist — screen and print then disagree about whether estimates exist at all, and a shooter looks for `~` values that were never printed. Hand-rolled copies of the marker also defeat ADR-020's single-source contract: if the marker or the 0.05-click dead-center threshold ever changes, the bypassing branches keep the old behavior and only the `~0` case diverges between surfaces. The raster baselines do not cover every gate combination, so tests can stay green through all of this.

## When to Apply

- Adding or editing any `secondaryText`/`tertiaryText`/summary string in `computeTargetLayout`'s Alt Ammo branches.
- Adding a surface (component or print) that shows click numbers.
- Changing `showBannerClicks`, `hasClicks` plumbing, or the basis classification in `src/lib/ballistics.ts`.

## Examples

Divergent (print announces estimates with no clicks; dead-center copy hand-rolled in three places):

```ts
// computeTargetLayout pure-g1 branch — no hasClicks check
secondaryText = `Estimates (~): barrel time & recoil-impulse differences ...  •  ${shortGridKey}`;
// consumer fallback — re-implements the formatter's job
return parts.length > 0 ? parts.join(', ') : estimated ? '~0' : '0';
```

Consistent (formatter owns the marker; copy gated like the screen):

```ts
// secondaryText set only when clicks exist; click-free wording otherwise
secondaryText = hasClicks
  ? `Estimates (~): barrel time & recoil-impulse differences still require live confirmation  •  ${shortGridKey}`
  : `Pure G1 estimate: barrel time & recoil-impulse differences still require live confirmation  •  ${shortGridKey}`;
// dead-center routed through the single formatter
return parts.length > 0 ? parts.join(', ') : formatClickAdjustment(0, 'elev', true, estimated);
```

Verification for a change like this: assert the no-click Pure G1 banner text contains neither `Estimates` nor `~` (a `not.toContainText`/string check), pair it with the positive assertion on a click-bearing config, and re-run the Alt Ammo raster fixtures so both banner heights are reviewed.

## Related

- `docs/solutions/logic-errors/offset-zero-near-crossing-layout-collapse.md` — prior instance of the same class: independently-gated sheet surfaces (badge vs banner) rendering contradictory copy at a threshold state; its Prevention ("assert resolved layout state, not config inputs") is the narrower sibling of this rule.
- `docs/decisions.md` ADR-020 — the one-formatter/one-marker contract this lesson enforces.
- `CONCEPTS.md` "Estimated clicks" — the shared vocabulary for what the marker promises.
