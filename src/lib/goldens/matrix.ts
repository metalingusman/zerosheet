import type { BallisticSolution, TargetConfig } from '../../types/target';
import { DEFAULT_ALT_AMMO_FIELDS, DEFAULT_CONFIG } from '../../data/presets';
import { solveBallistics } from '../ballistics';
import { computeAltShiftBinding } from '../storage';

/**
 * The frozen configuration matrix for the golden reference captures.
 *
 * These captures pin both rendering surfaces' current output across every
 * branch the sheet renderers take: direct and offset zeroing, B&W and high-vis
 * color, single/two-up/four-up layouts, Imperial and metric units, Letter/A4/
 * Ledger paper, the no-clicks footer variant, the wide-holdover smaller-font
 * branch, WinAnsi-encodable and genuinely non-WinAnsi header glyphs, a
 * custom-load header, the grid-overflow warning banner, and a table-disabled
 * sheet. Both zero modes appear in every migrated region because direct and
 * offset draw different primitives.
 */
export interface GoldenFixture {
  id: string;
  description: string;
  config: TargetConfig;
}

const WIDE_HOLDOVER_DISTANCES_YDS = [3, 5, 7, 10, 15, 25, 50, 75, 100, 125];

export const GOLDEN_FIXTURES: GoldenFixture[] = [
  {
    id: '01-direct-imperial-letter-single-bw',
    description: 'Baseline: direct zero, Imperial, Letter, single, B&W',
    config: { ...DEFAULT_CONFIG },
  },
  {
    id: '02-direct-color',
    description: 'Direct zero with high-vis color mode',
    config: { ...DEFAULT_CONFIG, sheetScheme: 'color' },
  },
  {
    id: '03-direct-metric',
    description: 'Direct zero in metric units',
    config: { ...DEFAULT_CONFIG, units: 'metric' },
  },
  {
    id: '04-direct-a4',
    description: 'Direct zero on A4 paper',
    config: { ...DEFAULT_CONFIG, paperSize: 'a4' },
  },
  {
    id: '05-direct-ledger',
    description: 'Direct zero on 11x17 Ledger paper',
    config: { ...DEFAULT_CONFIG, paperSize: 'ledger' },
  },
  {
    id: '06-direct-two-up',
    description: 'Direct zero, two-up layout',
    config: { ...DEFAULT_CONFIG, layoutMode: 'two-up' },
  },
  {
    id: '07-direct-four-up',
    description: 'Direct zero, four-up layout',
    config: { ...DEFAULT_CONFIG, layoutMode: 'four-up' },
  },
  {
    id: '08-direct-no-clicks',
    description: 'Direct zero with clicks hidden (three-row footer variant)',
    config: { ...DEFAULT_CONFIG, clickValueId: 'none' },
  },
  {
    id: '09-direct-wide-holdovers',
    description: 'Direct zero with more than seven holdover columns (smaller HOLD font branch)',
    config: { ...DEFAULT_CONFIG, holdoverDistancesYds: [...WIDE_HOLDOVER_DISTANCES_YDS] },
  },
  {
    id: '10-direct-glyph-title',
    description: 'Direct zero with WinAnsi-encodable special glyphs in the custom title',
    config: { ...DEFAULT_CONFIG, title: 'Range Day × — 15 Yards' },
  },
  {
    id: '11-direct-nonlatin-title',
    description: 'Direct zero with a genuinely non-WinAnsi CJK glyph in the custom title',
    config: { ...DEFAULT_CONFIG, title: '中 TARGET' },
  },
  {
    id: '12-direct-custom-load-header',
    description: 'Direct zero with a custom-load header (non-default velocity, BC, weight, descriptor)',
    config: {
      ...DEFAULT_CONFIG,
      ammoPresetId: 'custom-9mm-match-147',
      caliberLabel: '9mm Luger',
      bulletWeightGr: 147,
      muzzleVelocityFps: 1185,
      bcG1: 0.151,
      loadDescriptor: 'MATCH FMJ',
    },
  },
  {
    id: '13-offset-grid-overflow-warning',
    description:
      'Offset zero whose impact offset exceeds the snapped cell height (four-up cells are short enough that the 75 yd drop overflows), triggering the grid-overflow warning (the warning banner is preview-only and the PDF stays silent)',
    config: {
      ...DEFAULT_CONFIG,
      layoutMode: 'four-up',
      zeroMode: 'offset',
      zeroDistanceYds: 15,
      targetDistanceYds: 75,
      sightPresetId: 'custom',
      sightHeightIn: 2.4,
      clickValueId: '0.5-moa',
    },
  },
  {
    id: '14-offset-imperial-letter-single-bw',
    description: 'Offset zero, Imperial, Letter, single, B&W',
    config: {
      ...DEFAULT_CONFIG,
      zeroMode: 'offset',
      zeroDistanceYds: 25,
      targetDistanceYds: 10,
    },
  },
  {
    id: '15-offset-color-four-up',
    description: 'Offset zero, color, four-up layout (drives the badge-width clamp)',
    config: {
      ...DEFAULT_CONFIG,
      zeroMode: 'offset',
      zeroDistanceYds: 25,
      targetDistanceYds: 10,
      sheetScheme: 'color',
      layoutMode: 'four-up',
    },
  },
  {
    id: '16-offset-metric-no-table',
    description: 'Offset zero, metric, holdover table disabled',
    config: {
      ...DEFAULT_CONFIG,
      zeroMode: 'offset',
      zeroDistanceYds: 25,
      targetDistanceYds: 10,
      units: 'metric',
      includeHoldoverTable: false,
    },
  },
];

