export type UnitSystem = 'imperial' | 'metric';

export type PaperSizeId = 'letter' | 'a4' | 'ledger';

export type TargetLayoutMode = 'single' | 'two-up' | 'four-up';

export type ColorMode = 'bw' | 'color';

export type ZeroMode = 'direct' | 'offset' | 'alt-ammo';

export type AltPredictionBasis = 'pure-g1' | 'measured' | 'extrapolated';

export interface AltAmmoShiftBinding {
  readonly zeroPresetId: string;
  readonly zeroCaliber: string;
  readonly zeroGrain: number;
  readonly zeroDistanceYds: number;
  readonly altPresetId: string;
  readonly altCaliber: string;
  readonly altGrain: number;
  readonly sightHeightIn: number;
}

export type ClickUnit = 'moa' | 'mrad';

export type TargetTemplateId = 'classic-diamond' | 'click-calibrated';

export type AimingMarkSize = 'standard' | 'large' | 'xl';

export interface ClickGridSpec {
  /** Physical size of 1 optic click at the active shooting distance, in inches */
  singleClickIn: number;
  /** Exact integer optic clicks represented by each printed grid square */
  clicksPerSquare: number;
  /** Physical grid square step in inches (= clicksPerSquare * singleClickIn) */
  gridStepIn: number;
  /** Bold major-line interval measured in grid squares */
  majorStepSquares: number;
  /** Default axis click-count label stride measured in grid squares */
  labelStepSquares: number;
}

export interface AmmoPreset {
  id: string;
  caliber: string;
  label: string;
  grain: number;
  muzzleVelocityFps: number;
  bcG1: number;
  notes?: string;
  /** Compact token for PDF header subtitle (e.g. "FN CSJ", "FMJ", "JHP") */
  compactDescriptor?: string;
  /** True for user-created custom loads persisted in localStorage */
  isCustom?: boolean;
  /** True for sintered/frangible loads excluded from standard lead-core interpolation */
  isFrangible?: boolean;
  /** Structured profile metadata for custom loads */
  bulletProfileId?: string;
  bulletProfileLabel?: string;
  jacketTypeId?: string;
  jacketTypeLabel?: string;
  brandNote?: string;
  isEstimatedVelocity?: boolean;
  isEstimatedBc?: boolean;
}

export interface SightPreset {
  id: string;
  label: string;
  description: string;
  heightOverBoreIn: number;
}

export interface ClickValueOption {
  id: string;
  label: string;
  valuePerClick: number;
  unit: ClickUnit;
}

export interface TargetConfig {
  /** Custom title printed on the target header (optional) */
  title: string;
  /** Unit system for UI display and PDF labels */
  units: UnitSystem;
  /** Direct zeroing (targetDistance === zeroDistance) or offset zeroing */
  zeroMode: ZeroMode;
  /** Desired zero distance in yards (always stored internally in yards) */
  zeroDistanceYds: number;
  /** Distance target is placed at in yards (used when zeroMode === 'offset') */
  targetDistanceYds: number;
  /** Selected ammo preset ID (built-in or custom) */
  ammoPresetId: string;
  /** Effective muzzle velocity in fps */
  muzzleVelocityFps: number;
  /** Effective G1 ballistic coefficient */
  bcG1: number;
  /** Bullet weight in grains (for display on target sheet) */
  bulletWeightGr: number;
  /** Caliber display label */
  caliberLabel: string;
  /** Compact bullet descriptor printed on PDF header (e.g. "FN CSJ") */
  loadDescriptor: string;
  /** Selected sight height preset ID (or 'custom') */
  sightPresetId: string;
  /** Sight height over bore in inches */
  sightHeightIn: number;
  /** Selected optic click value ID ('none' for iron sights / hide clicks) */
  clickValueId: string;
  /** Selected target template ID */
  templateId: TargetTemplateId;
  /** Printed Direct Zero aiming-mark size preset */
  aimingMarkSize: AimingMarkSize;
  /** Paper size */
  paperSize: PaperSizeId;
  /** Number of target zones on the sheet */
  layoutMode: TargetLayoutMode;
  /** B&W printer-friendly or high-vis non-red accent colors */
  colorMode: ColorMode;
  /** Whether to include the footer holdover table on the PDF */
  includeHoldoverTable: boolean;
  /** Distances (in yards internally) for the holdover table */
  holdoverDistancesYds: number[];
  /** Shooting distance in yards used when zeroMode === 'alt-ammo' */
  altTargetDistanceYds?: number;
  /** Alternate ammo preset ID (built-in or custom) used in Alt Ammo mode */
  altAmmoPresetId?: string;
  /** Alternate load effective muzzle velocity in fps */
  altMuzzleVelocityFps?: number;
  /** Alternate load effective G1 ballistic coefficient */
  altBcG1?: number;
  /** Alternate load bullet weight in grains */
  altBulletWeightGr?: number;
  /** Alternate load caliber display label */
  altCaliberLabel?: string;
  /** Alternate load compact descriptor */
  altLoadDescriptor?: string;
  /** Optional one-time measured shift test distance in yards */
  altTestDistanceYds?: number;
  /** Optional measured vertical shift relative to POA in inches (+ = high, - = low) */
  altMeasuredElevIn?: number | null;
  /** Optional measured horizontal shift relative to POA in inches (+ = right, - = left) */
  altMeasuredWindIn?: number | null;
  /** Binding fingerprint validating stored measured shift against current pairing */
  altShiftBinding?: AltAmmoShiftBinding;
}

