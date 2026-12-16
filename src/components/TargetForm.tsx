import { useEffect, useMemo, useRef, useState } from 'react';
import { Pencil, Plus, Trash2, X } from 'lucide-react';
import {
  AIMING_MARK_OPTIONS,
  AMMO_PRESETS,
  CLICK_VALUE_OPTIONS,
  DEFAULT_ALT_AMMO_FIELDS,
  PAPER_SIZES,
  SIGHT_PRESETS,
  ammoPresetToConfigPatch,
  findAmmoPreset,
  findSightPreset,
  type AmmoLoadSlot,
} from '../data/presets';
import { hasActiveMeasuredShift } from '../lib/ballistics';
import { computeAltShiftBinding, isAltShiftBindingValid } from '../lib/storage';
import type {
  AmmoPreset,
  BallisticSolution,
  OpticColor,
  OpticFlavor,
  PaperSizeId,
  SheetScheme,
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
  cmToIn,
  formatAbsOffset,
  formatDistance,
  formatDistanceValue,
  fpsToMps,
  inToCm,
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
  shiftInvalidationNotice?: string | null;
  onDismissShiftInvalidationNotice?: () => void;
  onChange: (patch: Partial<TargetConfig>) => void;
  onAddCustomLoad: (slot?: 'zeroed' | 'alternate') => void;
  onEditCustomLoad: (load: AmmoPreset, slot?: 'zeroed' | 'alternate') => void;
  onDeleteCustomLoad: (id: string) => void;
}

const QUICK_DISTANCES = [7, 10, 15, 25];
const INCOMPLETE_NUM_TOKEN_RE = /^(?:[+-]|[+-]?\.)$/;

function formatShiftAxisDraft(inches: number | null | undefined, units: UnitSystem): string {
  if (inches === null || inches === undefined || !Number.isFinite(inches)) return '';
  if (units === 'metric') {
    const cm = Math.round(inToCm(inches) * 10) / 10;
    return cm > 0 ? `+${cm}` : String(cm);
  }
  const val = Math.round(inches * 100) / 100;
  return val > 0 ? `+${val}` : String(val);
}

function draftMatchesAxis(
  draft: string,
  committedIn: number | null | undefined,
  units: UnitSystem,
): boolean {
  const trimmed = draft.trim();
  if (committedIn === null || committedIn === undefined) return trimmed === '';
  if (trimmed === '') return committedIn === 0;
  if (INCOMPLETE_NUM_TOKEN_RE.test(trimmed)) return false;
  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed)) return false;
  const canonical = units === 'metric' ? cmToIn(parsed) : parsed;
  return Math.abs(canonical - committedIn) < 1e-4;
}

interface AmmoLoadSelectorFieldProps {
  slot: AmmoLoadSlot;
  selectId: string;
  selectName: string;
  label: string;
  value: string;
  customLoads: AmmoPreset[];
  ammoByCaliber: ReadonlyArray<readonly [string, typeof AMMO_PRESETS]>;
  selectedCustomLoad: AmmoPreset | null;
  helperText?: string;
  onSelect: (presetId: string) => void;
  onAddCustom: () => void;
  onEditCustom: (load: AmmoPreset) => void;
  onDeleteCustom: (id: string) => void;
}

function AmmoLoadSelectorField({
  slot,
  selectId,
  selectName,
  label,
  value,
  customLoads,
  ammoByCaliber,
  selectedCustomLoad,
  helperText,
  onSelect,
  onAddCustom,
  onEditCustom,
  onDeleteCustom,
}: AmmoLoadSelectorFieldProps) {
  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <label htmlFor={selectId} className="text-xs font-semibold text-slate-700">
          {label}
        </label>
        <button
          type="button"
          onClick={onAddCustom}
          className="inline-flex items-center gap-1 rounded-md border border-cyan-600/30 bg-cyan-50 px-2 py-0.5 text-[11px] font-semibold text-cyan-800 hover:bg-cyan-100"
        >
          <Plus className="h-3 w-3" aria-hidden="true" />
          Add custom
        </button>
      </div>
      <select
        id={selectId}
        name={selectName}
        value={value}
        onChange={(e) => onSelect(e.target.value)}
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
            {slot === 'alternate' ? 'Custom alternate load' : 'Custom load'}
            {selectedCustomLoad.isEstimatedVelocity || selectedCustomLoad.isEstimatedBc
              ? ' (auto-estimated ballistics)'
              : ''}
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => onEditCustom(selectedCustomLoad)}
              className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-0.5 font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Pencil className="h-3 w-3" aria-hidden="true" />
              Edit
            </button>
            <button
              type="button"
              onClick={() => onDeleteCustom(selectedCustomLoad.id)}
              className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-0.5 font-semibold text-slate-600 hover:border-red-200 hover:bg-red-50 hover:text-red-700"
            >
              <Trash2 className="h-3 w-3" aria-hidden="true" />
              Delete
            </button>
          </div>
        </div>
      ) : (
        helperText && <p className="mt-1 text-[11px] text-slate-500">{helperText}</p>
      )}
    </div>
  );
}

