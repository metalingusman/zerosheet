import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { DEFAULT_CONFIG } from '../data/presets';
import { solveBallistics } from '../lib/ballistics';
import { getDefaultHoldoverDistancesYds } from '../lib/displayScale';
import { computeAltShiftBinding } from '../lib/storage';
import { TrajectoryChart } from './TrajectoryChart';
import type { TargetConfig } from '../types/target';

describe('TrajectoryChart 1 Grid Sq readout', () => {
  it('renders decimal clicks per 1.00" square for Classic Diamond Grid', () => {
    const cfg = { ...DEFAULT_CONFIG, templateId: 'classic-diamond' as const, zeroDistanceYds: 15 };
    const html = renderToStaticMarkup(
      createElement(TrajectoryChart, { config: cfg, solution: solveBallistics(cfg) }),
    );
    expect(html).toContain('1 Grid Sq: ');
    expect(html).toContain('6.4 clicks');
  });

  it('renders singular 1 click (0.26") for 25 yd / 1 MOA Click-Calibrated Grid', () => {
    const cfg = {
      ...DEFAULT_CONFIG,
      templateId: 'click-calibrated' as const,
      zeroDistanceYds: 25,
      clickValueId: '1-moa',
    };
    const html = renderToStaticMarkup(
      createElement(TrajectoryChart, { config: cfg, solution: solveBallistics(cfg) }),
    );
    expect(html).toContain('1 Grid Sq: ');
    expect(html).toContain('1 click (0.26&quot;)');
  });

  it('renders metric plural 5 clicks (12.5 mm) for 25 m / 0.1 MRAD Click-Calibrated Grid', () => {
    const cfg = {
      ...DEFAULT_CONFIG,
      templateId: 'click-calibrated' as const,
      units: 'metric' as const,
      zeroDistanceYds: 25 / 0.9144,
      clickValueId: '0.1-mrad',
    };
    const html = renderToStaticMarkup(
      createElement(TrajectoryChart, { config: cfg, solution: solveBallistics(cfg) }),
    );
    expect(html).toContain('5 clicks (12.5 mm)');
  });

  it('omits 1 Grid Sq stat when clicks are disabled for Iron Sights', () => {
    const cfg = { ...DEFAULT_CONFIG, clickValueId: 'none' };
    const html = renderToStaticMarkup(
      createElement(TrajectoryChart, { config: cfg, solution: solveBallistics(cfg) }),
    );
    expect(html).not.toContain('1 Grid Sq:');
  });

  it('renders round meter X-axis ticks in Metric mode without yard-derived decimals', () => {
    const cfg = {
      ...DEFAULT_CONFIG,
      units: 'metric' as const,
      zeroDistanceYds: 15 / 0.9144,
      holdoverDistancesYds: getDefaultHoldoverDistancesYds('metric'),
    };
    const html = renderToStaticMarkup(
      createElement(TrajectoryChart, { config: cfg, solution: solveBallistics(cfg) }),
    );
    for (const label of ['0m', '10m', '20m', '30m', '40m', '50m']) {
      expect(html).toContain(`>${label}<`);
    }
    expect(html).not.toContain('4.6m');
    expect(html).not.toContain('9.1m');
  });

  it('renders Alt Ammo dual comparison curve, hides MPBR, plots Primary Zero/Target/Test, and shows Below LOS when dropped below LOS', () => {
    const cfg: TargetConfig = {
      ...DEFAULT_CONFIG,
      zeroMode: 'alt-ammo',
      zeroDistanceYds: 25,
      altTargetDistanceYds: 15,
      ammoPresetId: '9mm-135-csj',
      muzzleVelocityFps: 1125,
      bcG1: 0.145,
      bulletWeightGr: 135,
      caliberLabel: '9mm Luger',
      loadDescriptor: 'FN CSJ',
      altAmmoPresetId: '9mm-100-frn',
      altMuzzleVelocityFps: 1250,
      altBcG1: 0.11,
      altBulletWeightGr: 100,
      altCaliberLabel: '9mm Luger',
      altLoadDescriptor: 'FN FRN',
      altTestDistanceYds: 10,
      altMeasuredElevIn: -2.0,
      altMeasuredWindIn: 0.35,
    };
    cfg.altShiftBinding = computeAltShiftBinding(cfg);
    const sol = solveBallistics(cfg);
    const html = renderToStaticMarkup(
      createElement(TrajectoryChart, { config: cfg, solution: sol }),
    );
    expect(html).not.toContain('MPBR Zero Advisor');
    expect(html).toContain('data-zeroed-comparison-curve="true"');
    expect(html).toContain('Primary Zero (25yd)');
    expect(html).toContain('Target (15yd)');
    expect(html).toContain('Test (10yd)');
    expect(html).toContain('Below LOS');
  });
});
