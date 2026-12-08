import { findClickOption, formatClickOptionShortLabel, PAPER_SIZES } from '../data/presets';
import type {
  AltAmmoSolution,
  BallisticSolution,
  ClickGridSpec,
  TargetConfig,
  TargetTemplateId,
  UnitSystem,
} from '../types/target';
import { getShootingDistanceYds } from './displayScale';
import { resolveClickGridForConfig } from './targetTemplates';
import {
  formatAbsOffset,
  formatClickAdjustment,
  formatDistance,
  formatDistanceShort,
  formatExactLength,
  formatHoldInstruction,
  formatSightHeight,
  formatSignedHorizontalOffset,
  formatSignedOffset,
  formatVelocity,
  formatWindageHoldInstruction,
  getWindageThresholdIn,
} from './units';

export interface TargetCell {
  id: number;
  label: string;
  /** Bounding box of the cell grid in inches (top-left origin) */
  x: number;
  y: number;
  width: number;
  height: number;
  /** Center of the grid in inches */
  gridCenterX: number;
  gridCenterY: number;
  /** Number of grid squares left/right and up/down from gridCenter */
  halfCols: number;
  halfRows: number;
  /** Grid square physical size in inches */
  gridStepIn: number;
  /** Exact POA coordinates in inches (top-left origin) */
  poaX: number;
  poaY: number;
  /** Exact POI coordinates in inches (top-left origin) */
  poiX: number;
  poiY: number;
  /** Scale factor for bullseye symbols (smaller on 4-up) */
  symbolScale: number;
}

export interface HoldoverTableColumn {
  distanceLabel: string;
  poiLabel: string;
  poiSubLabel?: string;
  holdLabel: string;
  holdSubLabel?: string;
  clicksLabel: string | null;
  clicksSubLabel?: string;
  isZero: boolean;
  isTarget: boolean;
}

export interface TargetSheetLayout {
  pageWidthIn: number;
  pageHeightIn: number;
  marginIn: number;
  header: {
    x: number;
    y: number;
    width: number;
    height: number;
    title: string;
    modeBadge: string;
    subtitle: string;
    secondarySubtitle?: string;
    scaleBoxX: number;
    scaleBoxY: number;
    scaleBoxWidthIn: number;
    scaleBoxLabel: string;
  };
  instructionBanner: {
    x: number;
    y: number;
    width: number;
    height: number;
    primaryText: string;
    secondaryText: string;
    tertiaryText?: string;
  };
  cells: TargetCell[];
  footerTable: {
    visible: boolean;
    x: number;
    y: number;
    width: number;
    height: number;
    hasClicks: boolean;
    hasWindage?: boolean;
    title?: string;
    summaryLine?: string;
    columns: HoldoverTableColumn[];
  };
  notesLine: {
    x: number;
    y: number;
    width: number;
  };
  isOffsetZero: boolean;
  isAltAmmo: boolean;
  offsetExceedsGrid: boolean;
  layoutWarning: string | null;
  templateId: TargetTemplateId;
  clickGrid: ClickGridSpec | null;
}

function formatDualClickInstruction(
  vClicks: number | null,
  hClicks: number | null,
  estimated = false,
): string {
  const parts: string[] = [];
  if (vClicks !== null && Math.abs(vClicks) >= 0.05) {
    parts.push(formatClickAdjustment(vClicks, 'elev', true, estimated));
  }
  if (hClicks !== null && Math.abs(hClicks) >= 0.05) {
    parts.push(formatClickAdjustment(hClicks, 'wind', true, estimated));
  }
  return parts.length > 0 ? parts.join(', ') : estimated ? '~0' : '0';
}

function formatAltBannerClicks(
  altSol: AltAmmoSolution,
  config: TargetConfig,
  estimated: boolean,
): string {
  const dialStr = formatDualClickInstruction(
    altSol.shootingElevClicks,
    altSol.shootingWindClicks,
    estimated,
  );
  const rtzStr = formatDualClickInstruction(altSol.rtzElevClicks, altSol.rtzWindClicks, estimated);
  return `Dial for alt: ${dialStr}  •  RTZ to ${formatDistance(config.zeroDistanceYds, config.units)} primary zero: ${rtzStr}`;
}