interface BallisticOverrideFieldsProps {
  mvId: string;
  mvName: string;
  mvLabel: string;
  mvValue: number;
  mvBounds: NumericBound;
  mvHint: string;
  onMvChange: (raw: string) => void;
  bcId: string;
  bcName: string;
  bcLabel: string;
  bcValue: number;
  bcBounds: NumericBound;
  bcHint: string;
  onBcChange: (raw: string) => void;
}

function BallisticOverrideFields({
  mvId,
  mvName,
  mvLabel,
  mvValue,
  mvBounds,
  mvHint,
  onMvChange,
  bcId,
  bcName,
  bcLabel,
  bcValue,
  bcBounds,
  bcHint,
  onBcChange,
}: BallisticOverrideFieldsProps) {
  return (
    <div className="grid grid-cols-2 gap-3">
      <div>
        <label htmlFor={mvId} className="mb-1 block text-xs font-semibold text-slate-700">
          {mvLabel}
        </label>
        <input
          id={mvId}
          name={mvName}
          type="number"
          inputMode="numeric"
          min={mvBounds.min}
          max={mvBounds.max}
          step={mvBounds.step}
          value={mvValue}
          onChange={(e) => onMvChange(e.target.value)}
          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
        />
        <p className="mt-1 text-[11px] text-slate-500">{mvHint}</p>
      </div>

      <div>
        <label htmlFor={bcId} className="mb-1 block text-xs font-semibold text-slate-700">
          {bcLabel}
        </label>
        <input
          id={bcId}
          name={bcName}
          type="number"
          inputMode="decimal"
          min={bcBounds.min}
          max={bcBounds.max}
          step={bcBounds.step}
          value={bcValue}
          onChange={(e) => onBcChange(e.target.value)}
          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
        />
        <p className="mt-1 text-[11px] text-slate-500">{bcHint}</p>
      </div>
    </div>
  );
}

