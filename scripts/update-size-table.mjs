#!/usr/bin/env node
// Regenerates the size comparison table in README.md from the packages
// published on npm, so the numbers never depend on a third-party badge service.
//
// Usage: node scripts/update-size-table.mjs [--check] [--local]
//   --check  exit 1 instead of writing when the table is out of date
//   --local  measure dino-validation from the local dist/ build and
//            package.json version instead of npm (used at release time, so the
//            README shipped in the package describes the version it ships with)

import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import * as prettier from 'prettier';

const README = new URL('../README.md', import.meta.url);
const START = '<!-- size-table:start -->';
const END = '<!-- size-table:end -->';

// Minified browser build of each package, relative to the package root.
const FILES = {
  'dino-validation': 'dist/dv.min.js',
  'jquery-validation': 'dist/jquery.validate.min.js',
  jquery: 'dist/jquery.min.js',
};

const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';

function measure(name, dir) {
  const packed = JSON.parse(
    execFileSync(npm, ['pack', name, '--json', '--pack-destination', dir], {
      encoding: 'utf8',
    }),
  );
  // npm 10/11: an array. npm 12: an object keyed by package name.
  const info = Array.isArray(packed)
    ? packed[0]
    : (packed[name] ?? Object.values(packed)[0]);
  if (!info?.filename) {
    throw new Error(
      `Unexpected npm pack output for ${name}: ${JSON.stringify(packed)}`,
    );
  }
  const out = join(dir, name);
  execFileSync('mkdir', ['-p', out]);
  execFileSync('tar', ['xzf', join(dir, info.filename), '-C', out]);
  const src = readFileSync(join(out, 'package', FILES[name]));
  return { version: info.version, bytes: gzipSync(src, { level: 9 }).length };
}

const kb = (bytes) => `${(bytes / 1024).toFixed(1)} KB`;

function measureLocal() {
  const { version } = JSON.parse(
    readFileSync(new URL('../package.json', import.meta.url), 'utf8'),
  );
  const src = readFileSync(
    new URL(`../${FILES['dino-validation']}`, import.meta.url),
  );
  return { version, bytes: gzipSync(src, { level: 9 }).length };
}

const local = process.argv.includes('--local');
const dir = mkdtempSync(join(tmpdir(), 'size-table-'));
let dv, jqv, jq;
try {
  dv = local ? measureLocal() : measure('dino-validation', dir);
  jqv = measure('jquery-validation', dir);
  jq = measure('jquery', dir);
} finally {
  rmSync(dir, { recursive: true, force: true });
}

const table = [
  '| Library | Size (minified + gzipped) | Dependencies |',
  '| --- | --- | --- |',
  `| **dino-validation** ${dv.version} | **${kb(dv.bytes)}** | None ✓ |`,
  `| **jquery-validation** ${jqv.version} (+ jQuery ${jq.version}) | ${kb(jqv.bytes)} + ${kb(jq.bytes)} = **${kb(jqv.bytes + jq.bytes)}** | Requires jQuery |`,
].join('\n');

const readme = readFileSync(README, 'utf8');
const pattern = new RegExp(`${START}[\\s\\S]*?${END}`);
if (!pattern.test(readme)) {
  console.error(`README.md is missing the ${START} / ${END} markers`);
  process.exit(1);
}

const updated = await prettier.format(
  readme.replace(pattern, `${START}\n\n${table}\n\n${END}`),
  { ...(await prettier.resolveConfig(README.pathname)), parser: 'markdown' },
);

if (updated === readme) {
  console.log('Size table is up to date.');
} else if (process.argv.includes('--check')) {
  console.error('Size table is out of date. Run: npm run size:readme');
  process.exit(1);
} else {
  writeFileSync(README, updated);
  console.log('Size table updated.');
}
console.log(table);
