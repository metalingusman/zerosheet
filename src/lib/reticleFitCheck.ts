import {
  AIMING_MARK_OPTIONS,
  DEFAULT_ALT_AMMO_FIELDS,
  findAimingMarkOption,
} from '../data/presets';
import {
  hasActiveMeasuredShift,
  isDistanceExtrapolated,
  normalizeBallisticInputs,
  simulateTrajectoryForAngle,
  solveTargetOffsetAngle,
} from './ballistics';
import { getShootingDistanceYds } from './displayScale';
import { computePoaDiamondGeometry, isCellSeparated } from './poaGeometry';
import { computeTargetLayout, type TargetCell, type TargetSheetLayout } from './targetLayout';
import { formatDistance, formatDistanceValue, formatExactLength, metersToYds } from './units';
import type { AimingMarkSize, BallisticSolution, TargetConfig } from '../types/target';

export type ReticlePresetId =
  | 'off'
  | 'dot-1'
  | 'dot-2'
  | 'dot-3.25'
  | 'dot-6'
  | 'circle-dot-32-2'
  | 'iron-blade';

export interface ReticlePreset {
  readonly id: ReticlePresetId;
  readonly label: string;
  readonly shortLabel: string;
  readonly kind: 'off' | 'dot' | 'circle-dot' | 'iron-blade';
  readonly dotMoa?: number;
  readonly ringMoa?: number;
  readonly bladeWidthIn?: number;
  readonly eyeDistIn?: number;
  readonly isApproximate?: boolean;
}

export type ReticleOcclusionStatus = 'off' | 'informational' | 'clear' | 'partial' | 'full';

export interface ReticleFixAction {
  readonly label: string;
  readonly patch: Partial<TargetConfig>;
  readonly announcement: string;
  readonly reducesFullToPartial?: boolean;
}

export interface PoaDiamondMetrics {
  readonly poaOuterTipIn: number;
  readonly poaHollowTipIn: number;
  readonly poaInscribedOuterIn: number;
  readonly poaInscribedHollowIn: number;
}

export interface ReticleFitResult {
  readonly preset: ReticlePreset;
  readonly shootingDistYds: number;
  readonly primaryWidthIn: number;
  readonly ringDiameterIn: number | null;
  readonly poaOuterTipIn: number;
  readonly poaHollowTipIn: number;
  readonly poaInscribedOuterIn: number;
  readonly poaInscribedHollowIn: number;
  readonly status: ReticleOcclusionStatus;
  readonly exceedsCellBounds: boolean;
  readonly aimingMarkAction: ReticleFixAction | null;
  readonly oneUpAction: ReticleFixAction | null;
  readonly offsetAction: ReticleFixAction | null;
  readonly combinedAction: ReticleFixAction | null;
  readonly partialAdvisoryText: string | null;
  readonly noPracticalFixNote: string | null;
}

function findNonFullEnlargedPreset(
  cell: TargetCell,
  largerPresets: readonly AimingMarkSize[],
  primaryWidthIn: number,
  separated = false,
): {
  size: AimingMarkSize;
  sizeLabel: string;
  outcomeDesc: string;
  reducesFullToPartial: boolean;
} | null {
  for (const size of largerPresets) {
    const candMetrics = computePoaDiamondMetrics(cell, false, size, separated);
    const candStatus = classifyDotOcclusion(primaryWidthIn, candMetrics);
    if (candStatus !== 'full') {
      return {
        size,
        sizeLabel: findAimingMarkOption(size).label,
        outcomeDesc:
          candStatus === 'clear' ? 'clears hollow center' : 'reduces to partial occlusion',
        reducesFullToPartial: candStatus === 'partial',
      };
    }
  }
  return null;
}

const PRACTICAL_OFFSET_FLOOR_YDS = 5;
const PRACTICAL_OFFSET_FLOOR_M = 5;
const IRON_BLADE_WIDTH_IN = 0.125;
const IRON_EYE_DIST_IN = 26;

