import { readFileSync } from 'node:fs';
import { expect, test, type Download, type Page, type Response } from '@playwright/test';
import { decodePDFRawStream, PDFArray, PDFDocument, PDFRawStream } from 'pdf-lib';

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
): Promise<Buffer> {
  const pdfBytes = await readDownloadBytes(download);
  expect(pdfBytes.toString('ascii', 0, 5)).toBe('%PDF-');

  const pdfDoc = await PDFDocument.load(pdfBytes);
  expect(pdfDoc.getPageCount()).toBe(1);
  const page0 = pdfDoc.getPage(0);
  expect(page0.getWidth()).toBeCloseTo(expectedWidthPt, 0);
  expect(page0.getHeight()).toBeCloseTo(expectedHeightPt, 0);
  return pdfBytes;
}

async function extractPageContentStreamsText(pdfBytes: Buffer): Promise<string[]> {
  const pdfDoc = await PDFDocument.load(pdfBytes);
  const page0 = pdfDoc.getPage(0);
  const contents = page0.node.Contents();
  const refsOrStreams =
    contents instanceof PDFArray ? contents.asArray() : contents ? [contents] : [];
  const texts: string[] = [];
  for (const item of refsOrStreams) {
    const resolved = pdfDoc.context.lookup(item);
    if (resolved instanceof PDFRawStream) {
      texts.push(Buffer.from(decodePDFRawStream(resolved).decode()).toString('latin1'));
    }
  }
  return texts;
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

  test('supports Reticle Fit-Check overlays, 1-click fixes, MPBR Zero Advisor, and keeps PDF/URL unaffected', async ({
    page,
  }) => {
    const { consoleErrors, pageErrors, assetJsUrls, readAssetJsBodies } = attachTrackers(page);

    await page.goto('/');

    const previewSection = page.locator('section[aria-labelledby="preview-heading"]');
    const previewSvg = previewSection.locator('svg[role="img"][aria-label^="Live 1-to-1 preview of"]');
    const chartSection = page.locator('section[aria-labelledby="trajectory-heading"]');

    // Default state: both workbench tools are Off
    const reticleSelect = page.locator('#reticle-fit-select');
    await expect(reticleSelect).toHaveValue('off');
    await expect(previewSvg.locator('[data-reticle-overlay]')).toHaveCount(0);
    await expect(chartSection.getByRole('button', { name: /MPBR Zero Advisor: Off/i })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
    await expect(chartSection.locator('[data-mpbr-corridor]')).toHaveCount(0);

    // 25 yd Direct Zero 1-up + 6 MOA dot -> full occlusion -> offers XL (25 yd+) aiming mark fix first
    const zeroInput = page.locator('#zero-distance');
    await zeroInput.fill('25');
    await reticleSelect.selectOption('dot-6');
    await expect(previewSection).toContainText('Preview only — does not print');
    await expect(previewSection).toContainText('Full occlusion');
    await expect(previewSvg.locator('[data-reticle-overlay="dot-6"]')).toHaveCount(1);
    await expect(previewSection.getByRole('button', { name: /Offset Zero/i })).toHaveCount(0);

    const xlFixBtn = previewSection.getByRole('button', {
      name: /Use XL \(25 yd\+\) aiming mark \(reduces to partial occlusion\)/i,
    });
    await expect(xlFixBtn).toBeVisible();
    await xlFixBtn.click();
    await expect(page.getByRole('radio', { name: /Direct Zero/i })).toBeChecked();
    await expect(page.locator('input[name="aimingMarkSize"][value="xl"]')).toBeChecked();
    await expect(zeroInput).toHaveValue('25');
    await expect(previewSection).toContainText('Partial occlusion');
    await expect(previewSection.getByRole('button', { name: /aiming mark/i })).toHaveCount(0);

    // 50 yd Direct Zero 1-up + 6 MOA dot exceeds even XL -> offers 5 yd Offset Zero partial fallback
    await zeroInput.fill('50');
    await expect(previewSection).toContainText('Full occlusion');
    const offsetFixBtn = previewSection.getByRole('button', {
      name: /Use 5 yd Offset Zero \(reduces to partial occlusion\)/i,
    });
    await expect(offsetFixBtn).toBeVisible();
    await offsetFixBtn.click();
    await expect(page.getByRole('radio', { name: /Offset Zero/i })).toBeChecked();
    await expect(zeroInput).toHaveValue('50');
    await expect(page.locator('#target-distance')).toHaveValue('5');
    await expect(previewSection).toContainText('Partial occlusion');

    // Offset Zero disables Aiming Mark Size selector with explanatory note while preserving XL selection
    for (const val of ['standard', 'large', 'xl']) {
      await expect(page.locator(`input[name="aimingMarkSize"][value="${val}"]`)).toBeDisabled();
    }
    await expect(page.locator('#aiming-mark-size-note')).toBeVisible();
    await expect(page.locator('input[name="aimingMarkSize"][value="xl"]')).toBeChecked();

    // Returning to Direct Zero re-enables selector with XL intact; restore Standard for 10 yd 4-up check
    await page.getByRole('radio', { name: /Direct Zero/i }).check();
    await expect(page.locator('#aiming-mark-size-note')).toHaveCount(0);
    await expect(page.locator('input[name="aimingMarkSize"][value="xl"]')).toBeEnabled();
    await expect(page.locator('input[name="aimingMarkSize"][value="xl"]')).toBeChecked();
    await page.locator('input[name="aimingMarkSize"][value="standard"]').check();

    // AE2: 10 yd Direct Zero 4-up + 2 MOA dot -> partial occlusion -> 1-up clears cleanly
    await page.getByRole('radio', { name: /Direct Zero/i }).check();
    await zeroInput.fill('10');
    await page.getByRole('radio', { name: /4-Up/i }).check();
    await reticleSelect.selectOption('dot-2');
    await expect(previewSection).toContainText('Partial occlusion');
    await expect(previewSection.getByRole('button', { name: /Offset Zero/i })).toHaveCount(0);
    const oneUpBtn = previewSection.getByRole('button', {
      name: /Switch to 1-up layout \(clears hollow center\)/i,
    });
    await oneUpBtn.click();
    await expect(previewSection).toContainText('Clear');

    // AE3: Approximate iron front blade is informational only with no occlusion shortcuts
    await reticleSelect.selectOption('iron-blade');
    await expect(previewSvg.locator('[data-reticle-overlay="iron-blade"]')).toHaveCount(1);
    await expect(previewSection).toContainText('Approximate (~0.125" blade @ 26"');
    await expect(previewSection).not.toContainText('Full occlusion');

    // AE4: MPBR Advisor defaults to ±1.0", extends chart > 50 yd, previews near zero, Apply disables button
    await page.getByRole('radio', { name: /Offset Zero/i }).check();
    await zeroInput.fill('15');
    await page.locator('#target-distance').fill('7');
    await chartSection.getByRole('button', { name: /MPBR Zero Advisor: Off/i }).click();
    await expect(chartSection.locator('[data-mpbr-corridor="standard"]')).toHaveCount(1);
    await expect(chartSection.locator('[data-mpbr-preview-curve="true"]')).toHaveCount(1);
    await expect(chartSection.locator('svg text').filter({ hasText: /^60yd$/ })).toHaveCount(1);

    const applyMpbrBtn = chartSection.getByRole('button', { name: /^Apply \d+ yd zero$/i });
    await applyMpbrBtn.click();
    await expect(chartSection.getByRole('button', { name: 'At recommended zero' })).toBeDisabled();
    await expect(page.getByRole('radio', { name: /Offset Zero/i })).toBeChecked();
    await expect(page.locator('#target-distance')).toHaveValue('7');

    // AE5: Metric tolerances & lazy PDF boundary intact even with both workbench tools active
    await page.getByRole('radio', { name: /Metric \(m \/ cm\)/i }).check();
    for (const tolLabel of ['±20 mm', '±25 mm', '±40 mm']) {
      await expect(chartSection.getByRole('button', { name: tolLabel })).toBeVisible();
    }

    const preClickAssets = new Set(assetJsUrls);
    const downloadPromise = page.waitForEvent('download');
    await page.getByRole('banner').getByRole('button', { name: 'Download PDF' }).click();
    const download = await downloadPromise;
    const pdfBytesWithWorkbench = await expectDownloadedPdfDimensions(download, 612, 792);

    const postClickBodies = await readAssetJsBodies();
    const newlyLoadedEntries = [...postClickBodies.entries()].filter(
      ([url]) => !preClickAssets.has(url),
    );
    expect(newlyLoadedEntries.some(([, body]) => PDF_LIB_BUNDLE_MARKERS.test(body))).toBe(true);

    // Workbench controls must stay out of URL query params and localStorage config
    expect(new URL(page.url()).search).toBe('');
    const storedConfigRaw = await page.evaluate(() =>
      window.localStorage.getItem('pistol-zero-last-config-v1'),
    );
    expect(storedConfigRaw).toBeTruthy();
    const storedConfig = JSON.parse(storedConfigRaw!);
    expect(storedConfig).not.toHaveProperty('reticlePreset');
    expect(storedConfig).not.toHaveProperty('mpbrEnabled');
    expect(storedConfig).not.toHaveProperty('mpbrToleranceId');

    // PDF page content stream must be byte-for-byte identical with workbench tools Off
    await reticleSelect.selectOption('off');
    await chartSection.getByRole('button', { name: /MPBR Zero Advisor: On/i }).click();
    const baselineDownloadPromise = page.waitForEvent('download');
    await page.getByRole('banner').getByRole('button', { name: 'Download PDF' }).click();
    const baselineDownload = await baselineDownloadPromise;
    const pdfBytesWithoutWorkbench = await expectDownloadedPdfDimensions(baselineDownload, 612, 792);

    const streamsWith = await extractPageContentStreamsText(pdfBytesWithWorkbench);
    const streamsWithout = await extractPageContentStreamsText(pdfBytesWithoutWorkbench);
    expect(streamsWith.length).toBeGreaterThan(0);
    expect(streamsWith).toEqual(streamsWithout);

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test('hydrates aiming mark size from share query parameter and exports enlarged Direct Zero PDF', async ({
    page,
  }) => {
    const { consoleErrors, pageErrors } = attachTrackers(page);

    await page.goto('/?am=xl&zd=25');
    await expect(page.locator('input[name="aimingMarkSize"][value="xl"]')).toBeChecked();
    await expect(page.locator('#zero-distance')).toHaveValue('25');

    const storedConfigRaw = await page.evaluate(() =>
      window.localStorage.getItem('pistol-zero-last-config-v1'),
    );
    expect(storedConfigRaw).toBeTruthy();
    expect(JSON.parse(storedConfigRaw!).aimingMarkSize).toBe('xl');

    const downloadPromise = page.waitForEvent('download');
    await page.getByRole('banner').getByRole('button', { name: 'Download PDF' }).click();
    const download = await downloadPromise;
    await expectDownloadedPdfDimensions(download, 612, 792);

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test('supports Alt Ammo Pure G1 -> Measured 2D shift -> bound invalidation, preserves Direct XL mark, and exports lazy PDF', async ({
    page,
  }) => {
    const { consoleErrors, pageErrors, assetJsUrls, readAssetJsBodies } = attachTrackers(page);

    await page.goto('/');

    // Save XL aiming mark in Direct mode, then verify Alt Ammo keeps the XL selector unlocked at XL
    await page.locator('input[name="aimingMarkSize"][value="xl"]').check();
    await page.getByRole('radio', { name: /Alt Ammo/i }).check();

    const previewSvg = page.locator('svg[role="img"][aria-label^="Live 1-to-1 preview of"]');
    await expect(previewSvg).toHaveAttribute('aria-label', /ALT AMMO @ 10 YD.*PURE G1/);
    await expect(page.locator('input[name="aimingMarkSize"][value="xl"]')).toBeEnabled();
    await expect(page.locator('input[name="aimingMarkSize"][value="xl"]')).toBeChecked();
    await expect(page.locator('#aiming-mark-size-note')).toHaveCount(0);

    // Pure G1 holds clicks & hides MPBR
    const chartSection = page.locator('section[aria-labelledby="trajectory-heading"]');
    await expect(chartSection.getByRole('button', { name: /MPBR Zero Advisor/i })).toHaveCount(0);
    await expect(chartSection.locator('[data-zeroed-comparison-curve="true"]')).toHaveCount(1);

    const holdoverSection = page.locator('section[aria-labelledby="holdover-table-heading"]');
    await expect(holdoverSection).toContainText('Primary Zero');
    await expect(holdoverSection).toContainText('Dial Clicks (est.)');
    await expect(holdoverSection).toContainText('still require live confirmation');
    await expect(holdoverSection).not.toContainText('— (confirm live)');

    // Enter single-axis measured shift (leaving Wind blank) -> commits Measured at 10 yd
    await page.locator('#alt-target-distance').fill('10');
    await page.locator('#alt-test-distance').fill('10');
    await page.locator('#alt-measured-elev').fill('-1.25');
    await expect(previewSvg).toHaveAttribute('aria-label', /ALT AMMO @ 10 YD.*MEASURED/);
    await expect(holdoverSection).toContainText('Return to 15 yd Primary Zero');

    // Moving shooting distance beyond 2x test distance flips to Extrapolated while preserving RTZ summary
    await page.locator('#alt-target-distance').fill('25');
    await expect(previewSvg).toHaveAttribute('aria-label', /ALT AMMO @ 25 YD.*EXTRAPOLATED/);
    await expect(holdoverSection).toContainText('Return to 15 yd Primary Zero');
    await expect(holdoverSection).toContainText('Extrapolated');

    // Manually backspacing both shift axes to empty restores Pure G1 cleanly
    await page.locator('#alt-measured-elev').fill('');
    await expect(previewSvg).toHaveAttribute('aria-label', /PURE G1/);
    await expect(holdoverSection).toContainText('Dial Clicks (est.)');
    await expect(holdoverSection).toContainText('Estimated');

    // Enter a measured 2D shift -> switches badge to Measured and replaces estimates with data-backed clicks
    await page.locator('#alt-target-distance').fill('15');
    await page.locator('#alt-test-distance').fill('15');
    await page.locator('#alt-measured-elev').fill('-1.25');
    await page.locator('#alt-measured-wind').fill('+0.4');
    await page.locator('#alt-measured-wind').blur();

    await expect(previewSvg).toHaveAttribute('aria-label', /ALT AMMO @ 15 YD.*MEASURED/);
    await expect(holdoverSection).toContainText('Return to 15 yd Primary Zero');
    await expect(holdoverSection).not.toContainText('Dial Clicks (est.)');
    await expect(holdoverSection).not.toContainText('Estimated');

    // Bound-field change (zero distance) clears stale measured shift with dismissible role="status" notice
    await page.locator('#zero-distance').fill('25');
    await expect(page.getByText(/Cleared measured shift because load, zero distance, or sight height changed/)).toBeVisible();
    await expect(previewSvg).toHaveAttribute('aria-label', /PURE G1/);
    await expect(page.locator('#alt-measured-elev')).toHaveValue('');
    await expect(page.locator('#alt-measured-wind')).toHaveValue('');

    // Verify Direct XL returns intact when switching back, then return to Alt Ammo and export lazy PDF
    await page.getByRole('radio', { name: /Direct Zero/i }).check();
    await expect(page.locator('input[name="aimingMarkSize"][value="xl"]')).toBeEnabled();
    await expect(page.locator('input[name="aimingMarkSize"][value="xl"]')).toBeChecked();

    await page.getByRole('radio', { name: /Alt Ammo/i }).check();
    const initialBodies = await readAssetJsBodies();
    expect([...initialBodies.values()].some((body) => PDF_LIB_BUNDLE_MARKERS.test(body))).toBe(false);

    const preClickAssets = new Set(assetJsUrls);
    const downloadPromise = page.waitForEvent('download');
    await page.getByRole('banner').getByRole('button', { name: 'Download PDF' }).click();
    const download = await downloadPromise;
    await expectDownloadedPdfDimensions(download, 612, 792);

    const postClickBodies = await readAssetJsBodies();
    const newlyLoaded = [...postClickBodies.entries()].filter(([url]) => !preClickAssets.has(url));
    expect(newlyLoaded.some(([, body]) => PDF_LIB_BUNDLE_MARKERS.test(body))).toBe(true);

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });
});