function formatAltShiftSummary(
  verticalIn: number,
  horizontalIn: number,
  units: UnitSystem,
): string {
  const parts: string[] = [];
  if (Math.abs(verticalIn) >= 0.02) {
    parts.push(`${formatAbsOffset(verticalIn, units)} ${verticalIn < 0 ? 'LOW' : 'HIGH'}`);
  }
  if (Math.abs(horizontalIn) >= 0.02) {
    parts.push(`${formatAbsOffset(horizontalIn, units)} ${horizontalIn > 0 ? 'RIGHT' : 'LEFT'}`);
  }
  return parts.length > 0 ? parts.join(', ') : 'dead-on (POA = ALT POI)';
}

/**
 * Returns true when the configured sheet renders as Offset Zero rather than
 * Direct Zero (requiring both mode='offset', non-trivial distance delta, and >= 0.02" offset).
 */
export function isSheetOffsetZero(
  config: Pick<TargetConfig, 'zeroMode' | 'targetDistanceYds' | 'zeroDistanceYds'>,
  solution: Pick<BallisticSolution, 'targetOffsetIn'>,
): boolean {
  return (
    config.zeroMode === 'offset' &&
    Math.abs(config.targetDistanceYds - config.zeroDistanceYds) > 0.05 &&
    Math.abs(solution.targetOffsetIn) >= 0.02
  );
}

