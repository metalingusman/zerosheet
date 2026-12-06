import { readFileSync } from 'node:fs';
import { expect, test, type Download, type Page, type Response } from '@playwright/test';
import { PDFDocument } from 'pdf-lib';

function isAssetJsResponse(res: Response): boolean {
  return res.status() === 200 && /\/assets\/[^/]+\.js(?:$|\?)/.test(res.url());
}

async function readDownloadBytes(download: Download): Promise<Buffer> {
  const path = await download.path();
  if (!path) {
    throw new Error(`Playwright did not expose a local file path for download ${download.suggestedFilename()}`);
  }
  return readFileSync(path);
}

async function expectDownloadedPdfDimensions(
  download: Download,
  expectedWidthPt: number,
  expectedHeightPt: number,
): Promise<void> {
  const pdfBytes = await readDownloadBytes(download);
  expect(pdfBytes.toString('ascii', 0, 5)).toBe('%PDF-');

  const pdfDoc = await PDFDocument.load(pdfBytes);
  expect(pdfDoc.getPageCount()).toBe(1);
  const page0 = pdfDoc.getPage(0);
  expect(page0.getWidth()).toBeCloseTo(expectedWidthPt, 0);
  expect(page0.getHeight()).toBeCloseTo(expectedHeightPt, 0);
}

const PDF_LIB_BUNDLE_MARKERS = /\b(?:PDFDocument|StandardFonts)\b/;

function attachTrackers(page: Page): {
  consoleErrors: string[];
  pageErrors: string[];
  assetJsUrls: Set<string>;
  readAssetJsBodies: () => Promise<Map<string, string>>;
} {
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  const assetJsUrls = new Set<string>();
  const assetJsResponses = new Map<string, Response>();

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
      const url = res.url();
      assetJsUrls.add(url);
      assetJsResponses.set(url, res);
    }
  });

  async function readAssetJsBodies(): Promise<Map<string, string>> {
    const entries = await Promise.all(
      [...assetJsResponses.entries()].map(async ([url, res]) => [url, await res.text()] as const),
    );
    return new Map(entries);
  }

  return { consoleErrors, pageErrors, assetJsUrls, readAssetJsBodies };
}

