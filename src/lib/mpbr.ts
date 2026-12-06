import {
  buildCurveDistancesYds,
  computeMaxOrdinateIn,
  normalizeBallisticInputs,
  simulateTrajectoryForAngle,
  solveZeroAngle,
} from './ballistics';
import {
  computeChartDistanceAxis,
  getDisplayBounds,
  type ChartDistanceAxis,
} from './displayScale';
import {
  formatDistance,
  formatDistanceValue,
  metersToYds,
  mmToIn,
  ydsToMeters,
} from './units';
import type { TargetConfig, TrajectoryPoint, UnitSystem } from '../types/target';

export type MpbrToleranceId = 'tight' | 'standard' | 'wide';

export interface MpbrToleranceOption {
  readonly id: MpbrToleranceId;
  readonly label: string;
  readonly toleranceIn: number;
  /** Tolerance in active chart Y-axis units (inches for Imperial, cm for Metric) */
  readonly toleranceChartUnit: number;
}

export interface MpbrCorridorSpan {
  readonly nearYds: number;
  readonly farYds: number;
  readonly reachYds: number;
  readonly cappedByOvershoot: boolean;
}

export interface MpbrAdvisorResult {
  readonly tolerance: MpbrToleranceOption;
  readonly recommendedZeroYds: number;
  readonly recommendedZeroDisplay: number;
  readonly recommendedFarZeroYds: number | null;
  readonly recommendedSpan: MpbrCorridorSpan;
  readonly activeSpan: MpbrCorridorSpan | null;
  readonly extendedAxis: ChartDistanceAxis;
  readonly activeExtendedCurve: TrajectoryPoint[];
  readonly activeMaxOrdinateIn: number;
  readonly activeMaxOrdinateDistYds: number;
  readonly activeSecondaryZeroYds: number | null;
  readonly recommendedCurve: TrajectoryPoint[];
  readonly isAtRecommendedZero: boolean;
  readonly switchesOffsetToDirect: boolean;
  readonly applyPatch: Partial<TargetConfig>;
  readonly applyLabel: string;
  readonly applyAnnouncement: string;
}

const MPBR_TOLERANCES_IMPERIAL: readonly MpbrToleranceOption[] = [
  { id: 'tight', label: '±0.75"', toleranceIn: 0.75, toleranceChartUnit: 0.75 },
  { id: 'standard', label: '±1.0"', toleranceIn: 1.0, toleranceChartUnit: 1.0 },
  { id: 'wide', label: '±1.5"', toleranceIn: 1.5, toleranceChartUnit: 1.5 },
];

const MPBR_TOLERANCES_METRIC: readonly MpbrToleranceOption[] = [
  { id: 'tight', label: '±20 mm', toleranceIn: mmToIn(20), toleranceChartUnit: 2.0 },
  { id: 'standard', label: '±25 mm', toleranceIn: mmToIn(25), toleranceChartUnit: 2.5 },
  { id: 'wide', label: '±40 mm', toleranceIn: mmToIn(40), toleranceChartUnit: 4.0 },
];

export function getMpbrToleranceOptions(units: UnitSystem): readonly MpbrToleranceOption[] {
  return units === 'metric' ? MPBR_TOLERANCES_METRIC : MPBR_TOLERANCES_IMPERIAL;
}

function findMpbrToleranceOption(
  units: UnitSystem,
  id: MpbrToleranceId
): MpbrToleranceOption {
  const options = getMpbrToleranceOptions(units);
  return options.find((opt) => opt.id === id) ?? options[1];
}

function interpolateCorridorExit(
  p0: TrajectoryPoint,
  p1: TrajectoryPoint,
  nearYds: number,
  boundIn: number,
  cappedByOvershoot: boolean
): MpbrCorridorSpan {
  const denom = p1.poiOffsetIn - p0.poiOffsetIn;
  const frac = Math.abs(denom) > 1e-9 ? (boundIn - p0.poiOffsetIn) / denom : 0;
  const farYds = p0.distanceYds + frac * (p1.distanceYds - p0.distanceYds);
  return {
    nearYds,
    farYds,
    reachYds: Math.max(0, farYds - nearYds),
    cappedByOvershoot,
  };
}

