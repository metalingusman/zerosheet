import { useMemo } from 'react';
import { AlertTriangle, CheckCircle2, Eye, Info } from 'lucide-react';
import type { BallisticSolution, TargetConfig } from '../types/target';
import { computeTargetLayout } from '../lib/targetLayout';
import {
  evaluateReticleFitCheck,
  RETICLE_PRESETS,
  type ReticlePresetId,
} from '../lib/reticleFitCheck';
import { formatDistance, formatExactLength } from '../lib/units';

interface ReticleFitCheckBarProps {
  config: TargetConfig;
  solution: BallisticSolution;
  reticlePreset: ReticlePresetId;
  onChangeReticlePreset: (preset: ReticlePresetId) => void;
  onApplyFix: (patch: Partial<TargetConfig>, announcement: string) => void;
}

export function ReticleFitCheckBar({
  config,
  solution,
  reticlePreset,
  onChangeReticlePreset,
  onApplyFix,
}: ReticleFitCheckBarProps) {
  const fit = useMemo(() => {
    if (reticlePreset === 'off') return null;
    const layout = computeTargetLayout(config, solution);
    return evaluateReticleFitCheck(config, solution, layout, reticlePreset);
  }, [config, solution, reticlePreset]);

  const isActive = fit !== null && fit.status !== 'off';
  const distLabel = fit ? formatDistance(fit.shootingDistYds, config.units) : '';
  const reticleSizeLabel = fit ? formatExactLength(fit.primaryWidthIn, config.units) : '';
  const outerLabel = fit ? formatExactLength(fit.poaInscribedOuterIn, config.units) : '';
  const hollowLabel = fit ? formatExactLength(fit.poaInscribedHollowIn, config.units) : '';

  const hasActions = Boolean(
    fit?.aimingMarkAction || fit?.oneUpAction || fit?.offsetAction || fit?.combinedAction,
  );

  return (
    <div className="mb-3 rounded-lg border border-slate-200 bg-slate-50/80 px-3 py-2.5 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <label
            htmlFor="reticle-fit-select"
            className="inline-flex items-center gap-1.5 font-semibold text-slate-800"
          >
            <Eye className="h-3.5 w-3.5 text-cyan-700" aria-hidden="true" />
            Reticle Fit-Check
          </label>
          <select
            id="reticle-fit-select"
            value={reticlePreset}
            onChange={(e) => onChangeReticlePreset(e.target.value as ReticlePresetId)}
            className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-800 shadow-2xs focus:border-cyan-600 focus:outline-none"
          >
            {RETICLE_PRESETS.map((preset) => (
              <option key={preset.id} value={preset.id}>
                {preset.label}
              </option>
            ))}
          </select>
        </div>

        {isActive && (
          <span className="inline-flex items-center rounded-full border border-slate-300 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-600">
            Preview only — does not print
          </span>
        )}
      </div>

      {isActive && fit && (
        <div className="mt-2 space-y-2 border-t border-slate-200/80 pt-2">
          {fit.status === 'informational' ? (
            <div className="flex flex-wrap items-start gap-2 text-slate-700">
              <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-500" aria-hidden="true" />
              <div className="space-y-0.5">
                <p>
                  <span className="font-semibold text-slate-900">
                    Approx. blade width at {distLabel}: {reticleSizeLabel}
                  </span>{' '}
                  (POA diamond {formatExactLength(fit.poaOuterTipIn, config.units)} tip-to-tip).
                </p>
                <p className="text-[11px] text-slate-500">
                  Approximate (~0.125&quot; blade @ 26&quot; eye-to-front-sight distance); visual scale check only — align top edge to POA.
                </p>
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              {fit.status === 'clear' && (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 font-semibold text-emerald-800">
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Clear
                </span>
              )}
              {fit.status === 'partial' && (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 font-semibold text-amber-900">
                  <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                  Partial occlusion
                </span>
              )}
              {fit.status === 'full' && (
                <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2 py-0.5 font-semibold text-rose-900">
                  <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                  Full occlusion
                </span>
              )}
              <span className="text-slate-700">
                Dot at {distLabel}:{' '}
                <strong className="font-mono text-slate-900">{reticleSizeLabel}</strong>
                {' · '}
                Inscribed hollow{' '}
                <strong className="font-mono text-slate-900">{hollowLabel}</strong>
                {' · '}
                Inscribed outer{' '}
                <strong className="font-mono text-slate-900">{outerLabel}</strong>
              </span>
            </div>
          )}

          {fit.exceedsCellBounds && (
            <p className="text-[11px] text-slate-600">
              Outer reticle extends past Target 1 bounds and is clipped to the primary cell.
            </p>
          )}

          {fit.partialAdvisoryText && (
            <p className="text-[11px] text-amber-900">{fit.partialAdvisoryText}</p>
          )}

          {(hasActions || fit.noPracticalFixNote) && (
            <div className="flex flex-wrap items-center gap-2 pt-0.5">
              {fit.aimingMarkAction && (
                <button
                  type="button"
                  onClick={() =>
                    onApplyFix(fit.aimingMarkAction!.patch, fit.aimingMarkAction!.announcement)
                  }
                  className="inline-flex items-center rounded-md bg-cyan-700 px-2.5 py-1 text-xs font-semibold text-white hover:bg-cyan-800"
                >
                  {fit.aimingMarkAction.label}
                </button>
              )}
              {fit.oneUpAction && (
                <button
                  type="button"
                  onClick={() => onApplyFix(fit.oneUpAction!.patch, fit.oneUpAction!.announcement)}
                  className="inline-flex items-center rounded-md border border-cyan-700 bg-white px-2.5 py-1 text-xs font-semibold text-cyan-800 hover:bg-cyan-50"
                >
                  {fit.oneUpAction.label}
                </button>
              )}
              {fit.offsetAction && (
                <button
                  type="button"
                  onClick={() =>
                    onApplyFix(fit.offsetAction!.patch, fit.offsetAction!.announcement)
                  }
                  className="inline-flex items-center rounded-md bg-cyan-700 px-2.5 py-1 text-xs font-semibold text-white hover:bg-cyan-800"
                >
                  {fit.offsetAction.label}
                </button>
              )}
              {fit.combinedAction && (
                <button
                  type="button"
                  onClick={() =>
                    onApplyFix(fit.combinedAction!.patch, fit.combinedAction!.announcement)
                  }
                  className="inline-flex items-center rounded-md bg-cyan-700 px-2.5 py-1 text-xs font-semibold text-white hover:bg-cyan-800"
                >
                  {fit.combinedAction.label}
                </button>
              )}
              {fit.noPracticalFixNote && (
                <span className="text-[11px] font-medium text-rose-900">
                  {fit.noPracticalFixNote}
                </span>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
