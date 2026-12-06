import MCR from 'monocart-coverage-reports';
import { coverageOptions } from './coverage';

/** Merges the coverage that every worker collected into one report. */
export default async function globalTeardown() {
  if (!process.env['COVERAGE']) return;
  await MCR(coverageOptions).generate();
}