/**
 * Finds the first contiguous corridor span [near .. far] inside [-toleranceIn, +toleranceIn],
 * starting at the rising -toleranceIn crossing when sight height exceeds tolerance at the muzzle
 * and terminating at the first exit from [-toleranceIn, +toleranceIn].
 */
export function computeFirstExitCorridorSpan(
  curve: readonly TrajectoryPoint[],
  toleranceIn: number
): MpbrCorridorSpan | null {
  if (curve.length < 2) return null;

  const eps = 1e-6;
  let nearYds: number | null = null;
  let startIdx = 0;

  if (curve[0].poiOffsetIn >= -toleranceIn - eps && curve[0].poiOffsetIn <= toleranceIn + eps) {
    nearYds = curve[0].distanceYds;
    startIdx = 0;
  } else if (curve[0].poiOffsetIn < -toleranceIn - eps) {
    for (let i = 0; i < curve.length - 1; i++) {
      const p0 = curve[i];
      const p1 = curve[i + 1];
      if (p0.poiOffsetIn < -toleranceIn && p1.poiOffsetIn >= -toleranceIn) {
        const denom = p1.poiOffsetIn - p0.poiOffsetIn;
        const frac = denom > 1e-9 ? (-toleranceIn - p0.poiOffsetIn) / denom : 0;
        nearYds = p0.distanceYds + frac * (p1.distanceYds - p0.distanceYds);
        startIdx = i;
        break;
      }
    }
  }

  if (nearYds === null) return null;

  for (let i = startIdx; i < curve.length - 1; i++) {
    const p0 = curve[i];
    const p1 = curve[i + 1];

    if (p1.poiOffsetIn > toleranceIn + eps) {
      return interpolateCorridorExit(p0, p1, nearYds, toleranceIn, true);
    }

    if (p1.poiOffsetIn < -toleranceIn - eps) {
      return interpolateCorridorExit(p0, p1, nearYds, -toleranceIn, false);
    }
  }

  const farYds = curve[curve.length - 1].distanceYds;
  return {
    nearYds,
    farYds,
    reachYds: Math.max(0, farYds - nearYds),
    cappedByOvershoot: false,
  };
}

function findFallingZeroYds(
  curve: readonly TrajectoryPoint[],
  nearZeroYds: number
): number | null {
  for (let i = 0; i < curve.length - 1; i++) {
    const p0 = curve[i];
    const p1 = curve[i + 1];
    if (p0.poiOffsetIn > 0 && p1.poiOffsetIn <= 0 && p1.distanceYds > nearZeroYds + 1.0) {
      const frac = p0.poiOffsetIn / Math.max(p0.poiOffsetIn - p1.poiOffsetIn, 1e-9);
      const crossYds = p0.distanceYds + frac * (p1.distanceYds - p0.distanceYds);
      return Math.round(crossYds * 10) / 10;
    }
  }
  return null;
}

function buildFineDistanceGrid(maxYds: number, stepYds = 0.5): number[] {
  const grid: number[] = [];
  for (let d = 0; d <= maxYds + 1e-6; d += stepYds) {
    grid.push(Math.round(d * 100) / 100);
  }
  return grid;
}

/**
 * Solves the optimal pistol MPBR bore angle and recommends the practical rising near-zero
 * distance maximizing continuous dead-hold reach inside the selected tolerance.
 */
