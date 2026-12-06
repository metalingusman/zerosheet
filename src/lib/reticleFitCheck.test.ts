import { describe, expect, it } from 'vitest';
import { DEFAULT_CONFIG } from '../data/presets';
import type { TargetConfig } from '../types/target';
import { solveBallistics } from './ballistics';
import { emitCellOps } from './drawOps';
import {
  computePoaDiamondMetrics,
  evaluateReticleFitCheck,
  ironBladeSubtensionIn,
  moaSubtensionIn,
} from './reticleFitCheck';
import { computeAltShiftBinding } from './storage';
import { computeTargetLayout } from './targetLayout';
import { metersToYds } from './units';

function evaluate(patch: Partial<TargetConfig>, presetId: Parameters<typeof evaluateReticleFitCheck>[3]) {
  const config: TargetConfig = { ...DEFAULT_CONFIG, ...patch };
  const solution = solveBallistics(config);
  const layout = computeTargetLayout(config, solution);
  return {
    config,
    solution,
    layout,
    fit: evaluateReticleFitCheck(config, solution, layout, presetId),
  };
}

describe('reticleFitCheck', () => {
  it('computes exact MOA and approximate iron front blade subtensions', () => {
    expect(moaSubtensionIn(6, 25)).toBeCloseTo(1.5708, 3);
    expect(moaSubtensionIn(2, 10)).toBeCloseTo(0.2094, 3);
    expect(moaSubtensionIn(32, 15)).toBeCloseTo(5.0266, 3);
    // 0.125" blade at 26" eye distance projects to ~0.1731" per yard
    expect(ironBladeSubtensionIn(1)).toBeCloseTo(0.1731, 3);
    expect(ironBladeSubtensionIn(15)).toBeCloseTo(2.5962, 3);
  });

  it('computes inscribed flat-to-flat POA diamond widths across layouts and templates', () => {
    const directSingle = evaluate({ layoutMode: 'single', zeroMode: 'direct' }, 'dot-1');
    expect(directSingle.fit.poaOuterTipIn).toBeCloseTo(0.76, 4);
    expect(directSingle.fit.poaHollowTipIn).toBeCloseTo(0.32, 4);
    expect(directSingle.fit.poaInscribedOuterIn).toBeCloseTo(0.76 / Math.SQRT2, 4);
    expect(directSingle.fit.poaInscribedHollowIn).toBeCloseTo(0.32 / Math.SQRT2, 4);

    const directFourUp = evaluate({ layoutMode: 'four-up', zeroMode: 'direct' }, 'dot-1');
    expect(directFourUp.fit.poaInscribedOuterIn).toBeCloseTo((0.76 * 0.72) / Math.SQRT2, 4);
    expect(directFourUp.fit.poaInscribedHollowIn).toBeCloseTo((0.32 * 0.72) / Math.SQRT2, 4);

    // Click-Calibrated Grid uses identical POA diamond geometry
    const clickFourUp = evaluate(
      { layoutMode: 'four-up', zeroMode: 'direct', templateId: 'click-calibrated' },
      'dot-1'
    );
    expect(clickFourUp.fit.poaInscribedOuterIn).toBeCloseTo(directFourUp.fit.poaInscribedOuterIn, 5);
    expect(clickFourUp.fit.poaInscribedHollowIn).toBeCloseTo(directFourUp.fit.poaInscribedHollowIn, 5);

    // Compact offset scaling applies when |poiY - poaY| < 0.65
    const compactOffset = evaluate(
      { zeroMode: 'offset', zeroDistanceYds: 25, targetDistanceYds: 10, layoutMode: 'single' },
      'dot-1'
    );
    expect(compactOffset.fit.poaOuterTipIn).toBeCloseTo(0.6 * 0.78, 4);
    expect(compactOffset.fit.poaInscribedOuterIn).toBeCloseTo((0.6 * 0.78) / Math.SQRT2, 4);
  });

  it('prioritizes XL aiming-mark enlargement over Offset Zero at 25 yd with 6 MOA dot', () => {
    const { fit, config } = evaluate(
      { zeroMode: 'direct', zeroDistanceYds: 25, layoutMode: 'single' },
      'dot-6'
    );

    expect(fit.status).toBe('full');
    expect(fit.primaryWidthIn).toBeCloseTo(1.57, 2);
    expect(fit.poaInscribedOuterIn).toBeCloseTo(0.537, 2);
    expect(fit.oneUpAction).toBeNull();
    expect(fit.offsetAction).toBeNull();
    expect(fit.combinedAction).toBeNull();
    expect(fit.aimingMarkAction).not.toBeNull();
    expect(fit.aimingMarkAction?.patch).toEqual({ aimingMarkSize: 'xl' });

    // Applying XL preserves 25 yd Direct Zero and drops occlusion from full to partial
    const afterApply = evaluate({ ...config, ...fit.aimingMarkAction!.patch }, 'dot-6');
    expect(afterApply.config.zeroMode).toBe('direct');
    expect(afterApply.config.zeroDistanceYds).toBe(25);
    expect(afterApply.fit.status).toBe('partial');
  });

  it('recommends Large first for 25 yd 3.25 MOA and avoids two-click partial loops', () => {
    const { fit, config } = evaluate(
      { zeroMode: 'direct', zeroDistanceYds: 25, layoutMode: 'single' },
      'dot-3.25'
    );

    expect(fit.status).toBe('full');
    expect(fit.aimingMarkAction?.patch).toEqual({ aimingMarkSize: 'large' });
    expect(fit.offsetAction).toBeNull();

    // Once on Large, 3.25 MOA is partial with no 1-click escalation button, and advisory suggests XL before Offset Zero
    const afterLarge = evaluate({ ...config, ...fit.aimingMarkAction!.patch }, 'dot-3.25');
    expect(afterLarge.fit.status).toBe('partial');
    expect(afterLarge.fit.aimingMarkAction).toBeNull();
    expect(afterLarge.fit.offsetAction).toBeNull();
    expect(afterLarge.fit.partialAdvisoryText).toContain('XL (25 yd+)');
    expect(afterLarge.fit.partialAdvisoryText).not.toContain('Large or');

    // Standard 25 yd 1-up with 2 MOA is partial: advisory mentions Large or XL before Offset Zero; Large clears 2 MOA
    const twoMoaStd = evaluate(
      { zeroMode: 'direct', zeroDistanceYds: 25, layoutMode: 'single' },
      'dot-2'
    );
    expect(twoMoaStd.fit.status).toBe('partial');
    expect(twoMoaStd.fit.aimingMarkAction).toBeNull();
    expect(twoMoaStd.fit.partialAdvisoryText).toContain('Large or XL (25 yd+)');

    const twoMoaLarge = evaluate(
      { zeroMode: 'direct', zeroDistanceYds: 25, layoutMode: 'single', aimingMarkSize: 'large' },
      'dot-2'
    );
    expect(twoMoaLarge.fit.status).toBe('clear');
  });

  it('Covers AE2: 10 yd Direct Zero 4-up with 2 MOA dot offers 1-up shortcut without Offset Zero nudge', () => {
    const { fit, config } = evaluate(
      { zeroMode: 'direct', zeroDistanceYds: 10, layoutMode: 'four-up' },
      'dot-2'
    );

    expect(fit.status).toBe('partial');
    expect(fit.primaryWidthIn).toBeCloseTo(0.209, 2);
    expect(fit.poaInscribedHollowIn).toBeCloseTo(0.163, 2);
    expect(fit.offsetAction).toBeNull();
    expect(fit.combinedAction).toBeNull();
    expect(fit.oneUpAction?.patch).toEqual({ layoutMode: 'single' });

    const afterApply = evaluate({ ...config, ...fit.oneUpAction!.patch }, 'dot-2');
    expect(afterApply.fit.poaInscribedHollowIn).toBeCloseTo(0.226, 2);
    expect(afterApply.fit.status).toBe('clear');
  });

  it('Covers AE3: approximate iron front blade is informational only and flags cell-bounds clipping', () => {
    const { fit } = evaluate(
      { zeroMode: 'direct', zeroDistanceYds: 15, layoutMode: 'four-up' },
      'iron-blade'
    );

    expect(fit.status).toBe('informational');
    expect(fit.preset.isApproximate).toBe(true);
    expect(fit.exceedsCellBounds).toBe(false);
    expect(fit.oneUpAction).toBeNull();
    expect(fit.offsetAction).toBeNull();
    expect(fit.combinedAction).toBeNull();

    // At 25 yd on 4-up (cell width 3.0"), 4.33" blade exceeds cell bounds
    const farFourUp = evaluate(
      { zeroMode: 'direct', zeroDistanceYds: 25, layoutMode: 'four-up' },
      'iron-blade'
    );
    expect(farFourUp.fit.exceedsCellBounds).toBe(true);
    expect(farFourUp.fit.status).toBe('informational');
  });

  it('escalates cleanly on 4-up: same-layout preset first, standalone 1-up when already XL, or combined 1-up + XL', () => {
    // 25 yd 4-up Standard + 3.25 MOA (0.85") -> same-layout Large or XL resolves without forcing 1-up
    const threeMoaFourUp = evaluate(
      { zeroMode: 'direct', zeroDistanceYds: 25, layoutMode: 'four-up' },
      'dot-3.25'
    );
    expect(threeMoaFourUp.fit.status).toBe('full');
    expect(threeMoaFourUp.fit.aimingMarkAction).not.toBeNull();
    expect(threeMoaFourUp.fit.oneUpAction).toBeNull();
    expect(threeMoaFourUp.fit.combinedAction).toBeNull();
    expect(threeMoaFourUp.fit.offsetAction).toBeNull();

    // 25 yd 4-up Standard + 6 MOA (1.57" exceeds clamped 4-up XL) -> combined 1-up + XL (not Offset Zero)
    const sixMoaFourUp = evaluate(
      { zeroMode: 'direct', zeroDistanceYds: 25, layoutMode: 'four-up' },
      'dot-6'
    );
    expect(sixMoaFourUp.fit.status).toBe('full');
    expect(sixMoaFourUp.fit.aimingMarkAction).toBeNull();
    expect(sixMoaFourUp.fit.oneUpAction).toBeNull();
    expect(sixMoaFourUp.fit.offsetAction).toBeNull();
    expect(sixMoaFourUp.fit.combinedAction).not.toBeNull();
    expect(sixMoaFourUp.fit.combinedAction?.patch).toEqual({
      layoutMode: 'single',
      aimingMarkSize: 'xl',
    });

    const afterApply = evaluate(
      { ...sixMoaFourUp.config, ...sixMoaFourUp.fit.combinedAction!.patch },
      'dot-6'
    );
    expect(afterApply.fit.status).toBe('partial');

    // 25 yd 4-up already on XL + 6 MOA -> standalone Switch to 1-up (no redundant aimingMarkSize patch)
    const alreadyXlFourUp = evaluate(
      { zeroMode: 'direct', zeroDistanceYds: 25, layoutMode: 'four-up', aimingMarkSize: 'xl' },
      'dot-6'
    );
    expect(alreadyXlFourUp.fit.status).toBe('full');
    expect(alreadyXlFourUp.fit.aimingMarkAction).toBeNull();
    expect(alreadyXlFourUp.fit.combinedAction).toBeNull();
    expect(alreadyXlFourUp.fit.oneUpAction?.patch).toEqual({ layoutMode: 'single' });
  });

  it('falls back to closer Offset Zero only when even 1-up XL stays fully occluded', () => {
    const fiftyYdSixMoa = evaluate(
      { zeroMode: 'direct', zeroDistanceYds: 50, layoutMode: 'single' },
      'dot-6'
    );
    expect(fiftyYdSixMoa.fit.status).toBe('full');
    expect(fiftyYdSixMoa.fit.aimingMarkAction).toBeNull();
    expect(fiftyYdSixMoa.fit.offsetAction).not.toBeNull();
    expect(fiftyYdSixMoa.fit.offsetAction?.patch).toEqual({
      zeroMode: 'offset',
      targetDistanceYds: 5,
    });
  });

  it('enforces 5 m Metric floor and does not nudge 1-up partial occlusion to Offset Zero', () => {
    // 25 yd 1-up with 1 MOA dot (0.26" vs 0.23" inscribed hollow) -> partial, no offset shortcut
    const partialSingle = evaluate(
      { zeroMode: 'direct', zeroDistanceYds: 25, layoutMode: 'single' },
      'dot-1'
    );
    expect(partialSingle.fit.status).toBe('partial');
    expect(partialSingle.fit.offsetAction).toBeNull();

    // Metric 50 m Direct Zero 1-up with 6 MOA dot: exceeds XL (2.26") and 5 m (0.344" > 0.331" compact outer) -> hits 5 m floor note
    const metricSixMoa = evaluate(
      {
        units: 'metric',
        zeroMode: 'direct',
        zeroDistanceYds: metersToYds(50),
        layoutMode: 'single',
      },
      'dot-6'
    );
    expect(metricSixMoa.fit.status).toBe('full');
    expect(metricSixMoa.fit.aimingMarkAction).toBeNull();
    expect(metricSixMoa.fit.offsetAction).toBeNull();
    expect(metricSixMoa.fit.noPracticalFixNote).toContain('5 m');

    // Metric 70 m Direct Zero 1-up with 3.25 MOA dot: exceeds XL (2.26") -> offers furthest qualifying Offset Zero >= 5 m
    const metricThreeMoa = evaluate(
      {
        units: 'metric',
        zeroMode: 'direct',
        zeroDistanceYds: metersToYds(70),
        layoutMode: 'single',
      },
      'dot-3.25'
    );
    expect(metricThreeMoa.fit.status).toBe('full');
    expect(metricThreeMoa.fit.offsetAction).not.toBeNull();
    expect(metricThreeMoa.fit.offsetAction!.patch.targetDistanceYds).toBeGreaterThanOrEqual(
      metersToYds(5) - 1e-6
    );
  });

  it('treats exact boundary equality against inscribed widths as partial/full occlusion', () => {
    const { layout } = evaluate({ layoutMode: 'single', zeroMode: 'direct' }, 'off');
    const metrics = computePoaDiamondMetrics(layout.cells[0], false);
    // Construct a distance where 1 MOA dot matches inscribed hollow width exactly
    const distEqualHollow = metrics.poaInscribedHollowIn / moaSubtensionIn(1, 1);
    const atHollow = evaluate(
      { zeroMode: 'direct', zeroDistanceYds: distEqualHollow, layoutMode: 'single' },
      'dot-1'
    );
    expect(atHollow.fit.status).toBe('partial');

    const distEqualOuter = metrics.poaInscribedOuterIn / moaSubtensionIn(1, 1);
    const atOuter = evaluate(
      { zeroMode: 'direct', zeroDistanceYds: distEqualOuter, layoutMode: 'single' },
      'dot-1'
    );
    expect(atOuter.fit.status).toBe('full');
  });

  it('matches emitted drawOps POA diamond widths across Direct, Offset, and compact Offset layouts', () => {
    const cases: Array<{ label: string; patch: Partial<TargetConfig>; expectCompact?: boolean }> = [
      { label: 'direct 1-up', patch: { layoutMode: 'single', zeroMode: 'direct' } },
      {
        label: 'offset standard',
        patch: {
          layoutMode: 'single',
          zeroMode: 'offset',
          zeroDistanceYds: 25,
          targetDistanceYds: 5,
          sightHeightIn: 2.0,
        },
        expectCompact: false,
      },
      {
        label: 'offset compact',
        patch: {
          layoutMode: 'single',
          zeroMode: 'offset',
          zeroDistanceYds: 25,
          targetDistanceYds: 5,
          sightHeightIn: 0.95,
        },
        expectCompact: true,
      },
    ];

    for (const c of cases) {
      const { config, solution, layout, fit } = evaluate(c.patch, 'dot-1');
      const cell = layout.cells[0];
      if (c.expectCompact !== undefined) {
        expect(Math.abs(cell.poiY - cell.poaY) < 0.65).toBe(c.expectCompact);
      }

      const ops = emitCellOps({ config, solution, layout }, cell);
      const poaDiamonds = ops.filter(
        (op): op is Extract<(typeof ops)[number], { kind: 'path' }> =>
          op.kind === 'path' &&
          Math.abs(op.origin[0] - cell.poaX) < 1e-9 &&
          Math.abs(op.origin[1] - cell.poaY) < 1e-9
      );

      expect(poaDiamonds).toHaveLength(2);
      const widthOf = (diamond: (typeof poaDiamonds)[number]) =>
        2 * Math.max(...diamond.points.map(([x]) => Math.abs(x)));

      expect(widthOf(poaDiamonds[0])).toBeCloseTo(fit.poaOuterTipIn, 6);
      expect(widthOf(poaDiamonds[1])).toBeCloseTo(fit.poaHollowTipIn, 6);
    }
  });

  it('rejects Offset Zero candidates that collapse to Direct Zero near the conjugate crossing', () => {
    const { config, fit } = evaluate(
      { zeroMode: 'direct', zeroDistanceYds: 70, layoutMode: 'single' },
      'dot-3.25'
    );
    expect(fit.status).toBe('full');
    expect(fit.offsetAction).not.toBeNull();

    const afterApply = evaluate({ ...config, ...fit.offsetAction!.patch }, 'dot-3.25');
    expect(afterApply.layout.isOffsetZero).toBe(true);
    expect(afterApply.fit.status).not.toBe('full');
  });

  it('uses altTargetDistanceYds, locks Standard mark size (even with XL saved), and never switches zeroMode in Alt Ammo', () => {
    const baseAlt: Partial<TargetConfig> = {
      zeroMode: 'alt-ammo',
      zeroDistanceYds: 15,
      targetDistanceYds: 15,
      altTargetDistanceYds: 30,
      aimingMarkSize: 'xl',
      layoutMode: 'four-up',
      altAmmoPresetId: '9mm-100-frn',
      altMuzzleVelocityFps: 1250,
      altBcG1: 0.11,
      altBulletWeightGr: 100,
      altCaliberLabel: '9mm Luger',
      altLoadDescriptor: 'FN FRN',
    };

    const res = evaluate(baseAlt, 'dot-6');
    // Uses altTargetDistanceYds (30 yd) rather than zeroDistanceYds (15 yd)
    expect(res.fit.shootingDistYds).toBe(30);
    expect(res.fit.primaryWidthIn).toBeCloseTo(moaSubtensionIn(6, 30), 6);
    // Locks diamond geometry to Standard even though aimingMarkSize is 'xl'
    expect(res.fit.poaOuterTipIn).toBeLessThan(0.8);
    expect(res.fit.aimingMarkAction).toBeNull();
    expect(res.fit.status).toBe('full');

    // Candidate search allows altTargetDistanceYds > zeroDistanceYds and finds a fix without touching zeroMode
    const fix = res.fit.offsetAction ?? res.fit.combinedAction;
    expect(fix).not.toBeNull();
    expect(fix!.patch.zeroMode).toBeUndefined();
    expect(fix!.patch.altTargetDistanceYds).toBeDefined();
    expect(fix!.patch.altTargetDistanceYds!).toBeLessThan(30);

    const applied = evaluate({ ...res.config, ...fix!.patch }, 'dot-6');
    expect(applied.config.zeroMode).toBe('alt-ammo');
    expect(applied.config.aimingMarkSize).toBe('xl');
    expect(applied.fit.status).not.toBe('full');
  });

  it('skips Alt Ammo distance candidates that overflow 2D bounds cleanly and offers combined 1-up fix', () => {
    const bigShift: TargetConfig = {
      ...DEFAULT_CONFIG,
      zeroMode: 'alt-ammo',
      zeroDistanceYds: 25,
      altTargetDistanceYds: 25,
      layoutMode: 'four-up',
      altAmmoPresetId: '9mm-100-frn',
      altMuzzleVelocityFps: 1250,
      altBcG1: 0.11,
      altBulletWeightGr: 100,
      altCaliberLabel: '9mm Luger',
      altLoadDescriptor: 'FN FRN',
      altTestDistanceYds: 10,
      altMeasuredElevIn: -2.2,
      altMeasuredWindIn: 1.5,
    };
    bigShift.altShiftBinding = computeAltShiftBinding(bigShift);

    const sol = solveBallistics(bigShift);
    const layout = computeTargetLayout(bigShift, sol);
    // At 25 yd with 4-up, shift is extrapolated (2.5x -> -5.5" / +3.75") and exceeds 4-up cell bounds
    expect(layout.offsetExceedsGrid).toBe(true);

    const fit = evaluateReticleFitCheck(bigShift, sol, layout, 'dot-6');
    expect(fit.status).toBe('full');
    expect(fit.aimingMarkAction).toBeNull();
    expect(fit.offsetAction).toBeNull();
    expect(fit.combinedAction).not.toBeNull();
    expect(fit.combinedAction!.patch.zeroMode).toBeUndefined();
    expect(fit.combinedAction!.patch.layoutMode).toBe('single');
    const candCfg: TargetConfig = { ...bigShift, ...fit.combinedAction!.patch };
    const candLayout = computeTargetLayout(candCfg, solveBallistics(candCfg));
    expect(candLayout.offsetExceedsGrid).toBe(false);
  });

  it('surfaces noPracticalFixNote when every shorter Alt Ammo candidate overflows sheet bounds', () => {
    const unfixableShift: TargetConfig = {
      ...DEFAULT_CONFIG,
      zeroMode: 'alt-ammo',
      zeroDistanceYds: 25,
      altTargetDistanceYds: 50,
      layoutMode: 'single',
      altAmmoPresetId: '9mm-100-frn',
      altMuzzleVelocityFps: 1250,
      altBcG1: 0.11,
      altBulletWeightGr: 100,
      altCaliberLabel: '9mm Luger',
      altLoadDescriptor: 'FN FRN',
      altTestDistanceYds: 3,
      altMeasuredElevIn: -8.0,
      altMeasuredWindIn: 8.0,
    };
    unfixableShift.altShiftBinding = computeAltShiftBinding(unfixableShift);

    const sol = solveBallistics(unfixableShift);
    const layout = computeTargetLayout(unfixableShift, sol);
    const fit = evaluateReticleFitCheck(unfixableShift, sol, layout, 'dot-6');
    expect(fit.status).toBe('full');
    expect(fit.offsetAction).toBeNull();
    expect(fit.combinedAction).toBeNull();
    expect(fit.noPracticalFixNote).toContain('Alt Ammo shooting distance');
  });
});
