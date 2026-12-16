import {
  DEFAULT_ALT_AMMO_FIELDS,
  DEFAULT_CONFIG,
  ammoPresetToConfigPatch,
  findAmmoPreset,
  findSightPreset,
  isAimingMarkSize,
} from '../data/presets';
import type {
  AltAmmoShiftBinding,
  AmmoPreset,
  BackupPayload,
  SavedProfile,
  TargetConfig,
} from '../types/target';
import { PISTOL_CANONICAL_BOUNDS, clampToBound, type NumericBound } from './displayScale';
import {
  DEFAULT_TEMPLATE_ID,
  isValidClickValueId,
  resolveEffectiveTemplateId,
} from './targetTemplates';

const VALID_SHEET_SCHEMES: readonly TargetConfig['sheetScheme'][] = [
  'bw',
  'color',
  'blackout',
  'heavy',
  'midtone',
];
const VALID_OPTIC_COLORS: readonly TargetConfig['opticColor'][] = ['none', 'red', 'green', 'gold'];
const VALID_OPTIC_FLAVORS: readonly TargetConfig['opticFlavor'][] = ['contrast', 'match'];

const PROFILES_KEY = 'pistol-zero-profiles-v1';
const LAST_CONFIG_KEY = 'pistol-zero-last-config-v1';
const CUSTOM_LOADS_KEY = 'pistol-zero-custom-loads-v1';

export function loadProfiles(): SavedProfile[] {
  try {
    const raw = localStorage.getItem(PROFILES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is SavedProfile =>
          Boolean(item) &&
          typeof item.id === 'string' &&
          typeof item.name === 'string' &&
          typeof item.config === 'object' &&
          item.config !== null
      )
      .map((item) => ({
        ...item,
        updatedAt: typeof item.updatedAt === 'number' ? item.updatedAt : Date.now(),
        config: sanitizeConfig(item.config),
      }));
  } catch {
    return [];
  }
}

export function saveProfiles(profiles: SavedProfile[]): void {
  try {
    localStorage.setItem(PROFILES_KEY, JSON.stringify(profiles));
  } catch {
    // Ignore quota/private-mode storage errors
  }
}

export function sanitizeCustomLoad(raw: unknown): AmmoPreset | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const caliber = typeof obj.caliber === 'string' ? obj.caliber.trim() : '';
  const label = typeof obj.label === 'string' ? obj.label.trim() : '';
  const grain = Number(obj.grain);
  const mv = Number(obj.muzzleVelocityFps);
  const bc = Number(obj.bcG1);

  const { bulletWeightGr, muzzleVelocityFps, bcG1 } = PISTOL_CANONICAL_BOUNDS;
  if (
    !caliber ||
    !Number.isFinite(grain) ||
    grain < bulletWeightGr.min ||
    grain > bulletWeightGr.max
  ) {
    return null;
  }

  return {
    id:
      typeof obj.id === 'string' && obj.id.trim()
        ? obj.id.trim()
        : `custom-${crypto.randomUUID()}`,
    caliber,
    label: label || `${caliber} — ${Math.round(grain)} gr`,
    grain: Math.round(grain * 10) / 10,
    muzzleVelocityFps: clampNum(mv, muzzleVelocityFps, 1100),
    bcG1: clampNum(bc, bcG1, 0.145),
    compactDescriptor:
      typeof obj.compactDescriptor === 'string' ? obj.compactDescriptor.trim().slice(0, 24) : '',
    isCustom: true,
    isFrangible: Boolean(obj.isFrangible || obj.jacketTypeId === 'frn'),
    bulletProfileId: typeof obj.bulletProfileId === 'string' ? obj.bulletProfileId : 'none',
    bulletProfileLabel: typeof obj.bulletProfileLabel === 'string' ? obj.bulletProfileLabel.trim() : '',
    jacketTypeId: typeof obj.jacketTypeId === 'string' ? obj.jacketTypeId : 'none',
    jacketTypeLabel: typeof obj.jacketTypeLabel === 'string' ? obj.jacketTypeLabel.trim() : '',
    brandNote: typeof obj.brandNote === 'string' ? obj.brandNote.trim() : '',
    isEstimatedVelocity: Boolean(obj.isEstimatedVelocity),
    isEstimatedBc: Boolean(obj.isEstimatedBc),
  };
}

