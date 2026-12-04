import { PDFDocument, StandardFonts, rgb, type PDFPage, type PDFFont, type RGB } from 'pdf-lib';
import type { BallisticSolution, TargetConfig } from '../types/target';
import { computeTargetLayout, type TargetCell } from './targetLayout';
import { formatAbsOffset } from './units';
import { pickSided, type DrawOp, type FontRole } from './drawOps';

const PT_PER_IN = 72;

function toPt(inches: number): number {
  return inches * PT_PER_IN;
}

interface Palette {
  ink: RGB;
  muted: RGB;
  gridLine: RGB;
  gridAxis: RGB;
  gridBorder: RGB;
  bannerBg: RGB;
  bannerBorder: RGB;
  poaStroke: RGB;
  poaFill: RGB;
  poiStroke: RGB;
  poiFill: RGB;
  tableHeaderBg: RGB;
  tableZeroBg: RGB;
  white: RGB;
}

function getPalette(colorMode: TargetConfig['colorMode']): Palette {
  if (colorMode === 'color') {
    return {
      ink: rgb(0.08, 0.1, 0.14),
      muted: rgb(0.35, 0.39, 0.46),
      gridLine: rgb(0.76, 0.8, 0.86),
      gridAxis: rgb(0.45, 0.5, 0.58),
      gridBorder: rgb(0.18, 0.22, 0.28),
      bannerBg: rgb(0.95, 0.97, 0.99),
      bannerBorder: rgb(0.75, 0.81, 0.88),
      // Cyan/Teal for POA — contrasts sharply against a red or green optic dot
      poaStroke: rgb(0.03, 0.48, 0.62),
      poaFill: rgb(0.05, 0.58, 0.72),
      // Warm Amber/Orange for POI — unmistakably distinct from POA
      poiStroke: rgb(0.82, 0.42, 0.04),
      poiFill: rgb(0.96, 0.62, 0.05),
      tableHeaderBg: rgb(0.11, 0.15, 0.22),
      tableZeroBg: rgb(0.89, 0.96, 0.98),
      white: rgb(1, 1, 1),
    };
  }

  return {
    ink: rgb(0.05, 0.05, 0.05),
    muted: rgb(0.35, 0.35, 0.35),
    gridLine: rgb(0.78, 0.78, 0.78),
    gridAxis: rgb(0.42, 0.42, 0.42),
    gridBorder: rgb(0.12, 0.12, 0.12),
    bannerBg: rgb(0.95, 0.95, 0.95),
    bannerBorder: rgb(0.72, 0.72, 0.72),
    poaStroke: rgb(0.06, 0.06, 0.06),
    poaFill: rgb(0.08, 0.08, 0.08),
    poiStroke: rgb(0.18, 0.18, 0.18),
    poiFill: rgb(0.32, 0.32, 0.32),
    tableHeaderBg: rgb(0.12, 0.12, 0.12),
    tableZeroBg: rgb(0.9, 0.9, 0.9),
    white: rgb(1, 1, 1),
  };
}

/**
 * Helper to draw a diamond centered at (cx, cy) with half-width/height `r` in PDF points.
 */
function drawDiamond(
  page: PDFPage,
  cx: number,
  cy: number,
  r: number,
  options: { color?: RGB; borderColor?: RGB; borderWidth?: number }
) {
  // drawSvgPath uses top-down relative coords from (x, y)
  const path = `M 0 ${-r} L ${r} 0 L 0 ${r} L ${-r} 0 Z`;
  page.drawSvgPath(path, {
    x: cx,
    y: cy,
    color: options.color,
    borderColor: options.borderColor,
    borderWidth: options.borderWidth,
  });
}

function drawCenteredText(
  page: PDFPage,
  text: string,
  cx: number,
  y: number,
  font: PDFFont,
  size: number,
  color: RGB
) {
  const w = font.widthOfTextAtSize(text, size);
  page.drawText(text, { x: cx - w / 2, y, size, font, color });
}

function drawRightText(
  page: PDFPage,
  text: string,
  rightX: number,
  y: number,
  font: PDFFont,
  size: number,
  color: RGB
) {
  const w = font.widthOfTextAtSize(text, size);
  page.drawText(text, { x: rightX - w, y, size, font, color });
}

