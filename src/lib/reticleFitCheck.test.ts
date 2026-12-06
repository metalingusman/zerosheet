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

  it('Covers AE1: 25 yd Direct Zero 1-up with 6 MOA dot offers 5 yd Offset Zero partial fallback', () => {
    const { fit, config } = evaluate(
      { zeroMode: 'direct', zeroDistanceYds: 25, layoutMode: 'single' },
      'dot-6'
    );

    expect(fit.status).toBe('full');
    expect(fit.primaryWidthIn).toBeCloseTo(1.57, 2);
    expect(fit.poaInscribedOuterIn).toBeCloseTo(0.537, 2);
    expect(fit.oneUpAction).toBeNull();
    expect(fit.offsetAction).not.toBeNull();
    expect(fit.offsetAction?.reducesFullToPartial).toBe(true);
    expect(fit.offsetAction?.patch).toEqual({ zeroMode: 'offset', targetDistanceYds: 5 });

    // Applying the patch preserves 25 yd zero and drops occlusion from full to partial
    const afterApply = evaluate({ ...config, ...fit.offsetAction!.patch }, 'dot-6');
    expect(afterApply.config.zeroDistanceYds).toBe(25);
    expect(afterApply.fit.status).toBe('partial');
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

  it('surfaces a combined 1-up + Offset Zero fallback when single-axis fixes deadlock on 4-up', () => {
    const { fit, config } = evaluate(
      { zeroMode: 'direct', zeroDistanceYds: 25, layoutMode: 'four-up' },
      'dot-6'
    );

    expect(fit.status).toBe('full');
    expect(fit.oneUpAction).toBeNull();
    expect(fit.offsetAction).toBeNull();
    expect(fit.combinedAction).not.toBeNull();
    expect(fit.combinedAction?.patch).toEqual({
      layoutMode: 'single',
      zeroMode: 'offset',
      targetDistanceYds: 5,
    });

    const afterApply = evaluate({ ...config, ...fit.combinedAction!.patch }, 'dot-6');
    expect(afterApply.fit.status).toBe('partial');
  });

  it('enforces 5 m Metric floor and does not nudge 1-up partial occlusion to Offset Zero', () => {
    // 25 yd 1-up with 1 MOA dot (0.26" vs 0.23" inscribed hollow) -> partial, no offset shortcut
    const partialSingle = evaluate(
      { zeroMode: 'direct', zeroDistanceYds: 25, layoutMode: 'single' },
      'dot-1'
    );
    expect(partialSingle.fit.status).toBe('partial');
    expect(partialSingle.fit.offsetAction).toBeNull();

    // Metric 25 m Direct Zero 1-up with 6 MOA dot: 0.344" at 5 m exceeds 0.331" compact outer -> hits 5 m floor note
    const metricSixMoa = evaluate(
      {
        units: 'metric',
        zeroMode: 'direct',
        zeroDistanceYds: metersToYds(25),
        layoutMode: 'single',
      },
      'dot-6'
    );
    expect(metricSixMoa.fit.status).toBe('full');
    expect(metricSixMoa.fit.offsetAction).toBeNull();
    expect(metricSixMoa.fit.noPracticalFixNote).toContain('5 m');

    // Metric 25 m Direct Zero 1-up with 3.25 MOA dot -> offers furthest qualifying Offset Zero >= 5 m
    const metricThreeMoa = evaluate(
      {
        units: 'metric',
        zeroMode: 'direct',
        zeroDistanceYds: metersToYds(25),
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
      { zeroMode: 'direct', zeroDistanceYds: 50, layoutMode: 'single' },
      'dot-3.25'
    );
    expect(fit.status).toBe('full');
    expect(fit.offsetAction).not.toBeNull();

    const afterApply = evaluate({ ...config, ...fit.offsetAction!.patch }, 'dot-3.25');
    expect(afterApply.layout.isOffsetZero).toBe(true);
    expect(afterApply.fit.status).not.toBe('full');
  });
});