export function loadCustomLoads(): AmmoPreset[] {
  try {
    const raw = localStorage.getItem(CUSTOM_LOADS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map(sanitizeCustomLoad)
      .filter((item): item is AmmoPreset => item !== null);
  } catch {
    return [];
  }
}

export function saveCustomLoads(loads: AmmoPreset[]): void {
  try {
    localStorage.setItem(CUSTOM_LOADS_KEY, JSON.stringify(loads));
  } catch {
    // Ignore storage errors
  }
}

export function loadLastConfig(): TargetConfig | null {
  try {
    const raw = localStorage.getItem(LAST_CONFIG_KEY);
    if (!raw) return null;
    return sanitizeConfig(JSON.parse(raw));
  } catch {
    return null;
  }
}

export function saveLastConfig(config: TargetConfig): void {
  try {
    localStorage.setItem(LAST_CONFIG_KEY, JSON.stringify(config));
  } catch {
    // Ignore storage errors
  }
}

export function computeAltShiftBinding(config: TargetConfig): AltAmmoShiftBinding {
  return {
    zeroPresetId: config.ammoPresetId,
    zeroCaliber: config.caliberLabel.trim(),
    zeroGrain: Math.round(config.bulletWeightGr * 10) / 10,
    zeroDistanceYds: round2(config.zeroDistanceYds),
    altPresetId: config.altAmmoPresetId ?? DEFAULT_ALT_AMMO_FIELDS.altAmmoPresetId,
    altCaliber: (config.altCaliberLabel ?? DEFAULT_ALT_AMMO_FIELDS.altCaliberLabel).trim(),
    altGrain:
      Math.round(
        (config.altBulletWeightGr ?? DEFAULT_ALT_AMMO_FIELDS.altBulletWeightGr) * 10
      ) / 10,
    sightHeightIn: round3(config.sightHeightIn),
  };
}

export function isAltShiftBindingValid(config: TargetConfig): boolean {
  const b = config.altShiftBinding;
  if (!b || typeof b !== 'object') return false;
  const curr = computeAltShiftBinding(config);
  return (
    b.zeroPresetId === curr.zeroPresetId &&
    b.zeroCaliber === curr.zeroCaliber &&
    Math.abs(b.zeroGrain - curr.zeroGrain) < 0.05 &&
    Math.abs(b.zeroDistanceYds - curr.zeroDistanceYds) < 0.015 &&
    b.altPresetId === curr.altPresetId &&
    b.altCaliber === curr.altCaliber &&
    Math.abs(b.altGrain - curr.altGrain) < 0.05 &&
    Math.abs(b.sightHeightIn - curr.sightHeightIn) < 0.002
  );
}

export function sanitizeConfig(partial: Partial<TargetConfig>): TargetConfig {
  const merged: TargetConfig = {
    ...DEFAULT_CONFIG,
    ...partial,
  };

  if (merged.units !== 'imperial' && merged.units !== 'metric') {
    merged.units = 'imperial';
  }
  if (
    merged.zeroMode !== 'direct' &&
    merged.zeroMode !== 'offset' &&
    merged.zeroMode !== 'alt-ammo'
  ) {
    merged.zeroMode = 'direct';
  }
  if (merged.paperSize !== 'letter' && merged.paperSize !== 'a4' && merged.paperSize !== 'ledger') {
    merged.paperSize = 'letter';
  }
  if (
    merged.layoutMode !== 'single' &&
    merged.layoutMode !== 'two-up' &&
    merged.layoutMode !== 'four-up'
  ) {
    merged.layoutMode = 'single';
  }
  // Legacy configs carry only colorMode; map it onto the scheme axis.
  if (
    partial.sheetScheme === undefined &&
    (partial.colorMode === 'bw' || partial.colorMode === 'color')
  ) {
    merged.sheetScheme = partial.colorMode;
  }
  if (!VALID_SHEET_SCHEMES.includes(merged.sheetScheme)) {
    merged.sheetScheme = 'bw';
  }
  if (!VALID_OPTIC_COLORS.includes(merged.opticColor)) {
    merged.opticColor = 'none';
  }
  if (!VALID_OPTIC_FLAVORS.includes(merged.opticFlavor)) {
    merged.opticFlavor = 'contrast';
  }
  if (!isAimingMarkSize(merged.aimingMarkSize)) {
    merged.aimingMarkSize = 'standard';
  }

  // Resolve effective template before defaulting invalid clickValueId
  const rawClickValueId = merged.clickValueId;
  merged.templateId = resolveEffectiveTemplateId({
    templateId: merged.templateId,
    clickValueId: rawClickValueId,
  });
  if (!isValidClickValueId(rawClickValueId)) {
    merged.clickValueId = DEFAULT_CONFIG.clickValueId;
  }

  const {
    zeroDistanceYds,
    targetDistanceYds,
    holdoverDistanceYds,
    muzzleVelocityFps,
    bcG1,
    bulletWeightGr,
    sightHeightIn,
    altTestDistanceYds,
    altMeasuredOffsetIn,
  } = PISTOL_CANONICAL_BOUNDS;

  merged.zeroDistanceYds = clampNum(merged.zeroDistanceYds, zeroDistanceYds, 15);
  merged.targetDistanceYds = clampNum(merged.targetDistanceYds, targetDistanceYds, 10);
  merged.muzzleVelocityFps = clampNum(merged.muzzleVelocityFps, muzzleVelocityFps, 1150);
  merged.bcG1 = clampNum(merged.bcG1, bcG1, 0.145);
  merged.bulletWeightGr = clampNum(merged.bulletWeightGr, bulletWeightGr, 124);
  merged.sightHeightIn = clampNum(merged.sightHeightIn, sightHeightIn, 0.95);
  merged.loadDescriptor =
    typeof merged.loadDescriptor === 'string' ? merged.loadDescriptor.trim().slice(0, 24) : '';

  const hasAltFields =
    merged.zeroMode === 'alt-ammo' ||
    partial.altAmmoPresetId !== undefined ||
    partial.altTargetDistanceYds !== undefined ||
    partial.altMeasuredElevIn !== undefined ||
    partial.altMeasuredWindIn !== undefined;

  if (hasAltFields) {
    merged.altTargetDistanceYds = clampNum(
      merged.altTargetDistanceYds,
      targetDistanceYds,
      DEFAULT_ALT_AMMO_FIELDS.altTargetDistanceYds
    );
    merged.altAmmoPresetId =
      typeof merged.altAmmoPresetId === 'string' && merged.altAmmoPresetId.trim()
        ? merged.altAmmoPresetId.trim()
        : DEFAULT_ALT_AMMO_FIELDS.altAmmoPresetId;
    merged.altMuzzleVelocityFps = clampNum(
      merged.altMuzzleVelocityFps,
      muzzleVelocityFps,
      DEFAULT_ALT_AMMO_FIELDS.altMuzzleVelocityFps
    );
    merged.altBcG1 = clampNum(merged.altBcG1, bcG1, DEFAULT_ALT_AMMO_FIELDS.altBcG1);
    merged.altBulletWeightGr = clampNum(
      merged.altBulletWeightGr,
      bulletWeightGr,
      DEFAULT_ALT_AMMO_FIELDS.altBulletWeightGr
    );
    merged.altCaliberLabel =
      typeof merged.altCaliberLabel === 'string' && merged.altCaliberLabel.trim()
        ? merged.altCaliberLabel.trim()
        : DEFAULT_ALT_AMMO_FIELDS.altCaliberLabel;
    merged.altLoadDescriptor =
      typeof merged.altLoadDescriptor === 'string'
        ? merged.altLoadDescriptor.trim().slice(0, 24)
        : DEFAULT_ALT_AMMO_FIELDS.altLoadDescriptor;
    merged.altTestDistanceYds = clampNum(
      merged.altTestDistanceYds,
      altTestDistanceYds,
      DEFAULT_ALT_AMMO_FIELDS.altTestDistanceYds
    );

    const rawElev = merged.altMeasuredElevIn;
    const rawWind = merged.altMeasuredWindIn;
    merged.altMeasuredElevIn =
      rawElev !== null && rawElev !== undefined && Number.isFinite(Number(rawElev))
        ? clampToBound(Number(rawElev), altMeasuredOffsetIn)
        : null;
    merged.altMeasuredWindIn =
      rawWind !== null && rawWind !== undefined && Number.isFinite(Number(rawWind))
        ? clampToBound(Number(rawWind), altMeasuredOffsetIn)
        : null;

    const shiftPresent = merged.altMeasuredElevIn !== null || merged.altMeasuredWindIn !== null;
    if (shiftPresent && !isAltShiftBindingValid(merged)) {
      merged.altMeasuredElevIn = null;
      merged.altMeasuredWindIn = null;
      merged.altShiftBinding = undefined;
    } else if (!shiftPresent) {
      merged.altShiftBinding = undefined;
    }
  }

  if (!Array.isArray(merged.holdoverDistancesYds) || merged.holdoverDistancesYds.length === 0) {
    merged.holdoverDistancesYds = [...DEFAULT_CONFIG.holdoverDistancesYds];
  } else {
    merged.holdoverDistancesYds = merged.holdoverDistancesYds
      .map((d) => Number(d))
      .filter(
        (d) =>
          Number.isFinite(d) && d >= holdoverDistanceYds.min && d <= holdoverDistanceYds.max
      );
    if (merged.holdoverDistancesYds.length === 0) {
      merged.holdoverDistancesYds = [...DEFAULT_CONFIG.holdoverDistancesYds];
    }
  }

  return merged;
}

function clampNum(val: unknown, bound: NumericBound, fallback: number): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return clampToBound(n, bound);
}

