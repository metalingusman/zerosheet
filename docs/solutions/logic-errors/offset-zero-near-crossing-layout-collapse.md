---
title: Offset Zero candidate search collapsed to Direct Zero at the conjugate near crossing
date: 2026-12-06
category: logic-errors
module: src/lib
problem_type: logic_error
component: reticle_fit_check
severity: high
symptoms:
  - "1-click Offset Zero shortcuts on far-zero configs (e.g. 9mm 124gr at 50 yd with a 3.25 MOA dot) picked a near-zero crossing where |targetOffsetIn| < 0.02\""
  - "computeTargetLayout set isOffsetZero = false, rendering a larger Direct Zero diamond with a contradictory header badge (\"50 YD ZERO @ 13 YD TARGET\") and instruction banner (\"DIRECT ZERO: Place target at 50 yd\")"
root_cause: logic_error
resolution_type: code_fix
tags: [offset-zero, target-layout, reticle-fit-check, near-zero-crossing, ballistics]
---

# Offset Zero candidate search collapsed to Direct Zero at the conjugate near crossing

## Problem

When `evaluateReticleFitCheck()` searched for a closer Offset Zero distance to relieve full red-dot occlusion on a far-zero sheet (for example, `50 yd` Direct Zero for 9mm 124gr with a `3.25 MOA` dot), `findBestOffsetCandidate()` could pick a conjugate near-zero crossing where `Math.abs(targetOffsetIn) < 0.02"`, causing `computeTargetLayout()` to silently fall back to Direct Zero mode.

## Symptoms

- Selecting a `3.25 MOA` dot on a `50 yd` `1-up` 9mm 124gr target offered a `13 yd` Offset Zero shortcut, even though the POI offset at `13 yd` was near `0"`.
- Applying that shortcut produced `layout.isOffsetZero === false`: the sheet kept the `"50 YD ZERO @ 13 YD TARGET"` header badge alongside a `"DIRECT ZERO: Place target at 50 yd"` banner, rendered the larger `0.537"` Direct Zero inscribed POA diamond instead of the `0.331"` Offset Zero diamond, and emitted no offset POI target.

## Why It Happened

In `src/lib/targetLayout.ts:112-115`, `computeTargetLayout()` enables Offset Zero geometry only when three conditions hold simultaneously:

1. `config.zeroMode === 'offset'`
2. `Math.abs(config.targetDistanceYds - config.zeroDistanceYds) > 0.05`
3. `Math.abs(solution.targetOffsetIn) >= 0.02`

Because `modeBadge` (`src/lib/targetLayout.ts:132-135`) checks only the first two conditions whereas `primaryText` (`:150-155`) and diamond sizing check `isOffsetZero`, a near-zero crossing whose POI offset is within `0.02"` falls back to Direct Zero symbols (`0.38 * s` vs `0.3 * offsetScale`). `findBestOffsetCandidate()` checked `!candCell || candLayout.offsetExceedsGrid` without checking `!candLayout.isOffsetZero`, so that collapsed candidate scored better against the larger Direct Zero diamond and was returned as an Offset Zero shortcut.

## Solution

In `src/lib/reticleFitCheck.ts`, `findBestOffsetCandidate()` now rejects any candidate whose resolved layout collapsed out of Offset Zero mode (`!candCell || !candLayout.isOffsetZero || candLayout.offsetExceedsGrid`), and `src/lib/reticleFitCheck.test.ts` adds a regression test asserting that the `50 yd` `3.25 MOA` shortcut produces `afterApply.layout.isOffsetZero === true`.

## Prevention

Any feature that searches or previews candidate `zeroMode: 'offset'` configurations using `computeTargetLayout()` must assert `layout.isOffsetZero === true` rather than assuming `config.zeroMode === 'offset'` guarantees an Offset Zero target layout at every target distance.
