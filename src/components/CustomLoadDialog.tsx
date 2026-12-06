import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { BUILTIN_CALIBERS, BULLET_PROFILES, JACKET_TYPES } from '../data/presets';
import {
  buildCompactDescriptor,
  buildCustomAmmoPreset,
  buildCustomLoadLabel,
  estimatePistolBallistics,
} from '../lib/ammoEstimator';
import { fpsToMps, mpsToFps } from '../lib/units';
import { getDisplayBounds } from '../lib/displayScale';
import type { AmmoPreset, UnitSystem } from '../types/target';

interface CustomLoadDialogProps {
  open: boolean;
  editingLoad: AmmoPreset | null;
  existingCustomCalibers: string[];
  units: UnitSystem;
  onClose: () => void;
  onSave: (load: AmmoPreset) => void;
}

const OTHER_VALUE = '__other__';

export function CustomLoadDialog({
  open,
  editingLoad,
  existingCustomCalibers,
  units,
  onClose,
  onSave,
}: CustomLoadDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const isMetric = units === 'metric';
  const displayBounds = getDisplayBounds(units);

  const caliberOptions = useMemo(() => {
    const set = new Set<string>(BUILTIN_CALIBERS);
    for (const c of existingCustomCalibers) {
      if (c.trim()) set.add(c.trim());
    }
    return Array.from(set);
  }, [existingCustomCalibers]);

  const [caliberSelect, setCaliberSelect] = useState<string>('9mm Luger');
  const [customCaliber, setCustomCaliber] = useState<string>('');
  const [grainInput, setGrainInput] = useState<string>('135');
  const [profileId, setProfileId] = useState<string>('fn');
  const [customProfile, setCustomProfile] = useState<string>('');
  const [jacketId, setJacketId] = useState<string>('csj');
  const [customJacket, setCustomJacket] = useState<string>('');
  const [brandNote, setBrandNote] = useState<string>('');
  const [mvInput, setMvInput] = useState<string>('');
  const [bcInput, setBcInput] = useState<string>('');
  const [error, setError] = useState<string | null>(null);

  // Sync form fields when dialog opens
  useEffect(() => {
    if (!open) return;
    setError(null);
    if (editingLoad) {
      if (caliberOptions.includes(editingLoad.caliber)) {
        setCaliberSelect(editingLoad.caliber);
        setCustomCaliber('');
      } else {
        setCaliberSelect(OTHER_VALUE);
        setCustomCaliber(editingLoad.caliber);
      }
      setGrainInput(String(editingLoad.grain));

      const pId = editingLoad.bulletProfileId ?? 'none';
      const isKnownProfile = pId === 'none' || BULLET_PROFILES.some((p) => p.id === pId);
      setProfileId(isKnownProfile ? pId : OTHER_VALUE);
      setCustomProfile(isKnownProfile ? '' : editingLoad.bulletProfileLabel ?? '');

      const jId = editingLoad.jacketTypeId ?? 'none';
      const isKnownJacket = jId === 'none' || JACKET_TYPES.some((j) => j.id === jId);
      setJacketId(isKnownJacket ? jId : OTHER_VALUE);
      setCustomJacket(isKnownJacket ? '' : editingLoad.jacketTypeLabel ?? '');

      setBrandNote(editingLoad.brandNote ?? '');
      setMvInput(
        editingLoad.isEstimatedVelocity
          ? ''
          : String(
              isMetric
                ? Math.round(fpsToMps(editingLoad.muzzleVelocityFps))
                : Math.round(editingLoad.muzzleVelocityFps)
            )
      );
      setBcInput(editingLoad.isEstimatedBc ? '' : String(editingLoad.bcG1));
    } else {
      setCaliberSelect('9mm Luger');
      setCustomCaliber('');
      setGrainInput('135');
      setProfileId('fn');
      setCustomProfile('');
      setJacketId('csj');
      setCustomJacket('');
      setBrandNote('');
      setMvInput('');
      setBcInput('');
    }
  }, [open, editingLoad, caliberOptions, isMetric]);

  // Open/close native <dialog> modal via showModal() + Safari light-dismiss fallback
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || 'closedBy' in HTMLDialogElement.prototype) return;

    const isOutside = (e: PointerEvent) => {
      const r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };

    let pressedOutside = false;
    const onDown = (e: PointerEvent) => {
      pressedOutside = isOutside(e);
    };
    const onUp = (e: PointerEvent) => {
      if (pressedOutside && isOutside(e)) {
        dialog.close();
      }
    };

    dialog.addEventListener('pointerdown', onDown);
    dialog.addEventListener('pointerup', onUp);
    return () => {
      dialog.removeEventListener('pointerdown', onDown);
      dialog.removeEventListener('pointerup', onUp);
    };
  }, []);

  const resolvedCaliber =
    caliberSelect === OTHER_VALUE ? customCaliber.trim() : caliberSelect;
  const parsedGrain = Number(grainInput);
  const validGrain =
    Number.isFinite(parsedGrain) &&
    parsedGrain >= displayBounds.bulletWeightGr.min &&
    parsedGrain <= displayBounds.bulletWeightGr.max;

  const estimate = useMemo(
    () =>
      estimatePistolBallistics(
        resolvedCaliber || '9mm Luger',
        validGrain ? parsedGrain : 124,
        profileId === OTHER_VALUE ? 'none' : profileId,
        jacketId === OTHER_VALUE ? 'none' : jacketId
      ),
    [resolvedCaliber, validGrain, parsedGrain, profileId, jacketId]
  );

  const resolvedProfileLabel =
    profileId === 'none'
      ? ''
      : profileId === OTHER_VALUE
        ? customProfile.trim()
        : BULLET_PROFILES.find((p) => p.id === profileId)?.label ?? '';

  const resolvedJacketLabel =
    jacketId === 'none'
      ? ''
      : jacketId === OTHER_VALUE
        ? customJacket.trim()
        : JACKET_TYPES.find((j) => j.id === jacketId)?.label ?? '';

  const previewLabel = buildCustomLoadLabel({
    caliber: resolvedCaliber || 'Caliber',
    grain: validGrain ? parsedGrain : 0,
    bulletProfileLabel: resolvedProfileLabel,
    jacketTypeLabel: resolvedJacketLabel,
    brandNote,
  });

  const previewCompact = buildCompactDescriptor({
    bulletProfileId: profileId === OTHER_VALUE ? 'other' : profileId,
    bulletProfileLabel: resolvedProfileLabel,
    jacketTypeId: jacketId === OTHER_VALUE ? 'other' : jacketId,
    jacketTypeLabel: resolvedJacketLabel,
  });

  const estMvDisplay = isMetric
    ? `${Math.round(fpsToMps(estimate.muzzleVelocityFps))} m/s`
    : `${estimate.muzzleVelocityFps} fps`;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!resolvedCaliber) {
      setError('Please select or enter a caliber.');
      return;
    }
    if (!validGrain) {
      setError(
        `Please enter a bullet weight between ${displayBounds.bulletWeightGr.min} and ${displayBounds.bulletWeightGr.max} grains.`
      );
      return;
    }

    let mvFps: number | null = null;
    if (mvInput.trim()) {
      const parsedMv = Number(mvInput.trim());
      const { min: minMv, max: maxMv } = displayBounds.muzzleVelocity;
      if (!Number.isFinite(parsedMv) || parsedMv < minMv || parsedMv > maxMv) {
        setError(`Muzzle velocity must be between ${minMv} and ${maxMv} ${isMetric ? 'm/s' : 'fps'}.`);
        return;
      }
      mvFps = isMetric ? mpsToFps(parsedMv) : parsedMv;
    }

    let bcVal: number | null = null;
    if (bcInput.trim()) {
      const parsedBc = Number(bcInput.trim());
      const { min: minBc, max: maxBc } = displayBounds.bcG1;
      if (!Number.isFinite(parsedBc) || parsedBc < minBc || parsedBc > maxBc) {
        setError(
          `G1 Ballistic Coefficient must be between ${minBc.toFixed(2)} and ${maxBc.toFixed(2)}.`
        );
        return;
      }
      bcVal = parsedBc;
    }

    const saved = buildCustomAmmoPreset({
      id: editingLoad?.id,
      caliber: resolvedCaliber,
      grain: parsedGrain,
      bulletProfileId: profileId === OTHER_VALUE ? 'other' : profileId,
      bulletProfileLabel: resolvedProfileLabel,
      jacketTypeId: jacketId === OTHER_VALUE ? 'other' : jacketId,
      jacketTypeLabel: resolvedJacketLabel,
      brandNote,
      muzzleVelocityFps: mvFps,
      bcG1: bcVal,
    });

    onSave(saved);
    onClose();
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onClose={() => {
        if (dialogRef.current) dialogRef.current.returnValue = '';
        onClose();
      }}
      {...({ closedby: 'any' } as Record<string, string>)}
      className="w-[min(540px,calc(100vw-2rem))] overflow-y-auto rounded-2xl border border-slate-200 bg-white p-0 text-slate-900 shadow-2xl"
    >
      <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
        <div>
          <h1 id={titleId} className="text-base font-bold text-slate-950">
            {editingLoad ? 'Edit Custom Pistol Load' : 'Add Custom Pistol Load'}
          </h1>
          <p className="text-xs text-slate-500">
            Only caliber and grain are required — velocity &amp; drag auto-estimate if left blank.
          </p>
        </div>
        <button
          type="button"
          onClick={() => dialogRef.current?.close()}
          aria-label="Close dialog"
          className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <form onSubmit={handleSubmit} noValidate className="space-y-4 p-5">
        {error && (
          <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-800">
            {error}
          </div>
        )}

        {/* Caliber + Grain row */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_130px]">
          <div>
            <label htmlFor="custom-caliber-select" className="mb-1 block text-xs font-semibold text-slate-700">
              Caliber <span className="text-red-600" aria-hidden="true">*</span>
            </label>
            <select
              id="custom-caliber-select"
              name="caliber"
              autoFocus
              value={caliberSelect}
              onChange={(e) => setCaliberSelect(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
            >
              {caliberOptions.map((cal) => (
                <option key={cal} value={cal}>
                  {cal}
                </option>
              ))}
              <option value={OTHER_VALUE}>Other / New caliber…</option>
            </select>
          </div>

          <div>
            <label htmlFor="custom-grain-input" className="mb-1 block text-xs font-semibold text-slate-700">
              Weight (gr) <span className="text-red-600" aria-hidden="true">*</span>
            </label>
            <input
              id="custom-grain-input"
              name="grain"
              type="number"
              inputMode="decimal"
              required
              min={displayBounds.bulletWeightGr.min}
              max={displayBounds.bulletWeightGr.max}
              step={displayBounds.bulletWeightGr.step}
              value={grainInput}
              onChange={(e) => setGrainInput(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
            />
          </div>
        </div>

        {/* Custom Caliber text box when "Other" selected */}
        {caliberSelect === OTHER_VALUE && (
          <div>
            <label htmlFor="custom-caliber-text" className="mb-1 block text-xs font-semibold text-slate-700">
              New Caliber Name <span className="text-red-600" aria-hidden="true">*</span>
            </label>
            <input
              id="custom-caliber-text"
              name="customCaliber"
              type="text"
              required
              maxLength={32}
              value={customCaliber}
              onChange={(e) => setCustomCaliber(e.target.value)}
              placeholder="e.g. .357 SIG, .32 ACP, .44 Magnum"
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
            />
          </div>
        )}

        {/* Structured Bullet Profile & Jacket / Coating */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="custom-profile-select" className="mb-1 block text-xs font-semibold text-slate-700">
              Bullet Profile
            </label>
            <select
              id="custom-profile-select"
              name="bulletProfile"
              value={profileId}
              onChange={(e) => setProfileId(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
            >
              <option value="none">Unspecified</option>
              {BULLET_PROFILES.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label} ({p.short})
                </option>
              ))}
              <option value={OTHER_VALUE}>Other…</option>
            </select>
            {profileId === OTHER_VALUE && (
              <input
                type="text"
                aria-label="Custom bullet profile"
                maxLength={32}
                value={customProfile}
                onChange={(e) => setCustomProfile(e.target.value)}
                placeholder="e.g. Defensive Fluted"
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-slate-900"
              />
            )}
          </div>

          <div>
            <label htmlFor="custom-jacket-select" className="mb-1 block text-xs font-semibold text-slate-700">
              Jacket / Coating
            </label>
            <select
              id="custom-jacket-select"
              name="jacketType"
              value={jacketId}
              onChange={(e) => setJacketId(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
            >
              <option value="none">Unspecified</option>
              {JACKET_TYPES.map((j) => (
                <option key={j.id} value={j.id}>
                  {j.label} ({j.short})
                </option>
              ))}
              <option value={OTHER_VALUE}>Other…</option>
            </select>
            {jacketId === OTHER_VALUE && (
              <input
                type="text"
                aria-label="Custom jacket or coating"
                maxLength={36}
                value={customJacket}
                onChange={(e) => setCustomJacket(e.target.value)}
                placeholder="e.g. Nickel-Plated"
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-slate-900"
              />
            )}
          </div>
        </div>

        {/* Optional Brand / Product Note */}
        <div>
          <label htmlFor="custom-brand-note" className="mb-1 block text-xs font-semibold text-slate-700">
            Brand / Load Name <span className="font-normal text-slate-400">(optional)</span>
          </label>
          <input
            id="custom-brand-note"
            name="brandNote"
            type="text"
            maxLength={40}
            value={brandNote}
            onChange={(e) => setBrandNote(e.target.value)}
            placeholder="e.g. Federal Syntech Match, Speer Gold Dot"
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400"
          />
        </div>

        {/* Optional Ballistic Overrides with Live Auto-Estimate */}
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-1">
            <span className="text-xs font-semibold text-slate-800">
              Ballistics <span className="font-normal text-slate-500">(optional — leave blank to auto-estimate)</span>
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="custom-mv-input" className="mb-1 block text-xs font-medium text-slate-700">
                Muzzle Velocity ({isMetric ? 'm/s' : 'fps'})
              </label>
              <input
                id="custom-mv-input"
                name="muzzleVelocity"
                type="number"
                inputMode="numeric"
                min={displayBounds.muzzleVelocity.min}
                max={displayBounds.muzzleVelocity.max}
                step={displayBounds.muzzleVelocity.step}
                value={mvInput}
                onChange={(e) => setMvInput(e.target.value)}
                placeholder={`Auto: ${estMvDisplay}`}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 placeholder:text-slate-400"
              />
            </div>

            <div>
              <label htmlFor="custom-bc-input" className="mb-1 block text-xs font-medium text-slate-700">
                G1 Ballistic Coeff.
              </label>
              <input
                id="custom-bc-input"
                name="bcG1"
                type="number"
                inputMode="decimal"
                min={displayBounds.bcG1.min}
                max={displayBounds.bcG1.max}
                step={displayBounds.bcG1.step}
                value={bcInput}
                onChange={(e) => setBcInput(e.target.value)}
                placeholder={`Auto: ${estimate.bcG1.toFixed(3)}`}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 placeholder:text-slate-400"
              />
            </div>
          </div>

          <p className="mt-2 text-[11px] text-slate-600">
            {estimate.matchedCaliber
              ? `Auto-estimate interpolated from ${resolvedCaliber} factory data (${estMvDisplay}, G1 BC ${estimate.bcG1.toFixed(3)}).`
              : `Custom caliber baseline (${estMvDisplay}, G1 BC ${estimate.bcG1.toFixed(3)}). Enter box velocity if known for best accuracy.`}
          </p>
        </div>

        {/* Live Label & PDF Header Preview */}
        <div className="rounded-lg border border-cyan-200 bg-cyan-50/60 px-3 py-2.5 text-xs">
          <div className="font-semibold text-cyan-950">Dropdown preview:</div>
          <div className="mt-0.5 font-medium text-slate-900">{previewLabel}</div>
          <div className="mt-1 text-[11px] text-slate-600">
            PDF header tag:{' '}
            <span className="font-mono font-semibold text-slate-800">
              {resolvedCaliber || 'Caliber'} {validGrain ? Math.round(parsedGrain) : '?'}gr
              {previewCompact ? ` ${previewCompact}` : ''}
            </span>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={() => dialogRef.current?.close()}
            className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="rounded-lg bg-cyan-700 px-4 py-2 text-xs font-semibold text-white hover:bg-cyan-800"
          >
            {editingLoad ? 'Save Changes' : 'Add Custom Load'}
          </button>
        </div>
      </form>
    </dialog>
  );
}
