import { DEFAULT_ALT_AMMO_FIELDS, findClickOption } from '../data/presets';
import type {
  AltAmmoSolution,
  AltHoldoverRow,
  AltTrajectoryPoint,
  BallisticSolution,
  HoldoverRow,
  TargetConfig,
  TrajectoryPoint,
  UnitSystem,
} from '../types/target';
import { computeChartDistanceAxis, getShootingDistanceYds, type ChartDistanceAxis } from './displayScale';
import { metersToYds } from './units';

/**
 * Standard ICAO sea-level atmosphere constants.
 * Speed of sound: 1116.45 ft/s (15°C / 59°F, 29.92 inHg)
 * Air density: 0.076474 lb/ft³
 * Gravity: 32.174 ft/s²
 */
const SPEED_OF_SOUND_FPS = 1116.45;
const AIR_DENSITY_LB_FT3 = 0.076474;
const GRAVITY_FPS2 = 32.174;

/**
 * G1 drag retardation constant: (rho * pi) / (8 * 144)
 * Produces deceleration in ft/s² when multiplied by (Cd / BC) * v².
 */
const DRAG_CONST = (AIR_DENSITY_LB_FT3 * Math.PI) / (8 * 144);

/**
 * Standard G1 reference projectile drag coefficient Cd vs Mach number.
 */
const G1_MACH_CD: ReadonlyArray<readonly [number, number]> = [
  [0.0, 0.2629],
  [0.05, 0.2558],
  [0.1, 0.2487],
  [0.15, 0.2413],
  [0.2, 0.2344],
  [0.25, 0.2278],
  [0.3, 0.2214],
  [0.35, 0.2155],
  [0.4, 0.2104],
  [0.45, 0.2061],
  [0.5, 0.2032],
  [0.55, 0.202],
  [0.6, 0.2034],
  [0.65, 0.2165],
  [0.7, 0.223],
  [0.725, 0.2313],
  [0.75, 0.2348],
  [0.775, 0.2415],
  [0.8, 0.2512],
  [0.825, 0.2673],
  [0.85, 0.2909],
  [0.875, 0.3204],
  [0.9, 0.3563],
  [0.925, 0.3975],
  [0.95, 0.4375],
  [0.975, 0.481],
  [1.0, 0.525],
  [1.025, 0.562],
  [1.05, 0.588],
  [1.075, 0.604],
  [1.1, 0.615],
  [1.125, 0.623],
  [1.15, 0.6285],
  [1.2, 0.6345],
  [1.25, 0.636],
  [1.3, 0.6355],
  [1.35, 0.632],
  [1.4, 0.627],
  [1.45, 0.6205],
  [1.5, 0.6135],
  [1.6, 0.5985],
  [1.7, 0.5825],
  [1.8, 0.5665],
  [1.9, 0.5505],
  [2.0, 0.5355],
  [2.2, 0.507],
  [2.4, 0.4815],
  [2.6, 0.459],
  [2.8, 0.4395],
  [3.0, 0.422],
];

export function g1DragCd(mach: number): number {
  if (mach <= G1_MACH_CD[0][0]) return G1_MACH_CD[0][1];
  const last = G1_MACH_CD[G1_MACH_CD.length - 1];
  if (mach >= last[0]) return last[1];

  let lo = 0;
  let hi = G1_MACH_CD.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (G1_MACH_CD[mid][0] <= mach) lo = mid;
    else hi = mid;
  }
  const [m0, cd0] = G1_MACH_CD[lo];
  const [m1, cd1] = G1_MACH_CD[hi];
  const t = (mach - m0) / (m1 - m0);
  return cd0 + t * (cd1 - cd0);
}

interface State {
  x: number; // ft downrange
  y: number; // ft relative to line of sight
  vx: number; // ft/s
  vy: number; // ft/s
  t: number; // s
}

function deriv(vx: number, vy: number, bc: number): [number, number] {
  const v = Math.hypot(vx, vy);
  if (v < 1e-3) return [0, -GRAVITY_FPS2];
  const mach = v / SPEED_OF_SOUND_FPS;
  const cd = g1DragCd(mach);
  const k = (DRAG_CONST * cd * v) / bc;
  return [-k * vx, -k * vy - GRAVITY_FPS2];
}