test.describe('ZeroSheet built app smoke', () => {
  test('renders live preview, updates reactively, and lazily downloads an exact Letter PDF', async ({
    page,
  }) => {
    const { consoleErrors, pageErrors, assetJsUrls, readAssetJsBodies } = attachTrackers(page);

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

    const initialBodies = await readAssetJsBodies();
    const initialAssets = new Set(initialBodies.keys());
    expect(initialAssets.size).toBeGreaterThan(0);
    for (const [url, body] of initialBodies) {
      expect(url).not.toMatch(/pdfGenerator|pdf-lib/i);
      expect(body).not.toMatch(PDF_LIB_BUNDLE_MARKERS);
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

    const postClickBodies = await readAssetJsBodies();
    const newlyLoadedEntries = [...postClickBodies.entries()].filter(
      ([url]) => !preClickAssets.has(url),
    );
    expect(newlyLoadedEntries.length).toBeGreaterThan(0);
    expect(newlyLoadedEntries.some(([, body]) => PDF_LIB_BUNDLE_MARKERS.test(body))).toBe(true);

    await expectDownloadedPdfDimensions(download, 612, 792);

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

    await expectDownloadedPdfDimensions(download, 595.28, 841.89);

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test('supports Click-Calibrated Grid, bidirectional Iron Sights guard, and exact PDF download', async ({
    page,
  }) => {
    const { consoleErrors, pageErrors, assetJsUrls, readAssetJsBodies } = attachTrackers(page);

    await page.goto('/');

    const previewSvg = page.locator('svg[role="img"][aria-label^="Live 1-to-1 preview of"]');
    await expect(previewSvg).toBeVisible();

    const initialBodies = await readAssetJsBodies();
    const initialAssets = new Set(initialBodies.keys());
    expect(initialAssets.size).toBeGreaterThan(0);
    for (const [, body] of initialBodies) {
      expect(body).not.toMatch(PDF_LIB_BUNDLE_MARKERS);
    }

    await page.getByRole('radio', { name: /Click-Calibrated Grid/i }).check();

    const topClickSelect = page.locator('#template-click-value');
    await expect(topClickSelect).toBeVisible();
    await expect(topClickSelect).toHaveValue('1-moa');
    await expect(previewSvg).toContainText('+10c');
    await expect(previewSvg).toContainText('-10c');
    await expect(previewSvg).toContainText('Click grid: 1 sq = 2 clicks');
    await expect(page.locator('section[aria-labelledby="trajectory-heading"]')).toContainText(
      '1 Grid Sq: 2 clicks (0.31")',
    );

    await topClickSelect.selectOption('0.5-moa');
    await expect(previewSvg).toContainText('Click grid: 1 sq = 5 clicks');
    await expect(page.locator('section[aria-labelledby="trajectory-heading"]')).toContainText(
      '1 Grid Sq: 5 clicks (0.39")',
    );

    await page.locator('details.disclosure-panel summary').click();
    await expect(page.locator('#click-value')).toHaveValue('0.5-moa');
    await page.getByRole('radio', { name: /Iron Sights/i }).check();

    await expect(page.getByRole('radio', { name: /Classic Diamond Grid/i })).toBeChecked();
    await expect(topClickSelect).toBeHidden();
    const backNotice = page.getByText(/Switched back to Classic Diamond Grid/i);
    await expect(backNotice).toBeVisible();
    await page.getByRole('button', { name: 'Dismiss template notice' }).click();
    await expect(backNotice).toBeHidden();

    await page.getByRole('radio', { name: /Click-Calibrated Grid/i }).check();
    await expect(topClickSelect).toBeVisible();
    await expect(topClickSelect).toHaveValue('1-moa');
    await expect(page.getByText(/switched from Iron Sights to 1 MOA/i)).toBeVisible();

    expect(assetJsUrls.size).toBe(initialAssets.size);

    const preClickAssets = new Set(assetJsUrls);
    const downloadPromise = page.waitForEvent('download');
    await page.getByRole('banner').getByRole('button', { name: 'Download PDF' }).click();
    const download = await downloadPromise;

    const postClickBodies = await readAssetJsBodies();
    const newlyLoadedEntries = [...postClickBodies.entries()].filter(
      ([url]) => !preClickAssets.has(url),
    );
    expect(newlyLoadedEntries.some(([, body]) => PDF_LIB_BUNDLE_MARKERS.test(body))).toBe(true);

    await expectDownloadedPdfDimensions(download, 612, 792);

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test('enforces Metric bounds, preserves carried-over distances and custom holdovers, and renders round meter chart ticks', async ({
    page,
  }) => {
    const { consoleErrors, pageErrors } = attachTrackers(page);

    await page.goto('/');

    // 1. Set 150 yd in Imperial, then toggle to Metric -> preserved 137.2 m stays valid for display
    //    and unmodified Imperial defaults swap cleanly to clean Metric defaults (3m..50m)
    const zeroInput = page.locator('#zero-distance');
    await zeroInput.fill('150');
    await expect(zeroInput).toHaveValue('150');

    const holdoverSection = page.locator('section[aria-labelledby="holdover-table-heading"]');
    await page.getByRole('radio', { name: /Metric \(m \/ cm\)/i }).check();
    await expect(zeroInput).toHaveValue('137.2');
    expect(await zeroInput.evaluate((el) => (el as HTMLInputElement).checkValidity())).toBe(true);
    for (const rowDist of ['3 m', '5 m', '7 m', '10 m', '15 m', '25 m', '50 m']) {
      await expect(
        holdoverSection.locator('tbody th > div > span:first-child').filter({ hasText: new RegExp(`^${rowDist}$`) })
      ).toHaveCount(1);
    }

    // 2. User edits in Metric enforce the 135 m ceiling cleanly
    await zeroInput.fill('140');
    await expect(zeroInput).toHaveValue('135');
    await expect(zeroInput).toHaveAttribute('max', '135');

    // 3. TrajectoryChart displays exact meter X-axis SVG text ticks (step 20 at 135 m; step 10 at 15 m)
    const chartSection = page.locator('section[aria-labelledby="trajectory-heading"]');
    for (const tick of ['0m', '20m', '40m', '60m', '80m', '100m', '120m', '140m']) {
      await expect(
        chartSection.locator('svg text').filter({ hasText: new RegExp(`^${tick}$`) })
      ).toHaveCount(1);
    }
    await zeroInput.fill('15');
    for (const tick of ['0m', '10m', '20m', '30m', '40m', '50m']) {
      await expect(
        chartSection.locator('svg text').filter({ hasText: new RegExp(`^${tick}$`) })
      ).toHaveCount(1);
    }
    await expect(chartSection).not.toContainText('4.6m');
    await expect(chartSection).not.toContainText('9.1m');

    // 4. HoldoverTable enforces >180 m rejection, preserves custom holdovers on toggle, and Reset defaults restores clean ladder
    await page.locator('#add-distance-input').fill('185');
    await holdoverSection.getByRole('button', { name: 'Add' }).click();
    await expect(page.locator('#add-distance-error')).toBeVisible();

    await page.locator('#add-distance-input').fill('35');
    await holdoverSection.getByRole('button', { name: 'Add' }).click();
    await expect(
      holdoverSection.locator('tbody th > div > span:first-child').filter({ hasText: /^35 m$/ })
    ).toHaveCount(1);

    await page.getByRole('radio', { name: /Imperial \(yd \/ in\)/i }).check();
    await expect(
      holdoverSection.locator('tbody th > div > span:first-child').filter({ hasText: /^38\.3 yd$/ })
    ).toHaveCount(1);

    await holdoverSection.getByRole('button', { name: 'Reset defaults' }).click();
    await expect(
      holdoverSection.locator('tbody th > div > span:first-child').filter({ hasText: /^38\.3 yd$/ })
    ).toHaveCount(0);
    await expect(
      holdoverSection.locator('tbody th > div > span:first-child').filter({ hasText: /^50 yd$/ })
    ).toHaveCount(1);

    // 5. CustomLoadDialog allows non-step-10 Imperial velocity & cross-unit Metric edit while enforcing 95..1065 m/s bounds
    await page.getByRole('button', { name: /Add custom/i }).click();
    const dialog = page.locator('dialog[open]');
    await expect(dialog).toBeVisible();
    await dialog.locator('#custom-mv-input').fill('1125');
    await dialog.locator('#custom-bc-input').fill('0.151');
    await dialog.getByRole('button', { name: 'Add Custom Load' }).click();
    await expect(dialog).toBeHidden();

    await page.getByRole('radio', { name: /Metric \(m \/ cm\)/i }).check();
    await page.getByRole('button', { name: /^Edit$/i }).click();
    await expect(dialog).toBeVisible();
    await expect(dialog.locator('#custom-mv-input')).toHaveValue('343');
    await dialog.locator('#custom-mv-input').fill('1100');
    await dialog.getByRole('button', { name: 'Save Changes' }).click();
    await expect(dialog.getByRole('alert')).toContainText('95 and 1065 m/s');

    await dialog.locator('#custom-mv-input').fill('343');
    await dialog.getByRole('button', { name: 'Save Changes' }).click();
    await expect(dialog).toBeHidden();

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });
});