export const RETICLE_PRESETS: readonly ReticlePreset[] = [
  { id: 'off', label: 'Off', shortLabel: 'Off', kind: 'off' },
  { id: 'dot-1', label: '1 MOA Dot', shortLabel: '1 MOA', kind: 'dot', dotMoa: 1 },
  { id: 'dot-2', label: '2 MOA Dot', shortLabel: '2 MOA', kind: 'dot', dotMoa: 2 },
  { id: 'dot-3.25', label: '3.25 MOA Dot', shortLabel: '3.25 MOA', kind: 'dot', dotMoa: 3.25 },
  { id: 'dot-6', label: '6 MOA Dot', shortLabel: '6 MOA', kind: 'dot', dotMoa: 6 },
  {
    id: 'circle-dot-32-2',
    label: '32 MOA Circle / 2 MOA Dot',
    shortLabel: '32 / 2 MOA',
    kind: 'circle-dot',
    dotMoa: 2,
    ringMoa: 32,
  },
  {
    id: 'iron-blade',
    label: 'Iron Front Blade (~0.125", approx.)',
    shortLabel: 'Iron Blade (approx.)',
    kind: 'iron-blade',
    bladeWidthIn: IRON_BLADE_WIDTH_IN,
    eyeDistIn: IRON_EYE_DIST_IN,
    isApproximate: true,
  },
];

function findReticlePreset(id: ReticlePresetId): ReticlePreset {
  return RETICLE_PRESETS.find((p) => p.id === id) ?? RETICLE_PRESETS[0];
}

export function moaSubtensionIn(moa: number, distanceYds: number): number {
  const rad = ((moa / 60) * Math.PI) / 180;
  return distanceYds * 36 * Math.tan(rad);
}

export function ironBladeSubtensionIn(
  distanceYds: number,
  bladeWidthIn = IRON_BLADE_WIDTH_IN,
  eyeDistIn = IRON_EYE_DIST_IN
): number {
  return (bladeWidthIn / eyeDistIn) * (distanceYds * 36);
}

export function computePoaDiamondMetrics(
  cell: Pick<TargetCell, 'symbolScale' | 'poaY' | 'poiY'> &
    Partial<Pick<TargetCell, 'width' | 'height' | 'poaX' | 'poiX' | 'x' | 'y'>>,
  isOffsetZero: boolean,
  aimingMarkSize: AimingMarkSize = 'standard',
  separated: boolean = isOffsetZero,
): PoaDiamondMetrics {
  const {
    poaOuterTipIn,
    poaHollowTipIn,
    poaInscribedOuterIn,
    poaInscribedHollowIn,
  } = computePoaDiamondGeometry(cell, isOffsetZero, aimingMarkSize, separated);
  return {
    poaOuterTipIn,
    poaHollowTipIn,
    poaInscribedOuterIn,
    poaInscribedHollowIn,
  };
}

function classifyDotOcclusion(
  dotWidthIn: number,
  metrics: PoaDiamondMetrics
): 'clear' | 'partial' | 'full' {
  if (dotWidthIn < metrics.poaInscribedHollowIn) return 'clear';
  if (dotWidthIn < metrics.poaInscribedOuterIn) return 'partial';
  return 'full';
}

function occlusionRank(status: ReticleOcclusionStatus): number {
  if (status === 'clear') return 0;
  if (status === 'partial') return 1;
  if (status === 'full') return 2;
  return 0;
}

function computePrimaryWidthIn(preset: ReticlePreset, shootingDistYds: number): number {
  if (preset.kind === 'iron-blade') {
    return ironBladeSubtensionIn(
      shootingDistYds,
      preset.bladeWidthIn ?? IRON_BLADE_WIDTH_IN,
      preset.eyeDistIn ?? IRON_EYE_DIST_IN
    );
  }
  if (preset.dotMoa && preset.dotMoa > 0) {
    return moaSubtensionIn(preset.dotMoa, shootingDistYds);
  }
  return 0;
}

function checkExceedsCellBounds(
  cell: TargetCell,
  preset: ReticlePreset,
  primaryWidthIn: number,
  ringDiameterIn: number | null
): boolean {
  const halfLeft = cell.poaX - cell.x;
  const halfRight = cell.x + cell.width - cell.poaX;
  const halfTop = cell.poaY - cell.y;
  const halfBottom = cell.y + cell.height - cell.poaY;

  if (preset.kind === 'iron-blade') {
    const halfBlade = primaryWidthIn / 2;
    return halfBlade > halfLeft + 1e-6 || halfBlade > halfRight + 1e-6;
  }

  const maxRadius = (ringDiameterIn ?? primaryWidthIn) / 2;
  return (
    maxRadius > halfLeft + 1e-6 ||
    maxRadius > halfRight + 1e-6 ||
    maxRadius > halfTop + 1e-6 ||
    maxRadius > halfBottom + 1e-6
  );
}