function sanitizePdfText(str: string): string {
  // Standard PDF WinAnsi encoding covers ASCII + Latin-1; replace unsupported Unicode glyphs safely
  return str
    .replace(/×/g, 'x')
    .replace(/•/g, '|')
    .replace(/—/g, '-')
    .replace(/–/g, '-')
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, '');
}

export async function generateTargetPdf(
  config: TargetConfig,
  solution: BallisticSolution
): Promise<Uint8Array> {
  const layout = computeTargetLayout(config, solution);
  const pal = getPalette(config.colorMode);

  const pdfDoc = await PDFDocument.create();
  pdfDoc.setTitle(sanitizePdfText(`${layout.header.title} - ${layout.header.modeBadge}`));
  pdfDoc.setSubject('Precision Pistol Zeroing & Holdover Target (1:1 Scale)');
  pdfDoc.setCreator('Pistol Zero Target Generator');

  const pageW = toPt(layout.pageWidthIn);
  const pageH = toPt(layout.pageHeightIn);
  const page = pdfDoc.addPage([pageW, pageH]);

  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const fontMono = await pdfDoc.embedFont(StandardFonts.Courier);
  const fontMonoBold = await pdfDoc.embedFont(StandardFonts.CourierBold);

  // Convert top-left inches to PDF bottom-left points
  const px = (xIn: number) => toPt(xIn);
  const py = (yIn: number) => pageH - toPt(yIn);

  // ---------------- HEADER ----------------
  const hdr = layout.header;
  page.drawText(sanitizePdfText(hdr.title), {
    x: px(hdr.x),
    y: py(hdr.y + 0.24),
    size: 16,
    font: fontBold,
    color: pal.ink,
  });

  // Mode badge pill next to or beneath title
  const badgeText = sanitizePdfText(hdr.modeBadge);
  const badgeFontSize = 9.5;
  const badgeW = fontBold.widthOfTextAtSize(badgeText, badgeFontSize) + 14;
  const badgeH = 16;
  const badgeX = px(hdr.x);
  const badgeY = py(hdr.y + 0.54);
  page.drawRectangle({
    x: badgeX,
    y: badgeY,
    width: badgeW,
    height: badgeH,
    color: pal.tableHeaderBg,
  });
  page.drawText(badgeText, {
    x: badgeX + 7,
    y: badgeY + 4.5,
    size: badgeFontSize,
    font: fontBold,
    color: pal.white,
  });

  // Subtitle
  page.drawText(sanitizePdfText(hdr.subtitle), {
    x: px(hdr.x),
    y: py(hdr.y + 0.76),
    size: 8,
    font: fontRegular,
    color: pal.muted,
  });

  // 1.00" / 25 mm Exact Scale Verification Box (top right)
  const sbWidthPt = toPt(hdr.scaleBoxWidthIn);
  const sbHeightPt = toPt(0.32);
  const sbRightX = px(hdr.x + hdr.width);
  const sbLeftX = sbRightX - sbWidthPt;
  const sbBottomY = py(hdr.y + 0.42);

  page.drawRectangle({
    x: sbLeftX,
    y: sbBottomY,
    width: sbWidthPt,
    height: sbHeightPt,
    borderColor: pal.ink,
    borderWidth: 1.2,
    color: pal.white,
  });

  // Quarter ticks inside scale verification box
  for (let i = 1; i <= 3; i++) {
    const tx = sbLeftX + (sbWidthPt * i) / 4;
    const tickH = i === 2 ? sbHeightPt * 0.55 : sbHeightPt * 0.35;
    page.drawLine({
      start: { x: tx, y: sbBottomY },
      end: { x: tx, y: sbBottomY + tickH },
      thickness: 0.75,
      color: pal.ink,
    });
  }

  drawRightText(
    page,
    sanitizePdfText(hdr.scaleBoxLabel),
    sbRightX,
    sbBottomY + sbHeightPt + 4,
    fontBold,
    7.5,
    pal.ink
  );
  drawRightText(
    page,
    'PRINT AT 100% / ACTUAL SIZE',
    sbRightX,
    sbBottomY - 10,
    fontBold,
    6.5,
    pal.muted
  );

  // Header divider
  page.drawLine({
    start: { x: px(hdr.x), y: py(hdr.y + hdr.height) },
    end: { x: px(hdr.x + hdr.width), y: py(hdr.y + hdr.height) },
    thickness: 1.2,
    color: pal.ink,
  });

  // ---------------- INSTRUCTION BANNER ----------------
  const ban = layout.instructionBanner;
  page.drawRectangle({
    x: px(ban.x),
    y: py(ban.y + ban.height),
    width: toPt(ban.width),
    height: toPt(ban.height),
    color: pal.bannerBg,
    borderColor: pal.bannerBorder,
    borderWidth: 0.75,
  });

  page.drawText(sanitizePdfText(ban.primaryText), {
    x: px(ban.x) + 8,
    y: py(ban.y + 0.18),
    size: 8.2,
    font: fontBold,
    color: pal.ink,
  });

  page.drawText(sanitizePdfText(ban.secondaryText), {
    x: px(ban.x) + 8,
    y: py(ban.y + 0.35),
    size: 7.4,
    font: fontRegular,
    color: pal.muted,
  });

  // ---------------- TARGET CELLS ----------------
  for (const cell of layout.cells) {
    drawTargetCell(page, cell, layout.isOffsetZero, config, solution, pal, {
      fontRegular,
      fontBold,
      fontMono,
      fontMonoBold,
      px,
      py,
    });
  }

  // ---------------- FOOTER HOLDOVER TABLE ----------------
  if (layout.footerTable.visible && layout.footerTable.columns.length > 0) {
    const ft = layout.footerTable;
    const cols = ft.columns;
    const labelColW = toPt(0.88);
    const dataColW = (toPt(ft.width) - labelColW) / cols.length;
    const rowCount = ft.hasClicks ? 4 : 3;
    const headerRowH = 16;
    const dataRowH = (toPt(ft.height) - headerRowH - 12) / (rowCount - 1);
    const tableTopY = py(ft.y + 0.14);

    page.drawText('HOLDOVER & TRAJECTORY REFERENCE', {
      x: px(ft.x),
      y: tableTopY + 4,
      size: 7.5,
      font: fontBold,
      color: pal.ink,
    });

    const tableStartX = px(ft.x);
    const rowHeaders = ft.hasClicks
      ? ['DISTANCE', 'POI OFFSET', 'HOLD', 'DIAL (U/D)']
      : ['DISTANCE', 'POI OFFSET', 'HOLD'];

    // Draw rows
    for (let r = 0; r < rowCount; r++) {
      const rh = r === 0 ? headerRowH : dataRowH;
      const rowBottomY =
        r === 0 ? tableTopY - headerRowH : tableTopY - headerRowH - r * dataRowH;

      // Label column cell
      page.drawRectangle({
        x: tableStartX,
        y: rowBottomY,
        width: labelColW,
        height: rh,
        color: r === 0 ? pal.tableHeaderBg : pal.bannerBg,
        borderColor: pal.gridBorder,
        borderWidth: 0.6,
      });

      page.drawText(rowHeaders[r], {
        x: tableStartX + 5,
        y: rowBottomY + rh / 2 - 2.8,
        size: 6.8,
        font: fontBold,
        color: r === 0 ? pal.white : pal.ink,
      });

      // Data columns
      for (let c = 0; c < cols.length; c++) {
        const col = cols[c];
        const cellX = tableStartX + labelColW + c * dataColW;
        const fill =
          r === 0
            ? pal.tableHeaderBg
            : col.isZero
              ? pal.tableZeroBg
              : pal.white;

        page.drawRectangle({
          x: cellX,
          y: rowBottomY,
          width: dataColW,
          height: rh,
          color: fill,
          borderColor: pal.gridBorder,
          borderWidth: 0.6,
        });

        let val = '';
        if (r === 0) val = col.isZero ? `${col.distanceLabel}*` : col.distanceLabel;
        else if (r === 1) val = col.poiLabel;
        else if (r === 2) val = col.holdLabel;
        else if (r === 3) val = col.clicksLabel ?? '-';

        const textFont = r === 0 || col.isZero ? fontMonoBold : fontMono;
        const fontSize = r === 2 && cols.length > 7 ? 5.8 : r === 0 ? 7.2 : 6.6;
        const textColor = r === 0 ? pal.white : pal.ink;

        drawCenteredText(
          page,
          sanitizePdfText(val),
          cellX + dataColW / 2,
          rowBottomY + rh / 2 - fontSize * 0.34,
          textFont,
          fontSize,
          textColor
        );
      }
    }
  }

  // ---------------- NOTES LINE ----------------
  const nl = layout.notesLine;
  page.drawText(
    'DATE: ______________   AMMO / LOT: ____________________________   NOTES: ____________________________________',
    {
      x: px(nl.x),
      y: py(nl.y + 0.14),
      size: 7.2,
      font: fontRegular,
      color: pal.muted,
    }
  );
  drawRightText(
    page,
    '* = Zero Distance  |  1:1 Scale Vector PDF',
    px(nl.x + nl.width),
    py(nl.y + 0.25),
    fontRegular,
    6.2,
    pal.muted
  );

  return pdfDoc.save();
}

