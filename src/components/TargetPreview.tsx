import { useMemo, type ReactNode } from 'react';
import { AlertTriangle } from 'lucide-react';
import type { BallisticSolution, TargetConfig } from '../types/target';
import { computeTargetLayout, type TargetCell } from '../lib/targetLayout';
import { formatAbsOffset } from '../lib/units';
import {
  emitHeaderOps,
  emitNotesOps,
  pickSided,
  tripletToPreviewHex,
  type DrawOp,
  type FontRole,
} from '../lib/drawOps';

const SANS_FAMILY = 'system-ui, -apple-system, Helvetica, Arial, sans-serif';
const MONO_FAMILY = 'ui-monospace, SFMono-Regular, Menlo, monospace';

const SVG_FONT_ROLE: Record<FontRole, { family: string; weight: number }> = {
  sans: { family: SANS_FAMILY, weight: 400 },
  sansBold: { family: SANS_FAMILY, weight: 700 },
  mono: { family: MONO_FAMILY, weight: 400 },
  monoBold: { family: MONO_FAMILY, weight: 700 },
};

/**
 * Interpret the shared draw-op stream into SVG elements (preview side).
 * Op numbers are already physical inches in the sheet's top-left origin —
 * exactly the SVG viewBox space — so this translator passes geometry
 * through unchanged and only maps vocabulary fields to SVG attributes. It
 * owns no drawing values; the emit layer placed them on the ops.
 */
export function renderDrawOp(op: DrawOp, key: number): ReactNode {
  switch (op.kind) {
    case 'line':
      return (
        <line
          key={key}
          x1={pickSided(op.x1, 'preview')}
          y1={pickSided(op.y1, 'preview')}
          x2={pickSided(op.x2, 'preview')}
          y2={pickSided(op.y2, 'preview')}
          stroke={tripletToPreviewHex(op.stroke)}
          strokeWidth={pickSided(op.width, 'preview')}
          strokeDasharray={op.dash ? pickSided(op.dash, 'preview').join(' ') : undefined}
          opacity={op.opacity}
        />
      );
    case 'rect':
      return (
        <rect
          key={key}
          x={op.x}
          y={pickSided(op.y, 'preview')}
          width={op.width}
          height={pickSided(op.height, 'preview')}
          fill={op.fill ? tripletToPreviewHex(op.fill) : undefined}
          stroke={op.stroke ? tripletToPreviewHex(op.stroke) : undefined}
          strokeWidth={
            op.strokeWidth === undefined ? undefined : pickSided(op.strokeWidth, 'preview')
          }
          strokeDasharray={op.dash ? pickSided(op.dash, 'preview').join(' ') : undefined}
          opacity={op.opacity}
        />
      );
    case 'circle':
      return (
        <circle
          key={key}
          cx={op.cx}
          cy={op.cy}
          r={op.r}
          fill={op.fill ? tripletToPreviewHex(op.fill) : undefined}
          stroke={op.stroke ? tripletToPreviewHex(op.stroke) : undefined}
          strokeWidth={
            op.strokeWidth === undefined ? undefined : pickSided(op.strokeWidth, 'preview')
          }
          strokeDasharray={op.dash ? pickSided(op.dash, 'preview').join(' ') : undefined}
          opacity={op.opacity}
        />
      );
    case 'path': {
      const d =
        op.points
          .map(([x, y], i) => `${i === 0 ? 'M' : 'L'} ${x} ${y}`)
          .join(' ') + ' Z';
      return (
        <path
          key={key}
          d={d}
          fill={op.fill ? tripletToPreviewHex(op.fill) : undefined}
          stroke={op.stroke ? tripletToPreviewHex(op.stroke) : undefined}
          strokeWidth={
            op.strokeWidth === undefined ? undefined : pickSided(op.strokeWidth, 'preview')
          }
          opacity={op.opacity}
        />
      );
    }
    case 'text': {
      const font = SVG_FONT_ROLE[op.font];
      // The pre-refactor markup omitted font-weight on regular text and
      // text-anchor on start-anchored runs (both are SVG defaults); the
      // golden references pin those attribute sets exactly, so the
      // interpreter only emits non-defaults.
      return (
        <text
          key={key}
          x={op.x}
          y={pickSided(op.baselineY, 'preview')}
          fontSize={pickSided(op.size, 'preview')}
          fontWeight={font.weight === 400 ? undefined : font.weight}
          fontFamily={font.family}
          textAnchor={op.anchor === 'start' ? undefined : op.anchor}
          fill={tripletToPreviewHex(op.fill)}
          opacity={op.opacity}
        >
          {pickSided(op.text, 'preview')}
        </text>
      );
    }
    case 'badge': {
      const font = SVG_FONT_ROLE.sansBold;
      const { charWidth, pad, minWidth, maxWidth } = op.previewWidthRule;
      const width = Math.min(maxWidth, Math.max(minWidth, op.text.length * charWidth + pad));
      const height = pickSided(op.height, 'preview');
      const top = pickSided(op.top, 'preview');
      return (
        <g key={key}>
          <rect
            x={op.x}
            y={top}
            width={width}
            height={height}
            fill={tripletToPreviewHex(op.fill)}
            opacity={op.opacity}
          />
          <text
            x={op.x + pickSided(op.textInsetX, 'preview')}
            y={top + pickSided(op.textBaseline, 'preview')}
            fontSize={pickSided(op.fontSize, 'preview')}
            fontWeight={font.weight}
            fontFamily={font.family}
            fill={tripletToPreviewHex(op.textFill)}
          >
            {op.text}
          </text>
        </g>
      );
    }
  }
}