export interface ReticleOverlayGeometry {
  readonly preset: ReticlePreset;
  readonly primaryWidthIn: number;
  readonly ringDiameterIn: number | null;
}

export function computeReticleOverlay(
  config: TargetConfig,
  presetId: ReticlePresetId
): ReticleOverlayGeometry | null {
  const preset = findReticlePreset(presetId);
  if (preset.kind === 'off') return null;

  const shootingDistYds = getShootingDistanceYds(config);
  return {
    preset,
    primaryWidthIn: computePrimaryWidthIn(preset, shootingDistYds),
    ringDiameterIn: preset.ringMoa ? moaSubtensionIn(preset.ringMoa, shootingDistYds) : null,
  };
}

interface OffsetCandidate {
  readonly distYds: number;
  readonly distLabel: string;
  readonly status: 'clear' | 'partial';
  readonly reducesFullToPartial: boolean;
}

function effectiveMarkSize(
  config: Pick<TargetConfig, 'aimingMarkSize'>,
  layout: Pick<TargetSheetLayout, 'isOffsetZero'>,
): AimingMarkSize {
  // Only Offset Zero locks the mark size; Alt Ammo measures at the configured size.
  return layout.isOffsetZero ? 'standard' : config.aimingMarkSize;
}

function buildOffsetCandidateDistances(
  baseConfig: TargetConfig
): Array<{ distDisp: number; distYds: number }> {
  const shootingDistYds = getShootingDistanceYds(baseConfig);
  const floorDisp =
    baseConfig.units === 'metric' ? PRACTICAL_OFFSET_FLOOR_M : PRACTICAL_OFFSET_FLOOR_YDS;
  const zeroDisp = formatDistanceValue(baseConfig.zeroDistanceYds, baseConfig.units);
  const currentShootDisp = formatDistanceValue(shootingDistYds, baseConfig.units);
  const maxCandDisp =
    baseConfig.zeroMode === 'alt-ammo'
      ? Math.floor(currentShootDisp - 0.05)
      : Math.min(Math.floor(zeroDisp - 0.05), Math.floor(currentShootDisp - 0.05));

  const candidates: Array<{ distDisp: number; distYds: number }> = [];
  for (let dDisp = maxCandDisp; dDisp >= floorDisp; dDisp -= 1) {
    const distYds = baseConfig.units === 'metric' ? metersToYds(dDisp) : dDisp;
    candidates.push({ distDisp: dDisp, distYds });
  }
  return candidates;
}

function precomputeCandidateOffsets(
  baseConfig: TargetConfig,
  solution: BallisticSolution,
  candidates: ReadonlyArray<{ distYds: number }>
): Map<number, number> {
  const offsetsByYds = new Map<number, number>();
  if (candidates.length === 0) return offsetsByYds;

  const { mv, bc, hobIn, weightGr, zeroYds } = normalizeBallisticInputs(baseConfig);
  const sim = simulateTrajectoryForAngle({
    mvFps: mv,
    bcG1: bc,
    sightHeightIn: hobIn,
    bulletWeightGr: weightGr,
    boreAngleRad: solution.boreAngleRad,
    zeroDistanceYds: zeroYds,
    curveDistancesYds: [],
    extraSampleDistancesYds: candidates.map((c) => c.distYds),
  });

  for (const { distYds } of candidates) {
    const pt = sim.pointByDist.get(distYds);
    offsetsByYds.set(distYds, pt ? pt.poiOffsetIn : 0);
  }
  return offsetsByYds;
}

