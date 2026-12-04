import { readFileSync } from 'node:fs';
import { expect, test, type Download, type Page, type Response } from '@playwright/test';
import { PDFDocument } from 'pdf-lib';

function isAssetJsResponse(res: Response): boolean {
  return res.status() === 200 && /\/assets\/[^/]+\.js(?:$|\?)/.test(res.url());
}

async function readDownloadBytes(download: Download): Promise<Uint8Array> {
  const path = await download.path();
  if (!path) {
    throw new Error(`Playwright did not expose a local file path for download ${download.suggestedFilename()}`);
  }
  return new Uint8Array(readFileSync(path));
}

function attachTrackers(page: Page): {
  consoleErrors: string[];
  pageErrors: string[];
  assetJsUrls: Set<string>;
} {
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  const assetJsUrls = new Set<string>();

  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      consoleErrors.push(msg.text());
    }
  });
  page.on('pageerror', (err) => {
    pageErrors.push(String(err));
  });
  page.on('response', (res) => {
    if (isAssetJsResponse(res)) {
      assetJsUrls.add(res.url());
    }
  });

  return { consoleErrors, pageErrors, assetJsUrls };
}

test.describe('ZeroSheet built app smoke', () => {
  test('renders live preview, updates reactively, and lazily downloads an exact Letter PDF', async ({
    page,
  }) => {
    const { consoleErrors, pageErrors, assetJsUrls } = attachTrackers(page);

    await page.goto('/');

    const previewSvg = page.locator('svg[role="img"][aria-label^="Live 1-to-1 preview of"]');
    await expect(previewSvg).toBeVisible();
    await expect(previewSvg).toHaveAttribute(
      'aria-label',
      'Live 1-to-1 preview of PISTOL ZEROING TARGET, 15 YD DIRECT ZERO',
    );
    const box = await previewSvg.boundingBox();
    expect(box).not.toBeNull();
    expect(box!.width).toBeGreaterThan(100);
    expect(box!.height).toBeGreaterThan(100);

    const initialAssets = new Set(assetJsUrls);
    expect(initialAssets.size).toBeGreaterThan(0);
    for (const url of initialAssets) {
      expect(url).not.toMatch(/pdfGenerator|pdf-lib/i);
    }

    await page.getByRole('radio', { name: /Offset Zero/i }).check();
    await page.getByRole('radio', { name: /High-Vis Cyan\/Amber/i }).check();

    await expect(page.locator('#target-distance')).toBeVisible();
    await expect(previewSvg).toHaveAttribute(
      'aria-label',
      'Live 1-to-1 preview of PISTOL ZEROING TARGET, 15 YD ZERO @ 10 YD TARGET',
    );
    expect(assetJsUrls.size).toBe(initialAssets.size);

    const preClickAssets = new Set(assetJsUrls);
    const downloadPromise = page.waitForEvent('download');
    await page.getByRole('banner').getByRole('button', { name: 'Download PDF' }).click();
    const download = await downloadPromise;

    expect(download.suggestedFilename()).toMatch(/^zerosheet-.*\.pdf$/);
    await expect(page.locator('[role="status"]')).toContainText(/Downloaded zerosheet-.*\.pdf/);

    const newlyLoadedAssets = [...assetJsUrls].filter((url) => !preClickAssets.has(url));
    expect(newlyLoadedAssets.length).toBeGreaterThan(0);

    const pdfBytes = await readDownloadBytes(download);
    expect(Buffer.from(pdfBytes.subarray(0, 5)).toString('ascii')).toBe('%PDF-');

    const pdfDoc = await PDFDocument.load(pdfBytes);
    expect(pdfDoc.getPageCount()).toBe(1);
    const page0 = pdfDoc.getPage(0);
    expect(page0.getWidth()).toBeCloseTo(612, 1);
    expect(page0.getHeight()).toBeCloseTo(792, 1);

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test('downloads an exact A4 PDF when A4 paper size is selected', async ({ page }) => {
    const { consoleErrors, pageErrors } = attachTrackers(page);

    await page.goto('/');
    await page.getByRole('radio', { name: 'A4' }).check();

    const downloadPromise = page.waitForEvent('download');
    await page.getByRole('banner').getByRole('button', { name: 'Download PDF' }).click();
    const download = await downloadPromise;

    const pdfBytes = await readDownloadBytes(download);
    expect(Buffer.from(pdfBytes.subarray(0, 5)).toString('ascii')).toBe('%PDF-');

    const pdfDoc = await PDFDocument.load(pdfBytes);
    expect(pdfDoc.getPageCount()).toBe(1);
    const page0 = pdfDoc.getPage(0);
    expect(page0.getWidth()).toBeCloseTo(595.28, 0);
    expect(page0.getHeight()).toBeCloseTo(841.89, 0);

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });
});
