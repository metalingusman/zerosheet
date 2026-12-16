import { describe, expect, it } from 'vitest';
import { DEFAULT_CONFIG } from '../data/presets';
import { buildCustomAmmoPreset } from './ammoEstimator';
import {
  applyBackupImport,
  computeAltShiftBinding,
  createBackupJson,
  decodeConfigFromQuery,
  encodeConfigToQuery,
  parseBackupJson,
  sanitizeConfig,
} from './storage';
import type { SavedProfile } from '../types/target';

describe('Sheet scheme and optic declaration persistence', () => {
  it('round-trips sheetScheme, opticColor, and opticFlavor through the URL codec', () => {
    const cfg = {
      ...DEFAULT_CONFIG,
      sheetScheme: 'blackout' as const,
      opticColor: 'green' as const,
      opticFlavor: 'match' as const,
    };
    const qs = encodeConfigToQuery(cfg);
    const decoded = decodeConfigFromQuery(`?${qs}`);
    expect(decoded).not.toBeNull();
    expect(decoded!.sheetScheme).toBe('blackout');
    expect(decoded!.opticColor).toBe('green');
    expect(decoded!.opticFlavor).toBe('match');
  });

  it('omits oc/of for the default none/contrast declaration and keeps cm always', () => {
    const qs = encodeConfigToQuery({ ...DEFAULT_CONFIG, sheetScheme: 'midtone' });
    const params = new URLSearchParams(qs);
    expect(params.get('cm')).toBe('midtone');
    expect(params.has('oc')).toBe(false);
    expect(params.has('of')).toBe(false);
  });

  it('decodes legacy bw/color cm values onto the scheme axis', () => {
    const decoded = decodeConfigFromQuery('?zd=25&cm=color');
    expect(decoded?.sheetScheme).toBe('color');
    const bw = decodeConfigFromQuery('?zd=25&cm=bw');
    expect(bw?.sheetScheme).toBe('bw');
  });

  it('maps a legacy colorMode onto sheetScheme in sanitizeConfig', () => {
    const merged = sanitizeConfig({ ...DEFAULT_CONFIG, sheetScheme: undefined, colorMode: 'color' });
    expect(merged.sheetScheme).toBe('color');
    const legacy = sanitizeConfig({
      ...DEFAULT_CONFIG,
      sheetScheme: undefined,
      colorMode: 'bw',
    });
    expect(legacy.sheetScheme).toBe('bw');
  });

  it('clamps unknown scheme/optic/flavor values to today-safe defaults', () => {
    const merged = sanitizeConfig({
      ...DEFAULT_CONFIG,
      sheetScheme: 'neon' as unknown as typeof DEFAULT_CONFIG.sheetScheme,
      opticColor: 'purple' as unknown as typeof DEFAULT_CONFIG.opticColor,
      opticFlavor: 'wild' as unknown as typeof DEFAULT_CONFIG.opticFlavor,
    });
    expect(merged.sheetScheme).toBe('bw');
    expect(merged.opticColor).toBe('none');
    expect(merged.opticFlavor).toBe('contrast');
  });
});

