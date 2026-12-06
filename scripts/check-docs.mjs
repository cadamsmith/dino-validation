#!/usr/bin/env node
// Fails when the docs disagree with the code about the built-in methods:
// the "N built-in" counts and the per-method sections in docs/methods.md.
// Run after a build (it reads dist/dv.esm.mjs).

import { readFileSync } from 'node:fs';
import dv from '../dist/dv.esm.mjs';

const read = (path) =>
  readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

const methods = dv.methods.keys();
const errors = [];

const sections = [...read('docs/methods.md').matchAll(/^## `(\w+)`/gm)].map(
  (m) => m[1].toLowerCase(),
);
for (const name of methods.filter((m) => !sections.includes(m))) {
  errors.push(`docs/methods.md has no section for "${name}"`);
}
for (const name of sections.filter((s) => !methods.includes(s))) {
  errors.push(
    `docs/methods.md documents "${name}", which is not a built-in method`,
  );
}

for (const path of ['README.md', 'docs/methods.md']) {
  for (const m of read(path).matchAll(
    /\b(\d+) (?:built-in )?(?:validation )?methods\b/g,
  )) {
    if (Number(m[1]) !== methods.length) {
      errors.push(
        `${path}: says ${m[1]} methods, the code has ${methods.length}`,
      );
    }
  }
}

if (errors.length) {
  console.error(errors.join('\n'));
  process.exit(1);
}
console.log(`Docs match the code: ${methods.length} built-in methods.`);
