import { describe, expect, it } from 'vitest';
import { DEFAULT_CONFIG } from '../data/presets';
import { buildCustomAmmoPreset } from './ammoEstimator';
import {
  applyBackupImport,
  createBackupJson,
  decodeConfigFromQuery,
  encodeConfigToQuery,
  parseBackupJson,
} from './storage';
import type { SavedProfile } from '../types/target';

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
});
