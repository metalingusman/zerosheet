import { describe, expect, it } from 'vitest';
import {
  PISTOL_CANONICAL_BOUNDS,
  clampToBound,
  computeChartDistanceAxis,
  getDefaultHoldoverDistancesYds,
  getDisplayBounds,
  getEffectiveInputBounds,
  isDefaultHoldoverLadder,
  resolveUnitSwitchPatch,
} from './displayScale';
import { metersToYds, mmToIn, mpsToFps } from './units';

describe('displayScale contract', () => {
  it('keeps every Metric display ceiling and floor strictly inside canonical Imperial bounds', () => {
    const metric = getDisplayBounds('metric');

    expect(metersToYds(metric.zeroDistance.min)).toBeGreaterThanOrEqual(
      PISTOL_CANONICAL_BOUNDS.zeroDistanceYds.min
    );
    expect(metersToYds(metric.zeroDistance.max)).toBeLessThanOrEqual(
      PISTOL_CANONICAL_BOUNDS.zeroDistanceYds.max
    );
    expect(metersToYds(metric.targetDistance.max)).toBeLessThanOrEqual(
      PISTOL_CANONICAL_BOUNDS.targetDistanceYds.max
    );
    expect(metersToYds(metric.holdoverDistance.max)).toBeLessThanOrEqual(
      PISTOL_CANONICAL_BOUNDS.holdoverDistanceYds.max
    );
    expect(mpsToFps(metric.muzzleVelocity.min)).toBeGreaterThanOrEqual(
      PISTOL_CANONICAL_BOUNDS.muzzleVelocityFps.min
    );
    expect(mpsToFps(metric.muzzleVelocity.max)).toBeLessThanOrEqual(
      PISTOL_CANONICAL_BOUNDS.muzzleVelocityFps.max
    );
    expect(mmToIn(metric.sightHeight.min)).toBeGreaterThanOrEqual(
      PISTOL_CANONICAL_BOUNDS.sightHeightIn.min
    );
    expect(mmToIn(metric.sightHeight.max)).toBeLessThanOrEqual(
      PISTOL_CANONICAL_BOUNDS.sightHeightIn.max
    );
    expect(metric.bcG1).toEqual(PISTOL_CANONICAL_BOUNDS.bcG1);
    expect(metric.bulletWeightGr).toEqual(PISTOL_CANONICAL_BOUNDS.bulletWeightGr);
  });

  it('relaxes HTML bounds for carried-over Imperial values without altering edit clamps', () => {
    const metricZero = getDisplayBounds('metric').zeroDistance;
    expect(metricZero.max).toBe(135);
    expect(clampToBound(140, metricZero)).toBe(135);

    const carried = getEffectiveInputBounds(metricZero, 137.2);
    expect(carried.min).toBe(1);
    expect(carried.max).toBe(137.2);
    expect(carried.step).toBe(0.1);

    const hobCarried = getEffectiveInputBounds(getDisplayBounds('metric').sightHeight, 24.1);
    expect(hobCarried.min).toBe(5.5);
    expect(hobCarried.max).toBe(88.5);
    expect(hobCarried.step).toBe(0.1);
  });

  it('swaps unmodified default holdover ladders on unit toggle and preserves custom rows', () => {
    const impDefaults = getDefaultHoldoverDistancesYds('imperial');
    const metricDefaults = getDefaultHoldoverDistancesYds('metric');

    expect(isDefaultHoldoverLadder(impDefaults, 'imperial')).toBe(true);
    expect(isDefaultHoldoverLadder(metricDefaults, 'metric')).toBe(true);
    expect(isDefaultHoldoverLadder(impDefaults, 'metric')).toBe(false);

    // URL query round2 tolerance check
    const roundedMetric = metricDefaults.map((d) => Math.round(d * 100) / 100);
    expect(isDefaultHoldoverLadder(roundedMetric, 'metric')).toBe(true);

    const toMetric = resolveUnitSwitchPatch(
      { units: 'imperial', holdoverDistancesYds: impDefaults },
      'metric'
    );
    expect(toMetric.units).toBe('metric');
    expect(toMetric.holdoverDistancesYds).toEqual(metricDefaults);

    const toImperial = resolveUnitSwitchPatch(
      { units: 'metric', holdoverDistancesYds: metricDefaults },
      'imperial'
    );
    expect(toImperial.units).toBe('imperial');
    expect(toImperial.holdoverDistancesYds).toEqual(impDefaults);

    const custom = [3, 5, 7, 10, 15, 25, 35, 50];
    const preserved = resolveUnitSwitchPatch(
      { units: 'imperial', holdoverDistancesYds: custom },
      'metric'
    );
    expect(preserved).toEqual({ units: 'metric' });
  });

  it('computes clean display-unit chart ticks and avoids metric float overshoot', () => {
    const metric25 = computeChartDistanceAxis(metersToYds(25), 'metric');
    expect(metric25.maxDistDisplay).toBe(50);
    expect(metric25.stepDisplay).toBe(10);
    expect(metric25.ticks.map((t) => t.label)).toEqual(['0m', '10m', '20m', '30m', '40m', '50m']);

    // metersToYds(60) -> 65.6168 yd -> 60.0 m; must stay at 60 m rather than overshooting to 70 m
    const metric60 = computeChartDistanceAxis(metersToYds(60), 'metric');
    expect(metric60.maxDistDisplay).toBe(60);
    expect(metric60.ticks.map((t) => t.label)).toEqual(['0m', '10m', '20m', '30m', '40m', '50m', '60m']);

    const metric85 = computeChartDistanceAxis(metersToYds(85), 'metric');
    expect(metric85.maxDistDisplay).toBe(100);
    expect(metric85.stepDisplay).toBe(20);
    expect(metric85.ticks.map((t) => t.label)).toEqual(['0m', '20m', '40m', '60m', '80m', '100m']);

    const metric135 = computeChartDistanceAxis(metersToYds(135), 'metric');
    expect(metric135.maxDistDisplay).toBe(140);
    expect(metric135.sampleStepDisplay).toBe(2);

    const imp75 = computeChartDistanceAxis(75, 'imperial');
    expect(imp75.maxDistDisplay).toBe(80);
    expect(imp75.ticks.map((t) => t.label)).toEqual(['0yd', '10yd', '20yd', '30yd', '40yd', '50yd', '60yd', '70yd', '80yd']);
  });
});