export interface TrajectoryPoint {
  distanceYds: number;
  /** Bullet height relative to line of sight in inches (+ = hits high, - = hits low) */
  poiOffsetIn: number;
  /** Velocity in fps at this distance */
  velocityFps: number;
  /** Time of flight in seconds */
  timeSec: number;
  /** Energy in ft-lbs */
  energyFtLbs: number;
  /** Angular offset in MOA (+ = hits high, - = hits low) */
  moa: number;
  /** Angular offset in MRAD (+ = hits high, - = hits low) */
  mrad: number;
}

export interface HoldoverRow extends TrajectoryPoint {
  isZeroDistance: boolean;
  isTargetDistance: boolean;
  /** Clicks needed to zero at this distance (null if clickValueId === 'none') */
  clicksToZero: number | null;
}

export interface AltTrajectoryPoint extends TrajectoryPoint {
  /** Horizontal offset relative to POA in inches (+ = right, - = left) */
  windageOffsetIn: number;
  /** Horizontal angular offset in MOA (+ = right, - = left) */
  windageMoa: number;
  /** Horizontal angular offset in MRAD (+ = right, - = left) */
  windageMrad: number;
}

export interface AltHoldoverRow extends HoldoverRow {
  windageOffsetIn: number;
  windageMoa: number;
  windageMrad: number;
  /** Horizontal clicks to zero (+ = dial RIGHT, - = dial LEFT; null if clicks disabled or Pure G1) */
  windageClicksToZero: number | null;
  /** True when this distance is projected past canonical measured range limits */
  isExtrapolated: boolean;
}

export interface AltAmmoSolution {
  basis: AltPredictionBasis;
  hasMeasuredShift: boolean;
  testDistanceYds: number | null;
  shootingDistanceYds: number;
  shootingPoiOffsetIn: number;
  shootingWindageOffsetIn: number;
  shootingElevClicks: number | null;
  shootingWindClicks: number | null;
  rtzElevClicks: number | null;
  rtzWindClicks: number | null;
  shootingExtrapolated: boolean;
  /** Zeroed load baseline curve on the shared chart axis */
  zeroCurve: TrajectoryPoint[];
  /** Alternate load trajectory curve on the shared chart axis */
  altCurve: AltTrajectoryPoint[];
  /** Alternate load holdover ladder */
  altHoldovers: AltHoldoverRow[];
  altMaxOrdinateIn: number;
  altMaxOrdinateDistYds: number;
  altSecondaryZeroYds: number | null;
}

export interface BallisticSolution {
  boreAngleRad: number;
  /** Offset at the shooting target distance in inches (0 for direct zeroing) */
  targetOffsetIn: number;
  /** Max rise above line of sight between 0 and max distance */
  maxOrdinateIn: number;
  maxOrdinateDistYds: number;
  /** Far/near second zero crossing distance in yards, if distinct from primary zero */
  secondaryZeroYds: number | null;
  /** Dense points for charting */
  curve: TrajectoryPoint[];
  /** Evaluated rows at user's chosen holdover distances */
  holdovers: HoldoverRow[];
  /** Clicks per grid square at the shooting distance (null if clicks disabled) */
  clicksPerGridSquare: number | null;
  /** Grid square physical size in inches (1.0 in imperial, 25mm = 0.98425 in metric) */
  gridSquareSizeIn: number;
  /** Alternate ammo prediction details when config.zeroMode === 'alt-ammo' */
  altSolution?: AltAmmoSolution;
}

export interface SavedProfile {
  id: string;
  name: string;
  updatedAt: number;
  config: TargetConfig;
}

export interface BackupPayload {
  schemaVersion: 1;
  app: 'ZeroSheet';
  exportedAt: string;
  customLoads: AmmoPreset[];
  profiles: SavedProfile[];
}
