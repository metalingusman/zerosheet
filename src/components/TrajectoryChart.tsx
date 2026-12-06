import { useMemo, useState } from 'react';
import { Crosshair } from 'lucide-react';
import type {
  AltTrajectoryPoint,
  BallisticSolution,
  TargetConfig,
  TrajectoryPoint,
} from '../types/target';
import { computeChartDistanceAxis } from '../lib/displayScale';
import {
  getMpbrToleranceOptions,
  solveMpbrAdvisor,
  type MpbrToleranceId,
} from '../lib/mpbr';
import { resolveClickGridForConfig } from '../lib/targetTemplates';
import {
  formatDistance,
  formatDistanceShort,
  formatExactLength,
  formatHoldInstruction,
  formatSignedHorizontalOffset,
  formatSignedOffset,
  formatVelocity,
  inToCm,
} from '../lib/units';

interface TrajectoryChartProps {
  config: TargetConfig;
  solution: BallisticSolution;
  onApplyZero?: (patch: Partial<TargetConfig>, announcement: string) => void;
}

export function TrajectoryChart({ config, solution, onApplyZero }: TrajectoryChartProps) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [mpbrEnabled, setMpbrEnabled] = useState(false);
  const [mpbrToleranceId, setMpbrToleranceId] = useState<MpbrToleranceId>('standard');

  const altSol = config.zeroMode === 'alt-ammo' ? solution.altSolution : undefined;
  const isAltAmmo = altSol !== undefined;

  const mpbr = useMemo(() => {
    if (!mpbrEnabled || isAltAmmo) return null;
    return solveMpbrAdvisor(config, mpbrToleranceId, solution.boreAngleRad);
  }, [mpbrEnabled, isAltAmmo, config, mpbrToleranceId, solution.boreAngleRad]);

  const toChartY = (offsetIn: number) =>
    config.units === 'metric' ? inToCm(offsetIn) : offsetIn;

  const chartData = useMemo(() => {
    const pts: readonly (TrajectoryPoint | AltTrajectoryPoint)[] = isAltAmmo
      ? altSol.altCurve
      : mpbr
        ? mpbr.activeExtendedCurve
        : solution.curve;
    if (pts.length < 2) return null;

    const zeroComparisonPts = isAltAmmo ? altSol.zeroCurve : [];
    const furthestActive = Math.max(
      pts[pts.length - 1].distanceYds,
      config.zeroDistanceYds,
      config.zeroMode === 'offset' ? config.targetDistanceYds : 0,
      isAltAmmo ? altSol.shootingDistanceYds : 0,
      isAltAmmo && altSol.testDistanceYds ? altSol.testDistanceYds : 0,
    );

    const axis = mpbr
      ? mpbr.extendedAxis
      : computeChartDistanceAxis(furthestActive, config.units);
    const maxDist = axis.maxDistYds;
    const rawOffsets = pts.map((p) => toChartY(p.poiOffsetIn));
    const zeroOffsets = zeroComparisonPts.map((p) => toChartY(p.poiOffsetIn));
    const recOffsets =
      mpbr && !mpbr.isAtRecommendedZero
        ? mpbr.recommendedCurve.map((p) => toChartY(p.poiOffsetIn))
        : [];
    const tolBounds = mpbr
      ? [-mpbr.tolerance.toleranceChartUnit, mpbr.tolerance.toleranceChartUnit]
      : [];

    const minVal = Math.min(...rawOffsets, ...zeroOffsets, ...recOffsets, ...tolBounds, -1);
    const maxVal = Math.max(...rawOffsets, ...zeroOffsets, ...recOffsets, ...tolBounds, 1);
    const pad = Math.max(0.5, (maxVal - minVal) * 0.15);
    const yMin = Math.floor((minVal - pad) * 2) / 2;
    const yMax = Math.ceil((maxVal + pad) * 2) / 2;

    const width = 680;
    const height = 240;
    const padL = 54;
    const padR = 20;
    const padT = 18;
    const padB = 34;
    const plotW = width - padL - padR;
    const plotH = height - padT - padB;

    const xOf = (d: number) => padL + (d / maxDist) * plotW;
    const yOf = (val: number) => padT + ((yMax - val) / Math.max(yMax - yMin, 0.1)) * plotH;

    const toPathD = (curvePts: readonly TrajectoryPoint[]) =>
      curvePts
        .map((p, i) => {
          const val = toChartY(p.poiOffsetIn);
          return `${i === 0 ? 'M' : 'L'} ${xOf(p.distanceYds).toFixed(1)} ${yOf(val).toFixed(1)}`;
        })
        .join(' ');

    const pathD = toPathD(pts);
    const zeroPathD =
      isAltAmmo && zeroComparisonPts.length >= 2 ? toPathD(zeroComparisonPts) : null;
    const recPathD =
      mpbr && !mpbr.isAtRecommendedZero && mpbr.recommendedCurve.length >= 2
        ? toPathD(mpbr.recommendedCurve)
        : null;

    // Nice Y-axis grid ticks
    const ySpan = yMax - yMin;
    const yStep = ySpan > 20 ? 5 : ySpan > 10 ? 2 : ySpan > 4 ? 1 : 0.5;
    const yTicks: number[] = [];
    for (let y = Math.ceil(yMin / yStep) * yStep; y <= yMax + 1e-6; y += yStep) {
      yTicks.push(Math.round(y * 100) / 100);
    }

    const xTicks = axis.ticks;

    return {
      pts,
      zeroComparisonPts,
      maxDist,
      yMin,
      yMax,
      width,
      height,
      padL,
      padR,
      padT,
      padB,
      plotW,
      plotH,
      xOf,
      yOf,
      pathD,
      zeroPathD,
      recPathD,
      yTicks,
      xTicks,
    };
  }, [
    isAltAmmo,
    altSol,
    mpbr,
    solution.curve,
    config.units,
    config.zeroDistanceYds,
    config.zeroMode,
    config.targetDistanceYds,
  ]);

  const { clickGrid, clickGridSizeLabel } = useMemo(() => {
    const { clickGrid: grid } = resolveClickGridForConfig(config);
    return {
      clickGrid: grid,
      clickGridSizeLabel: grid ? formatExactLength(grid.gridStepIn, config.units) : null,
    };
  }, [
    config.templateId,
    config.clickValueId,
    config.zeroMode,
    config.targetDistanceYds,
    config.altTargetDistanceYds,
    config.zeroDistanceYds,
    config.units,
  ]);

  if (!chartData) return null;

  const anchorDistYds = isAltAmmo ? altSol.shootingDistanceYds : config.zeroDistanceYds;
  const activePoint =
    hoveredIdx !== null && chartData.pts[hoveredIdx]
      ? chartData.pts[hoveredIdx]
      : chartData.pts.reduce((best, p) =>
          Math.abs(p.distanceYds - anchorDistYds) < Math.abs(best.distanceYds - anchorDistYds)
            ? p
            : best,
        );

  const matchingZeroPoint =
    isAltAmmo && chartData.zeroComparisonPts.length > 0
      ? chartData.zeroComparisonPts.reduce((best, p) =>
          Math.abs(p.distanceYds - activePoint.distanceYds) <
          Math.abs(best.distanceYds - activePoint.distanceYds)
            ? p
            : best,
        )
      : null;

  const activeAltWindageIn = isAltAmmo
    ? (activePoint as AltTrajectoryPoint).windageOffsetIn
    : 0;

  const activeVal = toChartY(activePoint.poiOffsetIn);
  const hold = formatHoldInstruction(activePoint.poiOffsetIn, config.units);

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = ((e.clientX - rect.left) / rect.width) * chartData.width;
    const dist =
      ((relX - chartData.padL) / chartData.plotW) * chartData.maxDist;
    const clamped = Math.max(0, Math.min(chartData.maxDist, dist));
    let best = 0;
    let bestDiff = Infinity;
    chartData.pts.forEach((p, idx) => {
      const diff = Math.abs(p.distanceYds - clamped);
      if (diff < bestDiff) {
        bestDiff = diff;
        best = idx;
      }
    });
    setHoveredIdx(best);
  };

  const zeroX = chartData.xOf(config.zeroDistanceYds);
  const zeroY = chartData.yOf(0);
  const offsetTargetVal = toChartY(
    isAltAmmo ? altSol.shootingPoiOffsetIn : solution.targetOffsetIn,
  );
  const targetMarkerDist = isAltAmmo ? altSol.shootingDistanceYds : config.targetDistanceYds;
  const offsetX = chartData.xOf(targetMarkerDist);
  const offsetY = chartData.yOf(offsetTargetVal);
  const unitSuffix = config.units === 'metric' ? 'cm' : '"';

  const testMarker =
    isAltAmmo && altSol.hasMeasuredShift && altSol.testDistanceYds !== null
      ? (() => {
          const testDist = altSol.testDistanceYds!;
          const pt = chartData.pts.reduce((best, p) =>
            Math.abs(p.distanceYds - testDist) < Math.abs(best.distanceYds - testDist) ? p : best,
          );
          return {
            distYds: testDist,
            x: chartData.xOf(testDist),
            y: chartData.yOf(toChartY(pt.poiOffsetIn)),
          };
        })()
      : null;

  const targetCloseToZero = Math.abs(offsetX - zeroX) < 52 && Math.abs(offsetY - zeroY) < 22;
  const testCloseToTarget =
    testMarker !== null &&
    Math.abs(testMarker.x - offsetX) < 48 &&
    Math.abs(testMarker.y - offsetY) < 22;
  const testCloseToZero =
    testMarker !== null &&
    Math.abs(testMarker.x - zeroX) < 48 &&
    Math.abs(testMarker.y - zeroY) < 22;

  const toleranceOptions = getMpbrToleranceOptions(config.units);
  const statsMaxOrdinateIn = isAltAmmo
    ? altSol.altMaxOrdinateIn
    : mpbr
      ? mpbr.activeMaxOrdinateIn
      : solution.maxOrdinateIn;
  const statsMaxOrdinateDistYds = isAltAmmo
    ? altSol.altMaxOrdinateDistYds
    : mpbr
      ? mpbr.activeMaxOrdinateDistYds
      : solution.maxOrdinateDistYds;
  const statsSecondaryZeroYds = isAltAmmo
    ? altSol.altSecondaryZeroYds
    : mpbr
      ? mpbr.activeSecondaryZeroYds
      : solution.secondaryZeroYds;

  return (
    <section
      aria-labelledby="trajectory-heading"
      className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs"
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 id="trajectory-heading" className="text-sm font-semibold text-slate-900">
            Bullet Trajectory vs. Line of Sight
          </h2>
          <p className="text-xs text-slate-500">
            Move pointer over the curve to inspect exact POI offset &amp; holdover at any distance.
          </p>
        </div>

        {/* Live inspector readout */}
        <div className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs">
          <span className="font-semibold text-slate-900">
            {formatDistance(activePoint.distanceYds, config.units)}
          </span>
          <span className="text-slate-300">|</span>
          {isAltAmmo && matchingZeroPoint ? (
            <>
              <span className="font-mono text-slate-600">
                Zeroed {formatSignedOffset(matchingZeroPoint.poiOffsetIn, config.units)}
              </span>
              <span className="text-slate-300">|</span>
              <span className="font-mono font-medium text-cyan-900">
                Alt {formatSignedOffset(activePoint.poiOffsetIn, config.units)}
                {Math.abs(activeAltWindageIn) >= 0.02
                  ? ` (${formatSignedHorizontalOffset(activeAltWindageIn, config.units)})`
                  : ''}
              </span>
            </>
          ) : (
            <span className="font-mono font-medium text-slate-800">
              POI {formatSignedOffset(activePoint.poiOffsetIn, config.units)}
            </span>
          )}
          <span className="text-slate-300">|</span>
          <span
            className={
              hold.direction === 'dead-on'
                ? 'font-semibold text-emerald-700'
                : hold.direction === 'hold-high'
                  ? 'font-semibold text-amber-700'
                  : 'font-semibold text-cyan-700'
            }
          >
            {hold.shortText}
          </span>
          <span className="hidden text-slate-300 sm:inline">|</span>
          <span className="hidden font-mono text-slate-600 sm:inline">
            {formatVelocity(activePoint.velocityFps, config.units)}
          </span>
        </div>
      </div>

      {isAltAmmo ? (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50/80 px-3 py-2 text-xs">
          <div className="flex flex-wrap items-center gap-4">
            <span className="inline-flex items-center gap-1.5 font-medium text-slate-800">
              <span className="inline-block h-0.5 w-5 bg-cyan-600" aria-hidden="true" />
              Alt Load ({altSol.altCurve[0] ? formatVelocity(altSol.altCurve[0].velocityFps, config.units) : ''})
            </span>
            <span className="inline-flex items-center gap-1.5 font-medium text-slate-600">
              <span className="inline-block w-5 border-t-2 border-dashed border-slate-500" aria-hidden="true" />
              Zeroed Load ({formatDistanceShort(config.zeroDistanceYds, config.units)} primary)
            </span>
          </div>
          <span className="rounded bg-white px-2 py-0.5 text-[11px] font-semibold text-slate-700 ring-1 ring-slate-200">
            {altSol.basis === 'pure-g1'
              ? 'Pure G1 Vertical'
              : altSol.shootingExtrapolated
                ? 'Measured + Extrapolated'
                : 'Measured Shift Applied'}
          </span>
        </div>
      ) : (
      <div className="mb-3 rounded-lg border border-slate-200 bg-slate-50/80 px-3 py-2 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              aria-pressed={mpbrEnabled}
              onClick={() => setMpbrEnabled((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-semibold transition-colors ${
                mpbrEnabled
                  ? 'border-emerald-700 bg-emerald-700 text-white'
                  : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
              }`}
            >
              <Crosshair className="h-3.5 w-3.5" aria-hidden="true" />
              MPBR Zero Advisor: {mpbrEnabled ? 'On' : 'Off'}
            </button>

            {mpbrEnabled && (
              <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Vital-zone corridor tolerance">
                <span className="mr-1 text-[11px] font-medium text-slate-600">Corridor:</span>
                {toleranceOptions.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={mpbrToleranceId === opt.id}
                    onClick={() => setMpbrToleranceId(opt.id)}
                    className={`rounded-md border px-2 py-0.5 text-[11px] font-semibold ${
                      mpbrToleranceId === opt.id
                        ? 'border-emerald-700 bg-emerald-50 text-emerald-900'
                        : 'border-slate-300 bg-white text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          {mpbrEnabled && mpbr && (
            <button
              type="button"
              disabled={mpbr.isAtRecommendedZero || !onApplyZero}
              onClick={() => onApplyZero?.(mpbr.applyPatch, mpbr.applyAnnouncement)}
              className="inline-flex items-center rounded-md bg-emerald-700 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-800 disabled:cursor-default disabled:bg-slate-200 disabled:text-slate-600"
            >
              {mpbr.applyLabel}
            </button>
          )}
        </div>

        {mpbrEnabled && mpbr && (
          <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-slate-200/80 pt-2 text-[11px] text-slate-700">
            <div>
              <span className="font-semibold text-slate-900">
                Active ({formatDistanceShort(config.zeroDistanceYds, config.units)}):
              </span>{' '}
              {mpbr.activeSpan ? (
                <span className="font-mono">
                  {formatDistance(mpbr.activeSpan.nearYds, config.units)} ..{' '}
                  {formatDistance(mpbr.activeSpan.farYds, config.units)}
                </span>
              ) : (
                <span>Outside corridor</span>
              )}
              {mpbr.activeSpan?.cappedByOvershoot && (
                <span className="ml-1.5 inline-flex items-center rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-900">
                  capped by +{mpbr.tolerance.label.replace(/^±/, '')} overshoot
                </span>
              )}
            </div>

            <div>
              <span className="font-semibold text-emerald-800">
                Recommended near zero ({formatDistance(mpbr.recommendedZeroYds, config.units)}):
              </span>{' '}
              <span className="font-mono">
                {formatDistance(mpbr.recommendedSpan.nearYds, config.units)} ..{' '}
                {formatDistance(mpbr.recommendedSpan.farYds, config.units)}
              </span>
              {mpbr.recommendedFarZeroYds !== null && (
                <span className="ml-1.5 text-slate-500">
                  (far zero ~{formatDistance(mpbr.recommendedFarZeroYds, config.units)})
                </span>
              )}
            </div>
          </div>
        )}
      </div>
      )}

      <svg
        viewBox={`0 0 ${chartData.width} ${chartData.height}`}
        className="w-full touch-none select-none"
        onPointerMove={handlePointerMove}
        onPointerLeave={() => setHoveredIdx(null)}
        role="img"
        aria-label="Ballistic trajectory curve comparing bullet path against line of sight"
      >
        <defs>
          <clipPath id="trajectory-plot-clip">
            <rect
              x={chartData.padL}
              y={chartData.padT}
              width={chartData.plotW}
              height={chartData.plotH}
            />
          </clipPath>
        </defs>

        {/* Horizontal gridlines */}
        {chartData.yTicks.map((yt) => {
          const y = chartData.yOf(yt);
          const isZeroLine = Math.abs(yt) < 1e-5;
          return (
            <g key={`yt-${yt}`}>
              <line
                x1={chartData.padL}
                y1={y}
                x2={chartData.width - chartData.padR}
                y2={y}
                stroke={isZeroLine ? '#0f172a' : '#e2e8f0'}
                strokeWidth={isZeroLine ? 1.4 : 1}
                strokeDasharray={isZeroLine ? '5 4' : undefined}
              />
              <text
                x={chartData.padL - 8}
                y={y + 3.5}
                textAnchor="end"
                fontSize={10.5}
                fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                fill={isZeroLine ? '#0f172a' : '#64748b'}
                fontWeight={isZeroLine ? 700 : 400}
              >
                {yt > 0 ? `+${yt}` : yt}
                {unitSuffix}
              </text>
            </g>
          );
        })}

        {/* Vertical gridlines */}
        {chartData.xTicks.map((xt) => {
          const x = chartData.xOf(xt.distanceYds);
          return (
            <g key={`xt-${xt.displayValue}`}>
              <line
                x1={x}
                y1={chartData.padT}
                x2={x}
                y2={chartData.height - chartData.padB}
                stroke="#f1f5f9"
                strokeWidth={1}
              />
              <text
                x={x}
                y={chartData.height - 12}
                textAnchor="middle"
                fontSize={10.5}
                fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                fill="#64748b"
              >
                {xt.label}
              </text>
            </g>
          );
        })}

        {/* Line of sight label */}
        <text
          x={chartData.width - chartData.padR - 4}
          y={zeroY - 5}
          textAnchor="end"
          fontSize={9.5}
          fontWeight={600}
          fill="#475569"
        >
          LINE OF SIGHT (POA)
        </text>

        <g clipPath="url(#trajectory-plot-clip)">
          {mpbr && (
            <g data-mpbr-corridor={mpbr.tolerance.id}>
              <rect
                x={chartData.padL}
                y={chartData.yOf(mpbr.tolerance.toleranceChartUnit)}
                width={chartData.plotW}
                height={Math.max(
                  0,
                  chartData.yOf(-mpbr.tolerance.toleranceChartUnit) -
                    chartData.yOf(mpbr.tolerance.toleranceChartUnit)
                )}
                fill="rgba(16, 185, 129, 0.12)"
              />
              <line
                x1={chartData.padL}
                y1={chartData.yOf(mpbr.tolerance.toleranceChartUnit)}
                x2={chartData.width - chartData.padR}
                y2={chartData.yOf(mpbr.tolerance.toleranceChartUnit)}
                stroke="#059669"
                strokeWidth={1}
                strokeDasharray="4 4"
                opacity={0.7}
              />
              <line
                x1={chartData.padL}
                y1={chartData.yOf(-mpbr.tolerance.toleranceChartUnit)}
                x2={chartData.width - chartData.padR}
                y2={chartData.yOf(-mpbr.tolerance.toleranceChartUnit)}
                stroke="#059669"
                strokeWidth={1}
                strokeDasharray="4 4"
                opacity={0.7}
              />
            </g>
          )}

          {chartData.zeroPathD && (
            <path
              data-zeroed-comparison-curve="true"
              d={chartData.zeroPathD}
              fill="none"
              stroke="#64748b"
              strokeWidth={1.8}
              strokeDasharray="5 4"
              strokeLinejoin="round"
              opacity={0.75}
            />
          )}

          {chartData.recPathD && (
            <path
              data-mpbr-preview-curve="true"
              d={chartData.recPathD}
              fill="none"
              stroke="#059669"
              strokeWidth={2}
              strokeDasharray="6 4"
              strokeLinejoin="round"
              opacity={0.8}
            />
          )}

          {/* Trajectory curve */}
          <path
            d={chartData.pathD}
            fill="none"
            stroke="#0891b2"
            strokeWidth={2.5}
            strokeLinejoin="round"
          />
        </g>

        {/* Zero distance marker */}
        <g>
          <circle
            cx={zeroX}
            cy={zeroY}
            r={5}
            fill={isAltAmmo ? '#475569' : '#059669'}
            stroke="#ffffff"
            strokeWidth={1.8}
          />
          <text
            x={zeroX}
            y={zeroY - 10}
            textAnchor="middle"
            fontSize={10}
            fontWeight={700}
            fill={isAltAmmo ? '#334155' : '#047857'}
          >
            {isAltAmmo ? 'Primary Zero' : 'Zero'} ({formatDistanceShort(config.zeroDistanceYds, config.units)})
          </text>
        </g>

        {/* Offset / Alt Ammo target distance marker */}
        {((config.zeroMode === 'offset' &&
          Math.abs(config.targetDistanceYds - config.zeroDistanceYds) > 0.1) ||
          isAltAmmo) && (
          <g>
            <circle
              cx={offsetX}
              cy={offsetY}
              r={5}
              fill="#d97706"
              stroke="#ffffff"
              strokeWidth={1.8}
            />
            <text
              x={offsetX}
              y={targetCloseToZero ? offsetY + 18 : offsetY + 16}
              textAnchor="middle"
              fontSize={10}
              fontWeight={700}
              fill="#b45309"
            >
              Target ({formatDistanceShort(targetMarkerDist, config.units)})
            </text>
          </g>
        )}

        {/* Measured test distance marker on Alt Ammo curve */}
        {testMarker && (
          <g>
            <circle
              cx={testMarker.x}
              cy={testMarker.y}
              r={4.5}
              fill="#7c3aed"
              stroke="#ffffff"
              strokeWidth={1.6}
            />
            <text
              x={testMarker.x}
              y={testCloseToZero && !testCloseToTarget ? testMarker.y + 16 : testMarker.y - 10}
              textAnchor="middle"
              fontSize={9.5}
              fontWeight={700}
              fill="#6d28d9"
            >
              Test ({formatDistanceShort(testMarker.distYds, config.units)})
            </text>
          </g>
        )}

        {/* Interactive hover crosshair */}
        <g>
          <line
            x1={chartData.xOf(activePoint.distanceYds)}
            y1={chartData.padT}
            x2={chartData.xOf(activePoint.distanceYds)}
            y2={chartData.height - chartData.padB}
            stroke="#94a3b8"
            strokeWidth={1}
            strokeDasharray="3 3"
          />
          <circle
            cx={chartData.xOf(activePoint.distanceYds)}
            cy={chartData.yOf(activeVal)}
            r={4.5}
            fill="#0e7490"
            stroke="#ffffff"
            strokeWidth={1.5}
          />
        </g>
      </svg>

      {/* Quick ballistic stats strip */}
      <div className="mt-2 grid grid-cols-2 gap-2 border-t border-slate-100 pt-2.5 text-xs sm:grid-cols-3">
        <div>
          <span className="text-slate-500">
            {isAltAmmo ? 'Alt Max Rise Above LOS: ' : 'Max Rise Above LOS: '}
          </span>
          <span className="font-mono font-semibold text-slate-800">
            {formatSignedOffset(statsMaxOrdinateIn, config.units)}
          </span>{' '}
          <span className="text-slate-500">
            @ {formatDistanceShort(statsMaxOrdinateDistYds, config.units)}
          </span>
        </div>
        <div>
          <span className="text-slate-500">
            {isAltAmmo ? 'Alt 2nd Zero Crossing: ' : '2nd Zero Crossing: '}
          </span>
          <span className="font-mono font-semibold text-slate-800">
            {statsSecondaryZeroYds !== null
              ? formatDistance(statsSecondaryZeroYds, config.units)
              : isAltAmmo
                ? 'Below LOS'
                : 'Single peak'}
          </span>
        </div>
        {clickGrid && clickGridSizeLabel ? (
          <div className="col-span-2 sm:col-span-1">
            <span className="text-slate-500">1 Grid Sq: </span>
            <span className="font-mono font-semibold text-slate-800">
              {clickGrid.clicksPerSquare} {clickGrid.clicksPerSquare === 1 ? 'click' : 'clicks'} (
              {clickGridSizeLabel})
            </span>
          </div>
        ) : (
          solution.clicksPerGridSquare !== null && (
            <div className="col-span-2 sm:col-span-1">
              <span className="text-slate-500">1 Grid Sq: </span>
              <span className="font-mono font-semibold text-slate-800">
                {solution.clicksPerGridSquare.toFixed(1)} clicks
              </span>
            </div>
          )
        )}
      </div>
    </section>
  );
}
