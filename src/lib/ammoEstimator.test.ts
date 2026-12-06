import { describe, expect, it } from 'vitest';
import {
  buildCompactDescriptor,
  buildCustomAmmoPreset,
  estimatePistolBallistics,
} from './ammoEstimator';

describe('Pistol Custom Load Auto-Estimator', () => {
  it('interpolates 9mm 135gr Flat Nose Complete Synthetic Jacket accurately', () => {
    const preset = buildCustomAmmoPreset({
      caliber: '9mm Luger',
      grain: 135,
      bulletProfileId: 'fn',
      jacketTypeId: 'csj',
    });

    expect(preset.label).toBe('9mm Luger — 135 gr — Flat Nose — Complete Synthetic Jacket');
    expect(preset.compactDescriptor).toBe('FN CSJ');
    expect(preset.isEstimatedVelocity).toBe(true);
    expect(preset.isEstimatedBc).toBe(true);
    // Interpolated between 124gr (1150) and 147gr (990) -> ~1075 fps
    expect(preset.muzzleVelocityFps).toBeGreaterThanOrEqual(1050);
    expect(preset.muzzleVelocityFps).toBeLessThanOrEqual(1100);
    // Flat nose multiplier (~0.90) applied to ~0.169 interpolated BC -> ~0.152
    expect(preset.bcG1).toBeGreaterThanOrEqual(0.14);
    expect(preset.bcG1).toBeLessThanOrEqual(0.165);
  });

  it('respects user-supplied muzzle velocity and G1 BC overrides', () => {
    const preset = buildCustomAmmoPreset({
      caliber: '9mm Luger',
      grain: 135,
      bulletProfileId: 'fn',
      jacketTypeId: 'csj',
      brandNote: 'Federal Syntech',
      muzzleVelocityFps: 1030,
      bcG1: 0.155,
    });

    expect(preset.label).toBe(
      '9mm Luger — 135 gr — Flat Nose — Complete Synthetic Jacket (Federal Syntech)'
    );
    expect(preset.muzzleVelocityFps).toBe(1030);
    expect(preset.bcG1).toBe(0.155);
    expect(preset.isEstimatedVelocity).toBe(false);
    expect(preset.isEstimatedBc).toBe(false);
  });

  it('applies higher drag (lower BC) for Wadcutter vs Round Nose of identical weight', () => {
    const rn = estimatePistolBallistics('.38 Special', 148, 'rn');
    const wc = estimatePistolBallistics('.38 Special', 148, 'wc');
    expect(wc.bcG1).toBeLessThan(rn.bcG1);
  });

  it('produces sensible fallback estimates for brand-new custom calibers', () => {
    const est = estimatePistolBallistics('.32 ACP', 71, 'rn');
    expect(est.matchedCaliber).toBe(false);
    expect(est.muzzleVelocityFps).toBeGreaterThan(800);
    expect(est.muzzleVelocityFps).toBeLessThan(1600);
    expect(est.bcG1).toBeGreaterThan(0.06);
    expect(est.bcG1).toBeLessThan(0.25);
  });

  it('builds compact abbreviations for custom profile and jacket labels', () => {
    const desc = buildCompactDescriptor({
      bulletProfileId: 'other',
      bulletProfileLabel: 'Honeycomb Tip',
      jacketTypeId: 'other',
      jacketTypeLabel: 'Polymer Coated',
    });
    expect(desc).toBe('HT PC');
  });

  it('adds built-in 9mm 100gr frangible without distorting standard 9mm interpolation', () => {
    const std110 = estimatePistolBallistics('9mm Luger', 110, 'rn', 'fmj');
    const std115 = estimatePistolBallistics('9mm Luger', 115, 'rn', 'fmj');
    // Standard 9mm interpolation must not include 100gr frangible anchors (110gr remains extrapolated from 115gr)
    expect(std110.muzzleVelocityFps).toBe(Math.round((1180 * Math.sqrt(115 / 110)) / 5) * 5);
    expect(std115.muzzleVelocityFps).toBe(1180);

    const frangible = buildCustomAmmoPreset({
      caliber: '9mm Luger',
      grain: 100,
      bulletProfileId: 'fn',
      jacketTypeId: 'frn',
    });
    expect(frangible.isFrangible).toBe(true);
    expect(frangible.compactDescriptor).toBe('FN FRN');
    expect(frangible.muzzleVelocityFps).toBeGreaterThanOrEqual(1250);
    expect(frangible.bcG1).toBeLessThan(0.115);
  });
});
