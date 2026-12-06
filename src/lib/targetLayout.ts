import { findClickOption, formatClickOptionShortLabel, PAPER_SIZES } from '../data/presets';
import type {
  BallisticSolution,
  ClickGridSpec,
  TargetConfig,
  TargetTemplateId,
} from '../types/target';
import { resolveClickGridForConfig } from './targetTemplates';
import {
  formatAbsOffset,
  formatDistance,
  formatDistanceShort,
  formatExactLength,
  formatHoldInstruction,
  formatSightHeight,
  formatSignedOffset,
  formatVelocity,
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
  holdLabel: string;
  clicksLabel: string | null;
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
  };
  cells: TargetCell[];
  footerTable: {
    visible: boolean;
    x: number;
    y: number;
    width: number;
    height: number;
    hasClicks: boolean;
    columns: HoldoverTableColumn[];
  };
  notesLine: {
    x: number;
    y: number;
    width: number;
  };
  isOffsetZero: boolean;
  offsetExceedsGrid: boolean;
  layoutWarning: string | null;
  templateId: TargetTemplateId;
  clickGrid: ClickGridSpec | null;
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

  const shootingDistYds =
    config.zeroMode === 'offset' ? config.targetDistanceYds : config.zeroDistanceYds;

  const { templateId, clickGrid } = resolveClickGridForConfig(config);

  // Header geometry
  const headerY = marginIn;
  const headerH = 0.82;
  const scaleBoxWidthIn = config.units === 'metric' ? 25 / 25.4 : 1.0;
  const scaleBoxX = pageWidthIn - marginIn - Math.max(scaleBoxWidthIn, 1.85);
  const scaleBoxY = headerY + 0.08;

  const customTitle = config.title.trim();
  const title = customTitle ? customTitle.toUpperCase() : 'PISTOL ZEROING TARGET';

  const modeBadge =
    config.zeroMode === 'offset' &&
    Math.abs(config.targetDistanceYds - config.zeroDistanceYds) > 0.05
      ? `${formatDistance(config.zeroDistanceYds, config.units).toUpperCase()} ZERO @ ${formatDistance(config.targetDistanceYds, config.units).toUpperCase()} TARGET`
      : `${formatDistance(config.zeroDistanceYds, config.units).toUpperCase()} DIRECT ZERO`;

  const clickOpt = findClickOption(config.clickValueId);
  const clickSummary =
    clickOpt && clickOpt.valuePerClick > 0 ? formatClickOptionShortLabel(clickOpt) : 'Iron Sights';

  const descriptorPart = config.loadDescriptor.trim() ? ` ${config.loadDescriptor.trim()}` : '';
  const subtitle = `${config.caliberLabel} ${config.bulletWeightGr}gr${descriptorPart}  •  ${formatVelocity(config.muzzleVelocityFps, config.units)}  •  HOB ${formatSightHeight(config.sightHeightIn, config.units)}  •  ${clickSummary}`;

  // Instruction / click key banner directly below header
  const bannerY = headerY + headerH + 0.1;
  const bannerH = 0.44;

  let primaryText: string;
  if (isOffsetZero) {
    const dir = solution.targetOffsetIn < 0 ? 'BELOW' : 'ABOVE';
    primaryText = `OFFSET ZERO: Place target at ${formatDistance(shootingDistYds, config.units)}. Aim at POA; impacts should hit POI (${formatAbsOffset(solution.targetOffsetIn, config.units)} ${dir} POA) for a ${formatDistance(config.zeroDistanceYds, config.units)} zero.`;
  } else {
    primaryText = `DIRECT ZERO: Place target at ${formatDistance(config.zeroDistanceYds, config.units)}. Aim at center diamond; impacts should print dead-on (POA = POI).`;
  }

  const gridLabel = config.units === 'metric' ? '25 mm' : '1.00"';
  let secondaryText: string;
  if (templateId === 'click-calibrated' && clickGrid) {
    const stepSizeLabel = formatExactLength(clickGrid.gridStepIn, config.units);
    const clickNoun = clickGrid.clicksPerSquare === 1 ? 'click' : 'clicks';
    const detail = isOffsetZero
      ? '0c on POI'
      : `Bold every ${clickGrid.clicksPerSquare * clickGrid.majorStepSquares}c`;
    secondaryText = `Click grid: 1 sq = ${clickGrid.clicksPerSquare} ${clickNoun} (${stepSizeLabel}) @ ${formatDistance(shootingDistYds, config.units)}  •  ${detail}  •  Hitting LOW? Dial UP`;
  } else {
    secondaryText =
      solution.clicksPerGridSquare !== null
        ? `Grid = ${gridLabel} squares  •  1 grid square = ${solution.clicksPerGridSquare.toFixed(1)} clicks @ ${formatDistance(shootingDistYds, config.units)}  •  Hitting LOW? Dial UP  •  Hitting LEFT? Dial RIGHT`
        : `Grid = ${gridLabel} squares  •  Measure group center from target center to verify zero at ${formatDistance(shootingDistYds, config.units)}`;
  }

  // Footer region (notes line + optional holdover table)
  const notesH = 0.26;
  const notesY = pageHeightIn - marginIn - notesH;

  const showTable = config.includeHoldoverTable && solution.holdovers.length > 0;
  const hasClicks = solution.clicksPerGridSquare !== null;
  const tableH = showTable ? (hasClicks ? 1.18 : 0.96) : 0;
  const tableGap = showTable ? 0.16 : 0;
  const tableY = notesY - tableGap - tableH;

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

  // Check if offset fits cleanly inside snappedH (leaving 0.45" breathing room from edges)
  const maxAllowedOffsetIn = Math.max(0.2, snappedH - 0.9);
  const absOffset = Math.abs(solution.targetOffsetIn);
  const offsetExceedsGrid = isOffsetZero && absOffset > maxAllowedOffsetIn;
  const clampedOffset = Math.sign(solution.targetOffsetIn) * Math.min(absOffset, maxAllowedOffsetIn);

  let layoutWarning: string | null = null;
  if (offsetExceedsGrid) {
    layoutWarning = `Calculated offset (${formatAbsOffset(solution.targetOffsetIn, config.units)}) exceeds the ${config.layoutMode} cell height. Switch to Single target layout or 11×17" paper for true-to-scale POA/POI separation.`;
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

      // Remember top-left origin: positive poiOffsetIn (hits HIGH) means smaller Y (further UP on page)
      // Shift POA and POI symmetrically around gridCenterY so large offsets stay balanced inside the grid!
      const effectiveOffset = isOffsetZero ? clampedOffset : 0;
      const poaX = gridCenterX;
      const poiX = gridCenterX;
      // If effectiveOffset < 0 (hits low), POI is BELOW POA -> poaY slightly above center, poiY below center
      // Specifically: poiY - poaY = -effectiveOffset
      const poaY = gridCenterY + effectiveOffset / 2;
      const poiY = gridCenterY - effectiveOffset / 2;

      const label =
        cellCols * cellRows === 1
          ? 'PRIMARY ZERO TARGET'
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
  const columns: HoldoverTableColumn[] = solution.holdovers.slice(0, 10).map((row) => {
    const hold = formatHoldInstruction(row.poiOffsetIn, config.units);
    let clicksLabel: string | null = null;
    if (hasClicks && row.clicksToZero !== null) {
      if (Math.abs(row.clicksToZero) < 0.05) {
        clicksLabel = '0';
      } else {
        const dir = row.clicksToZero > 0 ? 'U' : 'D';
        clicksLabel = `${Math.abs(row.clicksToZero).toFixed(1)} ${dir}`;
      }
    }
    return {
      distanceLabel: formatDistanceShort(row.distanceYds, config.units),
      poiLabel: formatSignedOffset(row.poiOffsetIn, config.units),
      holdLabel: hold.pdfText,
      clicksLabel,
      isZero: row.isZeroDistance,
      isTarget: row.isTargetDistance,
    };
  });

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
    },
    cells,
    footerTable: {
      visible: showTable,
      x: marginIn,
      y: tableY,
      width: contentWidth,
      height: tableH,
      hasClicks,
      columns,
    },
    notesLine: {
      x: marginIn,
      y: notesY,
      width: contentWidth,
    },
    isOffsetZero,
    offsetExceedsGrid,
    layoutWarning,
    templateId,
    clickGrid,
  };
}
