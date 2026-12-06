import type { UnitSystem } from '../types/target';

export const YDS_PER_METER = 1.0936132983;
export const METERS_PER_YD = 0.9144;
export const CM_PER_INCH = 2.54;
export const MM_PER_INCH = 25.4;
export const MPS_PER_FPS = 0.3048;
export const FPS_PER_MPS = 1 / 0.3048;

export function ydsToMeters(yds: number): number {
  return yds * METERS_PER_YD;
}

export function metersToYds(m: number): number {
  return m * YDS_PER_METER;
}

export function inToCm(inches: number): number {
  return inches * CM_PER_INCH;
}

export function cmToIn(cm: number): number {
  return cm / CM_PER_INCH;
}

export function inToMm(inches: number): number {
  return inches * MM_PER_INCH;
}

export function mmToIn(mm: number): number {
  return mm / MM_PER_INCH;
}

export function fpsToMps(fps: number): number {
  return fps * MPS_PER_FPS;
}

export function mpsToFps(mps: number): number {
  return mps * FPS_PER_MPS;
}

export function formatDistanceValue(yds: number, units: UnitSystem): number {
  if (units === 'metric') {
    return Math.round(ydsToMeters(yds) * 10) / 10;
  }
  return Math.round(yds * 10) / 10;
}

export function formatDistance(yds: number, units: UnitSystem): string {
  const val = formatDistanceValue(yds, units);
  const str = Number.isInteger(val) ? String(val) : val.toFixed(1).replace(/\.0$/, '');
  return units === 'metric' ? `${str} m` : `${str} yd`;
}

export function formatDistanceShort(yds: number, units: UnitSystem): string {
  const val = formatDistanceValue(yds, units);
  const str = Number.isInteger(val) ? String(val) : val.toFixed(1).replace(/\.0$/, '');
  return units === 'metric' ? `${str}m` : `${str}yd`;
}

export function formatSignedOffset(inches: number, units: UnitSystem): string {
  const val = units === 'metric' ? inToCm(inches) : inches;
  const threshold = units === 'metric' ? 0.05 : 0.02;
  if (Math.abs(val) < threshold) {
    return units === 'metric' ? '0.0 cm' : '0.00"';
  }
  const sign = val > 0 ? '+' : '-';
  const abs = Math.abs(val);
  return units === 'metric' ? `${sign}${abs.toFixed(1)} cm` : `${sign}${abs.toFixed(2)}"`;
}

export function formatAbsOffset(inches: number, units: UnitSystem): string {
  const abs = Math.abs(units === 'metric' ? inToCm(inches) : inches);
  return units === 'metric' ? `${abs.toFixed(1)} cm` : `${abs.toFixed(2)}"`;
}

export function formatHoldInstruction(poiOffsetIn: number, units: UnitSystem): {
  direction: 'dead-on' | 'hold-high' | 'hold-low';
  shortText: string;
  pdfText: string;
} {
  const val = units === 'metric' ? inToCm(poiOffsetIn) : poiOffsetIn;
  const threshold = units === 'metric' ? 0.08 : 0.03;
  if (Math.abs(val) < threshold) {
    return {
      direction: 'dead-on',
      shortText: 'Dead on (POA = POI)',
      pdfText: 'DEAD ON',
    };
  }
  const absStr = units === 'metric' ? `${Math.abs(val).toFixed(1)} cm` : `${Math.abs(val).toFixed(2)}"`;
  if (poiOffsetIn < 0) {
    // Hits low -> hold high
    return {
      direction: 'hold-high',
      shortText: `Hold ${absStr} HIGH`,
      pdfText: `HOLD +${absStr} HI`,
    };
  }
  // Hits high -> hold low
  return {
    direction: 'hold-low',
    shortText: `Hold ${absStr} LOW`,
    pdfText: `HOLD -${absStr} LO`,
  };
}

export function formatVelocity(fps: number, units: UnitSystem): string {
  if (units === 'metric') {
    return `${Math.round(fpsToMps(fps))} m/s`;
  }
  return `${Math.round(fps)} fps`;
}

export function formatExactLength(inches: number, units: UnitSystem): string {
  if (units === 'metric') {
    return `${inToMm(inches).toFixed(1)} mm`;
  }
  return `${inches.toFixed(2)}"`;
}

export function formatSightHeight(inches: number, units: UnitSystem): string {
  return formatExactLength(inches, units);
}

export function formatSignedHorizontalOffset(inches: number, units: UnitSystem): string {
  const val = units === 'metric' ? inToCm(inches) : inches;
  const threshold = units === 'metric' ? 0.05 : 0.02;
  if (Math.abs(val) < threshold) {
    return units === 'metric' ? '0.0 cm' : '0.00"';
  }
  const dir = val > 0 ? 'R' : 'L';
  const sign = val > 0 ? '+' : '-';
  const abs = Math.abs(val);
  return units === 'metric' ? `${sign}${abs.toFixed(1)} cm ${dir}` : `${sign}${abs.toFixed(2)}" ${dir}`;
}

export function formatWindageHoldInstruction(
  windageOffsetIn: number,
  units: UnitSystem
): {
  direction: 'dead-on' | 'hold-left' | 'hold-right';
  shortText: string;
  pdfText: string;
} {
  const val = units === 'metric' ? inToCm(windageOffsetIn) : windageOffsetIn;
  const threshold = units === 'metric' ? 0.08 : 0.03;
  if (Math.abs(val) < threshold) {
    return {
      direction: 'dead-on',
      shortText: '',
      pdfText: '',
    };
  }
  const absStr = units === 'metric' ? `${Math.abs(val).toFixed(1)} cm` : `${Math.abs(val).toFixed(2)}"`;
  if (windageOffsetIn < 0) {
    // Hits LEFT -> hold RIGHT
    return {
      direction: 'hold-right',
      shortText: `Hold ${absStr} RIGHT`,
      pdfText: `HLD ${absStr} R`,
    };
  }
  // Hits RIGHT -> hold LEFT
  return {
    direction: 'hold-left',
    shortText: `Hold ${absStr} LEFT`,
    pdfText: `HLD ${absStr} L`,
  };
}

export function formatCombinedHoldText(
  poiOffsetIn: number,
  windageOffsetIn: number,
  units: UnitSystem
): { shortText: string; pdfElevText: string; pdfWindText: string } {
  const elev = formatHoldInstruction(poiOffsetIn, units);
  const wind = formatWindageHoldInstruction(windageOffsetIn, units);
  if (wind.direction === 'dead-on') {
    return { shortText: elev.shortText, pdfElevText: elev.pdfText, pdfWindText: '' };
  }
  if (elev.direction === 'dead-on') {
    return { shortText: wind.shortText, pdfElevText: 'V DEAD ON', pdfWindText: wind.pdfText };
  }
  return {
    shortText: `${elev.shortText} / ${wind.shortText}`,
    pdfElevText: elev.pdfText,
    pdfWindText: wind.pdfText,
  };
}

export function formatClickAdjustment(
  clicks: number,
  axis: 'elev' | 'wind',
  compact = false
): string {
  if (Math.abs(clicks) < 0.05) return '0';
  const mag = Math.abs(clicks).toFixed(1);
  if (axis === 'elev') {
    const dir = clicks > 0 ? (compact ? 'U' : 'UP') : compact ? 'D' : 'DN';
    return `${mag} ${dir}`;
  }
  const dir = clicks > 0 ? 'R' : 'L';
  return `${mag} ${dir}`;
}
