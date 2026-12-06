import { AMMO_PRESETS, BULLET_PROFILES, JACKET_TYPES } from '../data/presets';
import type { AmmoPreset } from '../types/target';
import { PISTOL_CANONICAL_BOUNDS, clampToBound } from './displayScale';

export interface BallisticEstimate {
  muzzleVelocityFps: number;
  bcG1: number;
  matchedCaliber: boolean;
}

/**
 * Estimates realistic pistol muzzle velocity (fps) and G1 BC from caliber, bullet weight,
 * and nose profile when the user leaves velocity/BC blank on a custom ammo load.
 */
export function estimatePistolBallistics(
  caliber: string,
  grain: number,
  bulletProfileId?: string,
  jacketTypeId?: string
): BallisticEstimate {
  const safeGr = clampToBound(
    Number.isFinite(grain) ? grain : 124,
    PISTOL_CANONICAL_BOUNDS.bulletWeightGr
  );
  const profileOpt = BULLET_PROFILES.find((p) => p.id === bulletProfileId);
  const jacketOpt = JACKET_TYPES.find((j) => j.id === jacketTypeId);
  const bcFactor = (profileOpt?.bcFactor ?? 0.95) * (jacketOpt?.bcFactor ?? 1.0);
  const mvFactor = jacketOpt?.mvFactor ?? 1.0;

  const normCal = caliber.trim().toLowerCase();
  // Match standard pressure lead-core presets of the same caliber (exclude +P spikes and frangible presets)
  const sameCal = AMMO_PRESETS.filter(
    (p) => p.caliber.toLowerCase() === normCal && !p.id.endsWith('-p') && !p.isFrangible
  ).sort((a, b) => a.grain - b.grain);

  // Deduplicate by grain (average if multiple loads share the same weight, e.g. .22 LR SV/HV)
  const anchors: Array<{ grain: number; mv: number; bc: number }> = [];
  for (const p of sameCal) {
    const existing = anchors.find((a) => a.grain === p.grain);
    if (existing) {
      existing.mv = (existing.mv + p.muzzleVelocityFps) / 2;
      existing.bc = (existing.bc + p.bcG1) / 2;
    } else {
      anchors.push({ grain: p.grain, mv: p.muzzleVelocityFps, bc: p.bcG1 });
    }
  }

  let estMv: number;
  let baseBc: number;
  let matchedCaliber = anchors.length > 0;

  if (anchors.length >= 2) {
    if (safeGr <= anchors[0].grain) {
      // Gentle energy-preserving extrapolation below lightest anchor
      const ratio = Math.sqrt(anchors[0].grain / safeGr);
      estMv = anchors[0].mv * Math.min(1.22, ratio);
      baseBc = anchors[0].bc * (safeGr / anchors[0].grain);
    } else if (safeGr >= anchors[anchors.length - 1].grain) {
      const last = anchors[anchors.length - 1];
      const ratio = Math.sqrt(last.grain / safeGr);
      estMv = last.mv * Math.max(0.78, ratio);
      baseBc = last.bc * (safeGr / last.grain);
    } else {
      // Piecewise linear interpolation between bracketing weights
      let lo = anchors[0];
      let hi = anchors[anchors.length - 1];
      for (let i = 0; i < anchors.length - 1; i++) {
        if (safeGr >= anchors[i].grain && safeGr <= anchors[i + 1].grain) {
          lo = anchors[i];
          hi = anchors[i + 1];
          break;
        }
      }
      const t = (safeGr - lo.grain) / Math.max(1, hi.grain - lo.grain);
      estMv = lo.mv + t * (hi.mv - lo.mv);
      baseBc = lo.bc + t * (hi.bc - lo.bc);
    }
  } else if (anchors.length === 1) {
    const a = anchors[0];
    const ratio = Math.sqrt(a.grain / safeGr);
    estMv = a.mv * Math.max(0.75, Math.min(1.25, ratio));
    baseBc = a.bc * (safeGr / a.grain);
  } else {
    // Unknown custom pistol caliber: realistic pistol baseline scaled softly by grain
    matchedCaliber = false;
    estMv = 1150 * Math.pow(124 / safeGr, 0.25);
    baseBc = 0.145 * Math.pow(safeGr / 124, 0.45);
  }

  // Round velocity to nearest 5 fps and BC to 3 decimal places within sane bounds
  const roundedMv = Math.max(600, Math.min(2200, Math.round((estMv * mvFactor) / 5) * 5));
  const roundedBc = Math.max(0.06, Math.min(0.35, Math.round(baseBc * bcFactor * 1000) / 1000));

  return {
    muzzleVelocityFps: roundedMv,
    bcG1: roundedBc,
    matchedCaliber,
  };
}

function abbreviateCustomToken(text: string): string {
  const cleaned = text.trim();
  if (!cleaned) return '';
  if (cleaned.length <= 5) return cleaned.toUpperCase();
  const words = cleaned.split(/[\s/-]+/).filter(Boolean);
  if (words.length >= 2) {
    return words
      .map((w) => w[0])
      .join('')
      .toUpperCase()
      .slice(0, 5);
  }
  return cleaned.slice(0, 5).toUpperCase();
}

