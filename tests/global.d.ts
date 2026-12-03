import type dvExport from '../dist/types/index';
import type testLib from './lib/index';
import type unobtrusiveExport from '../dist/types/unobtrusive';

declare global {
  const dv: typeof dvExport & { unobtrusive: typeof unobtrusiveExport };
  const dv_testLib: typeof testLib;
}

export {};
