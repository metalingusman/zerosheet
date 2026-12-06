import {
  DEFAULT_HOLDOVER_DISTANCES_M,
  DEFAULT_HOLDOVER_DISTANCES_YDS,
} from '../data/presets';
import type { TargetConfig, UnitSystem } from '../types/target';
import { formatDistanceValue, metersToYds } from './units';

export interface NumericBound {
  readonly min: number;
  readonly max: number;
  readonly step: number;
}

export interface DisplayBounds {
  readonly zeroDistance: NumericBound;
  readonly targetDistance: NumericBound;
  readonly holdoverDistance: NumericBound;
  readonly muzzleVelocity: NumericBound;
  readonly sightHeight: NumericBound;
  readonly bcG1: NumericBound;
  readonly bulletWeightGr: NumericBound;
  readonly altTestDistance: NumericBound;
  readonly altMeasuredOffset: NumericBound;
}

export interface ChartDistanceTick {
  readonly distanceYds: number;
  readonly displayValue: number;
  readonly label: string;
}

export interface ChartDistanceAxis {
  readonly units: UnitSystem;
  readonly stepDisplay: number;
  readonly maxDistDisplay: number;
  readonly maxDistYds: number;
  readonly sampleStepDisplay: number;
  readonly ticks: readonly ChartDistanceTick[];
}

export const PISTOL_CANONICAL_BOUNDS = {
  zeroDistanceYds: { min: 1, max: 150, step: 1 },
  targetDistanceYds: { min: 1, max: 150, step: 1 },
  holdoverDistanceYds: { min: 1, max: 200, step: 1 },
  muzzleVelocityFps: { min: 300, max: 3500, step: 10 },
  sightHeightIn: { min: 0.2, max: 3.5, step: 0.05 },
  bcG1: { min: 0.03, max: 1.5, step: 0.005 },
  bulletWeightGr: { min: 15, max: 500, step: 1 },
  altTestDistanceYds: { min: 3, max: 150, step: 1 },
  altMeasuredOffsetIn: { min: -24, max: 24, step: 0.05 },
} as const satisfies Record<string, NumericBound>;

const METRIC_DISPLAY_BOUNDS: DisplayBounds = {
  zeroDistance: { min: 1, max: 135, step: 1 },
  targetDistance: { min: 1, max: 135, step: 1 },
  holdoverDistance: { min: 1, max: 180, step: 1 },
  muzzleVelocity: { min: 95, max: 1065, step: 5 },
  sightHeight: { min: 5.5, max: 88.5, step: 0.5 },
  bcG1: PISTOL_CANONICAL_BOUNDS.bcG1,
  bulletWeightGr: PISTOL_CANONICAL_BOUNDS.bulletWeightGr,
  altTestDistance: { min: 3, max: 135, step: 1 },
  altMeasuredOffset: { min: -60, max: 60, step: 0.5 },
};

const IMPERIAL_DISPLAY_BOUNDS: DisplayBounds = {
  zeroDistance: PISTOL_CANONICAL_BOUNDS.zeroDistanceYds,
  targetDistance: PISTOL_CANONICAL_BOUNDS.targetDistanceYds,
  holdoverDistance: PISTOL_CANONICAL_BOUNDS.holdoverDistanceYds,
  muzzleVelocity: PISTOL_CANONICAL_BOUNDS.muzzleVelocityFps,
  sightHeight: PISTOL_CANONICAL_BOUNDS.sightHeightIn,
  bcG1: PISTOL_CANONICAL_BOUNDS.bcG1,
  bulletWeightGr: PISTOL_CANONICAL_BOUNDS.bulletWeightGr,
  altTestDistance: PISTOL_CANONICAL_BOUNDS.altTestDistanceYds,
  altMeasuredOffset: PISTOL_CANONICAL_BOUNDS.altMeasuredOffsetIn,
};

/**
 * Single source of truth for the active shooting/target distance in yards across Direct,
 * Offset, and Alt Ammo modes.
 */
export function getShootingDistanceYds(
  config: Pick<TargetConfig, 'zeroMode' | 'zeroDistanceYds' | 'targetDistanceYds' | 'altTargetDistanceYds'>
): number {
  if (config.zeroMode === 'offset') return config.targetDistanceYds;
  if (config.zeroMode === 'alt-ammo') return config.altTargetDistanceYds ?? 10;
  return config.zeroDistanceYds;
}