function drawTargetCell(
  page: PDFPage,
  cell: TargetCell,
  isOffsetZero: boolean,
  config: TargetConfig,
  solution: BallisticSolution,
  pal: Palette,
  ctx: {
    fontRegular: PDFFont;
    fontBold: PDFFont;
    fontMono: PDFFont;
    fontMonoBold: PDFFont;
    px: (x: number) => number;
    py: (y: number) => number;
  }
) {
  const { px, py, fontBold, fontMono, fontMonoBold } = ctx;
  const left = px(cell.x);
  const right = px(cell.x + cell.width);
  const top = py(cell.y);
  const bottom = py(cell.y + cell.height);
  const cx = px(cell.gridCenterX);
  const cy = py(cell.gridCenterY);
  const stepPt = toPt(cell.gridStepIn);

  // Subtle cell label above top-left corner (for multi-target sheets)
  if (config.layoutMode !== 'single') {
    page.drawText(cell.label, {
      x: left,
      y: top + 3,
      size: 6.5,
      font: fontBold,
      color: pal.muted,
    });
  }

  // 1. Draw vertical grid lines (integer grid steps centered on gridCenterX)
  const maxColInt = Math.floor(cell.halfCols);
  for (let i = -maxColInt; i <= maxColInt; i++) {
    const gx = cx + i * stepPt;
    const isAxis = i === 0;
    const isOnBorder = Math.abs(i - cell.halfCols) < 0.01 || Math.abs(i + cell.halfCols) < 0.01;
    if (!isOnBorder) {
      page.drawLine({
        start: { x: gx, y: bottom },
        end: { x: gx, y: top },
        thickness: isAxis ? 0.9 : 0.45,
        color: isAxis ? pal.gridAxis : pal.gridLine,
      });

      // Axis scale labels along bottom inside edge (interior lines only to avoid corner overlap)
      if (i !== 0) {
        const label =
          config.units === 'metric'
            ? `${i > 0 ? '+' : ''}${(i * 2.5).toFixed(1)}`
            : `${i > 0 ? '+' : ''}${i}"`;
        drawCenteredText(page, label, gx, bottom + 3.5, fontMono, 5.5, pal.muted);
      }
    }
  }

  // 2. Draw horizontal grid lines (integer grid steps centered on gridCenterY)
  const maxRowInt = Math.floor(cell.halfRows);
  for (let j = -maxRowInt; j <= maxRowInt; j++) {
    const gy = cy + j * stepPt;
    const isAxis = j === 0;
    const isOnBorder = Math.abs(j - cell.halfRows) < 0.01 || Math.abs(j + cell.halfRows) < 0.01;
    if (!isOnBorder) {
      page.drawLine({
        start: { x: left, y: gy },
        end: { x: right, y: gy },
        thickness: isAxis ? 0.9 : 0.45,
        color: isAxis ? pal.gridAxis : pal.gridLine,
      });

      // Y-axis labels along left inside edge (interior lines only)
      if (j !== 0) {
        const label =
          config.units === 'metric'
            ? `${j > 0 ? '+' : ''}${(j * 2.5).toFixed(1)}`
            : `${j > 0 ? '+' : ''}${j}"`;
        page.drawText(label, {
          x: left + 3.5,
          y: gy - 2,
          size: 5.5,
          font: fontMono,
          color: pal.muted,
        });
      }
    }
  }

  // Half-grid ticks along center vertical axis
  for (let j = -maxRowInt; j <= maxRowInt; j++) {
    const midY = cy + (j + 0.5) * stepPt;
    if (midY > bottom + 4 && midY < top - 4) {
      page.drawLine({
        start: { x: cx - 3.5, y: midY },
        end: { x: cx + 3.5, y: midY },
        thickness: 0.55,
        color: pal.gridAxis,
      });
    }
  }

  // Half-grid ticks along center horizontal axis
  for (let i = -maxColInt; i <= maxColInt; i++) {
    const midX = cx + (i + 0.5) * stepPt;
    if (midX > left + 4 && midX < right - 4) {
      page.drawLine({
        start: { x: midX, y: cy - 3.5 },
        end: { x: midX, y: cy + 3.5 },
        thickness: 0.55,
        color: pal.gridAxis,
      });
    }
  }

  // Outer crisp border around grid
  page.drawRectangle({
    x: left,
    y: bottom,
    width: right - left,
    height: top - bottom,
    borderColor: pal.gridBorder,
    borderWidth: 1.1,
  });

  // 3. Draw POA & POI aiming geometry
  const poaX = px(cell.poaX);
  const poaY = py(cell.poaY);
  const poiX = px(cell.poiX);
  const poiY = py(cell.poiY);
  const s = cell.symbolScale;

  if (!isOffsetZero) {
    // DIRECT ZERO: High-contrast red-dot friendly precision bullseye
    // Outer 2" reference circle (1" radius = 72pt) if grid is wide enough
    if (cell.halfCols >= 2 && cell.halfRows >= 2) {
      page.drawCircle({
        x: poaX,
        y: poaY,
        size: toPt(1.0),
        borderColor: pal.gridAxis,
        borderWidth: 0.75,
      });
    }
    // Inner 1" reference circle (0.5" radius = 36pt)
    page.drawCircle({
      x: poaX,
      y: poaY,
      size: toPt(0.5),
      borderColor: pal.poaStroke,
      borderWidth: 1.0,
    });

    // Solid outer precision diamond with crisp hollow white center so red/green dots never wash out
    drawDiamond(page, poaX, poaY, toPt(0.38 * s), {
      color: pal.poaFill,
      borderColor: pal.poaStroke,
      borderWidth: 1.0,
    });
    drawDiamond(page, poaX, poaY, toPt(0.16 * s), {
      color: pal.white,
    });

    // Crisp micro center crosshair inside hollow diamond
    const micro = toPt(0.06 * s);
    page.drawLine({
      start: { x: poaX - micro, y: poaY },
      end: { x: poaX + micro, y: poaY },
      thickness: 0.65,
      color: pal.poaStroke,
    });
    page.drawLine({
      start: { x: poaX, y: poaY - micro },
      end: { x: poaX, y: poaY + micro },
      thickness: 0.65,
      color: pal.poaStroke,
    });

    // Outer bold alignment ticks at 12, 3, 6, 9 o'clock for iron sight / dot centering
    const tickStart = toPt(0.45 * s);
    const tickEnd = toPt(0.75 * s);
    page.drawLine({ start: { x: poaX - tickEnd, y: poaY }, end: { x: poaX - tickStart, y: poaY }, thickness: 1.6, color: pal.poaStroke });
    page.drawLine({ start: { x: poaX + tickStart, y: poaY }, end: { x: poaX + tickEnd, y: poaY }, thickness: 1.6, color: pal.poaStroke });
    page.drawLine({ start: { x: poaX, y: poaY + tickStart }, end: { x: poaX, y: poaY + tickEnd }, thickness: 1.6, color: pal.poaStroke });
    page.drawLine({ start: { x: poaX, y: poaY - tickEnd }, end: { x: poaX, y: poaY - tickStart }, thickness: 1.6, color: pal.poaStroke });
  } else {
    // OFFSET ZERO: Distinct POA (Aim Here) diamond + POI (Impact Zone) target circle/box
    const compactOffset = Math.abs(cell.poiY - cell.poaY) < 0.65;
    const offsetScale = compactOffset ? s * 0.78 : s;
    const poaRadius = toPt(0.30 * offsetScale);
    const poiRadius = toPt(0.26 * offsetScale);

    // Connecting line between POA and POI
    page.drawLine({
      start: { x: poaX, y: poaY },
      end: { x: poiX, y: poiY },
      thickness: 1.0,
      dashArray: [3, 2],
      color: pal.muted,
    });

    // POA: Bold high-contrast hollow diamond
    drawDiamond(page, poaX, poaY, poaRadius, {
      color: pal.poaFill,
      borderColor: pal.poaStroke,
      borderWidth: 1.0,
    });
    drawDiamond(page, poaX, poaY, toPt(0.13 * offsetScale), {
      color: pal.white,
    });

    // Horizontal wings on POA for iron sight / dot alignment
    page.drawLine({
      start: { x: poaX - toPt(0.62 * s), y: poaY },
      end: { x: poaX - poaRadius - 3, y: poaY },
      thickness: 1.5,
      color: pal.poaStroke,
    });
    page.drawLine({
      start: { x: poaX + poaRadius + 3, y: poaY },
      end: { x: poaX + toPt(0.62 * s), y: poaY },
      thickness: 1.5,
      color: pal.poaStroke,
    });

    // POI: Crisp double-ring impact zone with crosshair
    page.drawCircle({
      x: poiX,
      y: poiY,
      size: poiRadius,
      color: pal.white,
      borderColor: pal.poiStroke,
      borderWidth: 1.8,
    });
    page.drawCircle({
      x: poiX,
      y: poiY,
      size: poiRadius * 0.52,
      borderColor: pal.poiStroke,
      borderWidth: 0.9,
      borderDashArray: [2.5, 2],
    });
    page.drawLine({
      start: { x: poiX - poiRadius * 0.85, y: poiY },
      end: { x: poiX + poiRadius * 0.85, y: poiY },
      thickness: 0.85,
      color: pal.poiStroke,
    });
    page.drawLine({
      start: { x: poiX, y: poiY - poiRadius * 0.85 },
      end: { x: poiX, y: poiY + poiRadius * 0.85 },
      thickness: 0.85,
      color: pal.poiStroke,
    });

    // Callout tags on the right of POA and POI
    const tagX = poaX + toPt(0.75 * s);
    page.drawText('POA (AIM)', {
      x: tagX,
      y: poaY - 2.5,
      size: 7.2 * Math.max(0.85, s),
      font: fontBold,
      color: pal.poaStroke,
    });

    const dirLabel = solution.targetOffsetIn < 0 ? 'LOW' : 'HIGH';
    const offsetStr = `${formatAbsOffset(solution.targetOffsetIn, config.units)} ${dirLabel}`;
    page.drawText(sanitizePdfText(`POI (${offsetStr})`), {
      x: tagX,
      y: poiY - 2.5,
      size: 7.2 * Math.max(0.85, s),
      font: fontMonoBold,
      color: pal.poiStroke,
    });

    // Leader lines to tags
    page.drawLine({
      start: { x: poaX + toPt(0.68 * s), y: poaY },
      end: { x: tagX - 3, y: poaY },
      thickness: 0.6,
      color: pal.poaStroke,
    });
    page.drawLine({
      start: { x: poiX + poiRadius + 2, y: poiY },
      end: { x: tagX - 3, y: poiY },
      thickness: 0.6,
      color: pal.poiStroke,
    });
  }
}

