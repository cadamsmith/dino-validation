#!/usr/bin/env node
// Writes a .d.mts next to each top-level declaration file in dist/types, with
// explicit .mjs extensions on relative imports. The package has no
// "type": "module", so Node reads a plain .d.ts as CommonJS: TypeScript users
// on node16/nodenext ESM would get the wrong type for `import dv from ...`.
// package.json "exports" points the "import" condition at these files.

import { readdirSync, readFileSync, writeFileSync } from 'node:fs';

const dir = new URL('../dist/types/', import.meta.url);
let count = 0;
for (const file of readdirSync(dir).filter((f) => f.endsWith('.d.ts'))) {
  const source = readFileSync(new URL(file, dir), 'utf8')
    .replace(/(from\s+')(\.\/[^']+)(')/g, '$1$2.mjs$3')
    .replace(/(import\(")(\.\/[^"]+)("\))/g, '$1$2.mjs$3')
    .replace(/\n\/\/# sourceMappingURL=.*\n?$/, '\n');
  writeFileSync(new URL(file.replace(/\.d\.ts$/, '.d.mts'), dir), source);
  count++;
}
console.log(`Wrote ${count} .d.mts files`);
