import { useMemo, type ReactNode } from 'react';
import { AlertTriangle } from 'lucide-react';
import type { BallisticSolution, TargetConfig } from '../types/target';
import { computeTargetLayout } from '../lib/targetLayout';
import {
  emitCellOps,
  emitFooterOps,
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
export function renderDrawOp(op: DrawOp, key: string | number): ReactNode {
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
          fill={op.fill ? tripletToPreviewHex(op.fill) : 'none'}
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
          r={pickSided(op.r, 'preview')}
          fill={op.fill ? tripletToPreviewHex(op.fill) : 'none'}
          stroke={op.stroke ? tripletToPreviewHex(op.stroke) : undefined}
          strokeWidth={
            op.strokeWidth === undefined ? undefined : pickSided(op.strokeWidth, 'preview')
          }
          strokeDasharray={op.dash ? pickSided(op.dash, 'preview').join(' ') : undefined}
          opacity={op.opacity}
        />
      );
    case 'path': {
      // The pre-refactor preview drew these closed shapes as <polygon>
      // elements whose vertex strings were `${cx},${cy - r}`-style absolute
      // sums; the golden references pin those serializations, so the
      // interpreter adds the origin back before emitting.
      const [ox, oy] = op.origin;
      const points = op.points.map(([x, y]) => `${ox + x},${oy + y}`).join(' ');
      return (
        <polygon
          key={key}
          points={points}
          fill={op.fill ? tripletToPreviewHex(op.fill) : 'none'}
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
          x={pickSided(op.x, 'preview')}
          y={pickSided(op.baselineY, 'preview')}
          fontSize={pickSided(op.size, 'preview')}
          fontWeight={
            font.weight === 400 && !op.explicitWeight ? undefined : font.weight
          }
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

  const { header: hdr, instructionBanner: ban } = layout;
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

            {/* TARGET CELLS — shared draw-op stream */}
            {layout.cells.flatMap((cell) =>
              emitCellOps({ config, solution, layout }, cell).map((op, i) =>
                renderDrawOp(op, `${cell.id}-${i}`),
              ),
            )}

            {/* FOOTER HOLDOVER TABLE — shared draw-op stream */}
            {emitFooterOps({ config, solution, layout }).map((op, i) =>
              renderDrawOp(op, `ft-${i}`),
            )}

            {/* BOTTOM NOTES LINE — shared draw-op stream */}
            {notesOps.map((op, i) => renderDrawOp(op, i))}
          </svg>
        </div>
      </div>
    </div>
  );
}
