import { describe, expect, it } from 'vitest';
import { DEFAULT_CONFIG } from '../data/presets';
import {
  computeClickGridSpec,
  DEFAULT_TEMPLATE_ID,
  getTargetTemplate,
  isTargetTemplateId,
  resolveClickGridForConfig,
  resolveEffectiveTemplateId,
  resolveTemplateUiTransition,
  TARGET_TEMPLATES,
} from './targetTemplates';

describe('Target Template Registry', () => {
  it('registers classic-diamond as default and click-calibrated requiring optic clicks', () => {
    expect(DEFAULT_TEMPLATE_ID).toBe('classic-diamond');
    expect(TARGET_TEMPLATES.map((t) => t.id)).toEqual(['classic-diamond', 'click-calibrated']);
    expect(getTargetTemplate('classic-diamond').requiresOpticClicks).toBe(false);
    expect(getTargetTemplate('click-calibrated').requiresOpticClicks).toBe(true);
    expect(isTargetTemplateId('classic-diamond')).toBe(true);
    expect(isTargetTemplateId('click-calibrated')).toBe(true);
    expect(isTargetTemplateId('unknown')).toBe(false);
  });

  it('resolveEffectiveTemplateId falls back safely when clicks are disabled or unrecognized', () => {
    expect(
      resolveEffectiveTemplateId({ templateId: 'click-calibrated', clickValueId: '1-moa' }),
    ).toBe('click-calibrated');
    expect(
      resolveEffectiveTemplateId({ templateId: 'click-calibrated', clickValueId: 'none' }),
    ).toBe('classic-diamond');
    expect(
      resolveEffectiveTemplateId({ templateId: 'click-calibrated', clickValueId: 'bogus' }),
    ).toBe('classic-diamond');
    expect(
      resolveEffectiveTemplateId({
        templateId: 'unknown' as never,
        clickValueId: '1-moa',
      }),
    ).toBe('classic-diamond');
  });
});

describe('computeClickGridSpec', () => {
  it('25 yd + 1 MOA picks 1 click/sq (~0.2618") with major lines every 5 clicks and inverse-consistent trig', () => {
    const spec = computeClickGridSpec({ shootingDistYds: 25, clickValueId: '1-moa' });
    expect(spec).not.toBeNull();
    expect(spec!.clicksPerSquare).toBe(1);
    const clickAngleRad = Math.PI / (180 * 60);
    expect(spec!.singleClickIn).toBeCloseTo(25 * 36 * Math.tan(clickAngleRad), 6);
    expect(Math.atan2(spec!.gridStepIn / 12, 25 * 3)).toBeCloseTo(
      spec!.clicksPerSquare * clickAngleRad,
      10,
    );
    expect(spec!.gridStepIn).toBeCloseTo(0.2618, 4);
    expect(spec!.majorStepSquares).toBe(5);
    expect(spec!.labelStepSquares).toBe(5);
  });

  it('10 yd + 1 MOA picks 5 clicks/sq (~0.5236") with major lines every 2 squares (10c)', () => {
    const spec = computeClickGridSpec({ shootingDistYds: 10, clickValueId: '1-moa' });
    expect(spec).not.toBeNull();
    expect(spec!.clicksPerSquare).toBe(5);
    expect(spec!.gridStepIn).toBeCloseTo(0.5236, 4);
    expect(spec!.majorStepSquares).toBe(2);
    expect(spec!.labelStepSquares).toBe(1);
  });

  it('25 m + 0.1 MRAD picks 5 clicks/sq (12.5 mm ≈ 0.4921")', () => {
    const dist25mInYds = 25 / 0.9144;
    const spec = computeClickGridSpec({
      shootingDistYds: dist25mInYds,
      clickValueId: '0.1-mrad',
    });
    expect(spec).not.toBeNull();
    expect(spec!.clicksPerSquare).toBe(5);
    expect(spec!.gridStepIn * 25.4).toBeCloseTo(12.5, 2);
    expect(spec!.majorStepSquares).toBe(2);
    expect(spec!.labelStepSquares).toBe(1);
  });

  it('handles extreme short fine-click (5 yd, 0.25 MOA) and point-blank (1 yd, 0.25 MOA) cleanly', () => {
    const fiveYd = computeClickGridSpec({ shootingDistYds: 5, clickValueId: '0.25-moa' });
    expect(fiveYd).not.toBeNull();
    expect(fiveYd!.clicksPerSquare).toBe(20);
    expect(fiveYd!.gridStepIn).toBeGreaterThanOrEqual(0.25);
    expect(fiveYd!.labelStepSquares * fiveYd!.gridStepIn).toBeGreaterThanOrEqual(0.48);

    const oneYd = computeClickGridSpec({ shootingDistYds: 1, clickValueId: '0.25-moa' });
    expect(oneYd).not.toBeNull();
    expect(oneYd!.clicksPerSquare).toBe(50);
    expect(oneYd!.labelStepSquares * oneYd!.gridStepIn).toBeGreaterThanOrEqual(0.48);
  });

  it('handles long pistol range (100 yd, 1 MOA) with 1 click/sq (>0.65") without clamping', () => {
    const spec = computeClickGridSpec({ shootingDistYds: 100, clickValueId: '1-moa' });
    expect(spec).not.toBeNull();
    expect(spec!.clicksPerSquare).toBe(1);
    expect(spec!.gridStepIn).toBeCloseTo(1.0472, 3);
  });

  it('returns null when clicks are disabled or shooting distance is invalid', () => {
    expect(computeClickGridSpec({ shootingDistYds: 15, clickValueId: 'none' })).toBeNull();
    expect(computeClickGridSpec({ shootingDistYds: Number.NaN, clickValueId: '1-moa' })).toBeNull();
    expect(computeClickGridSpec({ shootingDistYds: Number.POSITIVE_INFINITY, clickValueId: '1-moa' })).toBeNull();
  });
});