// ---------------- Draw-op interpreter (PDF side) ----------------

export interface PdfOpContext {
  page: PDFPage;
  /** Layout inches (top-left origin) -> PDF point x */
  px: (xIn: number) => number;
  /** Layout inches (top-left origin) -> PDF point y */
  py: (yIn: number) => number;
  fonts: Record<FontRole, PDFFont>;
}

function opRgb(triplet: readonly [number, number, number]): RGB {
  return rgb(triplet[0], triplet[1], triplet[2]);
}

/**
 * Interpret the shared draw-op stream into pdf-lib calls. This translator
 * owns no drawing values: every number arrives on the op (the emit layer
 * sourced them from the layout and the divergence registry). The one
 * interpreter-resident rule is the embedded-font width measurement the
 * anchor shifts and the badge width rule need (KTD4/R14). WinAnsi
 * sanitization (R6) lives here too.
 */
export function drawOpsToPdf(ops: readonly DrawOp[], ctx: PdfOpContext): void {
  const { page, px, py, fonts } = ctx;
  for (const op of ops) {
    switch (op.kind) {
      case 'line': {
        const widthPt = pickSided(op.width, 'pdf') * PT_PER_IN;
        const dashPt = op.dash ? pickSided(op.dash, 'pdf') : undefined;
        page.drawLine({
          start: { x: px(op.x1), y: py(op.y1) },
          end: { x: px(op.x2), y: py(op.y2) },
          thickness: widthPt,
          dashArray: dashPt ? [...dashPt] : undefined,
          color: opRgb(op.stroke),
          opacity: op.opacity,
        });
        break;
      }
      case 'rect': {
        page.drawRectangle({
          x: px(op.x),
          y: py(op.y + op.height),
          width: toPt(op.width),
          height: toPt(op.height),
          color: op.fill ? opRgb(op.fill) : undefined,
          borderColor: op.stroke ? opRgb(op.stroke) : undefined,
          borderWidth:
            op.strokeWidth === undefined ? undefined : pickSided(op.strokeWidth, 'pdf') * PT_PER_IN,
          borderDashArray: op.dash
            ? [...pickSided(op.dash, 'pdf')]
            : undefined,
          opacity: op.opacity,
        });
        break;
      }
      case 'circle': {
        page.drawCircle({
          x: px(op.cx),
          y: py(op.cy),
          size: toPt(op.r),
          color: op.fill ? opRgb(op.fill) : undefined,
          borderColor: op.stroke ? opRgb(op.stroke) : undefined,
          borderWidth:
            op.strokeWidth === undefined ? undefined : pickSided(op.strokeWidth, 'pdf') * PT_PER_IN,
          borderDashArray: op.dash
            ? [...pickSided(op.dash, 'pdf')]
            : undefined,
          opacity: op.opacity,
        });
        break;
      }
      case 'path': {
        if (op.points.length < 2) break;
        const [x0, y0] = op.points[0];
        // Relative-to-first-point template in the top-down SVG convention
        // pdf-lib's drawSvgPath expects (same shape as the legacy diamond
        // helper's `M 0 -r L r 0 ... Z` recipe).
        let path = 'M 0 0';
        for (let i = 1; i < op.points.length; i += 1) {
          path += ` L ${(op.points[i][0] - x0) * PT_PER_IN} ${(op.points[i][1] - y0) * PT_PER_IN}`;
        }
        path += ' Z';
        page.drawSvgPath(path, {
          x: px(x0),
          y: py(y0),
          color: op.fill ? opRgb(op.fill) : undefined,
          borderColor: op.stroke ? opRgb(op.stroke) : undefined,
          borderWidth:
            op.strokeWidth === undefined ? undefined : pickSided(op.strokeWidth, 'pdf') * PT_PER_IN,
          opacity: op.opacity,
        });
        break;
      }
      case 'text': {
        const font = fonts[op.font];
        const sizePt = pickSided(op.size, 'pdf') * PT_PER_IN;
        const text = sanitizePdfText(op.text);
        let x = px(op.x);
        if (op.anchor === 'middle') x -= font.widthOfTextAtSize(text, sizePt) / 2;
        else if (op.anchor === 'end') x -= font.widthOfTextAtSize(text, sizePt);
        page.drawText(text, {
          x,
          y: py(op.baselineY),
          size: sizePt,
          font,
          color: opRgb(op.fill),
          opacity: op.opacity,
        });
        break;
      }
      case 'badge': {
        const font = fonts.sansBold;
        const sizePt = pickSided(op.fontSize, 'pdf') * PT_PER_IN;
        const heightPt = pickSided(op.height, 'pdf') * PT_PER_IN;
        const text = sanitizePdfText(op.text);
        const widthPt = font.widthOfTextAtSize(text, sizePt) + op.pdfWidthRule.padPt;
        page.drawRectangle({
          x: px(op.x),
          y: py(op.top + pickSided(op.height, 'pdf')),
          width: widthPt,
          height: heightPt,
          color: opRgb(op.fill),
          opacity: op.opacity,
        });
        page.drawText(text, {
          x: px(op.x) + pickSided(op.textInsetX, 'pdf') * PT_PER_IN,
          y: py(op.top + pickSided(op.textBaseline, 'pdf')),
          size: sizePt,
          font,
          color: opRgb(op.textFill),
        });
        break;
      }
    }
  }
}
