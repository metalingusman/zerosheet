import { describe, expect, it } from 'vitest';
import { DEFAULT_CONFIG } from '../data/presets';
import type { TargetConfig } from '../types/target';
import { solveBallistics } from './ballistics';
import { getDefaultHoldoverDistancesYds } from './displayScale';
import { computeFirstExitCorridorSpan, solveMpbrAdvisor } from './mpbr';
import { metersToYds } from './units';

describe('mpbr', () => {
  it('recommends practical rising near zeros across Imperial tolerances (never far-side zeros)', () => {
    for (const toleranceId of ['tight', 'standard', 'wide'] as const) {
      const res = solveMpbrAdvisor(DEFAULT_CONFIG, toleranceId);
      expect(res.recommendedZeroDisplay).toBeGreaterThanOrEqual(7);
      expect(res.recommendedZeroDisplay).toBeLessThanOrEqual(20);
      expect(res.recommendedSpan.cappedByOvershoot).toBe(false);
      expect(res.recommendedFarZeroYds).not.toBeNull();
      expect(res.recommendedFarZeroYds!).toBeGreaterThan(45);

      // Applying the recommended zero makes the active stats match the rounded recommended zero
      const appliedCfg: TargetConfig = { ...DEFAULT_CONFIG, ...res.applyPatch };
      const afterApply = solveMpbrAdvisor(appliedCfg, toleranceId);
      expect(afterApply.isAtRecommendedZero).toBe(true);
      expect(afterApply.activeSecondaryZeroYds).toBe(res.recommendedFarZeroYds);
      expect(afterApply.activeMaxOrdinateIn).toBeLessThanOrEqual(res.tolerance.toleranceIn + 0.01);
    }
  });

  it('Covers AE4: handles HOB > tolerance at muzzle, preserves Offset Zero when rec > target, and extends > 50 yd', () => {
    const cfg: TargetConfig = {
      ...DEFAULT_CONFIG,
      sightHeightIn: 1.25,
      zeroMode: 'offset',
      zeroDistanceYds: 15,
      targetDistanceYds: 7,
    };

    const res = solveMpbrAdvisor(cfg, 'standard');
    expect(res.recommendedSpan.nearYds).toBeGreaterThan(0);
    expect(res.recommendedSpan.farYds).toBeGreaterThan(50);
    expect(res.extendedAxis.maxDistDisplay).toBeGreaterThan(50);
    expect(res.switchesOffsetToDirect).toBe(false);
    expect(res.applyPatch).toEqual({ zeroDistanceYds: res.recommendedZeroYds });

    const afterCfg: TargetConfig = { ...cfg, ...res.applyPatch };
    expect(afterCfg.zeroMode).toBe('offset');
    expect(afterCfg.targetDistanceYds).toBe(7);

    const afterMpbr = solveMpbrAdvisor(afterCfg, 'standard');
    expect(afterMpbr.isAtRecommendedZero).toBe(true);
    expect(afterMpbr.activeSecondaryZeroYds).toBe(res.recommendedFarZeroYds);
  });

  it('switches Offset Zero to Direct Zero when recommended near zero does not exceed active target distance', () => {
    const cfg: TargetConfig = {
      ...DEFAULT_CONFIG,
      muzzleVelocityFps: 850,
      bcG1: 0.195,
      bulletWeightGr: 230,
      sightHeightIn: 0.95,
      zeroMode: 'offset',
      zeroDistanceYds: 25,
      targetDistanceYds: 10,
    };

    const res = solveMpbrAdvisor(cfg, 'standard');
    expect(res.recommendedZeroYds).toBeLessThanOrEqual(10);
    expect(res.switchesOffsetToDirect).toBe(true);
    expect(res.applyPatch).toEqual({
      zeroMode: 'direct',
      zeroDistanceYds: res.recommendedZeroYds,
      targetDistanceYds: res.recommendedZeroYds,
    });
    expect(res.applyLabel).toContain('Direct Zero');
  });

  it('terminates active-zero span at first +tolerance overshoot without bridging to disconnected far island', () => {
    const cfg: TargetConfig = {
      ...DEFAULT_CONFIG,
      zeroMode: 'direct',
      zeroDistanceYds: 7,
      sightHeightIn: 0.95,
    };

    const res = solveMpbrAdvisor(cfg, 'standard');
    expect(res.activeSpan).not.toBeNull();
    expect(res.activeSpan!.cappedByOvershoot).toBe(true);
    expect(res.activeSpan!.farYds).toBeLessThan(25);
  });

  it('Covers AE5 (Metric): uses Metric tolerances, whole-meter near zero, and extended meter axis ticks', () => {
    const cfg: TargetConfig = {
      ...DEFAULT_CONFIG,
      units: 'metric',
      zeroMode: 'direct',
      zeroDistanceYds: metersToYds(15),
      holdoverDistancesYds: getDefaultHoldoverDistancesYds('metric'),
    };

    const tight = solveMpbrAdvisor(cfg, 'tight');
    const standard = solveMpbrAdvisor(cfg, 'standard');
    const wide = solveMpbrAdvisor(cfg, 'wide');

    expect(tight.tolerance.label).toBe('±20 mm');
    expect(standard.tolerance.label).toBe('±25 mm');
    expect(wide.tolerance.label).toBe('±40 mm');
    expect(Number.isInteger(standard.recommendedZeroDisplay)).toBe(true);
    expect(standard.extendedAxis.units).toBe('metric');
    expect(standard.extendedAxis.maxDistDisplay).toBeGreaterThan(50);
    expect(standard.extendedAxis.ticks.every((t) => t.label.endsWith('m'))).toBe(true);

    // Original solveBallistics remains unaffected by MPBR
    const baseSol = solveBallistics(cfg);
    expect(baseSol.curve[baseSol.curve.length - 1].distanceYds).toBeCloseTo(metersToYds(50), 2);
  });

  it('computes null span if bullet stays permanently below -tolerance', () => {
    const lowCurve = [
      { distanceYds: 0, poiOffsetIn: -2.0, velocityFps: 1000, timeSec: 0, energyFtLbs: 200, moa: 0, mrad: 0 },
      { distanceYds: 10, poiOffsetIn: -1.5, velocityFps: 950, timeSec: 0.03, energyFtLbs: 180, moa: -14, mrad: -4 },
    ];
    expect(computeFirstExitCorridorSpan(lowCurve, 1.0)).toBeNull();
  });
});
