#!/usr/bin/env node
// Fails when a minified browser build grows past its budget (gzip -9), so a
// size regression is caught in the pull request, not after a release.
// Run after a build. To allow growth on purpose, raise the budget below.

import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';

// Budgets in bytes. Current sizes are about 3% below these.
const BUDGETS = {
  'dist/dv.min.js': 9500,
  'dist/dv.unobtrusive.min.js': 2800,
};

let failed = false;
for (const [file, budget] of Object.entries(BUDGETS)) {
  const bytes = gzipSync(readFileSync(new URL(`../${file}`, import.meta.url)), {
    level: 9,
  }).length;
  const ok = bytes <= budget;
  failed ||= !ok;
  console.log(
    `${ok ? 'ok  ' : 'FAIL'} ${file}: ${bytes} B gzipped (budget ${budget} B)`,
  );
}

if (failed) {
  console.error('A build is over its size budget (scripts/check-size.mjs).');
  process.exit(1);
}