function rk4Step(s: State, dt: number, bc: number): State {
  const [ax1, ay1] = deriv(s.vx, s.vy, bc);

  const vx2 = s.vx + 0.5 * dt * ax1;
  const vy2 = s.vy + 0.5 * dt * ay1;
  const [ax2, ay2] = deriv(vx2, vy2, bc);

  const vx3 = s.vx + 0.5 * dt * ax2;
  const vy3 = s.vy + 0.5 * dt * ay2;
  const [ax3, ay3] = deriv(vx3, vy3, bc);

  const vx4 = s.vx + dt * ax3;
  const vy4 = s.vy + dt * ay3;
  const [ax4, ay4] = deriv(vx4, vy4, bc);

  return {
    x: s.x + (dt / 6) * (s.vx + 2 * vx2 + 2 * vx3 + vx4),
    y: s.y + (dt / 6) * (s.vy + 2 * vy2 + 2 * vy3 + vy4),
    vx: s.vx + (dt / 6) * (ax1 + 2 * ax2 + 2 * ax3 + ax4),
    vy: s.vy + (dt / 6) * (ay1 + 2 * ay2 + 2 * ay3 + ay4),
    t: s.t + dt,
  };
}

/**
 * Integrates trajectory to a specific distance in feet and returns the interpolated state.
 */
function simulateToDistance(
  mvFps: number,
  bcG1: number,
  sightHeightFt: number,
  boreAngleRad: number,
  targetXFt: number
): State {
  const dt = 0.0005;
  let prev: State = {
    x: 0,
    y: -sightHeightFt,
    vx: mvFps * Math.cos(boreAngleRad),
    vy: mvFps * Math.sin(boreAngleRad),
    t: 0,
  };

  if (targetXFt <= 0) return prev;

  const maxSteps = 20000; // 10 seconds safety guard
  for (let i = 0; i < maxSteps; i++) {
    const next = rk4Step(prev, dt, bcG1);
    if (next.x >= targetXFt) {
      const frac = (targetXFt - prev.x) / Math.max(next.x - prev.x, 1e-9);
      return {
        x: targetXFt,
        y: prev.y + frac * (next.y - prev.y),
        vx: prev.vx + frac * (next.vx - prev.vx),
        vy: prev.vy + frac * (next.vy - prev.vy),
        t: prev.t + frac * (next.t - prev.t),
      };
    }
    prev = next;
  }
  return prev;
}

/**
 * Solves for the bore elevation angle (radians) that places the bullet at targetOffsetIn
 * at targetDistanceYds.
 */
export function solveTargetOffsetAngle(
  mvFps: number,
  bcG1: number,
  sightHeightIn: number,
  targetDistanceYds: number,
  targetOffsetIn: number
): number {
  const safeMv = Math.max(200, Math.min(4000, mvFps));
  const safeBc = Math.max(0.02, Math.min(2.0, bcG1));
  const safeDistFt = Math.max(1, targetDistanceYds) * 3;
  const sightHeightFt = sightHeightIn / 12;
  const targetYFt = targetOffsetIn / 12;

  const approxTime = safeDistFt / safeMv;
  const approxDrop = 0.5 * GRAVITY_FPS2 * approxTime * approxTime;
  let a0 = Math.atan((sightHeightFt + targetYFt + approxDrop) / safeDistFt);
  let y0 = simulateToDistance(safeMv, safeBc, sightHeightFt, a0, safeDistFt).y - targetYFt;

  let a1 = a0 + 0.0005;
  let y1 = simulateToDistance(safeMv, safeBc, sightHeightFt, a1, safeDistFt).y - targetYFt;

  for (let iter = 0; iter < 12; iter++) {
    if (Math.abs(y1) < 1e-7) return a1;
    const denom = y1 - y0;
    if (Math.abs(denom) < 1e-12) break;
    const a2 = a1 - (y1 * (a1 - a0)) / denom;
    a0 = a1;
    y0 = y1;
    a1 = a2;
    y1 = simulateToDistance(safeMv, safeBc, sightHeightFt, a1, safeDistFt).y - targetYFt;
  }

  return a1;
}