export function solveMpbrAdvisor(
  config: TargetConfig,
  toleranceId: MpbrToleranceId,
  activeBoreAngleRad?: number
): MpbrAdvisorResult {
  const tolerance = findMpbrToleranceOption(config.units, toleranceId);
  const {
    mv,
    bc,
    hobIn,
    weightGr,
    zeroYds: activeZeroYds,
    targetYds: activeTargetYds,
    maxHoldover,
  } = normalizeBallisticInputs(config);

  const displayBounds = getDisplayBounds(config.units);
  const maxZeroDisp = displayBounds.zeroDistance.max;
  const holdoverCapDisp = displayBounds.holdoverDistance.max;
  const holdoverCapYds =
    config.units === 'metric' ? metersToYds(holdoverCapDisp) : holdoverCapDisp;

  const fineGrid = buildFineDistanceGrid(holdoverCapYds, 0.5);

  let loAngle = 0;
  let hiAngle = 0.02;
  while (
    computeMaxOrdinateIn(mv, bc, hobIn, hiAngle, holdoverCapYds) <= tolerance.toleranceIn &&
    hiAngle < 0.2
  ) {
    hiAngle *= 2;
  }
  for (let i = 0; i < 28; i++) {
    const mid = (loAngle + hiAngle) / 2;
    if (computeMaxOrdinateIn(mv, bc, hobIn, mid, holdoverCapYds) > tolerance.toleranceIn) {
      hiAngle = mid;
    } else {
      loAngle = mid;
    }
  }

  const optSim = simulateTrajectoryForAngle({
    mvFps: mv,
    bcG1: bc,
    sightHeightIn: hobIn,
    bulletWeightGr: weightGr,
    boreAngleRad: loAngle,
    curveDistancesYds: fineGrid,
  });

  let optNearZeroYds = 10;
  for (let i = 0; i < optSim.curve.length - 1; i++) {
    const p0 = optSim.curve[i];
    const p1 = optSim.curve[i + 1];
    if (p0.poiOffsetIn < 0 && p1.poiOffsetIn >= 0) {
      const frac = -p0.poiOffsetIn / Math.max(p1.poiOffsetIn - p0.poiOffsetIn, 1e-9);
      optNearZeroYds = p0.distanceYds + frac * (p1.distanceYds - p0.distanceYds);
      break;
    }
  }

  const optNearDisp =
    config.units === 'metric' ? ydsToMeters(optNearZeroYds) : optNearZeroYds;
  const searchStart = Math.max(1, Math.floor(optNearDisp) - 2);
  const searchEnd = Math.min(maxZeroDisp, Math.ceil(optNearDisp) + 4);

  interface CandidateZero {
    readonly disp: number;
    readonly yds: number;
    readonly angle: number;
    readonly span: MpbrCorridorSpan;
    readonly farZeroYds: number | null;
  }

  let bestCand: CandidateZero | null = null;
  let fallbackCand: CandidateZero | null = null;

  for (let candDisp = searchStart; candDisp <= searchEnd; candDisp += 1) {
    const candYds = config.units === 'metric' ? metersToYds(candDisp) : candDisp;
    const candAngle = solveZeroAngle(mv, bc, hobIn, candYds);
    const candSim = simulateTrajectoryForAngle({
      mvFps: mv,
      bcG1: bc,
      sightHeightIn: hobIn,
      bulletWeightGr: weightGr,
      boreAngleRad: candAngle,
      zeroDistanceYds: candYds,
      curveDistancesYds: fineGrid,
    });

    const isRisingNearZero = candSim.maxOrdinateDistYds >= candYds - 0.15;
    if (!isRisingNearZero) continue;

    const span = computeFirstExitCorridorSpan(candSim.curve, tolerance.toleranceIn);
    if (!span) continue;

    const cand: CandidateZero = {
      disp: candDisp,
      yds: candYds,
      angle: candAngle,
      span,
      farZeroYds: candSim.secondaryZeroYds,
    };

    if (
      !fallbackCand ||
      Math.abs(candDisp - optNearDisp) < Math.abs(fallbackCand.disp - optNearDisp)
    ) {
      fallbackCand = cand;
    }

    if (candSim.maxOrdinateIn <= tolerance.toleranceIn + 0.005) {
      if (
        !bestCand ||
        cand.span.reachYds > bestCand.span.reachYds + 0.05 ||
        (Math.abs(cand.span.reachYds - bestCand.span.reachYds) <= 0.05 &&
          Math.abs(cand.disp - optNearDisp) < Math.abs(bestCand.disp - optNearDisp))
      ) {
        bestCand = cand;
      }
    }
  }

  const chosen = bestCand ?? fallbackCand ?? {
    disp: Math.max(1, Math.min(maxZeroDisp, Math.round(optNearDisp))),
    yds: optNearZeroYds,
    angle: loAngle,
    span: computeFirstExitCorridorSpan(optSim.curve, tolerance.toleranceIn) ?? {
      nearYds: 0,
      farYds: optNearZeroYds,
      reachYds: optNearZeroYds,
      cappedByOvershoot: false,
    },
    farZeroYds: findFallingZeroYds(optSim.curve, optNearZeroYds),
  };

  const activeAngle = activeBoreAngleRad ?? solveZeroAngle(mv, bc, hobIn, activeZeroYds);
  const activeFineSim = simulateTrajectoryForAngle({
    mvFps: mv,
    bcG1: bc,
    sightHeightIn: hobIn,
    bulletWeightGr: weightGr,
    boreAngleRad: activeAngle,
    zeroDistanceYds: activeZeroYds,
    curveDistancesYds: fineGrid,
  });
  const activeSpan = computeFirstExitCorridorSpan(activeFineSim.curve, tolerance.toleranceIn);

  const currentFurthestActiveYds = Math.max(maxHoldover, activeZeroYds, activeTargetYds);

  const rawExtendedFurthestYds = Math.min(
    holdoverCapYds,
    Math.max(
      currentFurthestActiveYds,
      activeSpan?.farYds ?? 0,
      chosen.span.farYds,
      chosen.farZeroYds ?? 0,
      activeFineSim.secondaryZeroYds ?? 0
    )
  );
  const extendedAxis = computeChartDistanceAxis(rawExtendedFurthestYds, config.units);
  const extendedCurveGridYds = buildCurveDistancesYds(extendedAxis, config.units);

  const activeExtended = simulateTrajectoryForAngle({
    mvFps: mv,
    bcG1: bc,
    sightHeightIn: hobIn,
    bulletWeightGr: weightGr,
    boreAngleRad: activeAngle,
    zeroDistanceYds: activeZeroYds,
    curveDistancesYds: extendedCurveGridYds,
    extraSampleDistancesYds: [activeZeroYds, activeTargetYds],
  });

  const recommendedExtended = simulateTrajectoryForAngle({
    mvFps: mv,
    bcG1: bc,
    sightHeightIn: hobIn,
    bulletWeightGr: weightGr,
    boreAngleRad: chosen.angle,
    zeroDistanceYds: chosen.yds,
    curveDistancesYds: extendedCurveGridYds,
    extraSampleDistancesYds: [chosen.yds],
  });

  const activeZeroDisp = formatDistanceValue(activeZeroYds, config.units);
  const isAtRecommendedZero = Math.abs(activeZeroDisp - chosen.disp) < 0.05;
  const switchesOffsetToDirect =
    config.zeroMode === 'offset' && chosen.yds <= activeTargetYds + 0.05;

  const recDistLabel = formatDistance(chosen.yds, config.units);
  const targetLabel = formatDistance(activeTargetYds, config.units);

  let applyPatch: Partial<TargetConfig>;
  let applyLabel: string;
  let applyAnnouncement: string;

  if (isAtRecommendedZero) {
    applyPatch = {};
    applyLabel = 'At recommended zero';
    applyAnnouncement = `Zero distance is already at the recommended ${recDistLabel}.`;
  } else if (switchesOffsetToDirect) {
    applyPatch = {
      zeroMode: 'direct',
      zeroDistanceYds: chosen.yds,
      targetDistanceYds: chosen.yds,
    };
    applyLabel = `Apply ${recDistLabel} Direct Zero`;
    applyAnnouncement = `Applied recommended ${recDistLabel} Direct Zero (switched from Offset Zero because recommended zero does not exceed ${targetLabel} target).`;
  } else {
    applyPatch = { zeroDistanceYds: chosen.yds };
    applyLabel = `Apply ${recDistLabel} zero`;
    applyAnnouncement =
      config.zeroMode === 'offset'
        ? `Updated zero distance to ${recDistLabel} while preserving ${targetLabel} Offset Zero target.`
        : `Updated zero distance to ${recDistLabel}.`;
  }

  return {
    tolerance,
    recommendedZeroYds: chosen.yds,
    recommendedZeroDisplay: chosen.disp,
    recommendedFarZeroYds: chosen.farZeroYds,
    recommendedSpan: chosen.span,
    activeSpan,
    extendedAxis,
    activeExtendedCurve: activeExtended.curve,
    activeMaxOrdinateIn: activeExtended.maxOrdinateIn,
    activeMaxOrdinateDistYds: activeExtended.maxOrdinateDistYds,
    activeSecondaryZeroYds: activeExtended.secondaryZeroYds,
    recommendedCurve: recommendedExtended.curve,
    isAtRecommendedZero,
    switchesOffsetToDirect,
    applyPatch,
    applyLabel,
    applyAnnouncement,
  };
}