/**
 * Encodes a TargetConfig cleanly into compact URL query parameters for sharing/bookmarking.
 */
export function encodeConfigToQuery(config: TargetConfig): string {
  const params = new URLSearchParams();
  if (config.title.trim()) params.set('t', config.title.trim());
  params.set('u', config.units === 'metric' ? 'm' : 'i');
  params.set(
    'zm',
    config.zeroMode === 'offset' ? 'o' : config.zeroMode === 'alt-ammo' ? 'a' : 'd'
  );
  params.set('zd', String(round2(config.zeroDistanceYds)));
  if (config.zeroMode === 'offset') {
    params.set('td', String(round2(config.targetDistanceYds)));
  } else if (config.zeroMode === 'alt-ammo') {
    params.set(
      'atd',
      String(round2(config.altTargetDistanceYds ?? DEFAULT_ALT_AMMO_FIELDS.altTargetDistanceYds))
    );
    params.set('aap', config.altAmmoPresetId ?? DEFAULT_ALT_AMMO_FIELDS.altAmmoPresetId);
    params.set(
      'amv',
      String(Math.round(config.altMuzzleVelocityFps ?? DEFAULT_ALT_AMMO_FIELDS.altMuzzleVelocityFps))
    );
    params.set('abc', String(round3(config.altBcG1 ?? DEFAULT_ALT_AMMO_FIELDS.altBcG1)));
    params.set(
      'agr',
      String(Math.round(config.altBulletWeightGr ?? DEFAULT_ALT_AMMO_FIELDS.altBulletWeightGr))
    );
    params.set('acal', config.altCaliberLabel ?? DEFAULT_ALT_AMMO_FIELDS.altCaliberLabel);
    const altLd = (config.altLoadDescriptor ?? '').trim();
    if (altLd) params.set('ald', altLd);

    const hasElev =
      typeof config.altMeasuredElevIn === 'number' && Number.isFinite(config.altMeasuredElevIn);
    const hasWind =
      typeof config.altMeasuredWindIn === 'number' && Number.isFinite(config.altMeasuredWindIn);
    if (hasElev || hasWind) {
      params.set(
        'atd0',
        String(round3(config.altTestDistanceYds ?? DEFAULT_ALT_AMMO_FIELDS.altTestDistanceYds))
      );
      if (hasElev) params.set('ame', String(round3(config.altMeasuredElevIn!)));
      if (hasWind) params.set('amw', String(round3(config.altMeasuredWindIn!)));
    }
  }
  params.set('ap', config.ammoPresetId);
  params.set('mv', String(Math.round(config.muzzleVelocityFps)));
  params.set('bc', String(round3(config.bcG1)));
  params.set('gr', String(Math.round(config.bulletWeightGr)));
  params.set('cal', config.caliberLabel);
  if (config.loadDescriptor.trim()) params.set('ld', config.loadDescriptor.trim());
  params.set('sp', config.sightPresetId);
  params.set('hob', String(round3(config.sightHeightIn)));
  params.set('ck', config.clickValueId);
  params.set('ps', config.paperSize);
  params.set('lm', config.layoutMode);
  params.set('cm', config.sheetScheme);
  if (config.opticColor !== 'none') params.set('oc', config.opticColor);
  if (config.opticFlavor === 'match') params.set('of', config.opticFlavor);
  if (config.templateId !== DEFAULT_TEMPLATE_ID) {
    params.set('tpl', config.templateId);
  }
  if (config.aimingMarkSize !== 'standard') {
    params.set('am', config.aimingMarkSize);
  }
  params.set('ht', config.includeHoldoverTable ? '1' : '0');
  params.set(
    'hd',
    config.holdoverDistancesYds.map((d) => String(round2(d))).join(',')
  );
  return params.toString();
}