/**
 * Solves for the bore elevation angle (radians) that zeroes the bullet (y = 0) at zeroDistanceYds.
 */
export function solveZeroAngle(
  mvFps: number,
  bcG1: number,
  sightHeightIn: number,
  zeroDistanceYds: number
): number {
  const safeMv = Math.max(200, Math.min(4000, mvFps));
  const safeBc = Math.max(0.02, Math.min(2.0, bcG1));
  const safeZeroFt = Math.max(1, zeroDistanceYds) * 3;
  const sightHeightFt = sightHeightIn / 12;

  // Initial analytic guess (vacuum parabola + sight height)
  const approxTime = safeZeroFt / safeMv;
  const approxDrop = 0.5 * GRAVITY_FPS2 * approxTime * approxTime;
  let a0 = Math.atan((sightHeightFt + approxDrop) / safeZeroFt);
  let y0 = simulateToDistance(safeMv, safeBc, sightHeightFt, a0, safeZeroFt).y;

  let a1 = a0 + 0.0005;
  let y1 = simulateToDistance(safeMv, safeBc, sightHeightFt, a1, safeZeroFt).y;

  // Secant method converges in 2–4 iterations to < 1e-8 ft
  for (let iter = 0; iter < 12; iter++) {
    if (Math.abs(y1) < 1e-7) return a1;
    const denom = y1 - y0;
    if (Math.abs(denom) < 1e-12) break;
    const a2 = a1 - (y1 * (a1 - a0)) / denom;
    a0 = a1;
    y0 = y1;
    a1 = a2;
    y1 = simulateToDistance(safeMv, safeBc, sightHeightFt, a1, safeZeroFt).y;
  }

  return a1;
}

function makeTrajectoryPoint(
  distanceYds: number,
  state: State,
  bulletWeightGr: number
): TrajectoryPoint {
  const poiOffsetIn = state.y * 12;
  const velocityFps = Math.hypot(state.vx, state.vy);
  const energyFtLbs = (bulletWeightGr * velocityFps * velocityFps) / 450240;

  let moa = 0;
  let mrad = 0;
  if (distanceYds > 0.01) {
    // True angular value: 1 MOA = 1.04719755 in at 100 yds; 1 MRAD = 3.6 in at 100 yds
    const rad = Math.atan2(state.y, distanceYds * 3);
    moa = rad * (180 / Math.PI) * 60;
    mrad = rad * 1000;
  }

  return {
    distanceYds,
    poiOffsetIn,
    velocityFps,
    timeSec: state.t,
    energyFtLbs,
    moa,
    mrad,
  };
}

export interface NormalizedBallisticInputs {
  readonly mv: number;
  readonly bc: number;
  readonly hobIn: number;
  readonly weightGr: number;
  readonly zeroYds: number;
  readonly targetYds: number;
  readonly validHoldovers: number[];
  readonly maxHoldover: number;
}

export function normalizeBallisticInputs(config: TargetConfig): NormalizedBallisticInputs {
  const mv = Math.max(200, Math.min(4000, config.muzzleVelocityFps || 1150));
  const bc = Math.max(0.02, Math.min(2.0, config.bcG1 || 0.145));
  const hobIn = Math.max(0.1, Math.min(4.0, config.sightHeightIn || 0.95));
  const weightGr = Math.max(15, Math.min(600, config.bulletWeightGr || 124));
  const zeroYds = Math.max(1, Math.min(200, config.zeroDistanceYds || 15));
  const targetYds =
    config.zeroMode === 'direct'
      ? zeroYds
      : Math.max(1, Math.min(200, getShootingDistanceYds(config)));
  const validHoldovers = config.holdoverDistancesYds.filter(
    (d) => Number.isFinite(d) && d > 0 && d <= 250
  );
  const maxHoldover = validHoldovers.reduce((m, d) => Math.max(m, d), 0);
  return { mv, bc, hobIn, weightGr, zeroYds, targetYds, validHoldovers, maxHoldover };
}

export function buildCurveDistancesYds(
  axis: ChartDistanceAxis,
  units: UnitSystem
): number[] {
  const distances: number[] = [];
  for (let dDisp = 0; dDisp <= axis.maxDistDisplay; dDisp += axis.sampleStepDisplay) {
    distances.push(units === 'metric' ? metersToYds(dDisp) : dDisp);
  }
  return distances;
}