export function computeTargetLayout(
  config: TargetConfig,
  solution: BallisticSolution
): TargetSheetLayout {
  const paper = PAPER_SIZES[config.paperSize];
  const pageWidthIn = paper.widthIn;
  const pageHeightIn = paper.heightIn;
  const marginIn = 0.4;
  const contentWidth = pageWidthIn - marginIn * 2;

  const isOffsetZero = isSheetOffsetZero(config, solution);
  const altSol = solution.altSolution;
  const isAltAmmo = config.zeroMode === 'alt-ammo' && altSol !== undefined;

  const shootingDistYds = getShootingDistanceYds(config);

  const { templateId, clickGrid } = resolveClickGridForConfig(config);

  // Header geometry
  const headerY = marginIn;
  const headerH = isAltAmmo ? 0.96 : 0.82;
  const scaleBoxWidthIn = config.units === 'metric' ? 25 / 25.4 : 1.0;
  const scaleBoxX = pageWidthIn - marginIn - Math.max(scaleBoxWidthIn, 1.85);
  const scaleBoxY = headerY + 0.08;

  const customTitle = config.title.trim();
  const title = customTitle ? customTitle.toUpperCase() : 'PISTOL ZEROING TARGET';

  const clickOpt = findClickOption(config.clickValueId);
  const clickSummary =
    clickOpt && clickOpt.valuePerClick > 0 ? formatClickOptionShortLabel(clickOpt) : 'Iron Sights';

  let modeBadge: string;
  let subtitle: string;
  let secondarySubtitle: string | undefined;

  if (isAltAmmo && altSol) {
    const basisBadge =
      altSol.basis === 'pure-g1'
        ? 'PURE G1'
        : altSol.shootingExtrapolated
          ? 'EXTRAPOLATED'
          : 'MEASURED';
    modeBadge = `ALT AMMO @ ${formatDistance(shootingDistYds, config.units).toUpperCase()}  •  ${basisBadge}`;

    const zeroDesc = config.loadDescriptor.trim() ? ` ${config.loadDescriptor.trim()}` : '';
    subtitle = `Zeroed: ${config.caliberLabel} ${config.bulletWeightGr}gr${zeroDesc} @ ${formatDistance(config.zeroDistanceYds, config.units)} (${formatVelocity(config.muzzleVelocityFps, config.units)})`;

    const altCal = config.altCaliberLabel ?? config.caliberLabel;
    const altGr = config.altBulletWeightGr ?? config.bulletWeightGr;
    const altMv = config.altMuzzleVelocityFps ?? config.muzzleVelocityFps;
    const altDesc = (config.altLoadDescriptor ?? '').trim();
    const altDescPart = altDesc ? ` ${altDesc}` : '';
    secondarySubtitle = `Shooting: ${altCal} ${altGr}gr${altDescPart} @ ${formatDistance(shootingDistYds, config.units)} (${formatVelocity(altMv, config.units)})  •  HOB ${formatSightHeight(config.sightHeightIn, config.units)}  •  ${clickSummary}`;
  } else {
    modeBadge =
      config.zeroMode === 'offset' &&
      Math.abs(config.targetDistanceYds - config.zeroDistanceYds) > 0.05
        ? `${formatDistance(config.zeroDistanceYds, config.units).toUpperCase()} ZERO @ ${formatDistance(config.targetDistanceYds, config.units).toUpperCase()} TARGET`
        : `${formatDistance(config.zeroDistanceYds, config.units).toUpperCase()} DIRECT ZERO`;

    const descriptorPart = config.loadDescriptor.trim() ? ` ${config.loadDescriptor.trim()}` : '';
    subtitle = `${config.caliberLabel} ${config.bulletWeightGr}gr${descriptorPart}  •  ${formatVelocity(config.muzzleVelocityFps, config.units)}  •  HOB ${formatSightHeight(config.sightHeightIn, config.units)}  •  ${clickSummary}`;
  }

  const CELL_EDGE_BREATHING_ROOM_IN = 0.45;
  const notesH = 0.26;
  const notesY = pageHeightIn - marginIn - notesH;

  const hasClicks = solution.clicksPerGridSquare !== null;
  const altRows = isAltAmmo && altSol ? altSol.altHoldovers.slice(0, 10) : [];
  const showTable =
    config.includeHoldoverTable &&
    (isAltAmmo ? altRows.length > 0 : solution.holdovers.length > 0);
  const isPureG1Alt = isAltAmmo && altSol !== undefined && !altSol.hasMeasuredShift;
  const showFooterClicks =
    hasClicks && (!isAltAmmo || isPureG1Alt || Boolean(altSol?.hasMeasuredShift));
  const windageThresholdIn = getWindageThresholdIn(config.units);
  const hasWindage =
    isAltAmmo && altRows.some((row) => Math.abs(row.windageOffsetIn) >= windageThresholdIn);

  let tableH = 0;
  if (showTable) {
    if (isAltAmmo) {
      tableH = showFooterClicks ? (hasWindage ? 1.66 : 1.38) : hasWindage ? 1.32 : 1.14;
    } else {
      tableH = hasClicks ? 1.18 : 0.96;
    }
  }
  const tableGap = showTable ? 0.16 : 0;
  const tableY = notesY - tableGap - tableH;

  const altShiftMag =
    isAltAmmo && altSol
      ? Math.hypot(altSol.shootingPoiOffsetIn, altSol.shootingWindageOffsetIn)
      : 0;
  const showBannerClicks = Boolean(
    isAltAmmo &&
      altSol &&
      !showTable &&
      hasClicks &&
      (isPureG1Alt || altSol.hasMeasuredShift) &&
      altShiftMag >= 0.02,
  );

  // Instruction / click key banner directly below header
  const bannerY = headerY + headerH + 0.1;
  const bannerH = showBannerClicks ? 0.58 : 0.44;

  // Remaining vertical zone for target grid(s)
  const targetAreaTop = bannerY + bannerH + 0.14;
  const targetAreaBottom = (showTable ? tableY : notesY) - 0.16;
  const targetAreaH = Math.max(2.5, targetAreaBottom - targetAreaTop);

  // Determine grid cell layout (cols x rows)
  let cellCols = 1;
  let cellRows = 1;
  if (config.layoutMode === 'two-up') {
    cellCols = 1;
    cellRows = 2;
  } else if (config.layoutMode === 'four-up') {
    cellCols = 2;
    cellRows = 2;
  }

  const cellGapX = cellCols > 1 ? 0.28 : 0;
  const cellGapY = cellRows > 1 ? 0.26 : 0;
  const availCellW = (contentWidth - cellGapX * (cellCols - 1)) / cellCols;
  const availCellH = (targetAreaH - cellGapY * (cellRows - 1)) / cellRows;

  const gridStepIn = clickGrid ? clickGrid.gridStepIn : solution.gridSquareSizeIn;

  // Snap each cell's dimensions to clean 0.5-grid-square increments so center stays on exact grid lines
  // while maximizing usable grid area on 2-up and 4-up sheets
  const minHalfSquares = clickGrid ? 0.5 : 1;
  const halfCols = Math.max(minHalfSquares, Math.floor(availCellW / gridStepIn) / 2);
  const halfRows = Math.max(minHalfSquares, Math.floor(availCellH / gridStepIn) / 2);
  const snappedW = halfCols * 2 * gridStepIn;
  const snappedH = halfRows * 2 * gridStepIn;

  const totalCellsW = snappedW * cellCols + cellGapX * (cellCols - 1);
  const totalCellsH = snappedH * cellRows + cellGapY * (cellRows - 1);
  const startX = marginIn + (contentWidth - totalCellsW) / 2;
  const startY = targetAreaTop + (targetAreaH - totalCellsH) / 2;

  let offsetExceedsGrid = false;
  let clampedRightIn = 0;
  let clampedHighIn = 0;

  if (isAltAmmo && altSol) {
    const maxAllowedX = Math.max(0.2, snappedW - CELL_EDGE_BREATHING_ROOM_IN * 2);
    const maxAllowedY = Math.max(0.2, snappedH - CELL_EDGE_BREATHING_ROOM_IN * 2);
    const dxIn = altSol.shootingWindageOffsetIn;
    const dyIn = altSol.shootingPoiOffsetIn;
    const scaleX = Math.abs(dxIn) > 1e-9 ? maxAllowedX / Math.abs(dxIn) : Number.POSITIVE_INFINITY;
    const scaleY = Math.abs(dyIn) > 1e-9 ? maxAllowedY / Math.abs(dyIn) : Number.POSITIVE_INFINITY;
    const clampScale = Math.min(1, scaleX, scaleY);
    offsetExceedsGrid = clampScale < 1;
    clampedRightIn = dxIn * clampScale;
    clampedHighIn = dyIn * clampScale;
  } else {
    const maxAllowedOffsetIn = Math.max(0.2, snappedH - CELL_EDGE_BREATHING_ROOM_IN * 2);
    const absOffset = Math.abs(solution.targetOffsetIn);
    offsetExceedsGrid = isOffsetZero && absOffset > maxAllowedOffsetIn;
    clampedHighIn = isOffsetZero
      ? Math.sign(solution.targetOffsetIn) * Math.min(absOffset, maxAllowedOffsetIn)
      : 0;
  }

  let layoutWarning: string | null = null;
  if (offsetExceedsGrid) {
    if (isAltAmmo && altSol) {
      const shiftText = formatAltShiftSummary(
        altSol.shootingPoiOffsetIn,
        altSol.shootingWindageOffsetIn,
        config.units,
      );
      layoutWarning = `Predicted shift (${shiftText}) exceeds the ${config.layoutMode} cell bounds and is direction-scaled ([CLAMPED - NOT TO SCALE]). Switch to Single target layout or larger paper for true 1:1 separation.`;
    } else {
      layoutWarning = `Calculated offset (${formatAbsOffset(solution.targetOffsetIn, config.units)}) exceeds the ${config.layoutMode} cell height. Switch to Single target layout or 11×17" paper for true-to-scale POA/POI separation.`;
    }
  }

  const gridLabel = config.units === 'metric' ? '25 mm' : '1.00"';
  let gridKeyText: string;
  if (templateId === 'click-calibrated' && clickGrid) {
    const stepSizeLabel = formatExactLength(clickGrid.gridStepIn, config.units);
    const clickNoun = clickGrid.clicksPerSquare === 1 ? 'click' : 'clicks';
    let detail: string;
    if (isAltAmmo) {
      const anchorOnPoi = altShiftMag >= 0.02 && !offsetExceedsGrid;
      detail = anchorOnPoi ? '0c on ALT POI' : '0c on POA';
    } else {
      detail = isOffsetZero
        ? '0c on POI'
        : `Bold every ${clickGrid.clicksPerSquare * clickGrid.majorStepSquares}c`;
    }
    gridKeyText = `Click grid: 1 sq = ${clickGrid.clicksPerSquare} ${clickNoun} (${stepSizeLabel}) @ ${formatDistance(shootingDistYds, config.units)}  •  ${detail}  •  Hitting LOW? Dial UP`;
  } else {
    gridKeyText =
      solution.clicksPerGridSquare !== null
        ? `Grid = ${gridLabel} squares  •  1 grid square = ${solution.clicksPerGridSquare.toFixed(1)} clicks @ ${formatDistance(shootingDistYds, config.units)}  •  Hitting LOW? Dial UP  •  Hitting LEFT? Dial RIGHT`
        : `Grid = ${gridLabel} squares  •  Measure group center from target center to verify zero at ${formatDistance(shootingDistYds, config.units)}`;
  }

  let primaryText: string;
  let secondaryText: string;
  let tertiaryText: string | undefined;

  if (isAltAmmo && altSol) {
    const clampedPrefix = offsetExceedsGrid ? '[CLAMPED - NOT TO SCALE] ' : '';
    const shiftSummary = formatAltShiftSummary(
      altSol.shootingPoiOffsetIn,
      altSol.shootingWindageOffsetIn,
      config.units,
    );
    const distStr = formatDistance(shootingDistYds, config.units);
    if (altSol.basis === 'pure-g1') {
      primaryText = `${clampedPrefix}PURE G1 @ ${distStr}: Aim at POA; expected ALT POI ${shiftSummary}.`;
      const shortGridKey =
        templateId === 'click-calibrated' && clickGrid
          ? `Click grid: 1 sq = ${clickGrid.clicksPerSquare}c (${formatExactLength(clickGrid.gridStepIn, config.units)})`
          : `Grid = ${gridLabel} squares`;
      secondaryText = `Estimates (~): barrel time & recoil-impulse differences still require live confirmation  •  ${shortGridKey}`;
      if (showBannerClicks) {
        tertiaryText = formatAltBannerClicks(altSol, config, true);
      }
    } else {
      const basisWord = altSol.shootingExtrapolated ? 'EXTRAPOLATED' : 'MEASURED';
      const testStr = altSol.testDistanceYds
        ? formatDistance(altSol.testDistanceYds, config.units)
        : distStr;
      primaryText = `${clampedPrefix}${basisWord} @ ${distStr}: Aim at POA; ALT POI ${shiftSummary} (tested @ ${testStr}).`;
      secondaryText = gridKeyText;
      if (showBannerClicks) {
        tertiaryText = formatAltBannerClicks(altSol, config, false);
      }
    }
  } else {
    if (isOffsetZero) {
      const dir = solution.targetOffsetIn < 0 ? 'BELOW' : 'ABOVE';
      primaryText = `OFFSET ZERO: Place target at ${formatDistance(shootingDistYds, config.units)}. Aim at POA; impacts should hit POI (${formatAbsOffset(solution.targetOffsetIn, config.units)} ${dir} POA) for a ${formatDistance(config.zeroDistanceYds, config.units)} zero.`;
    } else {
      primaryText = `DIRECT ZERO: Place target at ${formatDistance(config.zeroDistanceYds, config.units)}. Aim at center diamond; impacts should print dead-on (POA = POI).`;
    }
    secondaryText = gridKeyText;
  }

  const symbolScale =
    config.layoutMode === 'four-up' ? 0.72 : config.layoutMode === 'two-up' ? 0.85 : 1.0;

  const cells: TargetCell[] = [];
  let cellId = 1;
  for (let r = 0; r < cellRows; r++) {
    for (let c = 0; c < cellCols; c++) {
      const x = startX + c * (snappedW + cellGapX);
      const y = startY + r * (snappedH + cellGapY);
      const gridCenterX = x + snappedW / 2;
      const gridCenterY = y + snappedH / 2;

      const screenPoiDeltaY = -clampedHighIn;
      const poaX = gridCenterX - clampedRightIn / 2;
      const poiX = gridCenterX + clampedRightIn / 2;
      const poaY = gridCenterY - screenPoiDeltaY / 2;
      const poiY = gridCenterY + screenPoiDeltaY / 2;

      const label =
        cellCols * cellRows === 1
          ? isAltAmmo
            ? 'ALT AMMO CONFIRMATION TARGET'
            : 'PRIMARY ZERO TARGET'
          : `TARGET ${cellId}`;

      cells.push({
        id: cellId++,
        label,
        x,
        y,
        width: snappedW,
        height: snappedH,
        gridCenterX,
        gridCenterY,
        halfCols,
        halfRows,
        gridStepIn,
        poaX,
        poaY,
        poiX,
        poiY,
        symbolScale,
      });
    }
  }

  // Footer holdover columns (cap to 10 columns so typography stays crisp on Letter/A4)
  let columns: HoldoverTableColumn[];
  let footerTitle: string | undefined;
  let footerSummaryLine: string | undefined;

  if (isAltAmmo && altSol) {
    footerTitle = 'ALT AMMO HOLDOVER & RTZ REFERENCE';
    columns = altRows.map((row) => {
      const elevHold = formatHoldInstruction(row.poiOffsetIn, config.units);
      const windHold = formatWindageHoldInstruction(row.windageOffsetIn, config.units);
      let clicksLabel: string | null = null;
      let clicksSubLabel: string | undefined;
      if (showFooterClicks && row.clicksToZero !== null) {
        clicksLabel = formatClickAdjustment(row.clicksToZero, 'elev', true, isPureG1Alt);
        if (hasWindage && row.windageClicksToZero !== null) {
          clicksSubLabel = formatClickAdjustment(
            row.windageClicksToZero,
            'wind',
            true,
            isPureG1Alt,
          );
        }
      }
      return {
        distanceLabel: formatDistanceShort(row.distanceYds, config.units),
        poiLabel: formatSignedOffset(row.poiOffsetIn, config.units),
        poiSubLabel: hasWindage
          ? formatSignedHorizontalOffset(row.windageOffsetIn, config.units)
          : undefined,
        holdLabel: elevHold.pdfText,
        holdSubLabel: hasWindage ? windHold.pdfText || '-' : undefined,
        clicksLabel,
        clicksSubLabel,
        isZero: row.isZeroDistance,
        isTarget: row.isTargetDistance,
      };
    });

    if (altSol.basis === 'pure-g1') {
      if (hasClicks) {
        const dialStr = formatDualClickInstruction(
          altSol.shootingElevClicks,
          altSol.shootingWindClicks,
          true,
        );
        const rtzStr = formatDualClickInstruction(altSol.rtzElevClicks, altSol.rtzWindClicks, true);
        footerSummaryLine = `Est: Dial ${dialStr} @ ${formatDistance(shootingDistYds, config.units)}  •  RTZ ${rtzStr}  •  barrel time & recoil-impulse differences still require live confirmation  |  * Primary Zero, T Target`;
      } else {
        footerSummaryLine = `* Primary Zero (${formatDistance(config.zeroDistanceYds, config.units)}), T Target (${formatDistance(shootingDistYds, config.units)})  •  Pure G1 impact estimate`;
      }
    } else {
      const basisWord = altSol.shootingExtrapolated ? 'Extrapolated' : 'Measured';
      if (hasClicks && (altSol.rtzElevClicks !== null || altSol.rtzWindClicks !== null)) {
        const rtzStr = formatDualClickInstruction(altSol.rtzElevClicks, altSol.rtzWindClicks);
        footerSummaryLine = `RTZ from ${formatDistance(shootingDistYds, config.units)} (${basisWord}) to ${formatDistance(config.zeroDistanceYds, config.units)} primary zero: Dial ${rtzStr}  |  * Primary Zero, T Target`;
      } else {
        footerSummaryLine = `* Primary Zero (${formatDistance(config.zeroDistanceYds, config.units)}), T Target (${formatDistance(shootingDistYds, config.units)})  •  ${basisWord} shift`;
      }
    }
  } else {
    columns = solution.holdovers.slice(0, 10).map((row) => {
      const hold = formatHoldInstruction(row.poiOffsetIn, config.units);
      const clicksLabel =
        hasClicks && row.clicksToZero !== null
          ? formatClickAdjustment(row.clicksToZero, 'elev', true)
          : null;
      return {
        distanceLabel: formatDistanceShort(row.distanceYds, config.units),
        poiLabel: formatSignedOffset(row.poiOffsetIn, config.units),
        holdLabel: hold.pdfText,
        clicksLabel,
        isZero: row.isZeroDistance,
        isTarget: row.isTargetDistance,
      };
    });
  }

  return {
    pageWidthIn,
    pageHeightIn,
    marginIn,
    header: {
      x: marginIn,
      y: headerY,
      width: contentWidth,
      height: headerH,
      title,
      modeBadge,
      subtitle,
      secondarySubtitle,
      scaleBoxX,
      scaleBoxY,
      scaleBoxWidthIn,
      scaleBoxLabel: config.units === 'metric' ? '25 mm SCALE CHECK' : '1.00" SCALE CHECK',
    },
    instructionBanner: {
      x: marginIn,
      y: bannerY,
      width: contentWidth,
      height: bannerH,
      primaryText,
      secondaryText,
      tertiaryText,
    },
    cells,
    footerTable: {
      visible: showTable,
      x: marginIn,
      y: tableY,
      width: contentWidth,
      height: tableH,
      hasClicks: showFooterClicks,
      hasWindage,
      title: footerTitle,
      summaryLine: footerSummaryLine,
      columns,
    },
    notesLine: {
      x: marginIn,
      y: notesY,
      width: contentWidth,
    },
    isOffsetZero,
    isAltAmmo,
    offsetExceedsGrid,
    layoutWarning,
    templateId,
    clickGrid,
  };
}