interface TargetPreviewProps {
  config: TargetConfig;
  solution: BallisticSolution;
}

interface SvgPalette {
  ink: string;
  muted: string;
  gridLine: string;
  gridAxis: string;
  gridBorder: string;
  bannerBg: string;
  bannerBorder: string;
  poaStroke: string;
  poaFill: string;
  poiStroke: string;
  tableHeaderBg: string;
  tableZeroBg: string;
}

function getSvgPalette(colorMode: TargetConfig['colorMode']): SvgPalette {
  if (colorMode === 'color') {
    return {
      ink: '#141a24',
      muted: '#596375',
      gridLine: '#c2ccdb',
      gridAxis: '#738094',
      gridBorder: '#2e3847',
      bannerBg: '#f2f7fc',
      bannerBorder: '#bfcfe0',
      poaStroke: '#087a9e',
      poaFill: '#0d94b8',
      poiStroke: '#d16b0a',
      tableHeaderBg: '#1c2638',
      tableZeroBg: '#e3f5fa',
    };
  }
  return {
    ink: '#0d0d0d',
    muted: '#595959',
    gridLine: '#c7c7c7',
    gridAxis: '#6b6b6b',
    gridBorder: '#1f1f1f',
    bannerBg: '#f2f2f2',
    bannerBorder: '#b8b8b8',
    poaStroke: '#0f0f0f',
    poaFill: '#141414',
    poiStroke: '#2e2e2e',
    tableHeaderBg: '#1f1f1f',
    tableZeroBg: '#e6e6e6',
  };
}

