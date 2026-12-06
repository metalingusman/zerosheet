import { PDFDocument, StandardFonts, rgb, type PDFPage, type PDFFont, type RGB } from 'pdf-lib';
import type { BallisticSolution, TargetConfig } from '../types/target';
import { computeTargetLayout } from './targetLayout';
import { sanitizePdfText } from './winAnsi';
import {
  emitTargetOps,
  PT_PER_IN,
  type DrawOp,
  type FontRole,
} from './drawOps';

export { sanitizePdfText };

function toPt(inches: number): number {
  return inches * PT_PER_IN;
}

export async function generateTargetPdf(
  config: TargetConfig,
  solution: BallisticSolution
): Promise<Uint8Array> {
  const layout = computeTargetLayout(config, solution);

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

  const opCtx: PdfOpContext = {
    page,
    px,
    py,
    fonts: { sans: fontRegular, sansBold: fontBold, mono: fontMono, monoBold: fontMonoBold },
  };
  drawOpsToPdf(emitTargetOps({ config, solution, layout }), opCtx);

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

function colorOpt(triplet: readonly [number, number, number] | undefined): RGB | undefined {
  return triplet ? opRgb(triplet) : undefined;
}

function strokeWidthPt(widthIn: number | undefined): number | undefined {
  return widthIn === undefined ? undefined : toPt(widthIn);
}

function dashPt(dashIn: readonly number[] | undefined): number[] | undefined {
  return dashIn ? dashIn.map(toPt) : undefined;
}

/**
 * Interpret the shared inch-space draw-op stream into pdf-lib calls.
 */
export function drawOpsToPdf(ops: readonly DrawOp[], ctx: PdfOpContext): void {
  const { page, px, py, fonts } = ctx;
  for (const op of ops) {
    switch (op.kind) {
      case 'line': {
        page.drawLine({
          start: { x: px(op.x1), y: py(op.y1) },
          end: { x: px(op.x2), y: py(op.y2) },
          thickness: toPt(op.width),
          dashArray: dashPt(op.dash),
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
          color: colorOpt(op.fill),
          borderColor: colorOpt(op.stroke),
          borderWidth: strokeWidthPt(op.strokeWidth),
          borderDashArray: dashPt(op.dash),
          opacity: op.opacity,
        });
        break;
      }
      case 'circle': {
        page.drawCircle({
          x: px(op.cx),
          y: py(op.cy),
          size: toPt(op.r),
          color: colorOpt(op.fill),
          borderColor: colorOpt(op.stroke),
          borderWidth: strokeWidthPt(op.strokeWidth),
          borderDashArray: dashPt(op.dash),
          opacity: op.opacity,
        });
        break;
      }
      case 'path': {
        if (op.points.length < 2) break;
        const [ox, oy] = op.origin;
        let path = `M ${toPt(op.points[0][0])} ${toPt(op.points[0][1])}`;
        for (let i = 1; i < op.points.length; i += 1) {
          path += ` L ${toPt(op.points[i][0])} ${toPt(op.points[i][1])}`;
        }
        path += ' Z';
        page.drawSvgPath(path, {
          x: px(ox),
          y: py(oy),
          color: colorOpt(op.fill),
          borderColor: colorOpt(op.stroke),
          borderWidth: strokeWidthPt(op.strokeWidth),
          opacity: op.opacity,
        });
        break;
      }
      case 'text': {
        const font = fonts[op.font];
        const sizePt = toPt(op.size);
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
    }
  }
}