function precomputeAltCandidateSolutions(
  baseConfig: TargetConfig,
  solution: BallisticSolution,
  candidates: ReadonlyArray<{ distYds: number }>,
): Map<number, BallisticSolution> {
  const solutionsByYds = new Map<number, BallisticSolution>();
  if (candidates.length === 0 || !solution.altSolution) return solutionsByYds;

  const altMv = Math.max(
    200,
    Math.min(4000, baseConfig.altMuzzleVelocityFps || DEFAULT_ALT_AMMO_FIELDS.altMuzzleVelocityFps),
  );
  const altBc = Math.max(0.02, Math.min(2.0, baseConfig.altBcG1 || DEFAULT_ALT_AMMO_FIELDS.altBcG1));
  const altWeightGr = Math.max(
    15,
    Math.min(600, baseConfig.altBulletWeightGr || DEFAULT_ALT_AMMO_FIELDS.altBulletWeightGr),
  );
  const { hobIn } = normalizeBallisticInputs(baseConfig);
  const hasMeasured = hasActiveMeasuredShift(baseConfig);
  const testDistYds = solution.altSolution.testDistanceYds;
  const obsElevIn =
    hasMeasured && typeof baseConfig.altMeasuredElevIn === 'number'
      ? baseConfig.altMeasuredElevIn
      : 0;
  const obsWindIn =
    hasMeasured && typeof baseConfig.altMeasuredWindIn === 'number'
      ? baseConfig.altMeasuredWindIn
      : 0;

  const altBoreAngleRad =
    hasMeasured && testDistYds !== null
      ? solveTargetOffsetAngle(altMv, altBc, hobIn, testDistYds, obsElevIn)
      : solution.boreAngleRad;

  const sim = simulateTrajectoryForAngle({
    mvFps: altMv,
    bcG1: altBc,
    sightHeightIn: hobIn,
    bulletWeightGr: altWeightGr,
    boreAngleRad: altBoreAngleRad,
    zeroDistanceYds: 0,
    curveDistancesYds: [],
    extraSampleDistancesYds: candidates.map((c) => c.distYds),
  });

  for (const { distYds } of candidates) {
    const pt = sim.pointByDist.get(distYds);
    const shootingPoiOffsetIn = pt ? pt.poiOffsetIn : 0;
    const shootingWindageOffsetIn =
      testDistYds !== null && testDistYds > 0 ? obsWindIn * (distYds / testDistYds) : 0;
    const shootingExtrapolated =
      hasMeasured && testDistYds !== null ? isDistanceExtrapolated(distYds, testDistYds) : false;

    solutionsByYds.set(distYds, {
      ...solution,
      targetOffsetIn: shootingPoiOffsetIn,
      altSolution: {
        ...solution.altSolution,
        basis: !hasMeasured ? 'pure-g1' : shootingExtrapolated ? 'extrapolated' : 'measured',
        shootingDistanceYds: distYds,
        shootingPoiOffsetIn,
        shootingWindageOffsetIn,
        shootingExtrapolated,
      },
    });
  }
  return solutionsByYds;
}

function findBestDistanceCandidate(params: {
  baseConfig: TargetConfig;
  preset: ReticlePreset;
  candidates: ReadonlyArray<{ distYds: number }>;
  evaluateCandidate: (distYds: number) => {
    candLayout: TargetSheetLayout;
    candCell: TargetCell | undefined;
    isEligible: boolean;
  };
}): OffsetCandidate | null {
  const { baseConfig, preset, candidates, evaluateCandidate } = params;
  if (candidates.length === 0) return null;

  let bestPartial: OffsetCandidate | null = null;

  for (const { distYds } of candidates) {
    const { candLayout, candCell, isEligible } = evaluateCandidate(distYds);
    if (!candCell || !isEligible || candLayout.offsetExceedsGrid) continue;

    const candDotWidthIn = computePrimaryWidthIn(preset, distYds);
    const candMetrics = computePoaDiamondMetrics(
      candCell,
      candLayout.isOffsetZero,
      effectiveMarkSize(baseConfig, candLayout),
      isCellSeparated(candCell, candLayout),
    );
    const candStatus = classifyDotOcclusion(candDotWidthIn, candMetrics);
    const distLabel = formatDistance(distYds, baseConfig.units);

    if (candStatus === 'clear') {
      return {
        distYds,
        distLabel,
        status: 'clear',
        reducesFullToPartial: false,
      };
    }

    if (candStatus === 'partial' && !bestPartial) {
      bestPartial = {
        distYds,
        distLabel,
        status: 'partial',
        reducesFullToPartial: true,
      };
    }
  }

  return bestPartial;
}

function formatOffsetOutcomeLabel(reducesFullToPartial: boolean): string {
  return reducesFullToPartial ? 'reduces to partial occlusion' : 'clear';
}