export function buildCompactDescriptor(params: {
  bulletProfileId?: string;
  bulletProfileLabel?: string;
  jacketTypeId?: string;
  jacketTypeLabel?: string;
}): string {
  const parts: string[] = [];

  if (params.bulletProfileId && params.bulletProfileId !== 'none') {
    const found = BULLET_PROFILES.find((p) => p.id === params.bulletProfileId);
    if (found) parts.push(found.short);
    else if (params.bulletProfileLabel) parts.push(abbreviateCustomToken(params.bulletProfileLabel));
  }

  if (params.jacketTypeId && params.jacketTypeId !== 'none') {
    const found = JACKET_TYPES.find((j) => j.id === params.jacketTypeId);
    if (found) parts.push(found.short);
    else if (params.jacketTypeLabel) parts.push(abbreviateCustomToken(params.jacketTypeLabel));
  }

  return parts.join(' ');
}

export function buildCustomLoadLabel(params: {
  caliber: string;
  grain: number;
  bulletProfileLabel?: string;
  jacketTypeLabel?: string;
  brandNote?: string;
}): string {
  const segments = [params.caliber.trim(), `${Math.round(params.grain)} gr`];
  if (params.bulletProfileLabel?.trim()) segments.push(params.bulletProfileLabel.trim());
  if (params.jacketTypeLabel?.trim()) segments.push(params.jacketTypeLabel.trim());
  const base = segments.join(' — ');
  if (params.brandNote?.trim()) {
    return `${base} (${params.brandNote.trim()})`;
  }
  return base;
}

export function buildCustomAmmoPreset(input: {
  id?: string;
  caliber: string;
  grain: number;
  bulletProfileId?: string;
  bulletProfileLabel?: string;
  jacketTypeId?: string;
  jacketTypeLabel?: string;
  brandNote?: string;
  muzzleVelocityFps?: number | null;
  bcG1?: number | null;
}): AmmoPreset {
  const caliber = input.caliber.trim();
  const { bulletWeightGr, muzzleVelocityFps: mvBound, bcG1: bcBound } = PISTOL_CANONICAL_BOUNDS;
  const grain = clampToBound(Math.round(input.grain * 10) / 10, bulletWeightGr);

  const profileObj = BULLET_PROFILES.find((p) => p.id === input.bulletProfileId);
  const resolvedProfileLabel =
    input.bulletProfileId === 'none'
      ? ''
      : profileObj
        ? profileObj.label
        : (input.bulletProfileLabel ?? '').trim();

  const jacketObj = JACKET_TYPES.find((j) => j.id === input.jacketTypeId);
  const resolvedJacketLabel =
    input.jacketTypeId === 'none'
      ? ''
      : jacketObj
        ? jacketObj.label
        : (input.jacketTypeLabel ?? '').trim();

  const estimate = estimatePistolBallistics(
    caliber,
    grain,
    input.bulletProfileId,
    input.jacketTypeId
  );
  const hasCustomMv =
    typeof input.muzzleVelocityFps === 'number' &&
    Number.isFinite(input.muzzleVelocityFps) &&
    input.muzzleVelocityFps >= mvBound.min;
  const hasCustomBc =
    typeof input.bcG1 === 'number' && Number.isFinite(input.bcG1) && input.bcG1 >= bcBound.min;

  const muzzleVelocityFps = hasCustomMv
    ? clampToBound(Math.round(input.muzzleVelocityFps!), mvBound)
    : estimate.muzzleVelocityFps;
  const bcG1 = hasCustomBc
    ? clampToBound(Math.round(input.bcG1! * 1000) / 1000, bcBound)
    : estimate.bcG1;

  const brandNote = (input.brandNote ?? '').trim();

  return {
    id: input.id ?? `custom-${crypto.randomUUID()}`,
    caliber,
    grain,
    label: buildCustomLoadLabel({
      caliber,
      grain,
      bulletProfileLabel: resolvedProfileLabel,
      jacketTypeLabel: resolvedJacketLabel,
      brandNote,
    }),
    compactDescriptor: buildCompactDescriptor({
      bulletProfileId: input.bulletProfileId,
      bulletProfileLabel: resolvedProfileLabel,
      jacketTypeId: input.jacketTypeId,
      jacketTypeLabel: resolvedJacketLabel,
    }),
    muzzleVelocityFps,
    bcG1,
    isCustom: true,
    isFrangible: Boolean(jacketObj?.isFrangible),
    bulletProfileId: input.bulletProfileId || 'none',
    bulletProfileLabel: resolvedProfileLabel,
    jacketTypeId: input.jacketTypeId || 'none',
    jacketTypeLabel: resolvedJacketLabel,
    brandNote,
    isEstimatedVelocity: !hasCustomMv,
    isEstimatedBc: !hasCustomBc,
  };
}
