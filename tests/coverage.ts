import type { CoverageReportOptions } from 'monocart-coverage-reports';

/**
 * Source coverage of src/, measured in Chromium on the unminified UMD builds
 * and mapped back to the TypeScript through their source maps.
 * Enabled with COVERAGE=1 (npm run test:coverage); report in coverage/.
 */
export const coverageOptions: CoverageReportOptions = {
  name: 'dino-validation coverage',
  outputDir: './coverage',
  reports: [['console-summary'], ['json-summary'], ['lcovonly'], ['html']],
  entryFilter: (entry) =>
    /\/dist\/dv(\.unobtrusive)?\.js(\?|$)/.test(entry.url),
  sourceFilter: (sourcePath) => sourcePath.includes('src/'),
};