function resolveFullOcclusionFix(params: {
  config: TargetConfig;
  solution: BallisticSolution;
  preset: ReticlePreset;
  primaryWidthIn: number;
  singleLayoutStatus: 'clear' | 'partial' | 'full' | null;
}): {
  offsetAction: ReticleFixAction | null;
  combinedAction: ReticleFixAction | null;
  noPracticalFixNote: string | null;
} {
  const { config, solution, preset, primaryWidthIn, singleLayoutStatus } = params;
  const candidates = buildOffsetCandidateDistances(config);
  const oneUpEliminatesFull = singleLayoutStatus !== null && singleLayoutStatus !== 'full';
  const isAlt = config.zeroMode === 'alt-ammo';
  const zeroLabel = formatDistance(config.zeroDistanceYds, config.units);

  const precomputedAlt = isAlt ? precomputeAltCandidateSolutions(config, solution, candidates) : null;
  const precomputedOffsets = isAlt ? null : precomputeCandidateOffsets(config, solution, candidates);

  const pickCandidate = (targetConfig: TargetConfig) =>
    findBestDistanceCandidate({
      baseConfig: targetConfig,
      preset,
      candidates,
      evaluateCandidate: (distYds) => {
        if (isAlt && precomputedAlt) {
          const candCfg: TargetConfig = {
            ...targetConfig,
            zeroMode: 'alt-ammo',
            altTargetDistanceYds: distYds,
          };
          const candSol = precomputedAlt.get(distYds) ?? solution;
          const candLayout = computeTargetLayout(candCfg, candSol);
          return { candLayout, candCell: candLayout.cells[0], isEligible: true };
        }
        const candCfg: TargetConfig = {
          ...targetConfig,
          zeroMode: 'offset',
          targetDistanceYds: distYds,
        };
        const candSol: BallisticSolution = {
          ...solution,
          targetOffsetIn: precomputedOffsets?.get(distYds) ?? 0,
        };
        const candLayout = computeTargetLayout(candCfg, candSol);
        return { candLayout, candCell: candLayout.cells[0], isEligible: candLayout.isOffsetZero };
      },
    });

  const directCand = pickCandidate(config);
  if (directCand) {
    const outcomeLabel = formatOffsetOutcomeLabel(directCand.reducesFullToPartial);
    return {
      offsetAction: {
        label: isAlt
          ? `Use ${directCand.distLabel} shooting distance (${outcomeLabel})`
          : `Use ${directCand.distLabel} Offset Zero (${outcomeLabel})`,
        patch: isAlt
          ? { altTargetDistanceYds: directCand.distYds }
          : { zeroMode: 'offset', targetDistanceYds: directCand.distYds },
        announcement: isAlt
          ? `Set Alt Ammo shooting distance to ${directCand.distLabel} (${outcomeLabel}).`
          : `Set Offset Zero to ${directCand.distLabel} target while preserving ${zeroLabel} zero (${outcomeLabel}).`,
        reducesFullToPartial: directCand.reducesFullToPartial,
      },
      combinedAction: null,
      noPracticalFixNote: null,
    };
  }

  if (config.layoutMode !== 'single' && !oneUpEliminatesFull) {
    const combinedCand = pickCandidate({ ...config, layoutMode: 'single' });
    if (combinedCand) {
      const outcomeLabel = formatOffsetOutcomeLabel(combinedCand.reducesFullToPartial);
      return {
        offsetAction: null,
        combinedAction: {
          label: isAlt
            ? `Switch to 1-up + ${combinedCand.distLabel} shooting distance (${outcomeLabel})`
            : `Switch to 1-up + ${combinedCand.distLabel} Offset Zero (${outcomeLabel})`,
          patch: isAlt
            ? { layoutMode: 'single', altTargetDistanceYds: combinedCand.distYds }
            : { layoutMode: 'single', zeroMode: 'offset', targetDistanceYds: combinedCand.distYds },
          announcement: isAlt
            ? `Switched to 1-up and ${combinedCand.distLabel} Alt Ammo shooting distance (${outcomeLabel}).`
            : `Switched to 1-up and ${combinedCand.distLabel} Offset Zero while preserving ${zeroLabel} zero (${outcomeLabel}).`,
          reducesFullToPartial: combinedCand.reducesFullToPartial,
        },
        noPracticalFixNote: null,
      };
    }
  }

  if (oneUpEliminatesFull) {
    return { offsetAction: null, combinedAction: null, noPracticalFixNote: null };
  }

  const floorLabel = formatDistance(
    config.units === 'metric' ? metersToYds(PRACTICAL_OFFSET_FLOOR_M) : PRACTICAL_OFFSET_FLOOR_YDS,
    config.units,
  );
  return {
    offsetAction: null,
    combinedAction: null,
    noPracticalFixNote: isAlt
      ? `No practical Alt Ammo shooting distance at or above ${floorLabel} eliminates full occlusion for ${preset.shortLabel} (${formatExactLength(primaryWidthIn, config.units)}).`
      : `No practical Offset Zero distance at or above ${floorLabel} eliminates full occlusion for ${preset.shortLabel} (${formatExactLength(primaryWidthIn, config.units)}).`,
  };
}