/**
 * Decodes URL query parameters back into a TargetConfig if share params are present.
 */
export function decodeConfigFromQuery(
  search: string,
  customLoads: AmmoPreset[] = []
): TargetConfig | null {
  const params = new URLSearchParams(search);
  if (!params.has('zd') && !params.has('ap')) return null;

  const partial: Partial<TargetConfig> = {};
  if (params.has('t')) partial.title = params.get('t') ?? '';
  if (params.has('u')) partial.units = params.get('u') === 'm' ? 'metric' : 'imperial';
  if (params.has('zm')) {
    const zm = params.get('zm');
    partial.zeroMode = zm === 'o' ? 'offset' : zm === 'a' ? 'alt-ammo' : 'direct';
  }
  if (params.has('zd')) partial.zeroDistanceYds = Number(params.get('zd'));
  if (params.has('td')) partial.targetDistanceYds = Number(params.get('td'));
  if (params.has('atd')) partial.altTargetDistanceYds = Number(params.get('atd'));

  const aap = params.get('aap');
  if (aap) {
    partial.altAmmoPresetId = aap;
    const altPreset = findAmmoPreset(aap, customLoads);
    if (altPreset) {
      Object.assign(partial, ammoPresetToConfigPatch(altPreset, 'alternate'));
    } else if (!params.has('ald')) {
      partial.altLoadDescriptor = '';
    }
  }
  if (params.has('amv')) partial.altMuzzleVelocityFps = Number(params.get('amv'));
  if (params.has('abc')) partial.altBcG1 = Number(params.get('abc'));
  if (params.has('agr')) partial.altBulletWeightGr = Number(params.get('agr'));
  if (params.has('acal')) {
    partial.altCaliberLabel = params.get('acal') ?? DEFAULT_ALT_AMMO_FIELDS.altCaliberLabel;
  }
  if (params.has('ald')) partial.altLoadDescriptor = params.get('ald') ?? '';
  if (params.has('atd0')) partial.altTestDistanceYds = Number(params.get('atd0'));
  if (params.has('ame')) partial.altMeasuredElevIn = Number(params.get('ame'));
  if (params.has('amw')) partial.altMeasuredWindIn = Number(params.get('amw'));

  const ap = params.get('ap');
  if (ap) {
    partial.ammoPresetId = ap;
    const preset = findAmmoPreset(ap, customLoads);
    if (preset) Object.assign(partial, ammoPresetToConfigPatch(preset, 'zeroed'));
  }
  if (params.has('mv')) partial.muzzleVelocityFps = Number(params.get('mv'));
  if (params.has('bc')) partial.bcG1 = Number(params.get('bc'));
  if (params.has('gr')) partial.bulletWeightGr = Number(params.get('gr'));
  if (params.has('cal')) partial.caliberLabel = params.get('cal') ?? DEFAULT_CONFIG.caliberLabel;
  if (params.has('ld')) partial.loadDescriptor = params.get('ld') ?? '';

  const sp = params.get('sp');
  if (sp) {
    partial.sightPresetId = sp;
    const sight = findSightPreset(sp);
    if (sight) partial.sightHeightIn = sight.heightOverBoreIn;
  }
  if (params.has('hob')) partial.sightHeightIn = Number(params.get('hob'));
  if (params.has('ck')) partial.clickValueId = params.get('ck') ?? '1-moa';
  if (params.has('ps')) partial.paperSize = params.get('ps') as TargetConfig['paperSize'];
  if (params.has('lm')) partial.layoutMode = params.get('lm') as TargetConfig['layoutMode'];
  if (params.has('cm')) partial.sheetScheme = params.get('cm') as TargetConfig['sheetScheme'];
  if (params.has('oc')) partial.opticColor = params.get('oc') as TargetConfig['opticColor'];
  if (params.has('of')) partial.opticFlavor = params.get('of') as TargetConfig['opticFlavor'];
  if (params.has('tpl')) partial.templateId = params.get('tpl') as TargetConfig['templateId'];
  if (params.has('am')) partial.aimingMarkSize = params.get('am') as TargetConfig['aimingMarkSize'];
  if (params.has('ht')) partial.includeHoldoverTable = params.get('ht') !== '0';
  if (params.has('hd')) {
    const hdStr = params.get('hd') ?? '';
    partial.holdoverDistancesYds = hdStr
      .split(',')
      .map((s) => Number(s.trim()))
      .filter((n) => Number.isFinite(n) && n > 0);
  }

  if (params.has('ame') || params.has('amw')) {
    const resolvedBase: TargetConfig = {
      ...DEFAULT_CONFIG,
      ...DEFAULT_ALT_AMMO_FIELDS,
      ...partial,
    };
    partial.altShiftBinding = computeAltShiftBinding(resolvedBase);
  }

  return sanitizeConfig(partial);
}

