import { PDFDocument, StandardFonts, rgb, type PDFPage, type PDFFont, type RGB } from 'pdf-lib';
import type { BallisticSolution, TargetConfig } from '../types/target';
import { computeTargetLayout } from './targetLayout';
import {
  emitBannerOps,
  emitCellOps,
  emitFooterOps,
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

  // ---------------- INSTRUCTION BANNER — shared draw-op stream ----------------
  drawOpsToPdf(emitBannerOps({ config, solution, layout }), opCtx);

  // ---------------- TARGET CELLS — shared draw-op stream ----------------
  for (const cell of layout.cells) {
    drawOpsToPdf(emitCellOps({ config, solution, layout }, cell), opCtx);
  }

  // ---------------- FOOTER HOLDOVER TABLE — shared draw-op stream ----------------
  drawOpsToPdf(emitFooterOps({ config, solution, layout }), opCtx);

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
          x: op.pdfX ?? px(op.x),
          y: op.pdfBottomPt ?? py(pickSided(op.y, 'pdf') + hIn),
          width: op.pdfWidthPt ?? toPt(op.width),
          height: op.pdfHeightPt ?? toPt(hIn),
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
        let x = op.pdfX ?? px(pickSided(op.x, 'pdf'));
        if (op.anchor === 'middle') x -= font.widthOfTextAtSize(text, sizePt) / 2;
        else if (op.anchor === 'end') x -= font.widthOfTextAtSize(text, sizePt);
        page.drawText(text, {
          x,
          y: op.pdfBaselinePt ?? py(pickSided(op.baselineY, 'pdf')),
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
