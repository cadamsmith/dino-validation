#!/usr/bin/env node
// Imports the package by name from a Node ES module, the way an SSR app or a
// Vitest/Node script would (package self-reference goes through "exports").
// Run after a build. Fails if Node can't load an ESM entry point.

import dv from 'dino-validation';
import * as unobtrusive from 'dino-validation/unobtrusive';
import 'dino-validation/dist/localization/messages_fr.esm.mjs';

if (
  typeof dv.validate !== 'function' ||
  typeof unobtrusive.parse !== 'function'
) {
  console.error('dino-validation loaded in Node ESM, but the API is missing');
  process.exit(1);
}
console.log('Node ESM import of dino-validation works.');
