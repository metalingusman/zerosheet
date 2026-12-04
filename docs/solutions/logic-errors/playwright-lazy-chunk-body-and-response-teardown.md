---
title: Lazy-load chunk smoke missed bundle folding and crashed on response teardown
date: 2026-12-04
category: logic-errors
module: fidelity
problem_type: logic_error
component: testing_framework
severity: medium
symptoms:
  - "Asserting only pre-click JS asset filenames against /pdfGenerator|pdf-lib/i passes even when pdf-lib is statically imported outside src/lib/ and folded into index-*.js"
  - "Calling res.text() eagerly inside Playwright's page.on('response') crashes tests that never await body reads with Error: response.text: Test ended"
root_cause: async_timing
resolution_type: test_fix
tags: [playwright, vite, lazy-load, pdf-lib, bundle-check, response-teardown, browser-smoke]
---

# Lazy-load chunk smoke missed bundle folding and crashed on response teardown

## Problem

ZeroSheet keeps `pdf-lib` behind a dynamic `import('./lib/pdfGenerator')` in `src/App.tsx`, but its Playwright smoke test (`fidelity/browserSmoke.spec.ts`) initially verified lazy loading only by checking asset URL filenames, while a naive response-body fix raced with Playwright test teardown on tests that did not read response bodies.

## Symptoms

- In `fidelity/browserSmoke.spec.ts`, asserting only `expect(url).not.toMatch(/pdfGenerator|pdf-lib/i)` on initial JS responses and checking `newlyLoadedAssets.length > 0` after clicking `"Download PDF"` previously passed even if `src/App.tsx` or a UI component imported `pdf-lib` statically: `src/lib/goldens/lazyBoundary.test.ts` scans only `libRoot` (`src/lib/`), and `vite.config.ts` has no manual `pdf-lib` chunk split, so Vite folds `pdf-lib` into the entry chunk `index-<hash>.js` while still emitting a separate dynamic `pdfGenerator-<hash>.js` chunk.
- Calling `res.text()` directly inside `attachTrackers`'s `page.on('response')` listener fixes body capture for the first test but causes the second test (`downloads an exact A4 PDF when A4 paper size is selected`), which only asserts console/page errors and PDF dimensions, to fail with `Error: response.text: Test ended.` at test teardown.

## What Didn't Work

- **Filename regex + post-click chunk count alone**: `pdfGenerator` chunk naming reflects the dynamic caller (`src/App.tsx` importing `./lib/pdfGenerator`), not whether the `pdf-lib` dependency itself stayed out of the initial entry bundle.
- **Eager `res.text()` in `page.on('response')`**: queueing `assetJsBodyPromises.set(url, res.text())` in the event listener leaves unawaited Playwright IPC body reads in flight when another test finishes and closes the page.

## Solution

In `fidelity/browserSmoke.spec.ts`, store the `Response` object inside `attachTrackers` (`assetJsResponses.set(url, res)`), defer `res.text()` until `readAssetJsBodies()` is explicitly called, and assert bundle markers (`PDF_LIB_BUNDLE_MARKERS = /\b(?:PDFDocument|StandardFonts)\b/`) against the actual chunk bodies before and after clicking `"Download PDF"`:

```ts
const PDF_LIB_BUNDLE_MARKERS = /\b(?:PDFDocument|StandardFonts)\b/;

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
```

At pre-click check time, `fidelity/browserSmoke.spec.ts` asserts `expect(body).not.toMatch(PDF_LIB_BUNDLE_MARKERS)` on every initial `/assets/*.js` chunk, and post-click asserts `newlyLoadedEntries.some(([, body]) => PDF_LIB_BUNDLE_MARKERS.test(body))`. Meanwhile, tests that only inspect `consoleErrors` / `pageErrors` never trigger `res.text()`.

## Why This Works

1. **Bundle truth beats URL heuristics**: Vite hashes bundle chunk names (`index-<hash>.js`, `pdfGenerator-<hash>.js`), so only the compiled chunk contents prove whether `PDFDocument` and `StandardFonts` stayed out of initial load and loaded on demand.
2. **Pull-based response reads respect Playwright teardown**: `Response` metadata (`res.url()`, `res.status()`) is synchronous and free inside `page.on('response')`, whereas `res.text()` triggers an asynchronous Chromium CDP fetch that fails with `response.text: Test ended` if the page closes before it settles. Deferring `res.text()` until `readAssetJsBodies()` ensures body fetches run only in tests that await them.

## Prevention

- Whenever a Vite app test asserts code-splitting boundaries via Playwright, inspect compiled JS response payloads for library symbols (`PDFDocument`, `StandardFonts`) rather than relying solely on chunk filenames or single-directory static import scans.
- In shared Playwright page-listener helpers (`attachTrackers`), keep synchronous metadata collection inside `page.on('response')` and resolve `res.text()` / `res.body()` only inside an awaited helper method so tests reusing the listener do not hit teardown races.

## Related Issues

- [UPDATE_GOLDENS re-recorded frozen PDF references with a vacuous green](./update-goldens-self-compare-vacuous-green.md) — sibling `testing_framework` false-green defect where an invariant check passed without proving the underlying guarantee.