describe('resolveTemplateUiTransition (bidirectional Iron Sights guard)', () => {
  it('selecting click-calibrated while on Iron Sights switches clicks and sightPresetId preserving HOB', () => {
    const prev = {
      ...DEFAULT_CONFIG,
      templateId: 'classic-diamond' as const,
      sightPresetId: 'iron-sights',
      sightHeightIn: 0.5,
      clickValueId: 'none',
    };
    const { nextConfig, notice } = resolveTemplateUiTransition(prev, {
      templateId: 'click-calibrated',
    });
    expect(nextConfig.templateId).toBe('click-calibrated');
    expect(nextConfig.clickValueId).toBe('1-moa');
    expect(nextConfig.sightPresetId).toBe('custom');
    expect(nextConfig.sightHeightIn).toBe(0.5);
    expect(notice).toContain('1 MOA');

    const metricPrev = { ...prev, units: 'metric' as const };
    const metricRes = resolveTemplateUiTransition(metricPrev, { templateId: 'click-calibrated' });
    expect(metricRes.nextConfig.clickValueId).toBe('0.1-mrad');
    expect(metricRes.notice).toContain('0.1 MRAD');
  });

  it('changing clickValueId to none or Sight Type to iron-sights reverts to classic-diamond', () => {
    const active = {
      ...DEFAULT_CONFIG,
      templateId: 'click-calibrated' as const,
      clickValueId: '1-moa',
    };
    const viaClick = resolveTemplateUiTransition(active, { clickValueId: 'none' });
    expect(viaClick.nextConfig.templateId).toBe('classic-diamond');
    expect(viaClick.nextConfig.clickValueId).toBe('none');
    expect(viaClick.notice).toContain('Classic Diamond');

    const nonTemplatePatch = resolveTemplateUiTransition(viaClick.nextConfig, { zeroDistanceYds: 20 }, viaClick.notice);
    expect(nonTemplatePatch.notice).toBe(viaClick.notice);

    const hobPatch = resolveTemplateUiTransition(
      viaClick.nextConfig,
      { sightPresetId: 'custom', sightHeightIn: 0.7 },
      viaClick.notice,
    );
    expect(hobPatch.notice).toBe(viaClick.notice);

    const directIronPatch = resolveTemplateUiTransition(active, { sightPresetId: 'iron-sights' });
    expect(directIronPatch.nextConfig.templateId).toBe('classic-diamond');
    expect(directIronPatch.nextConfig.clickValueId).toBe('none');
    expect(directIronPatch.notice).toContain('Classic Diamond');

    const nextTemplatePatch = resolveTemplateUiTransition(viaClick.nextConfig, { templateId: 'classic-diamond' }, viaClick.notice);
    expect(nextTemplatePatch.notice).toBeNull();

    const viaSight = resolveTemplateUiTransition(active, {
      sightPresetId: 'iron-sights',
      sightHeightIn: 0.5,
      clickValueId: 'none',
    });
    expect(viaSight.nextConfig.templateId).toBe('classic-diamond');
    expect(viaSight.nextConfig.sightPresetId).toBe('iron-sights');
    expect(viaSight.notice).toContain('Classic Diamond');
  });

  it('resolveClickGridForConfig uses altTargetDistanceYds in alt-ammo mode', () => {
    const res = resolveClickGridForConfig({
      templateId: 'click-calibrated',
      clickValueId: '1-moa',
      zeroMode: 'alt-ammo',
      zeroDistanceYds: 25,
      targetDistanceYds: 25,
      altTargetDistanceYds: 10,
    });
    expect(res.templateId).toBe('click-calibrated');
    expect(res.clickGrid).not.toBeNull();
    expect(res.clickGrid!.clicksPerSquare).toBe(5);
    expect(res.clickGrid!.gridStepIn).toBeCloseTo(0.5236, 4);
  });
});