export const TEMPLATE_RASTER_FIXTURES: GoldenFixture[] = [
  {
    id: '17-click-direct-25yd-1moa',
    description: 'Click-Calibrated Grid: direct zero, 25 yd, 1 MOA, Imperial, Letter, single, B&W',
    config: {
      ...DEFAULT_CONFIG,
      templateId: 'click-calibrated',
      zeroMode: 'direct',
      zeroDistanceYds: 25,
      clickValueId: '1-moa',
      units: 'imperial',
      paperSize: 'letter',
      layoutMode: 'single',
      sheetScheme: 'bw',
    },
  },
  {
    id: '18-click-direct-10yd-1moa',
    description: 'Click-Calibrated Grid: direct zero, 10 yd, 1 MOA (5c/sq), Imperial, Letter, single, B&W',
    config: {
      ...DEFAULT_CONFIG,
      templateId: 'click-calibrated',
      zeroMode: 'direct',
      zeroDistanceYds: 10,
      clickValueId: '1-moa',
      units: 'imperial',
      paperSize: 'letter',
      layoutMode: 'single',
      sheetScheme: 'bw',
    },
  },
  {
    id: '19-click-offset-25at10-1moa',
    description: 'Click-Calibrated Grid: offset zero, 25 yd @ 10 yd, 1 MOA, Imperial, Letter, single, B&W',
    config: {
      ...DEFAULT_CONFIG,
      templateId: 'click-calibrated',
      zeroMode: 'offset',
      zeroDistanceYds: 25,
      targetDistanceYds: 10,
      clickValueId: '1-moa',
      units: 'imperial',
      paperSize: 'letter',
      layoutMode: 'single',
      sheetScheme: 'bw',
    },
  },
  {
    id: '20-click-metric-25m-01mrad',
    description: 'Click-Calibrated Grid: direct zero, 25 m, 0.1 MRAD, Metric, A4, single, B&W',
    config: {
      ...DEFAULT_CONFIG,
      templateId: 'click-calibrated',
      zeroMode: 'direct',
      zeroDistanceYds: 25 / 0.9144,
      clickValueId: '0.1-mrad',
      units: 'metric',
      paperSize: 'a4',
      layoutMode: 'single',
      sheetScheme: 'bw',
    },
  },
  {
    id: '21-click-color-four-up',
    description: 'Click-Calibrated Grid: direct zero, 15 yd, 1 MOA, Imperial, Letter, four-up, high-vis color',
    config: {
      ...DEFAULT_CONFIG,
      templateId: 'click-calibrated',
      zeroMode: 'direct',
      zeroDistanceYds: 15,
      clickValueId: '1-moa',
      units: 'imperial',
      paperSize: 'letter',
      layoutMode: 'four-up',
      sheetScheme: 'color',
    },
  },
];

