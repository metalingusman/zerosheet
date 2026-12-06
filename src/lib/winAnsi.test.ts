import { describe, expect, it } from 'vitest';
import { PDFDocument, StandardFonts } from 'pdf-lib';
import { ALL_RASTER_FIXTURES, solutionFor } from './goldens/matrix';
import { computeTargetLayout } from './targetLayout';
import { measureHelveticaBoldWidthIn, sanitizePdfText } from './winAnsi';

describe('winAnsi sanitizer and Helvetica-Bold AFM width calculator', () => {
  it('replaces common non-WinAnsi punctuation and strips unsupported code points', () => {
    expect(sanitizePdfText('Range Day × — 15 yd • 124gr – JHP 中')).toBe(
      'Range Day x - 15 yd | 124gr - JHP ',
    );
  });

  it('matches pdf-lib widthOfTextAtSize across all 191 WinAnsi characters', async () => {
    const doc = await PDFDocument.create();
    const bold = await doc.embedFont(StandardFonts.HelveticaBold);
    const fontSizePt = 9.5;
    const fontSizeIn = fontSizePt / 72;

    for (let cp = 0x20; cp <= 0xff; cp += 1) {
      if (cp > 0x7e && cp < 0xa0) continue;
      const ch = String.fromCharCode(cp);
      const expectedPt = bold.widthOfTextAtSize(sanitizePdfText(ch), fontSizePt);
      const actualPt = measureHelveticaBoldWidthIn(ch, fontSizeIn) * 72;
      expect(Math.abs(actualPt - expectedPt), `code point 0x${cp.toString(16)}`).toBeLessThan(1e-9);
    }
  });

  it('matches pdf-lib widthOfTextAtSize (including AFM kerning) across kerning pairs and all 21 fixture badges', async () => {
    const doc = await PDFDocument.create();
    const bold = await doc.embedFont(StandardFonts.HelveticaBold);
    const fontSizePt = 9.5;
    const fontSizeIn = fontSizePt / 72;

    const samples = [
      'VA We To YA',
      '15 YD DIRECT ZERO',
      '25 YD ZERO @ 10 YD TARGET',
      'Range Day × — 15 yd',
      ...ALL_RASTER_FIXTURES.map((fixture) => {
        const layout = computeTargetLayout(fixture.config, solutionFor(fixture));
        return layout.header.modeBadge;
      }),
    ];

    for (const raw of samples) {
      const sanitized = sanitizePdfText(raw);
      const expectedPt = bold.widthOfTextAtSize(sanitized, fontSizePt);
      const actualPt = measureHelveticaBoldWidthIn(raw, fontSizeIn) * 72;
      expect(Math.abs(actualPt - expectedPt), raw).toBeLessThan(1e-9);
    }
  });
});