/**
 * Serializes Custom Ammo Loads and Saved Pistol Profiles into a portable JSON backup file.
 */
export function createBackupJson(customLoads: AmmoPreset[], profiles: SavedProfile[]): string {
  const payload: BackupPayload = {
    schemaVersion: 1,
    app: 'ZeroSheet',
    exportedAt: new Date().toISOString(),
    customLoads,
    profiles,
  };
  return JSON.stringify(payload, null, 2);
}

export type ParseBackupResult =
  | { ok: true; payload: BackupPayload }
  | { ok: false; error: string };

/**
 * Validates and sanitizes an imported JSON backup string.
 */
export function parseBackupJson(rawText: string): ParseBackupResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return { ok: false, error: 'File is not valid JSON.' };
  }

  if (!parsed || typeof parsed !== 'object') {
    return { ok: false, error: 'Backup file must contain a JSON object.' };
  }

  const obj = parsed as Record<string, unknown>;
  if (obj.app !== 'ZeroSheet' || obj.schemaVersion !== 1) {
    return {
      ok: false,
      error: 'Unrecognized backup format. Please select a ZeroSheet backup (.json) file.',
    };
  }

  if (!Array.isArray(obj.customLoads) && !Array.isArray(obj.profiles)) {
    return {
      ok: false,
      error: 'Backup file contains neither customLoads nor profiles arrays.',
    };
  }

  const customLoads: AmmoPreset[] = Array.isArray(obj.customLoads)
    ? obj.customLoads
        .map(sanitizeCustomLoad)
        .filter((item): item is AmmoPreset => item !== null)
    : [];

  const profiles: SavedProfile[] = Array.isArray(obj.profiles)
    ? obj.profiles
        .filter(
          (item): item is SavedProfile =>
            Boolean(item) &&
            typeof item === 'object' &&
            typeof (item as SavedProfile).name === 'string' &&
            typeof (item as SavedProfile).config === 'object' &&
            (item as SavedProfile).config !== null
        )
        .map((item) => ({
          id:
            typeof item.id === 'string' && item.id.trim()
              ? item.id.trim()
              : crypto.randomUUID(),
          name: item.name.trim(),
          updatedAt: typeof item.updatedAt === 'number' ? item.updatedAt : Date.now(),
          config: sanitizeConfig(item.config),
        }))
        .filter((item) => item.name.length > 0)
    : [];

  return {
    ok: true,
    payload: {
      schemaVersion: 1,
      app: 'ZeroSheet',
      exportedAt: typeof obj.exportedAt === 'string' ? obj.exportedAt : new Date().toISOString(),
      customLoads,
      profiles,
    },
  };
}

