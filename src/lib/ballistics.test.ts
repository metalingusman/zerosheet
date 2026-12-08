import { describe, expect, it } from 'vitest';
import { DEFAULT_CONFIG } from '../data/presets';
import { solveBallistics } from './ballistics';
import {
  formatClickAdjustment,
  formatWindageHoldInstruction,
  metersToYds,
} from './units';

describe('G1 Pistol External Ballistics Engine', () => {
  it('zeroes accurately at the specified zero distance (direct mode)', () => {
    const sol = solveBallistics({
      ...DEFAULT_CONFIG,
      zeroMode: 'direct',
      zeroDistanceYds: 15,
      holdoverDistancesYds: [3, 5, 7, 10, 15, 25, 50],
    });

    expect(sol.targetOffsetIn).toBe(0);
    const at15 = sol.holdovers.find((r) => r.distanceYds === 15);
    expect(at15).toBeDefined();
    expect(Math.abs(at15!.poiOffsetIn)).toBeLessThan(0.005);
  });

  it('matches published 9mm 124gr velocity retention & drop within realistic bounds', () => {
    // 9mm 124gr @ 1150 fps, BC 0.145, 25-yd zero, 0.75" HOB
    const sol = solveBallistics({
      ...DEFAULT_CONFIG,
      zeroMode: 'direct',
      zeroDistanceYds: 25,
      muzzleVelocityFps: 1150,
      bcG1: 0.145,
      bulletWeightGr: 124,
      sightHeightIn: 0.75,
      holdoverDistancesYds: [3, 10, 25, 50, 100],
    });

    const at3 = sol.holdovers.find((r) => r.distanceYds === 3)!;
    const at25 = sol.holdovers.find((r) => r.distanceYds === 25)!;
    const at50 = sol.holdovers.find((r) => r.distanceYds === 50)!;
    const at100 = sol.holdovers.find((r) => r.distanceYds === 100)!;

    // Close range mechanical offset: at 3 yds bullet should still be well below LOS (~ -0.5" to -0.7")
    expect(at3.poiOffsetIn).toBeLessThan(-0.45);
    expect(at3.poiOffsetIn).toBeGreaterThan(-0.75);

    // Dead-on at 25 yds
    expect(Math.abs(at25.poiOffsetIn)).toBeLessThan(0.005);

    // 50 yds velocity ~1010-1070 fps, drop with 0.75" HOB ~ -0.9" to -1.5"
    expect(at50.velocityFps).toBeGreaterThan(1000);
    expect(at50.velocityFps).toBeLessThan(1080);
    expect(at50.poiOffsetIn).toBeLessThan(-0.9);
    expect(at50.poiOffsetIn).toBeGreaterThan(-1.6);

    // 100 yds velocity ~915-990 fps, drop ~ -9.0" to -12.5"
    expect(at100.velocityFps).toBeGreaterThan(900);
    expect(at100.velocityFps).toBeLessThan(1000);
    expect(at100.poiOffsetIn).toBeLessThan(-8.5);
    expect(at100.poiOffsetIn).toBeGreaterThan(-12.5);

    // Verify iron sights (0.50" HOB) drop ~0.25" lower at 50 yds than 0.75" optic HOB
    const solIron = solveBallistics({
      ...DEFAULT_CONFIG,
      zeroMode: 'direct',
      zeroDistanceYds: 25,
      muzzleVelocityFps: 1150,
      bcG1: 0.145,
      bulletWeightGr: 124,
      sightHeightIn: 0.5,
      holdoverDistancesYds: [50],
    });
    expect(solIron.holdovers[0].poiOffsetIn).toBeCloseTo(at50.poiOffsetIn - 0.25, 1);
  });

  it('calculates physically accurate offset zeroing (25-yd zero shot at 10 yds)', () => {
    // 9mm 124gr @ 1150 fps, 0.95" MOS optic, 25-yd zero, shooting at 10 yds
    const sol = solveBallistics({
      ...DEFAULT_CONFIG,
      zeroMode: 'offset',
      zeroDistanceYds: 25,
      targetDistanceYds: 10,
      muzzleVelocityFps: 1150,
      bcG1: 0.145,
      sightHeightIn: 0.95,
      holdoverDistancesYds: [10, 25],
    });

    // At 10 yds with a 0.95" optic zeroed at 25 yds, bullet is still rising and impacts ~0.15" to 0.45" low
    expect(sol.targetOffsetIn).toBeLessThan(-0.1);
    expect(sol.targetOffsetIn).toBeGreaterThan(-0.55);

    // Offset must match holdover table at 10 yds
    const at10 = sol.holdovers.find((r) => r.distanceYds === 10)!;
    expect(Math.abs(sol.targetOffsetIn - at10.poiOffsetIn)).toBeLessThan(0.001);
  });

  it('calculates clicks per 1-inch grid square accurately', () => {
    // At 25 yds, 1 MOA = 0.2618", so 1" = ~3.82 MOA -> ~3.8 clicks for a 1 MOA optic
    const sol = solveBallistics({
      ...DEFAULT_CONFIG,
      units: 'imperial',
      zeroMode: 'direct',
      zeroDistanceYds: 25,
      clickValueId: '1-moa',
    });

    expect(sol.clicksPerGridSquare).toBeCloseTo(3.8, 1);

    // At 10 yds, 1 MOA = 0.1047", so 1" = ~9.55 clicks for a 1 MOA optic
    const sol10 = solveBallistics({
      ...DEFAULT_CONFIG,
      units: 'imperial',
      zeroMode: 'direct',
      zeroDistanceYds: 10,
      clickValueId: '1-moa',
    });
    expect(sol10.clicksPerGridSquare).toBeCloseTo(9.5, 0);
  });

  it('handles heavy slow .45 ACP 230gr with greater drop at 50 yds than 9mm 124gr', () => {
    const sol9 = solveBallistics({
      ...DEFAULT_CONFIG,
      zeroDistanceYds: 25,
      muzzleVelocityFps: 1150,
      bcG1: 0.145,
      sightHeightIn: 0.8,
      holdoverDistancesYds: [50],
    });
    const sol45 = solveBallistics({
      ...DEFAULT_CONFIG,
      zeroDistanceYds: 25,
      muzzleVelocityFps: 850,
      bcG1: 0.195,
      bulletWeightGr: 230,
      sightHeightIn: 0.8,
      holdoverDistancesYds: [50],
    });

    expect(sol45.holdovers[0].poiOffsetIn).toBeLessThan(sol9.holdovers[0].poiOffsetIn);
  });

  it('samples Metric trajectory curves to a 50 m floor and round meter tick bounds without altering holdovers', () => {
    const shortMetric = solveBallistics({
      ...DEFAULT_CONFIG,
      units: 'metric',
      zeroDistanceYds: metersToYds(15),
      holdoverDistancesYds: [5, 10, 25].map((m) => metersToYds(m)),
    });
    expect(shortMetric.curve[shortMetric.curve.length - 1].distanceYds).toBeCloseTo(
      metersToYds(50),
      4
    );

    const sixtyMetric = solveBallistics({
      ...DEFAULT_CONFIG,
      units: 'metric',
      zeroDistanceYds: metersToYds(25),
      holdoverDistancesYds: [10, 25, 60].map((m) => metersToYds(m)),
    });
    expect(sixtyMetric.curve[sixtyMetric.curve.length - 1].distanceYds).toBeCloseTo(
      metersToYds(60),
      4
    );
    expect(sixtyMetric.holdovers[2].distanceYds).toBeCloseTo(metersToYds(60), 4);
  });

  it('computes Alt Ammo Pure G1 trajectory with estimated elevation clicks, windage still withheld', () => {
    const sol = solveBallistics({
      ...DEFAULT_CONFIG,
      zeroMode: 'alt-ammo',
      zeroDistanceYds: 25,
      muzzleVelocityFps: 1075,
      bcG1: 0.152,
      bulletWeightGr: 135,
      altTargetDistanceYds: 10,
      altAmmoPresetId: '9mm-100-frn',
      altMuzzleVelocityFps: 1250,
      altBcG1: 0.11,
      altBulletWeightGr: 100,
      holdoverDistancesYds: [7, 10, 15, 25, 50],
    });

    expect(sol.altSolution).toBeDefined();
    const alt = sol.altSolution!;
    expect(alt.basis).toBe('pure-g1');
    expect(alt.hasMeasuredShift).toBe(false);
    // Pure G1 estimates: elevation clicks flow from the G1-predicted POI...
    expect(alt.shootingElevClicks).not.toBeNull();
    expect(alt.shootingElevClicks!).toBeGreaterThan(0); // impacts LOW -> dial UP
    expect(alt.rtzElevClicks).toBeCloseTo(-alt.shootingElevClicks!, 5);
    expect(
      alt.altHoldovers.every(
        (r) => r.clicksToZero !== null && r.windageClicksToZero === null
      )
    ).toBe(true);
    // ...while windage has no estimate without a measured group.
    expect(alt.shootingWindClicks).toBeNull();
    expect(alt.rtzWindClicks).toBeNull();
    expect(sol.targetOffsetIn).toBeCloseTo(alt.shootingPoiOffsetIn, 4);
    expect(alt.shootingPoiOffsetIn).toBeLessThan(0);
  });

  it('keeps Pure G1 elevation clicks null when the optic click value is none', () => {
    const sol = solveBallistics({
      ...DEFAULT_CONFIG,
      zeroMode: 'alt-ammo',
      zeroDistanceYds: 25,
      altTargetDistanceYds: 10,
      altAmmoPresetId: '9mm-100-frn',
      altMuzzleVelocityFps: 1250,
      altBcG1: 0.11,
      altBulletWeightGr: 100,
      clickValueId: 'none',
      holdoverDistancesYds: [10, 15, 25],
    });
    const alt = sol.altSolution!;
    expect(alt.basis).toBe('pure-g1');
    expect(alt.shootingElevClicks).toBeNull();
    expect(alt.rtzElevClicks).toBeNull();
    expect(alt.altHoldovers.every((r) => r.clicksToZero === null)).toBe(true);
  });

  it('solves 2-axis measured shift, projects linear windage, anchors RTZ clicks, and flags Extrapolated bounds', () => {
    const sol = solveBallistics({
      ...DEFAULT_CONFIG,
      zeroMode: 'alt-ammo',
      zeroDistanceYds: 25,
      muzzleVelocityFps: 1075,
      bcG1: 0.152,
      bulletWeightGr: 135,
      altTargetDistanceYds: 10,
      altAmmoPresetId: '9mm-100-frn',
      altMuzzleVelocityFps: 1250,
      altBcG1: 0.11,
      altBulletWeightGr: 100,
      altTestDistanceYds: 15,
      altMeasuredElevIn: -1.25,
      altMeasuredWindIn: 0.25,
      clickValueId: '1-moa',
      holdoverDistancesYds: [7, 10, 15, 25, 50],
    });

    const alt = sol.altSolution!;
    expect(alt.basis).toBe('measured');
    expect(alt.hasMeasuredShift).toBe(true);
    const at15 = alt.altHoldovers.find((r) => r.distanceYds === 15)!;
    const at50 = alt.altHoldovers.find((r) => r.distanceYds === 50)!;
    expect(at15.poiOffsetIn).toBeCloseTo(-1.25, 3);
    expect(at15.windageOffsetIn).toBeCloseTo(0.25, 4);
    expect(at15.isExtrapolated).toBe(false);
    expect(at50.isExtrapolated).toBe(true);
    expect(alt.shootingElevClicks).not.toBeNull();
    expect(alt.shootingElevClicks!).toBeGreaterThan(0); // impacts LOW -> dial UP
    expect(alt.shootingWindClicks).not.toBeNull();
    expect(alt.shootingWindClicks!).toBeLessThan(0); // impacts RIGHT (+0.25") -> dial LEFT (< 0)
    expect(alt.rtzElevClicks).toBeCloseTo(-alt.shootingElevClicks!, 5);
    expect(alt.rtzElevClicks!).toBeLessThan(0);
    expect(alt.rtzWindClicks).toBeCloseTo(-alt.shootingWindClicks!, 5);
    expect(alt.rtzWindClicks!).toBeGreaterThan(0);

    // Inverse horizontal sign (-wind -> impacts LEFT -> shooting dial RIGHT > 0, RTZ dial LEFT < 0)
    const solLeft = solveBallistics({
      ...DEFAULT_CONFIG,
      zeroMode: 'alt-ammo',
      zeroDistanceYds: 25,
      altTargetDistanceYds: 15,
      altAmmoPresetId: '9mm-100-frn',
      altMuzzleVelocityFps: 1250,
      altBcG1: 0.11,
      altBulletWeightGr: 100,
      clickValueId: '1-moa',
      altTestDistanceYds: 15,
      altMeasuredElevIn: 1.0,
      altMeasuredWindIn: -0.5,
    });
    expect(solLeft.altSolution!.shootingWindClicks!).toBeGreaterThan(0);
    expect(solLeft.altSolution!.rtzWindClicks!).toBeLessThan(0);
    expect(formatWindageHoldInstruction(0.5, 'imperial')).toEqual({
      direction: 'hold-left',
      shortText: 'Hold 0.50" LEFT',
      pdfText: 'HLD 0.50" L',
    });
    expect(formatWindageHoldInstruction(-0.5, 'imperial')).toEqual({
      direction: 'hold-right',
      shortText: 'Hold 0.50" RIGHT',
      pdfText: 'HLD 0.50" R',
    });
    expect(formatClickAdjustment(-2.5, 'wind')).toBe('2.5 L');
    expect(formatClickAdjustment(2.5, 'wind')).toBe('2.5 R');
  });

  it('prefixes the shared ASCII estimate marker on estimated click text', () => {
    expect(formatClickAdjustment(3.5, 'elev', false, true)).toBe('~3.5 UP');
    expect(formatClickAdjustment(-3.5, 'elev', true, true)).toBe('~3.5 D');
    expect(formatClickAdjustment(1.2, 'wind', false, true)).toBe('~1.2 R');
    // The estimate marker wraps dead-center: a Pure G1 zero is still an estimate.
    expect(formatClickAdjustment(0, 'elev', false, true)).toBe('~0');
    expect(formatClickAdjustment(0.01, 'elev', false, true)).toBe('~0');
    // Measured-path output byte-unchanged.
    expect(formatClickAdjustment(3.5, 'elev')).toBe('3.5 UP');
    expect(formatClickAdjustment(0, 'elev')).toBe('0');
  });

  it('uses direct testDist + 0.05 yd extrapolation threshold when testDistance < 9.95 yd', () => {
    const sol = solveBallistics({
      ...DEFAULT_CONFIG,
      zeroMode: 'alt-ammo',
      zeroDistanceYds: 25,
      altTargetDistanceYds: 10,
      altAmmoPresetId: '9mm-100-frn',
      altMuzzleVelocityFps: 1250,
      altBcG1: 0.11,
      altBulletWeightGr: 100,
      clickValueId: '1-moa',
      altTestDistanceYds: 7,
      altMeasuredElevIn: -0.75,
      altMeasuredWindIn: 0.2,
      holdoverDistancesYds: [7, 10, 15],
    });
    const alt = sol.altSolution!;
    expect(alt.basis).toBe('extrapolated');
    expect(alt.hasMeasuredShift).toBe(true);
    expect(alt.shootingExtrapolated).toBe(true);
    expect(alt.altHoldovers.find((r) => r.distanceYds === 7)!.isExtrapolated).toBe(false);
    expect(alt.altHoldovers.find((r) => r.distanceYds === 10)!.isExtrapolated).toBe(true);
  });

  it('treats explicit 0/0 shift as Measured and avoids Metric rounding flip on 15m/30m', () => {
    const zeroShift = solveBallistics({
      ...DEFAULT_CONFIG,
      zeroMode: 'alt-ammo',
      altTargetDistanceYds: 10,
      altTestDistanceYds: 15,
      altMeasuredElevIn: 0,
      altMeasuredWindIn: null,
      holdoverDistancesYds: [10, 15, 25],
    });
    expect(zeroShift.altSolution!.basis).toBe('measured');
    expect(zeroShift.altSolution!.hasMeasuredShift).toBe(true);
    expect(zeroShift.altSolution!.altHoldovers.find((r) => r.distanceYds === 15)!.poiOffsetIn).toBeCloseTo(0, 3);

    const metricRound = solveBallistics({
      ...DEFAULT_CONFIG,
      units: 'metric',
      zeroMode: 'alt-ammo',
      altTargetDistanceYds: Math.round(metersToYds(30) * 100) / 100,
      altTestDistanceYds: Math.round(metersToYds(15) * 100) / 100,
      altMeasuredElevIn: -1.0,
      holdoverDistancesYds: [15, 30, 35].map((m) => Math.round(metersToYds(m) * 100) / 100),
    });
    expect(metricRound.altSolution!.altHoldovers[1].isExtrapolated).toBe(false);
    expect(metricRound.altSolution!.altHoldovers[2].isExtrapolated).toBe(true);
  });
});