export function TargetPreview({ config, solution }: TargetPreviewProps) {
  const layout = useMemo(() => computeTargetLayout(config, solution), [config, solution]);
  const pal = useMemo(() => getSvgPalette(config.colorMode), [config.colorMode]);

  const { header: hdr, instructionBanner: ban, footerTable: ft } = layout;
  const headerOps = emitHeaderOps({ config, solution, layout });
  const notesOps = emitNotesOps({ config, solution, layout });

  return (
    <div className="flex flex-col gap-3">
      {layout.layoutWarning && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-lg border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-sm text-amber-950"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />
          <span>{layout.layoutWarning}</span>
        </div>
      )}

      <div className="flex justify-center rounded-xl border border-slate-200 bg-slate-200/70 p-3 sm:p-5">
        <div
          className="w-full max-w-[660px] rounded-xs bg-white shadow-lg ring-1 ring-slate-300/80"
          style={{ aspectRatio: `${layout.pageWidthIn} / ${layout.pageHeightIn}` }}
        >
          <svg
            viewBox={`0 0 ${layout.pageWidthIn} ${layout.pageHeightIn}`}
            className="block h-full w-full"
            role="img"
            aria-label={`Live 1-to-1 preview of ${hdr.title}, ${hdr.modeBadge}`}
          >
            <rect x={0} y={0} width={layout.pageWidthIn} height={layout.pageHeightIn} fill="#ffffff" />

            {/* HEADER — one shared draw-op stream, preview-interpreted */}
            {headerOps.map((op, i) => renderDrawOp(op, i))}

            {/* INSTRUCTION BANNER */}
            <rect
              x={ban.x}
              y={ban.y}
              width={ban.width}
              height={ban.height}
              fill={pal.bannerBg}
              stroke={pal.bannerBorder}
              strokeWidth={0.011}
            />
            <text
              x={ban.x + 0.11}
              y={ban.y + 0.18}
              fontSize={0.108}
              fontWeight={700}
              fontFamily="system-ui, -apple-system, Helvetica, Arial, sans-serif"
              fill={pal.ink}
            >
              {ban.primaryText}
            </text>
            <text
              x={ban.x + 0.11}
              y={ban.y + 0.35}
              fontSize={0.098}
              fontFamily="system-ui, -apple-system, Helvetica, Arial, sans-serif"
              fill={pal.muted}
            >
              {ban.secondaryText}
            </text>

            {/* TARGET CELLS */}
            {layout.cells.map((cell) => (
              <TargetCellSvg
                key={cell.id}
                cell={cell}
                isOffsetZero={layout.isOffsetZero}
                config={config}
                solution={solution}
                pal={pal}
              />
            ))}

            {/* FOOTER HOLDOVER TABLE */}
            {ft.visible && ft.columns.length > 0 && (
              <g>
                <text
                  x={ft.x}
                  y={ft.y + 0.09}
                  fontSize={0.1}
                  fontWeight={700}
                  fontFamily="system-ui, -apple-system, Helvetica, Arial, sans-serif"
                  fill={pal.ink}
                >
                  HOLDOVER &amp; TRAJECTORY REFERENCE
                </text>
                {(() => {
                  const labelColW = 0.88;
                  const dataColW = (ft.width - labelColW) / ft.columns.length;
                  const rowHeaders = ft.hasClicks
                    ? ['DISTANCE', 'POI OFFSET', 'HOLD', 'DIAL (U/D)']
                    : ['DISTANCE', 'POI OFFSET', 'HOLD'];
                  const headerRowH = 0.22;
                  const dataRowH = (ft.height - 0.16 - headerRowH) / (rowHeaders.length - 1);
                  const topY = ft.y + 0.14;

                  return rowHeaders.map((rowLabel, r) => {
                    const rh = r === 0 ? headerRowH : dataRowH;
                    const ry = r === 0 ? topY : topY + headerRowH + (r - 1) * dataRowH;
                    return (
                      <g key={rowLabel}>
                        <rect
                          x={ft.x}
                          y={ry}
                          width={labelColW}
                          height={rh}
                          fill={r === 0 ? pal.tableHeaderBg : pal.bannerBg}
                          stroke={pal.gridBorder}
                          strokeWidth={0.009}
                        />
                        <text
                          x={ft.x + 0.07}
                          y={ry + rh / 2 + 0.032}
                          fontSize={0.09}
                          fontWeight={700}
                          fontFamily="system-ui, -apple-system, Helvetica, Arial, sans-serif"
                          fill={r === 0 ? '#ffffff' : pal.ink}
                        >
                          {rowLabel}
                        </text>
                        {ft.columns.map((col, c) => {
                          const cx = ft.x + labelColW + c * dataColW;
                          const bg =
                            r === 0
                              ? pal.tableHeaderBg
                              : col.isZero
                                ? pal.tableZeroBg
                                : '#ffffff';
                          let val = '';
                          if (r === 0) val = col.isZero ? `${col.distanceLabel}*` : col.distanceLabel;
                          else if (r === 1) val = col.poiLabel;
                          else if (r === 2) val = col.holdLabel;
                          else val = col.clicksLabel ?? '-';

                          const fSize = r === 2 && ft.columns.length > 7 ? 0.078 : r === 0 ? 0.096 : 0.088;

                          return (
                            <g key={`${rowLabel}-${c}`}>
                              <rect
                                x={cx}
                                y={ry}
                                width={dataColW}
                                height={rh}
                                fill={bg}
                                stroke={pal.gridBorder}
                                strokeWidth={0.009}
                              />
                              <text
                                x={cx + dataColW / 2}
                                y={ry + rh / 2 + fSize * 0.34}
                                textAnchor="middle"
                                fontSize={fSize}
                                fontWeight={r === 0 || col.isZero ? 700 : 400}
                                fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                                fill={r === 0 ? '#ffffff' : pal.ink}
                              >
                                {val}
                              </text>
                            </g>
                          );
                        })}
                      </g>
                    );
                  });
                })()}
              </g>
            )}

            {/* BOTTOM NOTES LINE — shared draw-op stream */}
            {notesOps.map((op, i) => renderDrawOp(op, i))}
          </svg>
        </div>
      </div>
    </div>
  );
}