export const AIMING_MARK_RASTER_FIXTURES: GoldenFixture[] = [
  {
    id: '22-direct-large-bw',
    description: 'Classic Diamond Grid: direct zero, 25 yd, Large aiming mark, Imperial, Letter, single, B&W',
    config: {
      ...DEFAULT_CONFIG,
      zeroMode: 'direct',
      zeroDistanceYds: 25,
      aimingMarkSize: 'large',
    },
  },
  {
    id: '23-direct-xl-bw',
    description: 'Classic Diamond Grid: direct zero, 25 yd, XL aiming mark, Imperial, Letter, single, B&W',
    config: {
      ...DEFAULT_CONFIG,
      zeroMode: 'direct',
      zeroDistanceYds: 25,
      aimingMarkSize: 'xl',
    },
  },
  {
    id: '24-click-xl-color',
    description: 'Click-Calibrated Grid: direct zero, 25 yd, 1 MOA, XL aiming mark, Imperial, Letter, single, high-vis color',
    config: {
      ...DEFAULT_CONFIG,
      templateId: 'click-calibrated',
      zeroMode: 'direct',
      zeroDistanceYds: 25,
      clickValueId: '1-moa',
      aimingMarkSize: 'xl',
      sheetScheme: 'color',
    },
  },
  {
    id: '25-direct-xl-four-up-a4',
    description: 'Classic Diamond Grid: direct zero, 25 yd, XL aiming mark, Imperial, A4, four-up, B&W (cell-span clamp)',
    config: {
      ...DEFAULT_CONFIG,
      zeroMode: 'direct',
      zeroDistanceYds: 25,
      aimingMarkSize: 'xl',
      paperSize: 'a4',
      layoutMode: 'four-up',
    },
  },
];

function makeMeasuredAltConfig(overrides: Partial<TargetConfig>): TargetConfig {
  const cfg: TargetConfig = {
    ...DEFAULT_CONFIG,
    ...DEFAULT_ALT_AMMO_FIELDS,
    zeroMode: 'alt-ammo',
    ...overrides,
  };
  cfg.altShiftBinding = computeAltShiftBinding(cfg);
  return cfg;
}

