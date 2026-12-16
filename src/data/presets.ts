import type {
  AimingMarkSize,
  AmmoPreset,
  ClickValueOption,
  PaperSizeId,
  SightPreset,
  TargetConfig,
} from '../types/target';

export interface AimingMarkOption {
  id: AimingMarkSize;
  label: string;
  description: string;
}

export const AIMING_MARK_OPTIONS: readonly AimingMarkOption[] = [
  { id: 'standard', label: 'Standard', description: 'Default 0.76" diamond' },
  { id: 'large', label: 'Large', description: '1.90" bold diamond · 2–3.25 MOA' },
  { id: 'xl', label: 'XL (25 yd+)', description: '3.20" bold diamond · 3.25–6 MOA' },
];

export function isAimingMarkSize(value: unknown): value is AimingMarkSize {
  return AIMING_MARK_OPTIONS.some((opt) => opt.id === value);
}

export function findAimingMarkOption(size: AimingMarkSize): AimingMarkOption {
  return AIMING_MARK_OPTIONS.find((opt) => opt.id === size) ?? AIMING_MARK_OPTIONS[0];
}

export interface BulletOption {
  id: string;
  label: string;
  short: string;
  /** Relative G1 BC drag factor */
  bcFactor?: number;
  /** Relative muzzle velocity factor */
  mvFactor?: number;
  isFrangible?: boolean;
}

export const BULLET_PROFILES: BulletOption[] = [
  { id: 'rn', label: 'Round Nose', short: 'RN', bcFactor: 1.0 },
  { id: 'fn', label: 'Flat Nose', short: 'FN', bcFactor: 0.9 },
  { id: 'hp', label: 'Hollow Point', short: 'HP', bcFactor: 0.95 },
  { id: 'tc', label: 'Truncated Cone', short: 'TC', bcFactor: 0.95 },
  { id: 'swc', label: 'Semi-Wadcutter', short: 'SWC', bcFactor: 0.85 },
  { id: 'wc', label: 'Wadcutter', short: 'WC', bcFactor: 0.72 },
  { id: 'pt', label: 'Spitzer / Pointed', short: 'PT', bcFactor: 1.12 },
];

export const JACKET_TYPES: BulletOption[] = [
  { id: 'fmj', label: 'Full Metal Jacket', short: 'FMJ' },
  { id: 'jkt', label: 'Jacketed (Copper)', short: 'JKT' },
  { id: 'csj', label: 'Complete Synthetic Jacket', short: 'CSJ' },
  { id: 'tmj', label: 'Total Metal Jacket', short: 'TMJ' },
  { id: 'plt', label: 'Plated Copper', short: 'PLT' },
  { id: 'pc', label: 'Polymer-Coated Lead', short: 'PC' },
  { id: 'lead', label: 'Uncoated Lead', short: 'LRN' },
  { id: 'sc', label: 'Solid Copper / Monolithic', short: 'SC' },
  {
    id: 'frn',
    label: 'Frangible (Sintered)',
    short: 'FRN',
    bcFactor: 0.9,
    mvFactor: 1.02,
    isFrangible: true,
  },
];