export function evaluateReticleFitCheck(
  config: TargetConfig,
  solution: BallisticSolution,
  layout: TargetSheetLayout,
  presetId: ReticlePresetId
): ReticleFitResult {
  const preset = findReticlePreset(presetId);
  const shootingDistYds = getShootingDistanceYds(config);
  const cell0 = layout.cells[0];
  const separated = cell0 ? isCellSeparated(cell0, layout) : false;
  const markSize = effectiveMarkSize(config, layout);

  if (preset.kind === 'off' || !cell0) {
    const metrics = computePoaDiamondMetrics(
      cell0 ?? { symbolScale: 1, poaY: 0, poiY: 0 },
      layout.isOffsetZero,
      markSize,
      separated,
    );
    return {
      preset,
      shootingDistYds,
      primaryWidthIn: 0,
      ringDiameterIn: null,
      ...metrics,
      status: 'off',
      exceedsCellBounds: false,
      aimingMarkAction: null,
      oneUpAction: null,
      offsetAction: null,
      combinedAction: null,
      partialAdvisoryText: null,
      noPracticalFixNote: null,
    };
  }

  const metrics = computePoaDiamondMetrics(cell0, layout.isOffsetZero, markSize, separated);
  const primaryWidthIn = computePrimaryWidthIn(preset, shootingDistYds);
  const ringDiameterIn = preset.ringMoa ? moaSubtensionIn(preset.ringMoa, shootingDistYds) : null;
  const exceedsCellBounds = checkExceedsCellBounds(cell0, preset, primaryWidthIn, ringDiameterIn);

  if (preset.kind === 'iron-blade') {
    return {
      preset,
      shootingDistYds,
      primaryWidthIn,
      ringDiameterIn: null,
      ...metrics,
      status: 'informational',
      exceedsCellBounds,
      aimingMarkAction: null,
      oneUpAction: null,
      offsetAction: null,
      combinedAction: null,
      partialAdvisoryText: null,
      noPracticalFixNote: null,
    };
  }

  const status = classifyDotOcclusion(primaryWidthIn, metrics);
  const currentRank = occlusionRank(status);

  let aimingMarkAction: ReticleFixAction | null = null;
  let oneUpAction: ReticleFixAction | null = null;
  let singleLayoutStatus: 'clear' | 'partial' | 'full' | null = null;
  let singleCell: TargetCell | undefined;
  let singleSeparated = false;

  let fullOcclusionFix: {
    offsetAction: ReticleFixAction | null;
    combinedAction: ReticleFixAction | null;
    noPracticalFixNote: string | null;
  } = { offsetAction: null, combinedAction: null, noPracticalFixNote: null };

  const currentIdx = AIMING_MARK_OPTIONS.findIndex((opt) => opt.id === config.aimingMarkSize);
  const largerPresets =
    currentIdx >= 0 ? AIMING_MARK_OPTIONS.slice(currentIdx + 1).map((opt) => opt.id) : [];

  if (status === 'full' && !layout.isOffsetZero) {
    const sameLayoutFix = findNonFullEnlargedPreset(cell0, largerPresets, primaryWidthIn, separated);
    if (sameLayoutFix) {
      aimingMarkAction = {
        label: `Use ${sameLayoutFix.sizeLabel} aiming mark (${sameLayoutFix.outcomeDesc})`,
        patch: { aimingMarkSize: sameLayoutFix.size },
        announcement: `Set aiming mark size to ${sameLayoutFix.sizeLabel} (${sameLayoutFix.outcomeDesc}).`,
        reducesFullToPartial: sameLayoutFix.reducesFullToPartial,
      };
    }
  }

  const needsSingleEval =
    config.layoutMode !== 'single' &&
    (status === 'partial' || (status === 'full' && !aimingMarkAction));

  if (needsSingleEval) {
    const singleCfg: TargetConfig = { ...config, layoutMode: 'single' };
    const singleLayout = computeTargetLayout(singleCfg, solution);
    singleCell = singleLayout.cells[0];
    if (singleCell) {
      singleSeparated = isCellSeparated(singleCell, singleLayout);
      const singleMetrics = computePoaDiamondMetrics(
        singleCell,
        singleLayout.isOffsetZero,
        effectiveMarkSize(singleCfg, singleLayout),
        singleSeparated,
      );
      singleLayoutStatus = classifyDotOcclusion(primaryWidthIn, singleMetrics);
      if (occlusionRank(singleLayoutStatus) < currentRank) {
        const resultDesc = singleLayoutStatus === 'clear' ? 'clears hollow center' : 'reduces to partial';
        oneUpAction = {
          label: `Switch to 1-up layout (${resultDesc})`,
          patch: { layoutMode: 'single' },
          announcement: `Switched target layout to 1-up (${resultDesc}).`,
        };
      }
    }
  }

  const oneUpEliminatesFull = singleLayoutStatus !== null && singleLayoutStatus !== 'full';

  if (status === 'full' && !aimingMarkAction) {
    if (!layout.isOffsetZero && !oneUpEliminatesFull && singleCell) {
      const combinedFix = findNonFullEnlargedPreset(
        singleCell,
        largerPresets,
        primaryWidthIn,
        singleSeparated,
      );
      if (combinedFix) {
        fullOcclusionFix = {
          offsetAction: null,
          combinedAction: {
            label: `Switch to 1-up + ${combinedFix.sizeLabel} aiming mark (${combinedFix.outcomeDesc})`,
            patch: { layoutMode: 'single', aimingMarkSize: combinedFix.size },
            announcement: `Switched to 1-up with ${combinedFix.sizeLabel} aiming mark (${combinedFix.outcomeDesc}).`,
            reducesFullToPartial: combinedFix.reducesFullToPartial,
          },
          noPracticalFixNote: null,
        };
      }
    }

    if (!fullOcclusionFix.combinedAction && !oneUpEliminatesFull) {
      fullOcclusionFix = resolveFullOcclusionFix({
        config,
        solution,
        preset,
        primaryWidthIn,
        singleLayoutStatus,
      });
    }
  }

  let partialAdvisoryText: string | null = null;
  if (status === 'partial' && !oneUpAction) {
    const outerLabel = formatExactLength(metrics.poaInscribedOuterIn, config.units);
    if (!layout.isOffsetZero && config.aimingMarkSize !== 'xl') {
      const suggestedSizes =
        config.aimingMarkSize === 'standard' ? 'Large or XL (25 yd+)' : 'XL (25 yd+)';
      const tail = layout.isAltAmmo
        ? ''
        : ', or switch to an Offset Zero manually';
      partialAdvisoryText = `Dot covers the hollow center but stays inside the outer POA diamond (${outerLabel}); try ${suggestedSizes} aiming mark sizing for wider framing${tail}.`;
    } else if (layout.isAltAmmo) {
      // XL already selected: framing-at-distance is the only remaining advice.
      partialAdvisoryText = `Dot covers the hollow center but stays inside the outer POA diamond (${outerLabel}); frame the diamond edges at your shooting distance.`;
    } else {
      partialAdvisoryText = `Dot covers the hollow center but stays inside the outer POA diamond (${outerLabel}); frame the diamond edges or switch to an Offset Zero manually if desired.`;
    }
  }

  return {
    preset,
    shootingDistYds,
    primaryWidthIn,
    ringDiameterIn,
    ...metrics,
    status,
    exceedsCellBounds,
    aimingMarkAction,
    oneUpAction,
    ...fullOcclusionFix,
    partialAdvisoryText,
  };
}