export interface MergeResult {
  customLoads: AmmoPreset[];
  profiles: SavedProfile[];
  addedLoads: number;
  skippedLoads: number;
  addedProfiles: number;
  skippedProfiles: number;
}

/**
 * Merges or replaces Custom Ammo Loads and Saved Pistol Profiles during backup import.
 */
export function applyBackupImport(
  existing: { customLoads: AmmoPreset[]; profiles: SavedProfile[] },
  incoming: BackupPayload,
  mode: 'merge' | 'replace'
): MergeResult {
  if (mode === 'replace') {
    return {
      customLoads: incoming.customLoads,
      profiles: incoming.profiles,
      addedLoads: incoming.customLoads.length,
      skippedLoads: 0,
      addedProfiles: incoming.profiles.length,
      skippedProfiles: 0,
    };
  }

  // Merge: keep all existing entries and skip incoming duplicates by ID or normalized label
  const existingLoadIds = new Set(existing.customLoads.map((l) => l.id));
  const existingLoadLabels = new Set(existing.customLoads.map((l) => l.label.toLowerCase()));
  const mergedLoads = [...existing.customLoads];
  let addedLoads = 0;
  let skippedLoads = 0;

  for (const load of incoming.customLoads) {
    if (existingLoadIds.has(load.id) || existingLoadLabels.has(load.label.toLowerCase())) {
      skippedLoads++;
    } else {
      mergedLoads.push(load);
      existingLoadIds.add(load.id);
      existingLoadLabels.add(load.label.toLowerCase());
      addedLoads++;
    }
  }

  const existingProfileIds = new Set(existing.profiles.map((p) => p.id));
  const existingProfileNames = new Set(existing.profiles.map((p) => p.name.toLowerCase()));
  const mergedProfiles = [...existing.profiles];
  let addedProfiles = 0;
  let skippedProfiles = 0;

  for (const prof of incoming.profiles) {
    if (existingProfileIds.has(prof.id) || existingProfileNames.has(prof.name.toLowerCase())) {
      skippedProfiles++;
    } else {
      mergedProfiles.push(prof);
      existingProfileIds.add(prof.id);
      existingProfileNames.add(prof.name.toLowerCase());
      addedProfiles++;
    }
  }

  return {
    customLoads: mergedLoads,
    profiles: mergedProfiles,
    addedLoads,
    skippedLoads,
    addedProfiles,
    skippedProfiles,
  };
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function round3(n: number): number {
  return Math.round(n * 1000) / 1000;
}
