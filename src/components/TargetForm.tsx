import { useMemo } from 'react';
import { Pencil, Plus, Trash2, X } from 'lucide-react';
import {
  AMMO_PRESETS,
  CLICK_VALUE_OPTIONS,
  PAPER_SIZES,
  SIGHT_PRESETS,
  findAmmoPreset,
  findSightPreset,
} from '../data/presets';
import type {
  AimingMarkSize,
  AmmoPreset,
  BallisticSolution,
  ColorMode,
  PaperSizeId,
  TargetConfig,
  TargetLayoutMode,
  TargetTemplateId,
  UnitSystem,
  ZeroMode,
} from '../types/target';
import { isSheetOffsetZero } from '../lib/targetLayout';
import {
  PISTOL_CANONICAL_BOUNDS,
  clampToBound,
  getDisplayBounds,
  getEffectiveInputBounds,
  resolveUnitSwitchPatch,
  type NumericBound,
} from '../lib/displayScale';
import {
  TARGET_TEMPLATES,
  defaultCalibratedClickId,
  getTargetTemplate,
} from '../lib/targetTemplates';
import {
  formatAbsOffset,
  formatDistance,
  formatDistanceValue,
  fpsToMps,
  inToMm,
  metersToYds,
  mmToIn,
  mpsToFps,
} from '../lib/units';

interface TargetFormProps {
  config: TargetConfig;
  solution: BallisticSolution;
  customLoads: AmmoPreset[];
  templateNotice?: string | null;
  onDismissTemplateNotice?: () => void;
  onChange: (patch: Partial<TargetConfig>) => void;
  onAddCustomLoad: () => void;
  onEditCustomLoad: (load: AmmoPreset) => void;
  onDeleteCustomLoad: (id: string) => void;
}

const QUICK_DISTANCES = [7, 10, 15, 25];

const AIMING_MARK_OPTIONS: ReadonlyArray<{
  id: AimingMarkSize;
  label: string;
  description: string;
}> = [
  {
    id: 'standard',
    label: 'Standard',
    description: 'Default 0.76" diamond',
  },
  {
    id: 'large',
    label: 'Large',
    description: '1.90" bold diamond · 2–3.25 MOA',
  },
  {
    id: 'xl',
    label: 'XL (25 yd+)',
    description: '3.20" bold diamond · 3.25–6 MOA',
  },
];

