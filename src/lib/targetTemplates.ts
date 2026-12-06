import { findClickOption, formatClickOptionShortLabel } from '../data/presets';
import { getShootingDistanceYds } from './displayScale';
import type {
  ClickGridSpec,
  ClickValueOption,
  TargetConfig,
  TargetTemplateId,
  UnitSystem,
} from '../types/target';

export interface TargetTemplateMeta {
  id: TargetTemplateId;
  label: string;
  description: string;
  requiresOpticClicks: boolean;
}

export const DEFAULT_TEMPLATE_ID: TargetTemplateId = 'classic-diamond';

const INCHES_PER_YARD = 36;
const CLICK_GRID_LADDER = [1, 2, 5, 10, 20, 25, 50] as const;

export const TARGET_TEMPLATES: readonly TargetTemplateMeta[] = [
  {
    id: 'classic-diamond',
    label: 'Classic Diamond Grid',
    description: '1.00" / 25 mm reference grid with hollow diamond aiming point',
    requiresOpticClicks: false,
  },
  {
    id: 'click-calibrated',
    label: 'Click-Calibrated Grid',
    description: 'Squares sized directly to your optic clicks at shooting distance',
    requiresOpticClicks: true,
  },
];

export function isTargetTemplateId(value: unknown): value is TargetTemplateId {
  return value === 'classic-diamond' || value === 'click-calibrated';
}

export function getTargetTemplate(id: TargetTemplateId): TargetTemplateMeta {
  return TARGET_TEMPLATES.find((t) => t.id === id) ?? TARGET_TEMPLATES[0];
}

function hasCalibratedClicks(clickValueId: string): boolean {
  const opt = findClickOption(clickValueId);
  return Boolean(opt && opt.valuePerClick > 0);
}

export function isValidClickValueId(clickValueId: unknown): clickValueId is string {
  return typeof clickValueId === 'string' && findClickOption(clickValueId) !== undefined;
}

export function defaultCalibratedClickId(units: UnitSystem): string {
  return units === 'metric' ? '0.1-mrad' : '1-moa';
}

export function resolveEffectiveTemplateId(
  config: Pick<TargetConfig, 'templateId' | 'clickValueId'>,
): TargetTemplateId {
  if (!isTargetTemplateId(config.templateId)) {
    return DEFAULT_TEMPLATE_ID;
  }
  const meta = getTargetTemplate(config.templateId);
  if (meta.requiresOpticClicks && !hasCalibratedClicks(config.clickValueId)) {
    return DEFAULT_TEMPLATE_ID;
  }
  return config.templateId;
}

function clickAngleRad(option: ClickValueOption): number {
  return option.unit === 'moa'
    ? (option.valuePerClick * Math.PI) / (180 * 60)
    : option.valuePerClick / 1000;
}

/**
 * Computes exact physical grid square sizing and major/label cadence for
 * Click-Calibrated Grid from the active shooting distance (yards) and optic click option.
 */
export function computeClickGridSpec(opts: {
  shootingDistYds: number;
  clickValueId: string;
}): ClickGridSpec | null {
  const { shootingDistYds, clickValueId } = opts;
  const clickOption = findClickOption(clickValueId);
  if (!clickOption || clickOption.valuePerClick <= 0 || !Number.isFinite(shootingDistYds) || shootingDistYds <= 0) {
    return null;
  }

  const singleClickIn = shootingDistYds * INCHES_PER_YARD * Math.tan(clickAngleRad(clickOption));
  const clicksPerSquare =
    CLICK_GRID_LADDER.find((m) => m * singleClickIn >= 0.25) ??
    CLICK_GRID_LADDER[CLICK_GRID_LADDER.length - 1];
  const gridStepIn = clicksPerSquare * singleClickIn;

  let majorStepSquares: number;
  if (clicksPerSquare <= 2) {
    majorStepSquares = 5;
  } else {
    majorStepSquares = [2, 5, 10].find((m) => m * gridStepIn >= 0.5) ?? 10;
  }

  const labelStepSquares =
    clicksPerSquare <= 2
      ? majorStepSquares
      : gridStepIn >= 0.48
        ? 1
        : majorStepSquares;

  return {
    singleClickIn,
    clicksPerSquare,
    gridStepIn,
    majorStepSquares,
    labelStepSquares,
  };
}

/**
 * Resolves the active template ID and, when Click-Calibrated Grid is active,
 * computes its grid spec at the active shooting distance.
 */
export function resolveClickGridForConfig(
  config: Pick<
    TargetConfig,
    'templateId' | 'clickValueId' | 'zeroMode' | 'targetDistanceYds' | 'zeroDistanceYds'
  > &
    Partial<Pick<TargetConfig, 'altTargetDistanceYds'>>,
): { templateId: TargetTemplateId; clickGrid: ClickGridSpec | null } {
  const templateId = resolveEffectiveTemplateId(config);
  if (templateId !== 'click-calibrated') {
    return { templateId, clickGrid: null };
  }
  const shootingDistYds = getShootingDistanceYds(config);
  return {
    templateId,
    clickGrid: computeClickGridSpec({
      shootingDistYds,
      clickValueId: config.clickValueId,
    }),
  };
}

export interface TemplateTransitionResult {
  nextConfig: TargetConfig;
  notice: string | null;
}

/**
 * Applies interactive config updates while enforcing the bidirectional Iron Sights guard
 * for templates that require calibrated optic clicks.
 */
export function resolveTemplateUiTransition(
  prev: TargetConfig,
  patch: Partial<TargetConfig>,
  currentNotice: string | null = null,
): TemplateTransitionResult {
  const candidate: TargetConfig = { ...prev, ...patch };
  if (patch.sightPresetId === 'iron-sights' && !('clickValueId' in patch)) {
    candidate.clickValueId = 'none';
  }
  const affectsGuard =
    'templateId' in patch || 'clickValueId' in patch || patch.sightPresetId === 'iron-sights';
  if (!affectsGuard) {
    return { nextConfig: candidate, notice: currentNotice };
  }

  let notice: string | null = null;
  const prevRequiresClicks = getTargetTemplate(prev.templateId).requiresOpticClicks;
  const nextMeta = getTargetTemplate(candidate.templateId);
  const switchingToClickTemplate =
    'templateId' in patch && nextMeta.requiresOpticClicks && !prevRequiresClicks;

  if (switchingToClickTemplate && !hasCalibratedClicks(candidate.clickValueId)) {
    const nextClickId = defaultCalibratedClickId(candidate.units);
    const nextClickOpt = findClickOption(nextClickId);
    const nextClickLabel = nextClickOpt ? formatClickOptionShortLabel(nextClickOpt) : nextClickId;
    candidate.clickValueId = nextClickId;
    if (candidate.sightPresetId === 'iron-sights') {
      candidate.sightPresetId = 'custom';
    }
    notice = `${nextMeta.label} requires optic clicks — switched from Iron Sights to ${nextClickLabel} (height-over-bore kept).`;
  } else if (nextMeta.requiresOpticClicks && !hasCalibratedClicks(candidate.clickValueId)) {
    const fallbackMeta = getTargetTemplate(DEFAULT_TEMPLATE_ID);
    candidate.templateId = DEFAULT_TEMPLATE_ID;
    notice = `Switched back to ${fallbackMeta.label} because Iron Sights has no click calibration.`;
  }

  return { nextConfig: candidate, notice };
}
