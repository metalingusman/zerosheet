import { useMemo, type ReactNode } from 'react';
import { AlertTriangle } from 'lucide-react';
import type { BallisticSolution, TargetConfig } from '../types/target';
import { computeTargetLayout } from '../lib/targetLayout';
import {
  emitBannerOps,
  emitCellOps,
  emitFooterOps,
  emitHeaderOps,
  emitNotesOps,
  pickSided,
  tripletToPreviewHex,
  type DrawOp,
  type FontRole,
  type Sided,
} from '../lib/drawOps';
import {
  computeReticleOverlay,
  type ReticlePresetId,
} from '../lib/reticleFitCheck';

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
function dashAttr(dash: Sided<readonly number[]> | undefined): string | undefined {
  return dash ? pickSided(dash, 'preview').join(' ') : undefined;
}

function strokeWidthPreview(width: Sided<number> | undefined): number | undefined {
  return width === undefined ? undefined : pickSided(width, 'preview');
}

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
          strokeDasharray={dashAttr(op.dash)}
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
          strokeWidth={strokeWidthPreview(op.strokeWidth)}
          strokeDasharray={dashAttr(op.dash)}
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
          strokeWidth={strokeWidthPreview(op.strokeWidth)}
          strokeDasharray={dashAttr(op.dash)}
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
          strokeWidth={strokeWidthPreview(op.strokeWidth)}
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
  reticlePreset?: ReticlePresetId;
}

export function TargetPreview({ config, solution, reticlePreset = 'off' }: TargetPreviewProps) {
  const layout = useMemo(() => computeTargetLayout(config, solution), [config, solution]);

  const { header: hdr } = layout;
  // The op streams derive purely from the (already memoized) layout, so they
  // are memoized on it too: an unrelated parent re-render costs reconciliation
  // only, not a re-emit of the whole sheet.
  const headerOps = useMemo(() => emitHeaderOps({ config, solution, layout }), [config, solution, layout]);
  const bannerOps = useMemo(() => emitBannerOps({ config, solution, layout }), [config, solution, layout]);
  const cellOps = useMemo(
    () => layout.cells.map((cell) => emitCellOps({ config, solution, layout }, cell)),
    [config, solution, layout],
  );
  const footerOps = useMemo(() => emitFooterOps({ config, solution, layout }), [config, solution, layout]);
  const notesOps = useMemo(() => emitNotesOps({ config, solution, layout }), [config, solution, layout]);

  const reticleOverlay = useMemo(
    () => computeReticleOverlay(config, reticlePreset),
    [config, reticlePreset],
  );

  const primaryCell = layout.cells[0];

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

            {headerOps.map((op, i) => renderDrawOp(op, i))}

            {bannerOps.map((op, i) => renderDrawOp(op, `ban-${i}`))}

            {cellOps.flatMap((ops, cellIdx) =>
              ops.map((op, i) => renderDrawOp(op, `${layout.cells[cellIdx].id}-${i}`)),
            )}

            {footerOps.map((op, i) => renderDrawOp(op, `ft-${i}`))}

            {notesOps.map((op, i) => renderDrawOp(op, i))}

            {reticleOverlay && primaryCell && (
              <>
                <defs>
                  <clipPath id="reticle-primary-cell-clip">
                    <rect
                      x={primaryCell.x}
                      y={primaryCell.y}
                      width={primaryCell.width}
                      height={primaryCell.height}
                    />
                  </clipPath>
                </defs>
                <g
                  clipPath="url(#reticle-primary-cell-clip)"
                  data-reticle-overlay={reticleOverlay.preset.id}
                  pointerEvents="none"
                >
                  {reticleOverlay.preset.kind === 'iron-blade' ? (
                    <>
                      <rect
                        x={primaryCell.poaX - reticleOverlay.primaryWidthIn / 2}
                        y={primaryCell.poaY}
                        width={reticleOverlay.primaryWidthIn}
                        height={Math.max(0, primaryCell.y + primaryCell.height - primaryCell.poaY)}
                        fill="rgba(15, 23, 42, 0.72)"
                        stroke="#0f172a"
                        strokeWidth={0.014}
                      />
                      <line
                        x1={primaryCell.poaX - reticleOverlay.primaryWidthIn / 2}
                        y1={primaryCell.poaY}
                        x2={primaryCell.poaX + reticleOverlay.primaryWidthIn / 2}
                        y2={primaryCell.poaY}
                        stroke="#f8fafc"
                        strokeWidth={0.012}
                      />
                    </>
                  ) : (
                    <>
                      {reticleOverlay.ringDiameterIn !== null && (
                        <circle
                          cx={primaryCell.poaX}
                          cy={primaryCell.poaY}
                          r={reticleOverlay.ringDiameterIn / 2}
                          fill="none"
                          stroke="#dc2626"
                          strokeWidth={0.018}
                          strokeDasharray="0.06 0.04"
                          opacity={0.85}
                        />
                      )}
                      <circle
                        cx={primaryCell.poaX}
                        cy={primaryCell.poaY}
                        r={reticleOverlay.primaryWidthIn / 2}
                        fill="rgba(220, 38, 38, 0.34)"
                        stroke="#dc2626"
                        strokeWidth={0.014}
                      />
                    </>
                  )}
                </g>
              </>
            )}
          </svg>
        </div>
      </div>
    </div>
  );
}
