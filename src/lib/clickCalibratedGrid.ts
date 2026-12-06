import type { ClickGridSpec, ColorMode } from '../types/target';
import type { CellOpLayers, SHEET_COLORS } from './drawOps';
import type { TargetCell } from './targetLayout';
import { sanitizePdfText } from './winAnsi';

/**
 * Emits Pass 1 grid lines and Pass 2 white-masked click labels into explicit
 * Z-pass buckets for Click-Calibrated Grid, keeping vertical lines centered
 * horizontally and horizontal lines anchored to POI in Offset mode.
 */
export function emitClickCalibratedGridOps(opts: {
  layers: Pick<CellOpLayers, 'gridLines' | 'gridMasks' | 'gridLabels'>;
  cell: TargetCell;
  isOffsetZero: boolean;
  clickGrid: ClickGridSpec;
  colors: (typeof SHEET_COLORS)[ColorMode];
}): void {
  const { layers, cell, isOffsetZero, clickGrid, colors } = opts;
  const top = cell.y;
  const bottom = cell.y + cell.height;
  const left = cell.x;
  const right = cell.x + cell.width;
  const step = clickGrid.gridStepIn;
  const borderEps = 0.02;
  const labelSize = 0.075;
  const minorWidth = 0.006;
  const majorWidth = 0.012;

  const formatClickLabel = (clicks: number) =>
    clicks === 0 ? '0c' : `${clicks > 0 ? '+' : ''}${clicks}c`;
  const inXBounds = (gx: number) => gx >= left + 0.22 && gx <= right - 0.22;
  const inYBounds = (gy: number) => gy >= top + 0.14 && gy <= bottom - 0.16;

  const resolveLabelStride = (
    minIdx: number,
    maxIdx: number,
    coordAt: (idx: number) => number,
    inBounds: (coord: number) => boolean,
  ): number => {
    const stride = clickGrid.labelStepSquares;
    const kMin = Math.ceil(minIdx / stride);
    const kMax = Math.floor(maxIdx / stride);
    for (let k = kMin; k <= kMax; k += 1) {
      if (k !== 0 && inBounds(coordAt(k * stride))) {
        return stride;
      }
    }
    return 1;
  };

  const pushGridLine = (x1: number, y1: number, x2: number, y2: number, idx: number) => {
    const isMajor = idx === 0 || idx % clickGrid.majorStepSquares === 0;
    layers.gridLines.push({
      kind: 'line',
      x1,
      y1,
      x2,
      y2,
      stroke: isMajor ? colors.gridAxis : colors.gridLine,
      width: isMajor ? majorWidth : minorWidth,
    });
  };

  const pushMaskedClickLabel = (params: {
    clicks: number;
    maskY: number;
    textX: number;
    baselineY: number;
    anchor: 'start' | 'middle';
    isZero: boolean;
  }) => {
    const label = sanitizePdfText(formatClickLabel(params.clicks));
    const maskW = label.length * 0.046 + 0.04;
    const maskX = params.anchor === 'middle' ? params.textX - maskW / 2 : params.textX - 0.015;
    layers.gridMasks.push({
      kind: 'rect',
      x: maskX,
      y: params.maskY,
      width: maskW,
      height: 0.085,
      fill: colors.white,
    });
    layers.gridLabels.push({
      kind: 'text',
      text: label,
      x: params.textX,
      baselineY: params.baselineY,
      anchor: params.anchor,
      size: labelSize,
      font: params.isZero ? 'monoBold' : 'mono',
      fill: params.isZero ? colors.poiStroke : colors.muted,
    });
  };

  const iMin = -Math.floor((cell.gridCenterX - left - borderEps) / step);
  const iMax = Math.floor((right - cell.gridCenterX - borderEps) / step);
  const originY = isOffsetZero ? cell.poiY : cell.gridCenterY;
  const jMin = -Math.floor((bottom - originY - borderEps) / step);
  const jMax = Math.floor((originY - top - borderEps) / step);

  const vCoord = (i: number) => cell.gridCenterX + i * step;
  const hCoord = (j: number) => originY - j * step;
  const vLabelStride = resolveLabelStride(iMin, iMax, vCoord, inXBounds);
  const hLabelStride = resolveLabelStride(jMin, jMax, hCoord, inYBounds);

  for (let i = iMin; i <= iMax; i += 1) {
    const gx = vCoord(i);
    pushGridLine(gx, top, gx, bottom, i);
  }
  for (let j = jMin; j <= jMax; j += 1) {
    const gy = hCoord(j);
    pushGridLine(left, gy, right, gy, j);
  }

  for (let i = Math.ceil(iMin / vLabelStride) * vLabelStride; i <= iMax; i += vLabelStride) {
    const gx = vCoord(i);
    if (i !== 0 && inXBounds(gx)) {
      pushMaskedClickLabel({
        clicks: i * clickGrid.clicksPerSquare,
        maskY: bottom - 0.115,
        textX: gx,
        baselineY: bottom - 0.05,
        anchor: 'middle',
        isZero: false,
      });
    }
  }

  for (let j = jMin; j <= jMax; j += 1) {
    const gy = hCoord(j);
    const isZero = j === 0;
    const shouldLabel =
      ((isOffsetZero && isZero) || (j !== 0 && j % hLabelStride === 0)) && inYBounds(gy);
    if (shouldLabel) {
      pushMaskedClickLabel({
        clicks: j * clickGrid.clicksPerSquare,
        maskY: gy - 0.04,
        textX: left + 0.05,
        baselineY: gy + 0.025,
        anchor: 'start',
        isZero,
      });
    }
  }
}
