import { defineConfig, devices } from '@playwright/test';

/**
 * Parity suite: dino-validation vs jquery-validation + unobtrusive.
 * Run with `npm run test:parity` (after `npm run build`).
 */
export default defineConfig({
  testDir: '.',
  fullyParallel: true,
  ...(process.env.CI ? { workers: 4 } : {}),
  reporter: 'list',
  outputDir: '../test-results/parity',
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'firefox', use: { ...devices['Desktop Firefox'] } },
    { name: 'webkit', use: { ...devices['Desktop Safari'] } },
  ],
});
