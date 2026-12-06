import { test as base, expect } from '@playwright/test';
import MCR from 'monocart-coverage-reports';
import { coverageOptions } from './coverage';

/**
 * The Playwright `test`, extended so that with DV_MIN=1 the test pages load
 * the minified builds (dv.min.js, dv.unobtrusive.min.js, …) in place of the
 * unminified ones. The minified builds shorten internal property names and
 * drop console warnings, so they are tested on their own (npm run test:min).
 */
export const test = base.extend<{ minifiedBuilds: void; coverage: void }>({
  // with COVERAGE=1 (Chromium only): collects V8 coverage of the dist builds
  coverage: [
    async ({ page, browserName }, use) => {
      if (!process.env['COVERAGE'] || browserName !== 'chromium') {
        await use();
        return;
      }
      await page.coverage.startJSCoverage({ resetOnNavigation: false });
      await use();
      const entries = await page.coverage.stopJSCoverage();
      await MCR(coverageOptions).add(entries);
    },
    { auto: true },
  ],

  minifiedBuilds: [
    async ({ page }, use) => {
      if (process.env['DV_MIN']) {
        await page.route(
          /\/dist\/(?![^?]*\.(?:min|esm)\.js)[^?]*\.js(\?|$)/,
          async (route) => {
            const url = new URL(route.request().url());
            url.pathname = url.pathname.replace(/\.js$/, '.min.js');
            const response = await route.fetch({ url: url.toString() });
            await route.fulfill({ response });
          },
        );
      }
      await use();
    },
    { auto: true },
  ],
});

export { expect };