/**
 * Returns display-unit-aware input bounds whose metric limits stay inside canonical Imperial clamps.
 */
export function getDisplayBounds(units: UnitSystem): DisplayBounds {
  return units === 'metric' ? METRIC_DISPLAY_BOUNDS : IMPERIAL_DISPLAY_BOUNDS;
}

/**
 * Clamps a numeric value inclusively to the given bound.
 */
export function clampToBound(val: number, bound: NumericBound): number {
  return Math.max(bound.min, Math.min(bound.max, val));
}

/**
 * Relaxes HTML input min/max/step just enough so preserved values carried from another unit
 * system, URL, or saved profile stay valid for display until edited.
 */
export function getEffectiveInputBounds(
  bound: NumericBound,
  displayValue: number
): NumericBound {
  if (!Number.isFinite(displayValue)) return bound;
  const min = Math.min(bound.min, displayValue);
  const max = Math.max(bound.max, displayValue);
  const offset = displayValue - min;
  const step =
    [bound.step, 1, 0.1, 0.01, 0.001]
      .filter((s) => s <= bound.step)
      .find((s) => Math.abs(Math.round(offset / s) * s - offset) < 1e-6) ?? 0.001;
  return { min, max, step };
}

/**
 * Returns the canonical default holdover distances in yards for the given display unit system.
 */
export function getDefaultHoldoverDistancesYds(units: UnitSystem): number[] {
  if (units === 'metric') {
    return DEFAULT_HOLDOVER_DISTANCES_M.map((m) => Math.round(metersToYds(m) * 100) / 100);
  }
  return [...DEFAULT_HOLDOVER_DISTANCES_YDS];
}

/**
 * Checks whether an active holdover ladder still matches the unmodified defaults for a unit system,
 * tolerating URL query two-decimal rounding.
 */
export function isDefaultHoldoverLadder(
  distancesYds: readonly number[],
  units: UnitSystem,
  toleranceYds = 0.02
): boolean {
  const defaults = getDefaultHoldoverDistancesYds(units);
  if (distancesYds.length !== defaults.length) return false;
  return defaults.every((d, i) => Math.abs(distancesYds[i] - d) <= toleranceYds);
}

/**
 * Resolves a unit toggle patch while preserving exact physical zero/target distances, optic click
 * presets, and any user-customized holdover distances.
 */
export function resolveUnitSwitchPatch(
  config: Pick<TargetConfig, 'units' | 'holdoverDistancesYds'>,
  nextUnits: UnitSystem
): Partial<TargetConfig> {
  if (nextUnits === config.units) return {};
  if (isDefaultHoldoverLadder(config.holdoverDistancesYds, config.units)) {
    return {
      units: nextUnits,
      holdoverDistancesYds: getDefaultHoldoverDistancesYds(nextUnits),
    };
  }
  return { units: nextUnits };
}

/**
 * Computes round display-unit X-axis ticks and chart extent (minimum 50 yd/m) without altering
 * solver holdovers or PDF outputs.
 */
export function computeChartDistanceAxis(
  furthestActiveYds: number,
  units: UnitSystem
): ChartDistanceAxis {
  const safeFurthestYds =
    Number.isFinite(furthestActiveYds) && furthestActiveYds > 0 ? furthestActiveYds : 0;
  const normalizedDisplay = formatDistanceValue(safeFurthestYds, units);
  const rawSpan = Math.max(50, normalizedDisplay);
  const stepDisplay = rawSpan > 80 ? 20 : 10;
  const maxDistDisplay = Math.ceil(rawSpan / stepDisplay) * stepDisplay;
  const maxDistYds = units === 'metric' ? metersToYds(maxDistDisplay) : maxDistDisplay;
  const sampleStepDisplay = maxDistDisplay <= 100 ? 1 : 2;
  const suffix = units === 'metric' ? 'm' : 'yd';

  const ticks: ChartDistanceTick[] = [];
  for (let d = 0; d <= maxDistDisplay; d += stepDisplay) {
    ticks.push({
      distanceYds: units === 'metric' ? metersToYds(d) : d,
      displayValue: d,
      label: `${d}${suffix}`,
    });
  }

  return {
    units,
    stepDisplay,
    maxDistDisplay,
    maxDistYds,
    sampleStepDisplay,
    ticks,
  };
}