function TargetCellSvg({
  cell,
  isOffsetZero,
  config,
  solution,
  pal,
}: {
  cell: TargetCell;
  isOffsetZero: boolean;
  config: TargetConfig;
  solution: BallisticSolution;
  pal: SvgPalette;
}) {
  const s = cell.symbolScale;
  const maxColInt = Math.floor(cell.halfCols);
  const maxRowInt = Math.floor(cell.halfRows);
  const cols: number[] = [];
  for (let i = -maxColInt; i <= maxColInt; i++) cols.push(i);
  const rows: number[] = [];
  for (let j = -maxRowInt; j <= maxRowInt; j++) rows.push(j);

  const compactOffset = Math.abs(cell.poiY - cell.poaY) < 0.65;
  const offsetScale = compactOffset ? s * 0.78 : s;

  const diamondPoints = (cx: number, cy: number, r: number) =>
    `${cx},${cy - r} ${cx + r},${cy} ${cx},${cy + r} ${cx - r},${cy}`;

  return (
    <g>
      {config.layoutMode !== 'single' && (
        <text
          x={cell.x}
          y={cell.y - 0.04}
          fontSize={0.086}
          fontWeight={700}
          fontFamily="system-ui, -apple-system, Helvetica, Arial, sans-serif"
          fill={pal.muted}
        >
          {cell.label}
        </text>
      )}

      {/* Grid passes — emitted in the PDF's grouped order (all vertical
          lines, all horizontal lines, then the half-grid tick passes, the
          center-vertical-axis ticks before the center-horizontal-axis ones),
          per the U1 draw-order audit's sanctioned reorder signoff
          (U4 commit 1). */}
      {cols.map((i) => {
        const gx = cell.gridCenterX + i * cell.gridStepIn;
        const isAxis = i === 0;
        const isOnBorder = Math.abs(i - cell.halfCols) < 0.01 || Math.abs(i + cell.halfCols) < 0.01;
        const label =
          config.units === 'metric'
            ? `${i > 0 ? '+' : ''}${(i * 2.5).toFixed(1)}`
            : `${i > 0 ? '+' : ''}${i}"`;
        return (
          <g key={`v-${i}`}>
            {!isOnBorder && (
              <>
                <line
                  x1={gx}
                  y1={cell.y}
                  x2={gx}
                  y2={cell.y + cell.height}
                  stroke={isAxis ? pal.gridAxis : pal.gridLine}
                  strokeWidth={isAxis ? 0.013 : 0.0065}
                />
                {i !== 0 && (
                  <text
                    x={gx}
                    y={cell.y + cell.height - 0.05}
                    textAnchor="middle"
                    fontSize={0.075}
                    fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                    fill={pal.muted}
                  >
                    {label}
                  </text>
                )}
              </>
            )}
          </g>
        );
      })}

      {rows.map((j) => {
        // j > 0 is UP (smaller Y in SVG)
        const gy = cell.gridCenterY - j * cell.gridStepIn;
        const isAxis = j === 0;
        const isOnBorder = Math.abs(j - cell.halfRows) < 0.01 || Math.abs(j + cell.halfRows) < 0.01;
        const label =
          config.units === 'metric'
            ? `${j > 0 ? '+' : ''}${(j * 2.5).toFixed(1)}`
            : `${j > 0 ? '+' : ''}${j}"`;
        return (
          <g key={`h-${j}`}>
            {!isOnBorder && (
              <>
                <line
                  x1={cell.x}
                  y1={gy}
                  x2={cell.x + cell.width}
                  y2={gy}
                  stroke={isAxis ? pal.gridAxis : pal.gridLine}
                  strokeWidth={isAxis ? 0.013 : 0.0065}
                />
                {j !== 0 && (
                  <text
                    x={cell.x + 0.05}
                    y={gy + 0.025}
                    fontSize={0.075}
                    fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                    fill={pal.muted}
                  >
                    {label}
                  </text>
                )}
              </>
            )}
          </g>
        );
      })}

      {rows.map((j) => {
        const gy = cell.gridCenterY - j * cell.gridStepIn;
        const midY = gy - cell.gridStepIn / 2;
        return midY > cell.y + 0.05 && midY < cell.y + cell.height - 0.05 ? (
          <line
            key={`tm-${j}`}
            x1={cell.gridCenterX - 0.05}
            y1={midY}
            x2={cell.gridCenterX + 0.05}
            y2={midY}
            stroke={pal.gridAxis}
            strokeWidth={0.008}
          />
        ) : null;
      })}

      {cols.map((i) => {
        const gx = cell.gridCenterX + i * cell.gridStepIn;
        const midX = gx + cell.gridStepIn / 2;
        return midX > cell.x + 0.05 && midX < cell.x + cell.width - 0.05 ? (
          <line
            key={`tmx-${i}`}
            x1={midX}
            y1={cell.gridCenterY - 0.05}
            x2={midX}
            y2={cell.gridCenterY + 0.05}
            stroke={pal.gridAxis}
            strokeWidth={0.008}
          />
        ) : null;
      })}

      {/* Grid outer border */}
      <rect
        x={cell.x}
        y={cell.y}
        width={cell.width}
        height={cell.height}
        fill="none"
        stroke={pal.gridBorder}
        strokeWidth={0.016}
      />

      {/* POA & POI geometry */}
      {!isOffsetZero ? (
        <g>
          {cell.halfCols >= 2 && cell.halfRows >= 2 && (
            <circle
              cx={cell.poaX}
              cy={cell.poaY}
              r={1.0}
              fill="none"
              stroke={pal.gridAxis}
              strokeWidth={0.011}
            />
          )}
          <circle
            cx={cell.poaX}
            cy={cell.poaY}
            r={0.5}
            fill="none"
            stroke={pal.poaStroke}
            strokeWidth={0.014}
          />
          <polygon
            points={diamondPoints(cell.poaX, cell.poaY, 0.38 * s)}
            fill={pal.poaFill}
            stroke={pal.poaStroke}
            strokeWidth={0.014}
          />
          <polygon points={diamondPoints(cell.poaX, cell.poaY, 0.16 * s)} fill="#ffffff" />
          <line
            x1={cell.poaX - 0.06 * s}
            y1={cell.poaY}
            x2={cell.poaX + 0.06 * s}
            y2={cell.poaY}
            stroke={pal.poaStroke}
            strokeWidth={0.009}
          />
          <line
            x1={cell.poaX}
            y1={cell.poaY - 0.06 * s}
            x2={cell.poaX}
            y2={cell.poaY + 0.06 * s}
            stroke={pal.poaStroke}
            strokeWidth={0.009}
          />
          {/* Alignment ticks */}
          <line x1={cell.poaX - 0.75 * s} y1={cell.poaY} x2={cell.poaX - 0.45 * s} y2={cell.poaY} stroke={pal.poaStroke} strokeWidth={0.022} />
          <line x1={cell.poaX + 0.45 * s} y1={cell.poaY} x2={cell.poaX + 0.75 * s} y2={cell.poaY} stroke={pal.poaStroke} strokeWidth={0.022} />
          <line x1={cell.poaX} y1={cell.poaY - 0.75 * s} x2={cell.poaX} y2={cell.poaY - 0.45 * s} stroke={pal.poaStroke} strokeWidth={0.022} />
          <line x1={cell.poaX} y1={cell.poaY + 0.45 * s} x2={cell.poaX} y2={cell.poaY + 0.75 * s} stroke={pal.poaStroke} strokeWidth={0.022} />
        </g>
      ) : (
        <g>
          {/* Dashed vertical link between POA & POI */}
          <line
            x1={cell.poaX}
            y1={cell.poaY}
            x2={cell.poiX}
            y2={cell.poiY}
            stroke={pal.muted}
            strokeWidth={0.014}
            strokeDasharray="0.04 0.03"
          />
          {/* POA diamond */}
          <polygon
            points={diamondPoints(cell.poaX, cell.poaY, 0.30 * offsetScale)}
            fill={pal.poaFill}
            stroke={pal.poaStroke}
            strokeWidth={0.014}
          />
          <polygon points={diamondPoints(cell.poaX, cell.poaY, 0.13 * offsetScale)} fill="#ffffff" />
          <line
            x1={cell.poaX - 0.62 * s}
            y1={cell.poaY}
            x2={cell.poaX - 0.30 * offsetScale - 0.04}
            y2={cell.poaY}
            stroke={pal.poaStroke}
            strokeWidth={0.021}
          />
          <line
            x1={cell.poaX + 0.30 * offsetScale + 0.04}
            y1={cell.poaY}
            x2={cell.poaX + 0.62 * s}
            y2={cell.poaY}
            stroke={pal.poaStroke}
            strokeWidth={0.021}
          />

          {/* POI impact circle */}
          <circle
            cx={cell.poiX}
            cy={cell.poiY}
            r={0.26 * offsetScale}
            fill="#ffffff"
            stroke={pal.poiStroke}
            strokeWidth={0.025}
          />
          <circle
            cx={cell.poiX}
            cy={cell.poiY}
            r={0.135 * offsetScale}
            fill="none"
            stroke={pal.poiStroke}
            strokeWidth={0.013}
            strokeDasharray="0.035 0.028"
          />
          <line
            x1={cell.poiX - 0.22 * offsetScale}
            y1={cell.poiY}
            x2={cell.poiX + 0.22 * offsetScale}
            y2={cell.poiY}
            stroke={pal.poiStroke}
            strokeWidth={0.012}
          />
          <line
            x1={cell.poiX}
            y1={cell.poiY - 0.22 * offsetScale}
            x2={cell.poiX}
            y2={cell.poiY + 0.22 * offsetScale}
            stroke={pal.poiStroke}
            strokeWidth={0.012}
          />

          {/* Callout tags — tag texts first, then both leader lines, in the
              PDF's order per the sanctioned reorder signoff (U4 commit 1). */}
          <text
            x={cell.poaX + 0.75 * s}
            y={cell.poaY + 0.032}
            fontSize={0.1 * Math.max(0.85, s)}
            fontWeight={700}
            fontFamily="system-ui, -apple-system, Helvetica, Arial, sans-serif"
            fill={pal.poaStroke}
          >
            POA (AIM)
          </text>
          <text
            x={cell.poaX + 0.75 * s}
            y={cell.poiY + 0.032}
            fontSize={0.1 * Math.max(0.85, s)}
            fontWeight={700}
            fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
            fill={pal.poiStroke}
          >
            {`POI (${formatAbsOffset(solution.targetOffsetIn, config.units)} ${
              solution.targetOffsetIn < 0 ? 'LOW' : 'HIGH'
            })`}
          </text>

          <line
            x1={cell.poaX + 0.68 * s}
            y1={cell.poaY}
            x2={cell.poaX + 0.72 * s}
            y2={cell.poaY}
            stroke={pal.poaStroke}
            strokeWidth={0.009}
          />
          <line
            x1={cell.poiX + 0.31 * s}
            y1={cell.poiY}
            x2={cell.poaX + 0.72 * s}
            y2={cell.poiY}
            stroke={pal.poiStroke}
            strokeWidth={0.009}
          />
        </g>
      )}
    </g>
  );
}