export function TargetForm({
  config,
  solution,
  customLoads,
  templateNotice,
  onDismissTemplateNotice,
  onChange,
  onAddCustomLoad,
  onEditCustomLoad,
  onDeleteCustomLoad,
}: TargetFormProps) {
  const isMetric = config.units === 'metric';
  const distUnit = isMetric ? 'm' : 'yd';
  const displayBounds = getDisplayBounds(config.units);
  const isOffsetZero = isSheetOffsetZero(config, solution);

  // Group ammo presets by caliber for clean <optgroup> scanning
  const ammoByCaliber = useMemo(() => {
    const map = new Map<string, typeof AMMO_PRESETS>();
    for (const p of AMMO_PRESETS) {
      const list = map.get(p.caliber) ?? [];
      list.push(p);
      map.set(p.caliber, list);
    }
    return Array.from(map.entries());
  }, []);

  const zeroDisplay = formatDistanceValue(config.zeroDistanceYds, config.units);
  const targetDisplay = formatDistanceValue(config.targetDistanceYds, config.units);
  const mvDisplay = isMetric
    ? Math.round(fpsToMps(config.muzzleVelocityFps))
    : Math.round(config.muzzleVelocityFps);
  const hobDisplay = isMetric
    ? Math.round(inToMm(config.sightHeightIn) * 10) / 10
    : Math.round(config.sightHeightIn * 100) / 100;

  const zeroInputBounds = getEffectiveInputBounds(displayBounds.zeroDistance, zeroDisplay);
  const targetInputBounds = getEffectiveInputBounds(displayBounds.targetDistance, targetDisplay);
  const hobInputBounds = getEffectiveInputBounds(displayBounds.sightHeight, hobDisplay);
  const mvInputBounds = getEffectiveInputBounds(displayBounds.muzzleVelocity, mvDisplay);
  const bcInputBounds = getEffectiveInputBounds(displayBounds.bcG1, config.bcG1);

  const parsePositiveCanonicalInput = (
    raw: string,
    displayBound: NumericBound,
    canonicalBound: NumericBound,
    metricToCanonical?: (value: number) => number
  ): number | null => {
    const val = Number(raw);
    if (!Number.isFinite(val) || val <= 0) return null;
    const clampedDisplay = clampToBound(val, displayBound);
    const canonical =
      isMetric && metricToCanonical ? metricToCanonical(clampedDisplay) : clampedDisplay;
    return clampToBound(canonical, canonicalBound);
  };

  const handleZeroDistanceChange = (raw: string) => {
    const zeroDistanceYds = parsePositiveCanonicalInput(
      raw,
      displayBounds.zeroDistance,
      PISTOL_CANONICAL_BOUNDS.zeroDistanceYds,
      metersToYds
    );
    if (zeroDistanceYds !== null) onChange({ zeroDistanceYds });
  };

  const handleTargetDistanceChange = (raw: string) => {
    const targetDistanceYds = parsePositiveCanonicalInput(
      raw,
      displayBounds.targetDistance,
      PISTOL_CANONICAL_BOUNDS.targetDistanceYds,
      metersToYds
    );
    if (targetDistanceYds !== null) onChange({ targetDistanceYds });
  };

  const selectedCustomLoad = useMemo(
    () => customLoads.find((l) => l.id === config.ammoPresetId) ?? null,
    [customLoads, config.ammoPresetId]
  );

  const handleAmmoSelect = (presetId: string) => {
    const preset = findAmmoPreset(presetId, customLoads);
    if (!preset) return;
    onChange({
      ammoPresetId: preset.id,
      caliberLabel: preset.caliber,
      bulletWeightGr: preset.grain,
      muzzleVelocityFps: preset.muzzleVelocityFps,
      bcG1: preset.bcG1,
      loadDescriptor: preset.compactDescriptor ?? '',
    });
  };

  const handleSightSelect = (presetId: string) => {
    const sight = findSightPreset(presetId);
    if (!sight) return;
    const patch: Partial<TargetConfig> = {
      sightPresetId: sight.id,
      sightHeightIn: sight.heightOverBoreIn,
    };
    if (sight.id === 'iron-sights' && config.clickValueId !== 'none') {
      patch.clickValueId = 'none';
    } else if (sight.id !== 'iron-sights' && config.clickValueId === 'none') {
      patch.clickValueId = defaultCalibratedClickId(config.units);
    }
    onChange(patch);
  };

  const calibratedClickOptions = useMemo(
    () => CLICK_VALUE_OPTIONS.filter((opt) => opt.id !== 'none'),
    []
  );

  const handleUnitsChange = (units: UnitSystem) => {
    const patch = resolveUnitSwitchPatch(config, units);
    if (Object.keys(patch).length > 0) {
      onChange(patch);
    }
  };

  return (
    <form
      onSubmit={(e) => e.preventDefault()}
      aria-label="Pistol zeroing target configuration"
      className="flex flex-col gap-4"
    >
      {/* SECTION 1: ESSENTIAL ZEROING SETUP */}
      <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
        <h2 className="mb-3 text-sm font-semibold text-slate-900">1. Zeroing Setup</h2>

        {/* Zero Mode Radio Group */}
        <fieldset className="mb-4">
          <legend className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-slate-600">
            Zeroing Method
          </legend>
          <div className="grid grid-cols-2 gap-2">
            {(
              [
                {
                  id: 'direct' as ZeroMode,
                  title: 'Direct Zero',
                  desc: 'Shoot at your zero distance',
                },
                {
                  id: 'offset' as ZeroMode,
                  title: 'Offset Zero',
                  desc: 'Zero for far, shoot closer',
                },
              ] as const
            ).map((opt) => {
              const checked = config.zeroMode === opt.id;
              return (
                <label
                  key={opt.id}
                  className={`flex cursor-pointer items-start gap-2 rounded-lg border p-2.5 transition-colors ${
                    checked
                      ? 'border-cyan-600 bg-cyan-50/70 text-slate-950'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <input
                    type="radio"
                    name="zeroMode"
                    value={opt.id}
                    checked={checked}
                    onChange={() => onChange({ zeroMode: opt.id })}
                    className="mt-0.5 shrink-0"
                  />
                  <span className="flex flex-col">
                    <span className="text-xs font-semibold leading-tight">{opt.title}</span>
                    <span className="mt-0.5 text-[11px] leading-snug text-slate-500">{opt.desc}</span>
                  </span>
                </label>
              );
            })}
          </div>
        </fieldset>

        {/* Zero Distance */}
        <div className="mb-4">
          <div className="mb-1.5 flex items-baseline justify-between">
            <label htmlFor="zero-distance" className="text-xs font-semibold text-slate-700">
              Desired Zero Distance ({distUnit})
            </label>
            <div className="flex gap-1">
              {QUICK_DISTANCES.map((d) => {
                const isSelected = Math.abs(zeroDisplay - d) < 0.2;
                return (
                  <button
                    key={d}
                    type="button"
                    onClick={() => handleZeroDistanceChange(String(d))}
                    className={`rounded px-1.5 py-0.5 text-[11px] font-semibold transition-colors ${
                      isSelected
                        ? 'bg-slate-900 text-white'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {d}
                    {distUnit}
                  </button>
                );
              })}
            </div>
          </div>
          <input
            id="zero-distance"
            name="zeroDistance"
            type="number"
            inputMode="decimal"
            min={zeroInputBounds.min}
            max={zeroInputBounds.max}
            step={zeroInputBounds.step}
            value={zeroDisplay}
            onChange={(e) => handleZeroDistanceChange(e.target.value)}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-900"
          />
        </div>

        {/* Target Distance (Offset Mode Only) */}
        {config.zeroMode === 'offset' && (
          <div className="mb-4 rounded-lg border border-amber-200 bg-amber-50/70 p-3">
            <div className="mb-1.5 flex items-baseline justify-between">
              <label htmlFor="target-distance" className="text-xs font-semibold text-amber-950">
                Range / Target Distance ({distUnit})
              </label>
              <div className="flex gap-1">
                {[5, 7, 10, 15].map((d) => {
                  const isSelected = Math.abs(targetDisplay - d) < 0.2;
                  return (
                    <button
                      key={d}
                      type="button"
                      onClick={() => handleTargetDistanceChange(String(d))}
                      className={`rounded px-1.5 py-0.5 text-[11px] font-semibold transition-colors ${
                        isSelected
                          ? 'bg-amber-700 text-white'
                          : 'bg-white text-amber-900 ring-1 ring-amber-300 hover:bg-amber-100'
                      }`}
                    >
                      {d}
                      {distUnit}
                    </button>
                  );
                })}
              </div>
            </div>
            <input
              id="target-distance"
              name="targetDistance"
              type="number"
              inputMode="decimal"
              min={targetInputBounds.min}
              max={targetInputBounds.max}
              step={targetInputBounds.step}
              value={targetDisplay}
              onChange={(e) => handleTargetDistanceChange(e.target.value)}
              aria-describedby="offset-summary-hint"
              className="w-full rounded-lg border border-amber-300 bg-white px-3 py-2 text-sm font-medium text-slate-900"
            />
            <p id="offset-summary-hint" className="mt-2 text-xs text-amber-950">
              {Math.abs(solution.targetOffsetIn) < 0.02 ? (
                <span>POA and POI coincide at this distance.</span>
              ) : (
                <span>
                  Target prints <strong>POI</strong>{' '}
                  <strong>
                    {formatAbsOffset(solution.targetOffsetIn, config.units)}{' '}
                    {solution.targetOffsetIn < 0 ? 'below' : 'above'} POA
                  </strong>{' '}
                  for a {formatDistance(config.zeroDistanceYds, config.units)} zero.
                </span>
              )}
            </p>
          </div>
        )}

        {/* Caliber & Bullet Weight Select */}
        <div>
          <div className="mb-1.5 flex items-center justify-between gap-2">
            <label htmlFor="ammo-preset" className="text-xs font-semibold text-slate-700">
              Caliber &amp; Bullet Weight
            </label>
            <button
              type="button"
              onClick={onAddCustomLoad}
              className="inline-flex items-center gap-1 rounded-md border border-cyan-600/30 bg-cyan-50 px-2 py-0.5 text-[11px] font-semibold text-cyan-800 hover:bg-cyan-100"
            >
              <Plus className="h-3 w-3" aria-hidden="true" />
              Add custom
            </button>
          </div>
          <select
            id="ammo-preset"
            name="ammoPreset"
            value={config.ammoPresetId}
            onChange={(e) => handleAmmoSelect(e.target.value)}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-900"
          >
            {customLoads.length > 0 && (
              <optgroup label="My Custom Loads">
                {customLoads.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
              </optgroup>
            )}
            {ammoByCaliber.map(([caliber, presets]) => (
              <optgroup key={caliber} label={caliber}>
                {presets.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>

          {selectedCustomLoad ? (
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-cyan-200 bg-cyan-50/60 px-2.5 py-1.5 text-[11px] text-slate-700">
              <span>
                Custom load
                {selectedCustomLoad.isEstimatedVelocity || selectedCustomLoad.isEstimatedBc
                  ? ' (auto-estimated ballistics)'
                  : ''}
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => onEditCustomLoad(selectedCustomLoad)}
                  className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-0.5 font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <Pencil className="h-3 w-3" aria-hidden="true" />
                  Edit
                </button>
                <button
                  type="button"
                  onClick={() => onDeleteCustomLoad(selectedCustomLoad.id)}
                  className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-0.5 font-semibold text-slate-600 hover:border-red-200 hover:bg-red-50 hover:text-red-700"
                >
                  <Trash2 className="h-3 w-3" aria-hidden="true" />
                  Delete
                </button>
              </div>
            </div>
          ) : (
            <p className="mt-1 text-[11px] text-slate-500">
              Pre-fills realistic factory pistol velocity &amp; drag. Add your own load above or fine-tune below.
            </p>
          )}
        </div>
      </section>

      {/* SECTION 2: PRINTED TARGET SHEET */}
      <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
        <h2 className="mb-3 text-sm font-semibold text-slate-900">2. Target Sheet &amp; Print</h2>

        <fieldset className="mb-3.5">
          <legend className="mb-1.5 text-xs font-semibold text-slate-700">Target Template</legend>
          <div className="grid grid-cols-1 gap-2">
            {TARGET_TEMPLATES.map((tpl) => {
              const checked = config.templateId === tpl.id;
              return (
                <label
                  key={tpl.id}
                  className={`flex cursor-pointer items-start gap-2 rounded-lg border px-2.5 py-2 transition-colors ${
                    checked
                      ? 'border-cyan-600 bg-cyan-50/70 text-slate-950'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <input
                    type="radio"
                    name="targetTemplate"
                    value={tpl.id}
                    checked={checked}
                    onChange={() => onChange({ templateId: tpl.id as TargetTemplateId })}
                    className="mt-0.5 shrink-0"
                  />
                  <span className="flex flex-col">
                    <span className="text-xs font-semibold leading-tight">{tpl.label}</span>
                    <span className="mt-0.5 text-[11px] leading-snug text-slate-500">
                      {tpl.description}
                    </span>
                  </span>
                </label>
              );
            })}
          </div>
        </fieldset>

        {getTargetTemplate(config.templateId).requiresOpticClicks && (
          <div className="mb-3.5 rounded-lg border border-cyan-200 bg-cyan-50/50 p-2.5">
            <label
              htmlFor="template-click-value"
              className="mb-1 block text-xs font-semibold text-slate-800"
            >
              Optic Click Value
            </label>
            <select
              id="template-click-value"
              name="templateClickValue"
              value={config.clickValueId}
              onChange={(e) => onChange({ clickValueId: e.target.value })}
              className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-900"
            >
              {calibratedClickOptions.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        )}

        {templateNotice && (
          <div
            role="status"
            aria-live="polite"
            className="mb-3.5 flex items-start justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-2 text-[11px] text-amber-950"
          >
            <span>{templateNotice}</span>
            {onDismissTemplateNotice && (
              <button
                type="button"
                onClick={onDismissTemplateNotice}
                aria-label="Dismiss template notice"
                className="shrink-0 rounded p-0.5 text-amber-800 hover:bg-amber-100"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
          </div>
        )}

        {/* Units */}
        <fieldset className="mb-3.5">
          <legend className="mb-1.5 text-xs font-semibold text-slate-700">Units</legend>
          <div className="grid grid-cols-2 gap-2">
            {(
              [
                { id: 'imperial' as UnitSystem, label: 'Imperial (yd / in)' },
                { id: 'metric' as UnitSystem, label: 'Metric (m / cm)' },
              ] as const
            ).map((opt) => (
              <label
                key={opt.id}
                className={`flex cursor-pointer items-center gap-2 rounded-lg border px-2.5 py-2 text-xs font-medium ${
                  config.units === opt.id
                    ? 'border-cyan-600 bg-cyan-50/70 text-slate-950'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                <input
                  type="radio"
                  name="units"
                  value={opt.id}
                  checked={config.units === opt.id}
                  onChange={() => handleUnitsChange(opt.id)}
                />
                {opt.label}
              </label>
            ))}
          </div>
        </fieldset>

        {/* Paper Size */}
        <fieldset className="mb-3.5">
          <legend className="mb-1.5 text-xs font-semibold text-slate-700">Paper Size</legend>
          <div className="grid grid-cols-3 gap-2">
            {(['letter', 'a4', 'ledger'] as PaperSizeId[]).map((id) => {
              const p = PAPER_SIZES[id];
              return (
                <label
                  key={id}
                  className={`flex cursor-pointer items-center justify-center gap-1.5 rounded-lg border px-2 py-2 text-xs font-medium ${
                    config.paperSize === id
                      ? 'border-cyan-600 bg-cyan-50/70 text-slate-950'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <input
                    type="radio"
                    name="paperSize"
                    value={id}
                    checked={config.paperSize === id}
                    onChange={() => onChange({ paperSize: id })}
                  />
                  {p.shortLabel}
                </label>
              );
            })}
          </div>
        </fieldset>

        {/* Layout Mode */}
        <fieldset className="mb-3.5">
          <legend className="mb-1.5 text-xs font-semibold text-slate-700">Target Layout</legend>
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                { id: 'single' as TargetLayoutMode, label: 'Single' },
                { id: 'two-up' as TargetLayoutMode, label: '2-Up' },
                { id: 'four-up' as TargetLayoutMode, label: '4-Up' },
              ] as const
            ).map((opt) => (
              <label
                key={opt.id}
                className={`flex cursor-pointer items-center justify-center gap-1.5 rounded-lg border px-2 py-2 text-xs font-medium ${
                  config.layoutMode === opt.id
                    ? 'border-cyan-600 bg-cyan-50/70 text-slate-950'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                <input
                  type="radio"
                  name="layoutMode"
                  value={opt.id}
                  checked={config.layoutMode === opt.id}
                  onChange={() => onChange({ layoutMode: opt.id })}
                />
                {opt.label}
              </label>
            ))}
          </div>
        </fieldset>

        {/* Aiming Mark Size */}
        <fieldset
          className="mb-3.5"
          aria-describedby={isOffsetZero ? 'aiming-mark-size-note' : undefined}
        >
          <legend className="mb-1.5 text-xs font-semibold text-slate-700">Aiming Mark Size</legend>
          <div className="grid grid-cols-1 gap-2">
            {AIMING_MARK_OPTIONS.map((opt) => {
              const checked = config.aimingMarkSize === opt.id;
              return (
                <label
                  key={opt.id}
                  className={`flex items-start gap-2 rounded-lg border px-2.5 py-2 transition-colors ${
                    isOffsetZero
                      ? checked
                        ? 'cursor-not-allowed border-slate-300 bg-slate-100 text-slate-600 opacity-75'
                        : 'cursor-not-allowed border-slate-200 bg-slate-50 text-slate-500 opacity-60'
                      : checked
                        ? 'cursor-pointer border-cyan-600 bg-cyan-50/70 text-slate-950'
                        : 'cursor-pointer border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <input
                    type="radio"
                    name="aimingMarkSize"
                    value={opt.id}
                    checked={checked}
                    disabled={isOffsetZero}
                    onChange={() => onChange({ aimingMarkSize: opt.id })}
                    className="mt-0.5 shrink-0"
                  />
                  <span className="flex flex-col">
                    <span className="text-xs font-semibold leading-tight">{opt.label}</span>
                    <span className="mt-0.5 text-[11px] leading-snug text-slate-500">
                      {opt.description}
                    </span>
                  </span>
                </label>
              );
            })}
          </div>
          {isOffsetZero && (
            <p
              id="aiming-mark-size-note"
              className="mt-1.5 text-[11px] leading-snug text-slate-600"
            >
              Offset Zero prints the Standard diamond at POA so the offset POI circle stays unobstructed. Your saved size stays preserved for Direct Zero.
            </p>
          )}
        </fieldset>

        {/* Color Mode */}
        <fieldset className="mb-3.5">
          <legend className="mb-1.5 text-xs font-semibold text-slate-700">Print Color</legend>
          <div className="grid grid-cols-2 gap-2">
            {(
              [
                { id: 'bw' as ColorMode, label: 'B&W (Printer-Friendly)' },
                { id: 'color' as ColorMode, label: 'High-Vis Cyan/Amber' },
              ] as const
            ).map((opt) => (
              <label
                key={opt.id}
                className={`flex cursor-pointer items-center gap-2 rounded-lg border px-2.5 py-2 text-xs font-medium ${
                  config.colorMode === opt.id
                    ? 'border-cyan-600 bg-cyan-50/70 text-slate-950'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                <input
                  type="radio"
                  name="colorMode"
                  value={opt.id}
                  checked={config.colorMode === opt.id}
                  onChange={() => onChange({ colorMode: opt.id })}
                />
                {opt.label}
              </label>
            ))}
          </div>
        </fieldset>

        {/* Include Holdover Table checkbox */}
        <div className="mb-3.5 flex items-center gap-2">
          <input
            id="include-holdover-table"
            name="includeHoldoverTable"
            type="checkbox"
            checked={config.includeHoldoverTable}
            onChange={(e) => onChange({ includeHoldoverTable: e.target.checked })}
            className="h-4 w-4 rounded border-slate-300"
          />
          <label htmlFor="include-holdover-table" className="cursor-pointer text-xs font-medium text-slate-700">
            Print holdover reference table on bottom of target
          </label>
        </div>

        {/* Optional Target Label */}
        <div>
          <label htmlFor="target-title" className="mb-1 block text-xs font-semibold text-slate-700">
            Sheet Label <span className="font-normal text-slate-400">(optional)</span>
          </label>
          <input
            id="target-title"
            name="title"
            type="text"
            maxLength={48}
            value={config.title}
            onChange={(e) => onChange({ title: e.target.value })}
            placeholder="e.g. Glock 19 MOS — 124gr HST"
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400"
          />
        </div>
      </section>

      {/* SECTION 3: COLLAPSIBLE PROGRESSIVE DISCLOSURE FOR OPTIONAL FINE-TUNING */}
      <details className="disclosure-panel rounded-xl border border-slate-200 bg-white shadow-xs">
        <summary className="px-4 py-3 text-sm font-semibold text-slate-800 hover:bg-slate-50">
          <span>Fine-Tune Sight &amp; Ballistics</span>
          <span className="ml-auto text-[11px] font-normal text-slate-500">Optional</span>
        </summary>
        <div className="space-y-4 border-t border-slate-100 p-4">
          {/* Sight / Optic Height Presets */}
          <fieldset>
            <legend className="mb-1.5 text-xs font-semibold text-slate-700">
              Sight Type (Height Over Bore)
            </legend>
            <div className="grid grid-cols-1 gap-1.5">
              {SIGHT_PRESETS.map((s) => {
                const checked = config.sightPresetId === s.id;
                return (
                  <label
                    key={s.id}
                    className={`flex cursor-pointer items-start gap-2 rounded-lg border px-2.5 py-2 ${
                      checked
                        ? 'border-cyan-600 bg-cyan-50/70 text-slate-950'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <input
                      type="radio"
                      name="sightPreset"
                      value={s.id}
                      checked={checked}
                      onChange={() => handleSightSelect(s.id)}
                      className="mt-0.5 shrink-0"
                    />
                    <span className="flex flex-col">
                      <span className="text-xs font-semibold">{s.label}</span>
                      <span className="text-[11px] text-slate-500">{s.description}</span>
                    </span>
                  </label>
                );
              })}
            </div>
          </fieldset>

          {/* Exact Sight Height Override */}
          <div>
            <label htmlFor="sight-height" className="mb-1 block text-xs font-semibold text-slate-700">
              Exact Sight Height Over Bore ({isMetric ? 'mm' : 'inches'})
            </label>
            <input
              id="sight-height"
              name="sightHeight"
              type="number"
              inputMode="decimal"
              min={hobInputBounds.min}
              max={hobInputBounds.max}
              step={hobInputBounds.step}
              value={hobDisplay}
              onChange={(e) => {
                const sightHeightIn = parsePositiveCanonicalInput(
                  e.target.value,
                  displayBounds.sightHeight,
                  PISTOL_CANONICAL_BOUNDS.sightHeightIn,
                  mmToIn
                );
                if (sightHeightIn !== null) {
                  onChange({ sightPresetId: 'custom', sightHeightIn });
                }
              }}
              aria-describedby="hob-hint"
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
            />
            <p id="hob-hint" className="mt-1 text-[11px] text-slate-500">
              Center of barrel bore to center of optic window or front sight tip.
            </p>
          </div>

          {/* Optic Click Value */}
          <div>
            <label htmlFor="click-value" className="mb-1 block text-xs font-semibold text-slate-700">
              Optic Adjustment Click Value
            </label>
            <select
              id="click-value"
              name="clickValue"
              value={config.clickValueId}
              onChange={(e) => onChange({ clickValueId: e.target.value })}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
            >
              {CLICK_VALUE_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          {/* Muzzle Velocity */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="muzzle-velocity" className="mb-1 block text-xs font-semibold text-slate-700">
                Muzzle Velocity ({isMetric ? 'm/s' : 'fps'})
              </label>
              <input
                id="muzzle-velocity"
                name="muzzleVelocity"
                type="number"
                inputMode="numeric"
                min={mvInputBounds.min}
                max={mvInputBounds.max}
                step={mvInputBounds.step}
                value={mvDisplay}
                onChange={(e) => {
                  const muzzleVelocityFps = parsePositiveCanonicalInput(
                    e.target.value,
                    displayBounds.muzzleVelocity,
                    PISTOL_CANONICAL_BOUNDS.muzzleVelocityFps,
                    mpsToFps
                  );
                  if (muzzleVelocityFps !== null) onChange({ muzzleVelocityFps });
                }}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
              />
              <p className="mt-1 text-[11px] text-slate-500">From ammo box or chrono</p>
            </div>

            {/* G1 BC */}
            <div>
              <label htmlFor="bc-g1" className="mb-1 block text-xs font-semibold text-slate-700">
                Ballistic Coeff. (G1)
              </label>
              <input
                id="bc-g1"
                name="bcG1"
                type="number"
                inputMode="decimal"
                min={bcInputBounds.min}
                max={bcInputBounds.max}
                step={bcInputBounds.step}
                value={config.bcG1}
                onChange={(e) => {
                  const bcG1 = parsePositiveCanonicalInput(
                    e.target.value,
                    displayBounds.bcG1,
                    PISTOL_CANONICAL_BOUNDS.bcG1
                  );
                  if (bcG1 !== null) onChange({ bcG1 });
                }}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
              />
              <p className="mt-1 text-[11px] text-slate-500">Usually leave as preset</p>
            </div>
          </div>
        </div>
      </details>
    </form>
  );
}
