import { PDFDocument, StandardFonts, rgb, type PDFPage, type PDFFont, type RGB } from 'pdf-lib';
import type { BallisticSolution, TargetConfig } from '../types/target';
import { computeTargetLayout } from './targetLayout';
import {
  emitCellOps,
  emitHeaderOps,
  emitNotesOps,
  pickSided,
  type DrawOp,
  type FontRole,
} from './drawOps';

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

  // ---------------- HEADER (shared draw-op stream) ----------------
  const opCtx: PdfOpContext = {
    page,
    px,
    py,
    fonts: { sans: fontRegular, sansBold: fontBold, mono: fontMono, monoBold: fontMonoBold },
  };
  drawOpsToPdf(emitHeaderOps({ config, solution, layout }), opCtx);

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

  // ---------------- TARGET CELLS — shared draw-op stream ----------------
  for (const cell of layout.cells) {
    drawOpsToPdf(emitCellOps({ config, solution, layout }, cell), opCtx);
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

  // ---------------- NOTES LINE (shared draw-op stream) ----------------
  drawOpsToPdf(emitNotesOps({ config, solution, layout }), opCtx);

  return pdfDoc.save();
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
          start: { x: px(pickSided(op.x1, 'pdf')), y: py(pickSided(op.y1, 'pdf')) },
          end: { x: px(pickSided(op.x2, 'pdf')), y: py(pickSided(op.y2, 'pdf')) },
          thickness: widthPt,
          dashArray: dashPt ? [...dashPt] : undefined,
          color: opRgb(op.stroke),
          opacity: op.opacity,
        });
        break;
      }
      case 'rect': {
        const hIn = pickSided(op.height, 'pdf');
        page.drawRectangle({
          x: px(op.x),
          y: py(pickSided(op.y, 'pdf') + hIn),
          width: toPt(op.width),
          height: toPt(hIn),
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
          size: toPt(pickSided(op.r, 'pdf')),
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
        const [ox, oy] = op.origin;
        // Op vertices are already origin-relative inches; scaling them by 72
        // reproduces the legacy diamond helper's center-anchored operand
        // stream (`M 0 -r L r 0 ... Z` with r = toPt(coef)) bit-for-bit.
        let path = `M ${op.points[0][0] * PT_PER_IN} ${op.points[0][1] * PT_PER_IN}`;
        for (let i = 1; i < op.points.length; i += 1) {
          path += ` L ${op.points[i][0] * PT_PER_IN} ${op.points[i][1] * PT_PER_IN}`;
        }
        path += ' Z';
        page.drawSvgPath(path, {
          x: px(ox),
          y: py(oy),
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
        const text = sanitizePdfText(pickSided(op.text, 'pdf'));
        let x = px(pickSided(op.x, 'pdf'));
        if (op.anchor === 'middle') x -= font.widthOfTextAtSize(text, sizePt) / 2;
        else if (op.anchor === 'end') x -= font.widthOfTextAtSize(text, sizePt);
        page.drawText(text, {
          x,
          y: py(pickSided(op.baselineY, 'pdf')),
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
        const heightIn = pickSided(op.height, 'pdf');
        const topIn = pickSided(op.top, 'pdf');
        const text = sanitizePdfText(op.text);
        const widthPt = font.widthOfTextAtSize(text, sizePt) + op.pdfWidthRule.padPt;
        page.drawRectangle({
          x: px(op.x),
          y: py(topIn + heightIn),
          width: widthPt,
          height: heightIn * PT_PER_IN,
          color: opRgb(op.fill),
          opacity: op.opacity,
        });
        page.drawText(text, {
          x: px(op.x) + pickSided(op.textInsetX, 'pdf') * PT_PER_IN,
          y: py(topIn + pickSided(op.textBaseline, 'pdf')),
          size: sizePt,
          font,
          color: opRgb(op.textFill),
        });
        break;
      }
    }
  }
}