export function computeMaxOrdinateIn(
  mvFps: number,
  bcG1: number,
  sightHeightIn: number,
  boreAngleRad: number,
  maxDistYds: number
): number {
  const dt = 0.0005;
  const maxDistFt = maxDistYds * 3;
  let prev: State = {
    x: 0,
    y: -sightHeightIn / 12,
    vx: mvFps * Math.cos(boreAngleRad),
    vy: mvFps * Math.sin(boreAngleRad),
    t: 0,
  };
  let maxOrdinateIn = -Infinity;
  const maxSteps = 25000;
  for (let step = 0; step < maxSteps; step++) {
    const next = rk4Step(prev, dt, bcG1);
    const nextIn = next.y * 12;
    if (nextIn > maxOrdinateIn) {
      maxOrdinateIn = nextIn;
    }
    if (next.x >= maxDistFt || next.y < prev.y) {
      break;
    }
    prev = next;
  }
  return Number.isFinite(maxOrdinateIn) ? Math.max(0, maxOrdinateIn) : 0;
}

export interface SimulatedTrajectoryResult {
  readonly pointByDist: Map<number, TrajectoryPoint>;
  readonly curve: TrajectoryPoint[];
  readonly maxOrdinateIn: number;
  readonly maxOrdinateDistYds: number;
  readonly secondaryZeroYds: number | null;
}

export function simulateTrajectoryForAngle(params: {
  mvFps: number;
  bcG1: number;
  sightHeightIn: number;
  bulletWeightGr: number;
  boreAngleRad: number;
  zeroDistanceYds?: number;
  curveDistancesYds: readonly number[];
  extraSampleDistancesYds?: readonly number[];
}): SimulatedTrajectoryResult {
  const {
    mvFps,
    bcG1,
    sightHeightIn,
    bulletWeightGr,
    boreAngleRad,
    zeroDistanceYds,
    curveDistancesYds,
    extraSampleDistancesYds = [],
  } = params;

  const hobFt = sightHeightIn / 12;
  const sampleSet = new Set<number>(curveDistancesYds);
  for (const d of extraSampleDistancesYds) {
    sampleSet.add(d);
  }

  const sortedDists = Array.from(sampleSet).sort((a, b) => a - b);
  const pointByDist = new Map<number, TrajectoryPoint>();

  const dt = 0.0005;
  let prev: State = {
    x: 0,
    y: -hobFt,
    vx: mvFps * Math.cos(boreAngleRad),
    vy: mvFps * Math.sin(boreAngleRad),
    t: 0,
  };

  let idx = 0;
  while (idx < sortedDists.length && sortedDists[idx] <= 0) {
    pointByDist.set(sortedDists[idx], makeTrajectoryPoint(0, prev, bulletWeightGr));
    idx++;
  }

  let maxOrdinateIn = -Infinity;
  let maxOrdinateDistYds = 0;
  let secondaryZeroYds: number | null = null;

  const maxSteps = 25000;
  for (let step = 0; step < maxSteps && idx < sortedDists.length; step++) {
    const next = rk4Step(prev, dt, bcG1);

    const nextIn = next.y * 12;
    if (nextIn > maxOrdinateIn) {
      maxOrdinateIn = nextIn;
      maxOrdinateDistYds = next.x / 3;
    }

    if (
      zeroDistanceYds !== undefined &&
      ((prev.y < 0 && next.y >= 0) || (prev.y > 0 && next.y <= 0))
    ) {
      const frac = -prev.y / (next.y - prev.y);
      const crossYds = (prev.x + frac * (next.x - prev.x)) / 3;
      if (Math.abs(crossYds - zeroDistanceYds) > 1.0 && crossYds > 0.5) {
        secondaryZeroYds = Math.round(crossYds * 10) / 10;
      }
    }

    while (idx < sortedDists.length && next.x >= sortedDists[idx] * 3) {
      const targetFt = sortedDists[idx] * 3;
      const frac = (targetFt - prev.x) / Math.max(next.x - prev.x, 1e-9);
      const interp: State = {
        x: targetFt,
        y: prev.y + frac * (next.y - prev.y),
        vx: prev.vx + frac * (next.vx - prev.vx),
        vy: prev.vy + frac * (next.vy - prev.vy),
        t: prev.t + frac * (next.t - prev.t),
      };
      pointByDist.set(
        sortedDists[idx],
        makeTrajectoryPoint(sortedDists[idx], interp, bulletWeightGr)
      );
      idx++;
    }
    prev = next;
  }

  const curve: TrajectoryPoint[] = [];
  for (const dYds of curveDistancesYds) {
    const pt = pointByDist.get(dYds);
    if (pt) curve.push(pt);
  }

  return {
    pointByDist,
    curve,
    maxOrdinateIn: Number.isFinite(maxOrdinateIn) ? Math.max(0, maxOrdinateIn) : 0,
    maxOrdinateDistYds: Math.round(maxOrdinateDistYds * 10) / 10,
    secondaryZeroYds,
  };
}