export const AMMO_PRESETS: AmmoPreset[] = [
  // 9mm Luger
  {
    id: '9mm-100-frn',
    caliber: '9mm Luger',
    label: '9mm Luger — 100 gr Frangible (FN)',
    grain: 100,
    muzzleVelocityFps: 1250,
    bcG1: 0.11,
    compactDescriptor: 'FN FRN',
    isFrangible: true,
    notes: 'Lead-free sintered frangible steel-match load (4"–4.5" barrel)',
  },
  {
    id: '9mm-115',
    caliber: '9mm Luger',
    label: '9mm Luger — 115 gr FMJ',
    grain: 115,
    muzzleVelocityFps: 1180,
    bcG1: 0.13,
    compactDescriptor: 'FMJ',
    notes: 'Standard range load (4"–4.5" barrel)',
  },
  {
    id: '9mm-124',
    caliber: '9mm Luger',
    label: '9mm Luger — 124 gr FMJ / JHP',
    grain: 124,
    muzzleVelocityFps: 1150,
    bcG1: 0.145,
    compactDescriptor: 'FMJ/JHP',
    notes: 'Standard pressure duty/range load',
  },
  {
    id: '9mm-124-p',
    caliber: '9mm Luger',
    label: '9mm Luger +P — 124 gr JHP',
    grain: 124,
    muzzleVelocityFps: 1220,
    bcG1: 0.145,
    compactDescriptor: '+P JHP',
    notes: 'Higher-velocity defensive +P load',
  },
  {
    id: '9mm-147',
    caliber: '9mm Luger',
    label: '9mm Luger — 147 gr Subsonic',
    grain: 147,
    muzzleVelocityFps: 990,
    bcG1: 0.195,
    compactDescriptor: 'Subsonic',
    notes: 'Heavy subsonic load',
  },
  // .45 ACP
  {
    id: '45acp-230',
    caliber: '.45 ACP',
    label: '.45 ACP — 230 gr FMJ / JHP',
    grain: 230,
    muzzleVelocityFps: 850,
    bcG1: 0.195,
    compactDescriptor: 'FMJ/JHP',
    notes: 'Classic 230gr ball / defensive load',
  },
  {
    id: '45acp-185',
    caliber: '.45 ACP',
    label: '.45 ACP — 185 gr JHP',
    grain: 185,
    muzzleVelocityFps: 1000,
    bcG1: 0.15,
    compactDescriptor: 'JHP',
  },
  // .40 S&W
  {
    id: '40sw-180',
    caliber: '.40 S&W',
    label: '.40 S&W — 180 gr FMJ / JHP',
    grain: 180,
    muzzleVelocityFps: 1000,
    bcG1: 0.165,
    compactDescriptor: 'FMJ/JHP',
  },
  {
    id: '40sw-165',
    caliber: '.40 S&W',
    label: '.40 S&W — 165 gr JHP',
    grain: 165,
    muzzleVelocityFps: 1130,
    bcG1: 0.145,
    compactDescriptor: 'JHP',
  },
  // 10mm Auto
  {
    id: '10mm-180',
    caliber: '10mm Auto',
    label: '10mm Auto — 180 gr FMJ / JHP',
    grain: 180,
    muzzleVelocityFps: 1250,
    bcG1: 0.165,
    compactDescriptor: 'FMJ/JHP',
  },
  {
    id: '10mm-200',
    caliber: '10mm Auto',
    label: '10mm Auto — 200 gr Hard Cast / JHP',
    grain: 200,
    muzzleVelocityFps: 1200,
    bcG1: 0.19,
    compactDescriptor: 'HC/JHP',
  },
  // .380 ACP
  {
    id: '380acp-95',
    caliber: '.380 ACP',
    label: '.380 ACP — 95 gr FMJ / JHP',
    grain: 95,
    muzzleVelocityFps: 955,
    bcG1: 0.1,
    compactDescriptor: 'FMJ/JHP',
  },
  // .38 Special / .357 Mag
  {
    id: '38spl-158',
    caliber: '.38 Special',
    label: '.38 Special — 158 gr LRN / JHP',
    grain: 158,
    muzzleVelocityFps: 800,
    bcG1: 0.16,
    compactDescriptor: 'LRN/JHP',
  },
  {
    id: '357mag-125',
    caliber: '.357 Magnum',
    label: '.357 Magnum — 125 gr JHP',
    grain: 125,
    muzzleVelocityFps: 1450,
    bcG1: 0.151,
    compactDescriptor: 'JHP',
  },
  {
    id: '357mag-158',
    caliber: '.357 Magnum',
    label: '.357 Magnum — 158 gr JHP',
    grain: 158,
    muzzleVelocityFps: 1235,
    bcG1: 0.206,
    compactDescriptor: 'JHP',
  },
  // 5.7x28mm
  {
    id: '57x28-40',
    caliber: '5.7×28mm',
    label: '5.7×28mm — 40 gr V-MAX / FMJ',
    grain: 40,
    muzzleVelocityFps: 1700,
    bcG1: 0.2,
    compactDescriptor: 'V-MAX/FMJ',
  },
  // .22 LR
  {
    id: '22lr-40-sv',
    caliber: '.22 LR',
    label: '.22 LR — 40 gr Standard Velocity (Pistol)',
    grain: 40,
    muzzleVelocityFps: 950,
    bcG1: 0.125,
    compactDescriptor: 'SV',
    notes: 'Typical 4"–5" pistol barrel velocity',
  },
  {
    id: '22lr-40-hv',
    caliber: '.22 LR',
    label: '.22 LR — 40 gr High Velocity (Pistol)',
    grain: 40,
    muzzleVelocityFps: 1080,
    bcG1: 0.125,
    compactDescriptor: 'HV',
  },
];

export const BUILTIN_CALIBERS: string[] = Array.from(
  new Set(AMMO_PRESETS.map((p) => p.caliber))
);

export const SIGHT_PRESETS: SightPreset[] = [
  {
    id: 'iron-sights',
    label: 'Iron Sights',
    description: 'Standard factory height (~0.50")',
    heightOverBoreIn: 0.5,
  },
  {
    id: 'optic-direct',
    label: 'Direct-Milled Red Dot',
    description: 'Slide-milled RMR / 507C / EPS (~0.80")',
    heightOverBoreIn: 0.8,
  },
  {
    id: 'optic-plate',
    label: 'Adapter Plate / MOS Red Dot',
    description: 'Glock MOS, P320, M&P OR plate (~0.95")',
    heightOverBoreIn: 0.95,
  },
  {
    id: 'optic-high',
    label: 'High / Tall Mount Optic',
    description: 'ACRO / tall plate / dovetail mount (~1.15")',
    heightOverBoreIn: 1.15,
  },
];