export function TargetForm({
  config,
  solution,
  customLoads,
  templateNotice,
  onDismissTemplateNotice,
  shiftInvalidationNotice,
  onDismissShiftInvalidationNotice,
  onChange,
  onAddCustomLoad,
  onEditCustomLoad,
  onDeleteCustomLoad,
}: TargetFormProps) {
  const isMetric = config.units === 'metric';
  const distUnit = isMetric ? 'm' : 'yd';
  const offsetUnit = isMetric ? 'cm' : 'in';
  const displayBounds = getDisplayBounds(config.units);
  const isOffsetZero = isSheetOffsetZero(config, solution);
  const isAltAmmo = config.zeroMode === 'alt-ammo';
  const isAimingMarkLocked = isOffsetZero;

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
  const altTargetYds = config.altTargetDistanceYds ?? DEFAULT_ALT_AMMO_FIELDS.altTargetDistanceYds;
  const altTargetDisplay = formatDistanceValue(altTargetYds, config.units);
  const committedTestYds = config.altTestDistanceYds ?? altTargetYds;
  const committedTestDisplay = formatDistanceValue(committedTestYds, config.units);
  const mvDisplay = isMetric
    ? Math.round(fpsToMps(config.muzzleVelocityFps))
    : Math.round(config.muzzleVelocityFps);
  const altMvFps = config.altMuzzleVelocityFps ?? DEFAULT_ALT_AMMO_FIELDS.altMuzzleVelocityFps;
  const altBcVal = config.altBcG1 ?? DEFAULT_ALT_AMMO_FIELDS.altBcG1;
  const altMvDisplay = isMetric ? Math.round(fpsToMps(altMvFps)) : Math.round(altMvFps);
  const hobDisplay = isMetric
    ? Math.round(inToMm(config.sightHeightIn) * 10) / 10
    : Math.round(config.sightHeightIn * 100) / 100;

  const zeroInputBounds = getEffectiveInputBounds(displayBounds.zeroDistance, zeroDisplay);
  const targetInputBounds = getEffectiveInputBounds(displayBounds.targetDistance, targetDisplay);
  const altTargetInputBounds = getEffectiveInputBounds(displayBounds.targetDistance, altTargetDisplay);
  const hobInputBounds = getEffectiveInputBounds(displayBounds.sightHeight, hobDisplay);
  const mvInputBounds = getEffectiveInputBounds(displayBounds.muzzleVelocity, mvDisplay);
  const bcInputBounds = getEffectiveInputBounds(displayBounds.bcG1, config.bcG1);
  const altMvInputBounds = getEffectiveInputBounds(displayBounds.muzzleVelocity, altMvDisplay);
  const altBcInputBounds = getEffectiveInputBounds(displayBounds.bcG1, altBcVal);

  const hasMeasuredShift = hasActiveMeasuredShift(config);
  const prevUnitsRef = useRef(config.units);
  const [draftTestDist, setDraftTestDist] = useState<string>(() => String(committedTestDisplay));
  const [draftElev, setDraftElev] = useState<string>(() =>
    formatShiftAxisDraft(config.altMeasuredElevIn, config.units),
  );
  const [draftWind, setDraftWind] = useState<string>(() =>
    formatShiftAxisDraft(config.altMeasuredWindIn, config.units),
  );
  const [shiftError, setShiftError] = useState<{
    field: 'test' | 'elev' | 'wind';
    message: string;
  } | null>(null);

  useEffect(() => {
    const unitsChanged = prevUnitsRef.current !== config.units;
    prevUnitsRef.current = config.units;

    const testParsed = Number(draftTestDist.trim());
    const testMatches =
      !unitsChanged &&
      draftTestDist.trim() !== '' &&
      Number.isFinite(testParsed) &&
      Math.abs(testParsed - committedTestDisplay) < 1e-4;
    if (!testMatches) {
      setDraftTestDist(String(committedTestDisplay));
    }

    if (unitsChanged || !draftMatchesAxis(draftElev, config.altMeasuredElevIn, config.units)) {
      setDraftElev(formatShiftAxisDraft(config.altMeasuredElevIn, config.units));
    }
    if (unitsChanged || !draftMatchesAxis(draftWind, config.altMeasuredWindIn, config.units)) {
      setDraftWind(formatShiftAxisDraft(config.altMeasuredWindIn, config.units));
    }
    setShiftError(null);
  }, [
    config.units,
    config.altMeasuredElevIn,
    config.altMeasuredWindIn,
    committedTestDisplay,
    shiftInvalidationNotice,
  ]);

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

  const handleAltTargetDistanceChange = (raw: string) => {
    const altTargetDistanceYds = parsePositiveCanonicalInput(
      raw,
      displayBounds.targetDistance,
      PISTOL_CANONICAL_BOUNDS.targetDistanceYds,
      metersToYds,
    );
    if (altTargetDistanceYds !== null) {
      const patch: Partial<TargetConfig> = { altTargetDistanceYds };
      if (!hasMeasuredShift) {
        patch.altTestDistanceYds = altTargetDistanceYds;
      }
      onChange(patch);
    }
  };

  const selectedCustomLoad = useMemo(
    () => customLoads.find((l) => l.id === config.ammoPresetId) ?? null,
    [customLoads, config.ammoPresetId]
  );

  const selectedAltPresetId = config.altAmmoPresetId ?? DEFAULT_ALT_AMMO_FIELDS.altAmmoPresetId;
  const selectedAltCustomLoad = useMemo(
    () => customLoads.find((l) => l.id === selectedAltPresetId) ?? null,
    [customLoads, selectedAltPresetId],
  );

  const handleLoadSelect = (presetId: string, slot: AmmoLoadSlot) => {
    const preset = findAmmoPreset(presetId, customLoads);
    if (preset) onChange(ammoPresetToConfigPatch(preset, slot));
  };

  const commitMeasuredShiftDrafts = (elevStr: string, windStr: string, testStr: string) => {
    const eTrim = elevStr.trim();
    const wTrim = windStr.trim();
    const tTrim = testStr.trim();

    if (
      INCOMPLETE_NUM_TOKEN_RE.test(eTrim) ||
      INCOMPLETE_NUM_TOKEN_RE.test(wTrim) ||
      INCOMPLETE_NUM_TOKEN_RE.test(tTrim)
    ) {
      return;
    }

    if (eTrim === '' && wTrim === '') {
      setShiftError(null);
      if (hasMeasuredShift) {
        onChange({
          altMeasuredElevIn: null,
          altMeasuredWindIn: null,
          altShiftBinding: undefined,
        });
      }
      return;
    }

    const testNum = tTrim === '' ? committedTestDisplay : Number(tTrim);
    const { min: minTest, max: maxTest } = getEffectiveInputBounds(
      displayBounds.altTestDistance,
      committedTestDisplay,
    );
    if (!Number.isFinite(testNum) || testNum < minTest || testNum > maxTest) {
      setShiftError({
        field: 'test',
        message: `Test distance must be between ${minTest} and ${maxTest} ${distUnit}.`,
      });
      return;
    }

    const committedElevDisplay =
      config.altMeasuredElevIn != null
        ? Number(formatShiftAxisDraft(config.altMeasuredElevIn, config.units))
        : 0;
    const { min: minElevOff, max: maxElevOff } = getEffectiveInputBounds(
      displayBounds.altMeasuredOffset,
      committedElevDisplay,
    );
    const elevNum = eTrim === '' ? 0 : Number(eTrim);
    if (!Number.isFinite(elevNum) || elevNum < minElevOff || elevNum > maxElevOff) {
      setShiftError({
        field: 'elev',
        message: `Vertical shift must be between ${minElevOff} and +${maxElevOff} ${offsetUnit}.`,
      });
      return;
    }

    const committedWindDisplay =
      config.altMeasuredWindIn != null
        ? Number(formatShiftAxisDraft(config.altMeasuredWindIn, config.units))
        : 0;
    const { min: minWindOff, max: maxWindOff } = getEffectiveInputBounds(
      displayBounds.altMeasuredOffset,
      committedWindDisplay,
    );
    const windNum = wTrim === '' ? 0 : Number(wTrim);
    if (!Number.isFinite(windNum) || windNum < minWindOff || windNum > maxWindOff) {
      setShiftError({
        field: 'wind',
        message: `Horizontal shift must be between ${minWindOff} and +${maxWindOff} ${offsetUnit}.`,
      });
      return;
    }

    setShiftError(null);
    const testYds = clampToBound(
      isMetric ? metersToYds(testNum) : testNum,
      PISTOL_CANONICAL_BOUNDS.altTestDistanceYds,
    );
    const elevIn = clampToBound(
      isMetric ? cmToIn(elevNum) : elevNum,
      PISTOL_CANONICAL_BOUNDS.altMeasuredOffsetIn,
    );
    const windIn = clampToBound(
      isMetric ? cmToIn(windNum) : windNum,
      PISTOL_CANONICAL_BOUNDS.altMeasuredOffsetIn,
    );
    const unchanged =
      isAltShiftBindingValid(config) &&
      config.altTestDistanceYds === testYds &&
      config.altMeasuredElevIn === elevIn &&
      config.altMeasuredWindIn === windIn;
    if (unchanged) return;

    onChange({
      altTestDistanceYds: testYds,
      altMeasuredElevIn: elevIn,
      altMeasuredWindIn: windIn,
      altShiftBinding: computeAltShiftBinding(config),
    });
  };

  const handleMeasuredBlur = () => {
    const eTrim = draftElev.trim();
    const wTrim = draftWind.trim();
    const tTrim = draftTestDist.trim();
    let changedIncomplete = false;

    let nextElev = draftElev;
    let nextWind = draftWind;
    let nextTest = draftTestDist;

    if (eTrim !== '' && INCOMPLETE_NUM_TOKEN_RE.test(eTrim)) {
      nextElev = formatShiftAxisDraft(config.altMeasuredElevIn, config.units);
      setDraftElev(nextElev);
      changedIncomplete = true;
    }
    if (wTrim !== '' && INCOMPLETE_NUM_TOKEN_RE.test(wTrim)) {
      nextWind = formatShiftAxisDraft(config.altMeasuredWindIn, config.units);
      setDraftWind(nextWind);
      changedIncomplete = true;
    }
    if (tTrim === '' || INCOMPLETE_NUM_TOKEN_RE.test(tTrim)) {
      nextTest = String(committedTestDisplay);
      setDraftTestDist(nextTest);
      changedIncomplete = true;
    }

    if (changedIncomplete) {
      commitMeasuredShiftDrafts(nextElev, nextWind, nextTest);
    }
  };

  const handleClearMeasuredShift = () => {
    setDraftElev('');
    setDraftWind('');
    setDraftTestDist(String(altTargetDisplay));
    setShiftError(null);
    onChange({
      altTestDistanceYds: altTargetYds,
      altMeasuredElevIn: null,
      altMeasuredWindIn: null,
      altShiftBinding: undefined,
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
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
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
                  desc: 'Zero far, shoot closer',
                },
                {
                  id: 'alt-ammo' as ZeroMode,
                  title: 'Alt Ammo',
                  desc: 'Compare 2nd load POI',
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
                    onChange={() => {
                      if (opt.id === 'alt-ammo' && !config.altAmmoPresetId) {
                        onChange({ ...DEFAULT_ALT_AMMO_FIELDS, zeroMode: 'alt-ammo' });
                      } else {
                        onChange({ zeroMode: opt.id });
                      }
                    }}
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
              {isAltAmmo ? `Primary Zero Distance (${distUnit})` : `Desired Zero Distance (${distUnit})`}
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

        <AmmoLoadSelectorField
          slot="zeroed"
          selectId="ammo-preset"
          selectName="ammoPreset"
          label={isAltAmmo ? 'Zeroed (Primary) Load' : 'Caliber & Bullet Weight'}
          value={config.ammoPresetId}
          customLoads={customLoads}
          ammoByCaliber={ammoByCaliber}
          selectedCustomLoad={selectedCustomLoad}
          helperText="Pre-fills realistic factory pistol velocity & drag. Add your own load above or fine-tune below."
          onSelect={(presetId) => handleLoadSelect(presetId, 'zeroed')}
          onAddCustom={() => onAddCustomLoad('zeroed')}
          onEditCustom={(load) => onEditCustomLoad(load, 'zeroed')}
          onDeleteCustom={onDeleteCustomLoad}
        />

        {isAltAmmo && (
          <div className="mt-4 space-y-4 border-t border-slate-100 pt-4">
            <AmmoLoadSelectorField
              slot="alternate"
              selectId="alt-ammo-preset"
              selectName="altAmmoPreset"
              label="Alternate Load (Shooting Today)"
              value={selectedAltPresetId}
              customLoads={customLoads}
              ammoByCaliber={ammoByCaliber}
              selectedCustomLoad={selectedAltCustomLoad}
              onSelect={(presetId) => handleLoadSelect(presetId, 'alternate')}
              onAddCustom={() => onAddCustomLoad('alternate')}
              onEditCustom={(load) => onEditCustomLoad(load, 'alternate')}
              onDeleteCustom={onDeleteCustomLoad}
            />

            <div className="rounded-lg border border-amber-200 bg-amber-50/70 p-3">
              <div className="mb-1.5 flex items-baseline justify-between">
                <label htmlFor="alt-target-distance" className="text-xs font-semibold text-amber-950">
                  Target Shooting Distance ({distUnit})
                </label>
                <div className="flex gap-1">
                  {QUICK_DISTANCES.map((d) => {
                    const isSelected = Math.abs(altTargetDisplay - d) < 0.2;
                    return (
                      <button
                        key={d}
                        type="button"
                        onClick={() => handleAltTargetDistanceChange(String(d))}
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
                id="alt-target-distance"
                name="altTargetDistance"
                type="number"
                inputMode="decimal"
                min={altTargetInputBounds.min}
                max={altTargetInputBounds.max}
                step={altTargetInputBounds.step}
                value={altTargetDisplay}
                onChange={(e) => handleAltTargetDistanceChange(e.target.value)}
                aria-describedby="alt-target-summary-hint"
                className="w-full rounded-lg border border-amber-300 bg-white px-3 py-2 text-sm font-medium text-slate-900"
              />
              {solution.altSolution && (
                <p id="alt-target-summary-hint" className="mt-2 text-xs text-amber-950">
                  {solution.altSolution.basis === 'pure-g1'
                    ? 'Pure G1 estimate (excludes barrel time & recoil impulse).'
                    : solution.altSolution.shootingExtrapolated
                      ? 'Extrapolated from measured test shift — confirm live past 2x test distance.'
                      : 'Calibrated from your measured group shift.'}
                </p>
              )}
            </div>

            <div className="rounded-lg border border-slate-200 bg-slate-50/80 p-3">
              <div className="mb-2 flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-xs font-semibold text-slate-900">
                    Measured Group Shift (Optional)
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Optional: enter actual paper POI vs POA to replace the G1 estimates with measured clicks.
                  </p>
                </div>
                <span
                  className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide ${
                    hasMeasuredShift
                      ? 'bg-cyan-700 text-white'
                      : 'bg-slate-200 text-slate-700'
                  }`}
                >
                  {hasMeasuredShift ? 'Measured' : 'Pure G1'}
                </span>
              </div>

              {shiftInvalidationNotice && (
                <div
                  role="status"
                  aria-live="polite"
                  className="mb-2.5 flex items-start justify-between gap-2 rounded-md border border-amber-200 bg-amber-50 px-2.5 py-2 text-[11px] text-amber-950"
                >
                  <span>{shiftInvalidationNotice}</span>
                  {onDismissShiftInvalidationNotice && (
                    <button
                      type="button"
                      onClick={onDismissShiftInvalidationNotice}
                      aria-label="Dismiss measured shift notice"
                      className="shrink-0 rounded p-0.5 text-amber-800 hover:bg-amber-100"
                    >
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  )}
                </div>
              )}

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                <div>
                  <label htmlFor="alt-test-distance" className="mb-1 block text-[11px] font-semibold text-slate-700">
                    Test Dist ({distUnit})
                  </label>
                  <input
                    id="alt-test-distance"
                    name="altTestDistance"
                    type="text"
                    inputMode="decimal"
                    value={draftTestDist}
                    onChange={(e) => {
                      setDraftTestDist(e.target.value);
                      commitMeasuredShiftDrafts(draftElev, draftWind, e.target.value);
                    }}
                    onBlur={handleMeasuredBlur}
                    aria-invalid={shiftError?.field === 'test' ? 'true' : undefined}
                    aria-describedby={shiftError ? 'alt-measured-shift-error' : undefined}
                    className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-900"
                  />
                </div>

                <div>
                  <label htmlFor="alt-measured-elev" className="mb-1 block text-[11px] font-semibold text-slate-700">
                    Elev ({offsetUnit})
                  </label>
                  <input
                    id="alt-measured-elev"
                    name="altMeasuredElev"
                    type="text"
                    inputMode="text"
                    placeholder={isMetric ? '-2.5' : '-1.0'}
                    value={draftElev}
                    onChange={(e) => {
                      setDraftElev(e.target.value);
                      commitMeasuredShiftDrafts(e.target.value, draftWind, draftTestDist);
                    }}
                    onBlur={handleMeasuredBlur}
                    aria-invalid={shiftError?.field === 'elev' ? 'true' : undefined}
                    aria-describedby={
                      shiftError ? 'alt-measured-shift-error' : 'alt-measured-elev-hint'
                    }
                    className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-900 placeholder:text-slate-400"
                  />
                  <p id="alt-measured-elev-hint" className="mt-0.5 text-[10px] text-slate-500">
                    + High / - Low
                  </p>
                </div>

                <div>
                  <label htmlFor="alt-measured-wind" className="mb-1 block text-[11px] font-semibold text-slate-700">
                    Wind ({offsetUnit})
                  </label>
                  <input
                    id="alt-measured-wind"
                    name="altMeasuredWind"
                    type="text"
                    inputMode="text"
                    placeholder="0"
                    value={draftWind}
                    onChange={(e) => {
                      setDraftWind(e.target.value);
                      commitMeasuredShiftDrafts(draftElev, e.target.value, draftTestDist);
                    }}
                    onBlur={handleMeasuredBlur}
                    aria-invalid={shiftError?.field === 'wind' ? 'true' : undefined}
                    aria-describedby={
                      shiftError ? 'alt-measured-shift-error' : 'alt-measured-wind-hint'
                    }
                    className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-900 placeholder:text-slate-400"
                  />
                  <p id="alt-measured-wind-hint" className="mt-0.5 text-[10px] text-slate-500">
                    + Right / - Left
                  </p>
                </div>
              </div>

              {shiftError && (
                <p
                  id="alt-measured-shift-error"
                  role="alert"
                  className="mt-2 text-xs font-medium text-red-600"
                >
                  {shiftError.message}
                </p>
              )}

              <div className="mt-2.5 flex justify-end">
                <button
                  type="button"
                  disabled={!hasMeasuredShift}
                  onClick={handleClearMeasuredShift}
                  className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-45"
                >
                  Clear measured shift
                </button>
              </div>
            </div>
          </div>
        )}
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

        <fieldset
          className="mb-3.5"
          aria-describedby={isAimingMarkLocked ? 'aiming-mark-size-note' : undefined}
        >
          <legend className="mb-1.5 text-xs font-semibold text-slate-700">Aiming Mark Size</legend>
          <div className="grid grid-cols-1 gap-2">
            {AIMING_MARK_OPTIONS.map((opt) => {
              const checked = config.aimingMarkSize === opt.id;
              return (
                <label
                  key={opt.id}
                  className={`flex items-start gap-2 rounded-lg border px-2.5 py-2 transition-colors ${
                    isAimingMarkLocked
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
                    disabled={isAimingMarkLocked}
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
          {isAimingMarkLocked && (
            <p
              id="aiming-mark-size-note"
              className="mt-1.5 text-[11px] leading-snug text-slate-600"
            >
              Offset Zero prints the Standard diamond at POA so the offset POI
              circle stays unobstructed. Your saved size stays preserved for
              Direct Zero.
            </p>
          )}
        </fieldset>

        {/* Sheet Scheme */}
        <fieldset className="mb-3.5">
          <legend className="mb-1.5 text-xs font-semibold text-slate-700">Print Color</legend>
          <div className="grid grid-cols-2 gap-2">
            {(
              [
                { id: 'bw' as SheetScheme, label: 'B&W (Printer-Friendly)' },
                { id: 'color' as SheetScheme, label: 'High-Vis Cyan/Amber' },
                { id: 'blackout' as SheetScheme, label: 'Blackout (Dark Sheet)' },
                { id: 'heavy' as SheetScheme, label: 'Heavy Line Art' },
                { id: 'midtone' as SheetScheme, label: 'Mid-Tone Gray' },
              ] as const
            ).map((opt) => (
              <label
                key={opt.id}
                className={`flex cursor-pointer items-center gap-2 rounded-lg border px-2.5 py-2 text-xs font-medium ${
                  config.sheetScheme === opt.id
                    ? 'border-cyan-600 bg-cyan-50/70 text-slate-950'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                <input
                  type="radio"
                  name="sheetScheme"
                  value={opt.id}
                  checked={config.sheetScheme === opt.id}
                  onChange={() => onChange({ sheetScheme: opt.id })}
                />
                {opt.label}
              </label>
            ))}
          </div>
          {config.sheetScheme === 'blackout' && (
            <p className="mt-1.5 text-[11px] leading-snug text-slate-600">
              Prints the whole sheet dark; uses significantly more toner
            </p>
          )}
        </fieldset>

        {/* Dot Optic declaration */}
        <fieldset className="mb-3.5">
          <legend className="mb-1.5 text-xs font-semibold text-slate-700">Dot Optic</legend>
          <div className="grid grid-cols-2 gap-2">
            {(
              [
                { id: 'none' as OpticColor, label: 'None' },
                { id: 'red' as OpticColor, label: 'Red' },
                { id: 'green' as OpticColor, label: 'Green' },
                { id: 'gold' as OpticColor, label: 'Gold' },
              ] as const
            ).map((opt) => (
              <label
                key={opt.id}
                className={`flex cursor-pointer items-center gap-2 rounded-lg border px-2.5 py-2 text-xs font-medium ${
                  config.opticColor === opt.id
                    ? 'border-cyan-600 bg-cyan-50/70 text-slate-950'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                <input
                  type="radio"
                  name="opticColor"
                  value={opt.id}
                  checked={config.opticColor === opt.id}
                  onChange={() => onChange({ opticColor: opt.id })}
                />
                {opt.label}
              </label>
            ))}
          </div>
          {config.opticColor !== 'none' && (
            <div className="mt-2 grid grid-cols-2 gap-2">
              {(
                [
                  { id: 'contrast' as OpticFlavor, label: 'Contrast (off-dot hue)' },
                  { id: 'match' as OpticFlavor, label: 'Match (dot color)' },
                ] as const
              ).map((opt) => (
                <label
                  key={opt.id}
                  className={`flex cursor-pointer items-center gap-2 rounded-lg border px-2.5 py-2 text-xs font-medium ${
                    config.opticFlavor === opt.id
                      ? 'border-cyan-600 bg-cyan-50/70 text-slate-950'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <input
                    type="radio"
                    name="opticFlavor"
                    value={opt.id}
                    checked={config.opticFlavor === opt.id}
                    onChange={() => onChange({ opticFlavor: opt.id })}
                  />
                  {opt.label}
                </label>
              ))}
              <p className="col-span-2 text-[11px] leading-snug text-slate-600">
                Contrast keeps the mark off your dot&apos;s color; Match prints the mark in your
                dot&apos;s color
              </p>
            </div>
          )}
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

          {isAltAmmo && (
            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              Zeroed Load Ballistics
            </p>
          )}
          <BallisticOverrideFields
            mvId="muzzle-velocity"
            mvName="muzzleVelocity"
            mvLabel={`Muzzle Velocity (${isMetric ? 'm/s' : 'fps'})`}
            mvValue={mvDisplay}
            mvBounds={mvInputBounds}
            mvHint="From ammo box or chrono"
            onMvChange={(raw) => {
              const muzzleVelocityFps = parsePositiveCanonicalInput(
                raw,
                displayBounds.muzzleVelocity,
                PISTOL_CANONICAL_BOUNDS.muzzleVelocityFps,
                mpsToFps,
              );
              if (muzzleVelocityFps !== null) onChange({ muzzleVelocityFps });
            }}
            bcId="bc-g1"
            bcName="bcG1"
            bcLabel="Ballistic Coeff. (G1)"
            bcValue={config.bcG1}
            bcBounds={bcInputBounds}
            bcHint="Usually leave as preset"
            onBcChange={(raw) => {
              const bcG1 = parsePositiveCanonicalInput(
                raw,
                displayBounds.bcG1,
                PISTOL_CANONICAL_BOUNDS.bcG1,
              );
              if (bcG1 !== null) onChange({ bcG1 });
            }}
          />

          {isAltAmmo && (
            <>
              <p className="border-t border-slate-100 pt-3 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                Alternate Load Ballistics
              </p>
              <BallisticOverrideFields
                mvId="alt-muzzle-velocity"
                mvName="altMuzzleVelocity"
                mvLabel={`Alt Muzzle Velocity (${isMetric ? 'm/s' : 'fps'})`}
                mvValue={altMvDisplay}
                mvBounds={altMvInputBounds}
                mvHint="Chrono override keeps shift"
                onMvChange={(raw) => {
                  const altMuzzleVelocityFps = parsePositiveCanonicalInput(
                    raw,
                    displayBounds.muzzleVelocity,
                    PISTOL_CANONICAL_BOUNDS.muzzleVelocityFps,
                    mpsToFps,
                  );
                  if (altMuzzleVelocityFps !== null) onChange({ altMuzzleVelocityFps });
                }}
                bcId="alt-bc-g1"
                bcName="altBcG1"
                bcLabel="Alt Ballistic Coeff. (G1)"
                bcValue={altBcVal}
                bcBounds={altBcInputBounds}
                bcHint="Preserves measured shift"
                onBcChange={(raw) => {
                  const altBcG1 = parsePositiveCanonicalInput(
                    raw,
                    displayBounds.bcG1,
                    PISTOL_CANONICAL_BOUNDS.bcG1,
                  );
                  if (altBcG1 !== null) onChange({ altBcG1 });
                }}
              />
            </>
          )}
        </div>
      </details>
    </form>
  );
}