/**
 * Returns true when at least one measured-shift offset axis holds a finite numeric value.
 */
export function hasActiveMeasuredShift(
  config: Pick<TargetConfig, 'altMeasuredElevIn' | 'altMeasuredWindIn'>
): boolean {
  return (
    (typeof config.altMeasuredElevIn === 'number' && Number.isFinite(config.altMeasuredElevIn)) ||
    (typeof config.altMeasuredWindIn === 'number' && Number.isFinite(config.altMeasuredWindIn))
  );
}

/**
 * Classifies whether projecting a single-distance measured shift to `distYds` is extrapolated,
 * applying a 0.05 yd tolerance so Metric integer conversions stay invariant across unit toggles.
 */
export function isDistanceExtrapolated(distYds: number, testDistYds: number): boolean {
  if (testDistYds < 9.95) {
    return distYds > testDistYds + 0.05;
  }
  return distYds > 2 * testDistYds + 0.05;
}

function normalizeClicks(raw: number): number {
  const rounded = Math.round(raw * 10) / 10;
  return Math.abs(rounded) < 0.05 ? 0 : rounded;
}

function makeWindageMetrics(
  distanceYds: number,
  obsWindIn: number,
  testDistYds: number | null
): { windageOffsetIn: number; windageMoa: number; windageMrad: number } {
  if (!testDistYds || testDistYds <= 0 || Math.abs(obsWindIn) < 1e-9) {
    return { windageOffsetIn: 0, windageMoa: 0, windageMrad: 0 };
  }
  const windageOffsetIn = (obsWindIn * distanceYds) / testDistYds;
  if (distanceYds <= 0.01) {
    return { windageOffsetIn, windageMoa: 0, windageMrad: 0 };
  }
  const rad = Math.atan2(windageOffsetIn / 12, distanceYds * 3);
  return {
    windageOffsetIn,
    windageMoa: rad * (180 / Math.PI) * 60,
    windageMrad: rad * 1000,
  };
}

/**
 * Computes full ballistic solution, dense trajectory curve, offset zeroing value, and holdovers.
 */