export const CLICK_VALUE_OPTIONS: ClickValueOption[] = [
  { id: '1-moa', label: '1 MOA / click (most pistol optics)', valuePerClick: 1.0, unit: 'moa' },
  { id: '0.5-moa', label: '0.5 MOA / click', valuePerClick: 0.5, unit: 'moa' },
  { id: '0.25-moa', label: '0.25 MOA / click', valuePerClick: 0.25, unit: 'moa' },
  { id: '0.1-mrad', label: '0.1 MRAD / click', valuePerClick: 0.1, unit: 'mrad' },
  { id: 'none', label: 'Iron sights / hide clicks', valuePerClick: 0, unit: 'moa' },
];

export interface PaperDimensions {
  id: PaperSizeId;
  label: string;
  shortLabel: string;
  widthIn: number;
  heightIn: number;
}

export const PAPER_SIZES: Record<PaperSizeId, PaperDimensions> = {
  letter: {
    id: 'letter',
    label: 'US Letter (8.5 × 11")',
    shortLabel: 'Letter',
    widthIn: 8.5,
    heightIn: 11.0,
  },
  a4: {
    id: 'a4',
    label: 'A4 (210 × 297 mm)',
    shortLabel: 'A4',
    widthIn: 210 / 25.4,
    heightIn: 297 / 25.4,
  },
  ledger: {
    id: 'ledger',
    label: 'Ledger / Tabloid (11 × 17")',
    shortLabel: '11×17"',
    widthIn: 11.0,
    heightIn: 17.0,
  },
};

export const DEFAULT_HOLDOVER_DISTANCES_YDS = [3, 5, 7, 10, 15, 25, 50];
export const DEFAULT_HOLDOVER_DISTANCES_M = [3, 5, 7, 10, 15, 25, 50];

export const DEFAULT_CONFIG: TargetConfig = {
  title: '',
  units: 'imperial',
  zeroMode: 'direct',
  zeroDistanceYds: 15,
  targetDistanceYds: 10,
  ammoPresetId: '9mm-124',
  muzzleVelocityFps: 1150,
  bcG1: 0.145,
  bulletWeightGr: 124,
  caliberLabel: '9mm Luger',
  loadDescriptor: 'FMJ/JHP',
  sightPresetId: 'optic-plate',
  sightHeightIn: 0.95,
  clickValueId: '1-moa',
  templateId: 'classic-diamond',
  aimingMarkSize: 'standard',
  paperSize: 'letter',
  layoutMode: 'single',
  sheetScheme: 'bw',
  opticColor: 'none',
  opticFlavor: 'contrast',
  includeHoldoverTable: true,
  holdoverDistancesYds: [...DEFAULT_HOLDOVER_DISTANCES_YDS],
};

export const DEFAULT_ALT_AMMO_FIELDS = {
  altTargetDistanceYds: 10,
  altAmmoPresetId: '9mm-100-frn',
  altMuzzleVelocityFps: 1250,
  altBcG1: 0.11,
  altBulletWeightGr: 100,
  altCaliberLabel: '9mm Luger',
  altLoadDescriptor: 'FN FRN',
  altTestDistanceYds: 15,
  altMeasuredElevIn: null,
  altMeasuredWindIn: null,
} as const;

export type AmmoLoadSlot = 'zeroed' | 'alternate';

export function ammoPresetToConfigPatch(
  preset: AmmoPreset,
  slot: AmmoLoadSlot = 'zeroed',
): Partial<TargetConfig> {
  if (slot === 'alternate') {
    return {
      altAmmoPresetId: preset.id,
      altCaliberLabel: preset.caliber,
      altBulletWeightGr: preset.grain,
      altMuzzleVelocityFps: preset.muzzleVelocityFps,
      altBcG1: preset.bcG1,
      altLoadDescriptor: preset.compactDescriptor ?? '',
    };
  }
  return {
    ammoPresetId: preset.id,
    caliberLabel: preset.caliber,
    bulletWeightGr: preset.grain,
    muzzleVelocityFps: preset.muzzleVelocityFps,
    bcG1: preset.bcG1,
    loadDescriptor: preset.compactDescriptor ?? '',
  };
}

export function findAmmoPreset(id: string, customLoads: AmmoPreset[] = []): AmmoPreset | undefined {
  return customLoads.find((p) => p.id === id) ?? AMMO_PRESETS.find((p) => p.id === id);
}

export function findSightPreset(id: string): SightPreset | undefined {
  return SIGHT_PRESETS.find((p) => p.id === id);
}

export function findClickOption(id: string): ClickValueOption | undefined {
  return CLICK_VALUE_OPTIONS.find((c) => c.id === id);
}

export function formatClickOptionShortLabel(option: Pick<ClickValueOption, 'label'>): string {
  return option.label.split(' (')[0];
}