describe('Storage, URL Codec, and Backup Export/Import', () => {
  it('round-trips loadDescriptor through URL query parameters', () => {
    const cfg = {
      ...DEFAULT_CONFIG,
      caliberLabel: '9mm Luger',
      bulletWeightGr: 135,
      loadDescriptor: 'FN CSJ',
      muzzleVelocityFps: 1030,
      bcG1: 0.155,
    };
    const qs = encodeConfigToQuery(cfg);
    const decoded = decodeConfigFromQuery(`?${qs}`);
    expect(decoded).not.toBeNull();
    expect(decoded!.bulletWeightGr).toBe(135);
    expect(decoded!.loadDescriptor).toBe('FN CSJ');
    expect(decoded!.muzzleVelocityFps).toBe(1030);
  });

  it('exports, validates, and merges/replaces backup JSON cleanly', () => {
    const loadA = buildCustomAmmoPreset({
      id: 'custom-1',
      caliber: '9mm Luger',
      grain: 135,
      bulletProfileId: 'fn',
      jacketTypeId: 'csj',
    });
    const loadB = buildCustomAmmoPreset({
      id: 'custom-2',
      caliber: '.45 ACP',
      grain: 200,
      bulletProfileId: 'swc',
      jacketTypeId: 'pc',
    });

    const profileA: SavedProfile = {
      id: 'prof-1',
      name: 'Glock 34 Competition',
      updatedAt: 1700000000000,
      config: { ...DEFAULT_CONFIG, ammoPresetId: loadA.id, bulletWeightGr: 135, loadDescriptor: 'FN CSJ' },
    };

    const json = createBackupJson([loadA, loadB], [profileA]);
    const parsed = parseBackupJson(json);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;

    expect(parsed.payload.customLoads).toHaveLength(2);
    expect(parsed.payload.profiles).toHaveLength(1);

    // Merge when loadA already exists -> adds only loadB and profileA, skips loadA
    const merged = applyBackupImport({ customLoads: [loadA], profiles: [] }, parsed.payload, 'merge');
    expect(merged.customLoads).toHaveLength(2);
    expect(merged.addedLoads).toBe(1);
    expect(merged.skippedLoads).toBe(1);
    expect(merged.addedProfiles).toBe(1);

    // Replace overwrites existing entries completely
    const replaced = applyBackupImport(
      { customLoads: [loadA], profiles: [{ ...profileA, id: 'old', name: 'Old Gun' }] },
      parsed.payload,
      'replace'
    );
    expect(replaced.customLoads).toHaveLength(2);
    expect(replaced.profiles).toHaveLength(1);
    expect(replaced.profiles[0].name).toBe('Glock 34 Competition');
  });

  it('rejects malformed or foreign JSON files safely', () => {
    expect(parseBackupJson('{bad json').ok).toBe(false);
    expect(parseBackupJson('{"foo":"bar"}').ok).toBe(false);
  });

  it('persists templateId across URL query and schemaVersion 1 backups cleanly', () => {
    const classicQs = encodeConfigToQuery(DEFAULT_CONFIG);
    expect(classicQs).not.toContain('tpl=');
    expect(decodeConfigFromQuery(`?${classicQs}`)?.templateId).toBe('classic-diamond');

    const clickCfg = {
      ...DEFAULT_CONFIG,
      templateId: 'click-calibrated' as const,
      clickValueId: '0.1-mrad',
      units: 'metric' as const,
    };
    const clickQs = encodeConfigToQuery(clickCfg);
    expect(clickQs).toContain('tpl=click-calibrated');
    const decodedClick = decodeConfigFromQuery(`?${clickQs}`);
    expect(decodedClick?.templateId).toBe('click-calibrated');
    expect(decodedClick?.clickValueId).toBe('0.1-mrad');

    const profile: SavedProfile = {
      id: 'prof-click',
      name: 'Click Target Profile',
      updatedAt: 1700000000001,
      config: clickCfg,
    };
    const backup = parseBackupJson(createBackupJson([], [profile]));
    expect(backup.ok).toBe(true);
    if (backup.ok) {
      expect(backup.payload.profiles[0].config.templateId).toBe('click-calibrated');
    }
  });

  it('falls back safely to classic-diamond for legacy, unknown, or iron-sights click-calibrated configs', () => {
    expect(decodeConfigFromQuery('?zd=15')?.templateId).toBe('classic-diamond');
    expect(decodeConfigFromQuery('?zd=15&tpl=unknown-template')?.templateId).toBe('classic-diamond');

    const legacyBackup = JSON.stringify({
      schemaVersion: 1,
      app: 'ZeroSheet',
      exportedAt: '2026-01-01T00:00:00.000Z',
      customLoads: [],
      profiles: [
        {
          id: 'legacy-1',
          name: 'Legacy Gun',
          updatedAt: 1700000000000,
          config: { ...DEFAULT_CONFIG, templateId: undefined },
        },
        {
          id: 'foreign-1',
          name: 'Unknown Template Gun',
          updatedAt: 1700000000000,
          config: { ...DEFAULT_CONFIG, templateId: 'future-ring' },
        },
      ],
    });
    const parsed = parseBackupJson(legacyBackup);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.payload.profiles[0].config.templateId).toBe('classic-diamond');
      expect(parsed.payload.profiles[1].config.templateId).toBe('classic-diamond');
    }

    const ironUrl = decodeConfigFromQuery('?zd=15&tpl=click-calibrated&ck=none');
    expect(ironUrl).not.toBeNull();
    expect(ironUrl!.templateId).toBe('classic-diamond');
    expect(ironUrl!.clickValueId).toBe('none');

    const bogusUrl = decodeConfigFromQuery('?zd=15&tpl=click-calibrated&ck=bogus');
    expect(bogusUrl).not.toBeNull();
    expect(bogusUrl!.templateId).toBe('classic-diamond');
    expect(bogusUrl!.clickValueId).toBe(DEFAULT_CONFIG.clickValueId);

    const directSanitized = sanitizeConfig({ templateId: 'click-calibrated', clickValueId: 'none' });
    expect(directSanitized.templateId).toBe('classic-diamond');
    expect(directSanitized.clickValueId).toBe('none');
  });

  it('enforces canonical pistol bounds cleanly in sanitizeConfig and custom-load parsing', () => {
    const clamped = sanitizeConfig({
      zeroDistanceYds: 500,
      targetDistanceYds: 0,
      muzzleVelocityFps: 5000,
      bcG1: 2.5,
      bulletWeightGr: 999,
      sightHeightIn: 10,
      holdoverDistancesYds: [0.5, 10, 200, 250],
    });
    expect(clamped.zeroDistanceYds).toBe(150);
    expect(clamped.targetDistanceYds).toBe(1);
    expect(clamped.muzzleVelocityFps).toBe(3500);
    expect(clamped.bcG1).toBe(1.5);
    expect(clamped.bulletWeightGr).toBe(500);
    expect(clamped.sightHeightIn).toBe(3.5);
    expect(clamped.holdoverDistancesYds).toEqual([10, 200]);

    const customHighBc = buildCustomAmmoPreset({
      caliber: '9mm Luger',
      grain: 124,
      muzzleVelocityFps: 1200,
      bcG1: 1.25,
    });
    expect(customHighBc.bcG1).toBe(1.25);
  });

  it('persists aimingMarkSize cleanly across sanitizeConfig, URL query sharing, and v1 backups', () => {
    const standardQs = encodeConfigToQuery(DEFAULT_CONFIG);
    expect(standardQs).not.toContain('am=');
    expect(decodeConfigFromQuery(`?${standardQs}`)?.aimingMarkSize).toBe('standard');

    const largeQs = encodeConfigToQuery({ ...DEFAULT_CONFIG, aimingMarkSize: 'large' });
    expect(largeQs).toContain('am=large');
    expect(decodeConfigFromQuery(`?${largeQs}`)?.aimingMarkSize).toBe('large');

    const xlCfg = { ...DEFAULT_CONFIG, aimingMarkSize: 'xl' as const };
    const xlQs = encodeConfigToQuery(xlCfg);
    expect(xlQs).toContain('am=xl');
    expect(decodeConfigFromQuery(`?${xlQs}`)?.aimingMarkSize).toBe('xl');

    expect(decodeConfigFromQuery('?zd=25&am=bogus')?.aimingMarkSize).toBe('standard');
    expect(
      (sanitizeConfig({ aimingMarkSize: 'bogus' as unknown as 'standard' }) as { aimingMarkSize?: string })
        .aimingMarkSize
    ).toBe('standard');

    const legacyAndXlBackup = JSON.stringify({
      schemaVersion: 1,
      app: 'ZeroSheet',
      exportedAt: '2026-01-01T00:00:00.000Z',
      customLoads: [],
      profiles: [
        {
          id: 'legacy-no-am',
          name: 'Legacy Gun',
          updatedAt: 1700000000000,
          config: { ...DEFAULT_CONFIG, aimingMarkSize: undefined },
        },
        {
          id: 'xl-gun',
          name: '25 yd Optic Gun',
          updatedAt: 1700000000001,
          config: xlCfg,
        },
      ],
    });
    const parsed = parseBackupJson(legacyAndXlBackup);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.payload.profiles[0].config.aimingMarkSize).toBe('standard');
      expect(parsed.payload.profiles[1].config.aimingMarkSize).toBe('xl');
    }
  });

  it('round-trips Alt Ammo pairings, custom alternate loads, and binding-validated measured shifts', () => {
    const baseCfg = sanitizeConfig({
      ...DEFAULT_CONFIG,
      zeroMode: 'alt-ammo',
      zeroDistanceYds: 25,
      altTargetDistanceYds: 10,
      altAmmoPresetId: 'custom-frn',
      altCaliberLabel: '9mm Luger',
      altBulletWeightGr: 100,
      altMuzzleVelocityFps: 1270,
      altBcG1: 0.115,
      altLoadDescriptor: 'FN FRN',
      altTestDistanceYds: 15,
      altMeasuredElevIn: -1.25,
      altMeasuredWindIn: 0.25,
    });
    // Without binding, sanitizeConfig clears stale measured shift
    expect(baseCfg.altMeasuredElevIn).toBeNull();
    expect(baseCfg.altMeasuredWindIn).toBeNull();

    const boundCfg = sanitizeConfig({
      ...baseCfg,
      altMeasuredElevIn: -1.25,
      altMeasuredWindIn: 0.25,
      altShiftBinding: computeAltShiftBinding(baseCfg),
    });
    expect(boundCfg.altMeasuredElevIn).toBe(-1.25);
    expect(boundCfg.altMeasuredWindIn).toBe(0.25);

    const qs = encodeConfigToQuery(boundCfg);
    expect(qs).toContain('zm=a');
    expect(qs).toContain('ame=-1.25');
    expect(qs).toContain('amw=0.25');

    // Recipient without custom loads in localStorage still restores full alternate load + synthesized binding
    const decoded = decodeConfigFromQuery(`?${qs}`);
    expect(decoded).not.toBeNull();
    expect(decoded!.zeroMode).toBe('alt-ammo');
    expect(decoded!.altCaliberLabel).toBe('9mm Luger');
    expect(decoded!.altBulletWeightGr).toBe(100);
    expect(decoded!.altLoadDescriptor).toBe('FN FRN');
    expect(decoded!.altMeasuredElevIn).toBe(-1.25);
    expect(decoded!.altMeasuredWindIn).toBe(0.25);
    expect(decoded!.altShiftBinding).toBeDefined();

    // Mutating a bound field (sightHeightIn) clears measured shift
    const mutatedHob = sanitizeConfig({ ...boundCfg, sightHeightIn: 0.8 });
    expect(mutatedHob.altMeasuredElevIn).toBeNull();
    expect(mutatedHob.altMeasuredWindIn).toBeNull();

    // Sharing a custom alternate load with empty compactDescriptor does not fall back to default 'FN FRN'
    const emptyDescCfg = sanitizeConfig({
      ...DEFAULT_CONFIG,
      zeroMode: 'alt-ammo',
      altAmmoPresetId: 'custom-no-desc',
      altCaliberLabel: '9mm Luger',
      altBulletWeightGr: 115,
      altMuzzleVelocityFps: 1150,
      altBcG1: 0.135,
      altLoadDescriptor: '',
    });
    const emptyDescDecoded = decodeConfigFromQuery(`?${encodeConfigToQuery(emptyDescCfg)}`);
    expect(emptyDescDecoded).not.toBeNull();
    expect(emptyDescDecoded!.altAmmoPresetId).toBe('custom-no-desc');
    expect(emptyDescDecoded!.altLoadDescriptor).toBe('');
  });
});