export const ALT_AMMO_RASTER_FIXTURES: GoldenFixture[] = [
  {
    id: '26-alt-ammo-pure-g1-10yd',
    description:
      'Alt Ammo: Pure G1 prediction (9mm 135gr CSJ @ 25 yd -> 100gr FRN @ 10 yd), Letter, single, B&W, estimated dial clicks',
    config: {
      ...DEFAULT_CONFIG,
      ...DEFAULT_ALT_AMMO_FIELDS,
      zeroMode: 'alt-ammo',
      zeroDistanceYds: 25,
      altTargetDistanceYds: 10,
      clickValueId: '1-moa',
    },
  },
  {
    id: '27-alt-ammo-measured-2d-rtz',
    description:
      'Alt Ammo: Measured 2D shift (-1.25" / +0.35" @ 15 yd), 1 MOA, stacked V/H footer + RTZ summary, high-vis color',
    config: makeMeasuredAltConfig({
      zeroDistanceYds: 25,
      altTargetDistanceYds: 15,
      clickValueId: '1-moa',
      sheetScheme: 'color',
      altTestDistanceYds: 15,
      altMeasuredElevIn: -1.25,
      altMeasuredWindIn: 0.35,
    }),
  },
  {
    id: '28-alt-ammo-click-grid-2d',
    description:
      'Alt Ammo Click-Calibrated Grid: Measured 2D shift (-1.00" / -0.50" @ 15 yd) with 0c anchored on ALT POI',
    config: makeMeasuredAltConfig({
      templateId: 'click-calibrated',
      zeroDistanceYds: 25,
      altTargetDistanceYds: 15,
      clickValueId: '1-moa',
      altTestDistanceYds: 15,
      altMeasuredElevIn: -1.0,
      altMeasuredWindIn: -0.5,
    }),
  },
  {
    id: '29-alt-ammo-clamped-4up',
    description:
      'Alt Ammo: 4-up proportional ray-clamped overflow ([CLAMPED - NOT TO SCALE]) with 0c fallback on POA',
    config: makeMeasuredAltConfig({
      templateId: 'click-calibrated',
      layoutMode: 'four-up',
      zeroDistanceYds: 25,
      altTargetDistanceYds: 15,
      clickValueId: '1-moa',
      altTestDistanceYds: 15,
      altMeasuredElevIn: -6.0,
      altMeasuredWindIn: 4.0,
    }),
  },
  {
    id: '30-alt-ammo-metric-a4-banner-clicks',
    description:
      'Alt Ammo Metric A4: Measured 2D shift with footer suppressed so dial & RTZ clicks surface in top banner',
    config: makeMeasuredAltConfig({
      units: 'metric',
      paperSize: 'a4',
      zeroDistanceYds: 25 / 0.9144,
      altTargetDistanceYds: 15 / 0.9144,
      clickValueId: '0.1-mrad',
      includeHoldoverTable: false,
      altTestDistanceYds: 15 / 0.9144,
      altMeasuredElevIn: -1.1,
      altMeasuredWindIn: 0.4,
    }),
  },
  {
    id: '31-alt-ammo-pure-g1-banner-clicks',
    description:
      'Alt Ammo Metric A4: Pure G1 prediction (9mm 135gr CSJ @ 25 yd -> 100gr FRN @ 10 yd, ~0.21 in shift) with footer suppressed so estimated dial & RTZ clicks surface in top banner',
    config: {
      ...DEFAULT_CONFIG,
      ...DEFAULT_ALT_AMMO_FIELDS,
      zeroMode: 'alt-ammo',
      units: 'metric',
      paperSize: 'a4',
      zeroDistanceYds: 25 / 0.9144,
      altTargetDistanceYds: 10,
      clickValueId: '0.1-mrad',
      includeHoldoverTable: false,
    },
  },
  {
    id: '32-alt-ammo-xl-separated-1up-bw',
    description:
      'Alt Ammo: XL aiming mark on separated ALT POI cell (measured -1.25" / +0.35" @ 15 yd), Letter, single, B&W',
    config: makeMeasuredAltConfig({
      zeroDistanceYds: 25,
      altTargetDistanceYds: 15,
      clickValueId: '1-moa',
      aimingMarkSize: 'xl',
      altTestDistanceYds: 15,
      altMeasuredElevIn: -1.25,
      altMeasuredWindIn: 0.35,
    }),
  },
  {
    id: '33-alt-ammo-xl-separated-1up-color',
    description:
      'Alt Ammo: XL aiming mark on separated ALT POI cell (measured -1.25" / +0.35" @ 15 yd), Letter, single, high-vis color',
    config: makeMeasuredAltConfig({
      zeroDistanceYds: 25,
      altTargetDistanceYds: 15,
      clickValueId: '1-moa',
      aimingMarkSize: 'xl',
      sheetScheme: 'color',
      altTestDistanceYds: 15,
      altMeasuredElevIn: -1.25,
      altMeasuredWindIn: 0.35,
    }),
  },
  {
    id: '34-alt-ammo-xl-clamped-4up',
    description:
      'Alt Ammo: XL aiming mark on 4-up POA-anchored clamped separated cells (measured -6.00" / +4.00" @ 15 yd, [CLAMPED - NOT TO SCALE])',
    config: makeMeasuredAltConfig({
      templateId: 'click-calibrated',
      layoutMode: 'four-up',
      zeroDistanceYds: 25,
      altTargetDistanceYds: 15,
      clickValueId: '1-moa',
      aimingMarkSize: 'xl',
      altTestDistanceYds: 15,
      altMeasuredElevIn: -6.0,
      altMeasuredWindIn: 4.0,
    }),
  },
  {
    id: '35-alt-ammo-xl-dead-on',
    description:
      'Alt Ammo: XL aiming mark with dead-on ALT POI (0.00" / 0.00" @ 15 yd) — enlarged mark plus "ALT POI = POA" tag beyond the bracket',
    config: makeMeasuredAltConfig({
      zeroDistanceYds: 25,
      altTargetDistanceYds: 15,
      clickValueId: '1-moa',
      aimingMarkSize: 'xl',
      altTestDistanceYds: 15,
      altMeasuredElevIn: 0,
      altMeasuredWindIn: 0,
    }),
  },
  {
    id: '36-alt-ammo-xl-near-dead-on',
    description:
      'Alt Ammo: XL aiming mark with near-dead-on ALT POI (-0.15" / +0.05" @ 15 yd) — marker overlay backs onto XL diamond ink',
    config: makeMeasuredAltConfig({
      zeroDistanceYds: 25,
      altTargetDistanceYds: 15,
      clickValueId: '1-moa',
      aimingMarkSize: 'xl',
      altTestDistanceYds: 15,
      altMeasuredElevIn: -0.15,
      altMeasuredWindIn: 0.05,
    }),
  },
];

