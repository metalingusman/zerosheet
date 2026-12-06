import { useMemo, useState } from 'react';
import type { BallisticSolution, TargetConfig, TrajectoryPoint } from '../types/target';
import { computeChartDistanceAxis } from '../lib/displayScale';
import { resolveClickGridForConfig } from '../lib/targetTemplates';
import {
  formatDistance,
  formatDistanceShort,
  formatExactLength,
  formatHoldInstruction,
  formatSignedOffset,
  formatVelocity,
  inToCm,
} from '../lib/units';

interface TrajectoryChartProps {
  config: TargetConfig;
  solution: BallisticSolution;
}

export function TrajectoryChart({ config, solution }: TrajectoryChartProps) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const chartData = useMemo(() => {
    const pts = solution.curve;
    if (pts.length < 2) return null;

    const furthestActiveYds = Math.max(
      pts[pts.length - 1].distanceYds,
      config.zeroDistanceYds,
      config.zeroMode === 'offset' ? config.targetDistanceYds : 0
    );
    const axis = computeChartDistanceAxis(furthestActiveYds, config.units);
    const maxDist = axis.maxDistYds;
    const rawOffsets = pts.map((p) => (config.units === 'metric' ? inToCm(p.poiOffsetIn) : p.poiOffsetIn));
    const minVal = Math.min(...rawOffsets, -1);
    const maxVal = Math.max(...rawOffsets, 1);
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

    const pathD = pts
      .map((p, i) => {
        const val = config.units === 'metric' ? inToCm(p.poiOffsetIn) : p.poiOffsetIn;
        return `${i === 0 ? 'M' : 'L'} ${xOf(p.distanceYds).toFixed(1)} ${yOf(val).toFixed(1)}`;
      })
      .join(' ');

    // Nice Y-axis grid ticks
    const ySpan = yMax - yMin;
    const yStep = ySpan > 20 ? 5 : ySpan > 10 ? 2 : ySpan > 4 ? 1 : 0.5;
    const yTicks: number[] = [];
    for (let y = Math.ceil(yMin / yStep) * yStep; y <= yMax + 1e-6; y += yStep) {
      yTicks.push(Math.round(y * 100) / 100);
    }

    // Round display-unit X-axis ticks
    const xTicks = axis.ticks;

    return {
      pts,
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
      yTicks,
      xTicks,
    };
  }, [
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
    config.zeroDistanceYds,
    config.units,
  ]);

  if (!chartData) return null;

  const activePoint: TrajectoryPoint =
    hoveredIdx !== null && chartData.pts[hoveredIdx]
      ? chartData.pts[hoveredIdx]
      : chartData.pts.find((p) => Math.abs(p.distanceYds - config.zeroDistanceYds) < 0.6) ??
        chartData.pts[Math.floor(chartData.pts.length / 2)];

  const activeVal =
    config.units === 'metric' ? inToCm(activePoint.poiOffsetIn) : activePoint.poiOffsetIn;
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
  const offsetTargetVal =
    config.units === 'metric' ? inToCm(solution.targetOffsetIn) : solution.targetOffsetIn;
  const offsetX = chartData.xOf(config.targetDistanceYds);
  const offsetY = chartData.yOf(offsetTargetVal);
  const unitSuffix = config.units === 'metric' ? 'cm' : '"';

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
          <span className="font-mono font-medium text-slate-800">
            POI {formatSignedOffset(activePoint.poiOffsetIn, config.units)}
          </span>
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

      <svg
        viewBox={`0 0 ${chartData.width} ${chartData.height}`}
        className="w-full touch-none select-none"
        onPointerMove={handlePointerMove}
        onPointerLeave={() => setHoveredIdx(null)}
        role="img"
        aria-label="Ballistic trajectory curve comparing bullet path against line of sight"
      >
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

        {/* Trajectory curve */}
        <path
          d={chartData.pathD}
          fill="none"
          stroke="#0891b2"
          strokeWidth={2.5}
          strokeLinejoin="round"
        />

        {/* Zero distance marker */}
        <g>
          <circle cx={zeroX} cy={zeroY} r={5} fill="#059669" stroke="#ffffff" strokeWidth={1.8} />
          <text
            x={zeroX}
            y={zeroY - 10}
            textAnchor="middle"
            fontSize={10}
            fontWeight={700}
            fill="#047857"
          >
            Zero ({formatDistanceShort(config.zeroDistanceYds, config.units)})
          </text>
        </g>

        {/* Offset target distance marker */}
        {config.zeroMode === 'offset' &&
          Math.abs(config.targetDistanceYds - config.zeroDistanceYds) > 0.1 && (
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
                y={offsetY + 16}
                textAnchor="middle"
                fontSize={10}
                fontWeight={700}
                fill="#b45309"
              >
                Target ({formatDistanceShort(config.targetDistanceYds, config.units)})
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
          <span className="text-slate-500">Max Rise Above LOS: </span>
          <span className="font-mono font-semibold text-slate-800">
            {formatSignedOffset(solution.maxOrdinateIn, config.units)}
          </span>{' '}
          <span className="text-slate-500">
            @ {formatDistanceShort(solution.maxOrdinateDistYds, config.units)}
          </span>
        </div>
        <div>
          <span className="text-slate-500">2nd Zero Crossing: </span>
          <span className="font-mono font-semibold text-slate-800">
            {solution.secondaryZeroYds !== null
              ? formatDistance(solution.secondaryZeroYds, config.units)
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