export function solveBallistics(config: TargetConfig): BallisticSolution {
  const { mv, bc, hobIn, weightGr, zeroYds, targetYds, validHoldovers, maxHoldover } =
    normalizeBallisticInputs(config);
  const hobFt = hobIn / 12;

  const boreAngleRad = solveZeroAngle(mv, bc, hobIn, zeroYds);

  const isAltAmmo = config.zeroMode === 'alt-ammo';
  const hasMeasured = isAltAmmo && hasActiveMeasuredShift(config);
  const testDistYds = hasMeasured
    ? Math.max(
        3,
        Math.min(
          200,
          Number.isFinite(config.altTestDistanceYds)
            ? config.altTestDistanceYds!
            : DEFAULT_ALT_AMMO_FIELDS.altTestDistanceYds
        )
      )
    : null;

  const chartAxis = computeChartDistanceAxis(
    Math.max(maxHoldover, zeroYds, targetYds, testDistYds ?? 0),
    config.units
  );

  const curveGridYds = buildCurveDistancesYds(chartAxis, config.units);
  const extraSampleDistancesYds = [
    zeroYds,
    targetYds,
    ...(testDistYds !== null ? [testDistYds] : []),
    ...validHoldovers,
  ];

  const { pointByDist, curve, maxOrdinateIn, maxOrdinateDistYds, secondaryZeroYds } =
    simulateTrajectoryForAngle({
      mvFps: mv,
      bcG1: bc,
      sightHeightIn: hobIn,
      bulletWeightGr: weightGr,
      boreAngleRad,
      zeroDistanceYds: zeroYds,
      curveDistancesYds: curveGridYds,
      extraSampleDistancesYds,
    });

  const clickOption = findClickOption(config.clickValueId);
  const hasClicks = Boolean(clickOption && clickOption.valuePerClick > 0);

  // Build holdover rows sorted by distance
  const uniqueHoldovers = Array.from(new Set(validHoldovers)).sort((a, b) => a - b);

  const holdovers: HoldoverRow[] = uniqueHoldovers.map((d) => {
    const pt =
      pointByDist.get(d) ??
      makeTrajectoryPoint(d, simulateToDistance(mv, bc, hobFt, boreAngleRad, d * 3), weightGr);

    let clicksToZero: number | null = null;
    if (hasClicks && clickOption) {
      const angularVal = clickOption.unit === 'moa' ? pt.moa : pt.mrad;
      // Negative POI means you dial UP (+clicks), positive POI means dial DOWN (-clicks)
      clicksToZero = normalizeClicks(-angularVal / clickOption.valuePerClick);
    }

    return {
      ...pt,
      isZeroDistance: Math.abs(d - zeroYds) < 0.15,
      isTargetDistance: config.zeroMode === 'offset' && Math.abs(d - targetYds) < 0.15,
      clicksToZero,
    };
  });

  // Grid square physical size: 1.00" for Imperial, 25 mm (0.98425") for Metric
  const gridSquareSizeIn = config.units === 'metric' ? 25 / 25.4 : 1.0;

  // Clicks required to move POI by 1 grid square at the shooting target distance
  let clicksPerGridSquare: number | null = null;
  if (hasClicks && clickOption && targetYds > 0) {
    const radPerSquare = Math.atan2(gridSquareSizeIn / 12, targetYds * 3);
    const angularPerSquare =
      clickOption.unit === 'moa'
        ? radPerSquare * (180 / Math.PI) * 60
        : radPerSquare * 1000;
    clicksPerGridSquare = Math.round((angularPerSquare / clickOption.valuePerClick) * 10) / 10;
  }

  let altSolution: AltAmmoSolution | undefined;
  let targetOffsetIn = 0;

  if (isAltAmmo) {
    const altMv = Math.max(
      200,
      Math.min(4000, config.altMuzzleVelocityFps || DEFAULT_ALT_AMMO_FIELDS.altMuzzleVelocityFps)
    );
    const altBc = Math.max(0.02, Math.min(2.0, config.altBcG1 || DEFAULT_ALT_AMMO_FIELDS.altBcG1));
    const altWeightGr = Math.max(
      15,
      Math.min(600, config.altBulletWeightGr || DEFAULT_ALT_AMMO_FIELDS.altBulletWeightGr)
    );
    const obsElevIn =
      hasMeasured && typeof config.altMeasuredElevIn === 'number' && Number.isFinite(config.altMeasuredElevIn)
        ? config.altMeasuredElevIn
        : 0;
    const obsWindIn =
      hasMeasured && typeof config.altMeasuredWindIn === 'number' && Number.isFinite(config.altMeasuredWindIn)
        ? config.altMeasuredWindIn
        : 0;

    const altBoreAngleRad =
      hasMeasured && testDistYds !== null
        ? solveTargetOffsetAngle(altMv, altBc, hobIn, testDistYds, obsElevIn)
        : boreAngleRad;

    const altSim = simulateTrajectoryForAngle({
      mvFps: altMv,
      bcG1: altBc,
      sightHeightIn: hobIn,
      bulletWeightGr: altWeightGr,
      boreAngleRad: altBoreAngleRad,
      zeroDistanceYds: 0,
      curveDistancesYds: curveGridYds,
      extraSampleDistancesYds,
    });

    const altCurve: AltTrajectoryPoint[] = altSim.curve.map((pt) => ({
      ...pt,
      ...makeWindageMetrics(pt.distanceYds, obsWindIn, testDistYds),
    }));

    const altHoldovers: AltHoldoverRow[] = uniqueHoldovers.map((d) => {
      const pt =
        altSim.pointByDist.get(d) ??
        makeTrajectoryPoint(d, simulateToDistance(altMv, altBc, hobFt, altBoreAngleRad, d * 3), altWeightGr);
      const wind = makeWindageMetrics(d, obsWindIn, testDistYds);
      const isExtrapolated =
        hasMeasured && testDistYds !== null ? isDistanceExtrapolated(d, testDistYds) : false;

      let clicksToZero: number | null = null;
      let windageClicksToZero: number | null = null;
      if (hasMeasured && hasClicks && clickOption) {
        const elevAng = clickOption.unit === 'moa' ? pt.moa : pt.mrad;
        const windAng = clickOption.unit === 'moa' ? wind.windageMoa : wind.windageMrad;
        clicksToZero = normalizeClicks(-elevAng / clickOption.valuePerClick);
        windageClicksToZero = normalizeClicks(-windAng / clickOption.valuePerClick);
      }

      return {
        ...pt,
        ...wind,
        isZeroDistance: Math.abs(d - zeroYds) < 0.15,
        isTargetDistance: Math.abs(d - targetYds) < 0.15,
        clicksToZero,
        windageClicksToZero,
        isExtrapolated,
      };
    });

    const shootPt =
      altSim.pointByDist.get(targetYds) ??
      makeTrajectoryPoint(
        targetYds,
        simulateToDistance(altMv, altBc, hobFt, altBoreAngleRad, targetYds * 3),
        altWeightGr
      );
    const shootWind = makeWindageMetrics(targetYds, obsWindIn, testDistYds);
    const shootingExtrapolated =
      hasMeasured && testDistYds !== null ? isDistanceExtrapolated(targetYds, testDistYds) : false;

    let shootingElevClicks: number | null = null;
    let shootingWindClicks: number | null = null;
    let rtzElevClicks: number | null = null;
    let rtzWindClicks: number | null = null;
    if (hasMeasured && hasClicks && clickOption) {
      const elevAng = clickOption.unit === 'moa' ? shootPt.moa : shootPt.mrad;
      const windAng = clickOption.unit === 'moa' ? shootWind.windageMoa : shootWind.windageMrad;
      shootingElevClicks = normalizeClicks(-elevAng / clickOption.valuePerClick);
      shootingWindClicks = normalizeClicks(-windAng / clickOption.valuePerClick);
      rtzElevClicks = normalizeClicks(-shootingElevClicks);
      rtzWindClicks = normalizeClicks(-shootingWindClicks);
    }

    targetOffsetIn = shootPt.poiOffsetIn;
    altSolution = {
      basis: !hasMeasured ? 'pure-g1' : shootingExtrapolated ? 'extrapolated' : 'measured',
      hasMeasuredShift: hasMeasured,
      testDistanceYds: testDistYds,
      shootingDistanceYds: targetYds,
      shootingPoiOffsetIn: shootPt.poiOffsetIn,
      shootingWindageOffsetIn: shootWind.windageOffsetIn,
      shootingElevClicks,
      shootingWindClicks,
      rtzElevClicks,
      rtzWindClicks,
      shootingExtrapolated,
      zeroCurve: curve,
      altCurve,
      altHoldovers,
      altMaxOrdinateIn: altSim.maxOrdinateIn,
      altMaxOrdinateDistYds: altSim.maxOrdinateDistYds,
      altSecondaryZeroYds: altSim.secondaryZeroYds,
    };
  } else {
    const targetPoint = pointByDist.get(targetYds);
    targetOffsetIn = config.zeroMode === 'offset' && targetPoint ? targetPoint.poiOffsetIn : 0;
  }

  return {
    boreAngleRad,
    targetOffsetIn,
    maxOrdinateIn: Number.isFinite(maxOrdinateIn) ? Math.max(0, maxOrdinateIn) : 0,
    maxOrdinateDistYds: Math.round(maxOrdinateDistYds * 10) / 10,
    secondaryZeroYds,
    curve,
    holdovers,
    clicksPerGridSquare,
    gridSquareSizeIn,
    altSolution,
  };
}