/** Six sheet-scheme × optic fixtures (36 → 42 baselines, KTD7). */
export const SCHEME_RASTER_FIXTURES: GoldenFixture[] = [
  {
    id: '37-scheme-blackout',
    description: 'Blackout scheme: dark sheetBg, light ink, dark footer cells',
    config: { ...DEFAULT_CONFIG, sheetScheme: 'blackout' },
  },
  {
    id: '38-scheme-heavy',
    description: 'Heavy Line Art: B&W at 1.6× grid and mark stroke weights',
    config: { ...DEFAULT_CONFIG, sheetScheme: 'heavy' },
  },
  {
    id: '39-scheme-midtone',
    description: 'Mid-Tone Gray: gray sheetBg with near-black marks',
    config: { ...DEFAULT_CONFIG, sheetScheme: 'midtone' },
  },
  {
    id: '40-scheme-green-contrast-blackout',
    description: 'Green optic, Contrast flavor on Blackout (dark-sheet contrast hues)',
    config: {
      ...DEFAULT_CONFIG,
      sheetScheme: 'blackout',
      opticColor: 'green',
      opticFlavor: 'contrast',
    },
  },
  {
    id: '41-scheme-red-match-bw',
    description: 'Red optic, Match flavor on B&W (opt-in red mark)',
    config: { ...DEFAULT_CONFIG, opticColor: 'red', opticFlavor: 'match' },
  },
  {
    id: '42-scheme-gold-match-bw',
    description: 'Gold optic, Match flavor on B&W',
    config: { ...DEFAULT_CONFIG, opticColor: 'gold', opticFlavor: 'match' },
  },
];

export const ALL_RASTER_FIXTURES: GoldenFixture[] = [
  ...GOLDEN_FIXTURES,
  ...TEMPLATE_RASTER_FIXTURES,
  ...AIMING_MARK_RASTER_FIXTURES,
  ...ALT_AMMO_RASTER_FIXTURES,
  ...SCHEME_RASTER_FIXTURES,
];

export function solutionFor(fixture: GoldenFixture): BallisticSolution {
  return solveBallistics(fixture.config);
}
