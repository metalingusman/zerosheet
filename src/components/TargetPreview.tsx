import { useMemo, type ReactNode } from 'react';
import { AlertTriangle } from 'lucide-react';
import type { BallisticSolution, TargetConfig } from '../types/target';
import { computeTargetLayout } from '../lib/targetLayout';
import {
  emitTargetOps,
  tripletToPreviewHex,
  type DrawOp,
  type FontRole,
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

function dashAttr(dash: readonly number[] | undefined): string | undefined {
  return dash ? dash.join(' ') : undefined;
}

export function renderDrawOp(op: DrawOp, key: string | number): ReactNode {
  switch (op.kind) {
    case 'line':
      return (
        <line
          key={key}
          x1={op.x1}
          y1={op.y1}
          x2={op.x2}
          y2={op.y2}
          stroke={tripletToPreviewHex(op.stroke)}
          strokeWidth={op.width}
          strokeDasharray={dashAttr(op.dash)}
          opacity={op.opacity}
        />
      );
    case 'rect':
      return (
        <rect
          key={key}
          x={op.x}
          y={op.y}
          width={op.width}
          height={op.height}
          fill={op.fill ? tripletToPreviewHex(op.fill) : 'none'}
          stroke={op.stroke ? tripletToPreviewHex(op.stroke) : undefined}
          strokeWidth={op.strokeWidth}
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
          r={op.r}
          fill={op.fill ? tripletToPreviewHex(op.fill) : 'none'}
          stroke={op.stroke ? tripletToPreviewHex(op.stroke) : undefined}
          strokeWidth={op.strokeWidth}
          strokeDasharray={dashAttr(op.dash)}
          opacity={op.opacity}
        />
      );
    case 'path': {
      const [ox, oy] = op.origin;
      const points = op.points.map(([x, y]) => `${ox + x},${oy + y}`).join(' ');
      return (
        <polygon
          key={key}
          points={points}
          fill={op.fill ? tripletToPreviewHex(op.fill) : 'none'}
          stroke={op.stroke ? tripletToPreviewHex(op.stroke) : undefined}
          strokeWidth={op.strokeWidth}
          opacity={op.opacity}
        />
      );
    }
    case 'text': {
      const font = SVG_FONT_ROLE[op.font];
      return (
        <text
          key={key}
          x={op.x}
          y={op.baselineY}
          fontSize={op.size}
          fontWeight={font.weight === 400 ? undefined : font.weight}
          fontFamily={font.family}
          textAnchor={op.anchor === 'start' ? undefined : op.anchor}
          fill={tripletToPreviewHex(op.fill)}
          opacity={op.opacity}
        >
          {op.text}
        </text>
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
  const targetOps = useMemo(
    () => emitTargetOps({ config, solution, layout }),
    [config, solution, layout],
  );

  const renderedOps = useMemo(
    () => targetOps.map((op, i) => renderDrawOp(op, i)),
    [targetOps],
  );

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
            {/* Page fill comes from the emitBackgroundOps stream rect — the
                preview interpreter owns no page color of its own. */}
            {renderedOps}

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
