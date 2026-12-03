import { test, expect } from '@playwright/test';
import { run, type Scenario } from './harness';
import { unobtrusive } from './scenarios/unobtrusive';
import { core } from './scenarios/core';
import { remote } from './scenarios/remote';

const groups: Record<string, Scenario[]> = { unobtrusive, core, remote };

for (const [group, scenarios] of Object.entries(groups)) {
  test.describe(group, () => {
    for (const s of scenarios) {
      const title = s.issue ? `${s.name} (#${s.issue})` : s.name;
      test(title, async ({ browser }) => {
        // a known divergence: expected to fail until the issue is fixed
        // (PARITY_SHOW_KNOWN=1 runs it as a normal test, to see the diff)
        test.fail(
          !!s.issue && !process.env['PARITY_SHOW_KNOWN'],
          `known divergence, see https://github.com/cadamsmith/dino-validation/issues/${s.issue}`,
        );

        const jq = await run(browser, 'jq', s);
        const dv = await run(browser, 'dv', s);
        expect(dv, 'dino-validation should match jQuery Validation').toEqual(
          jq,
        );
      });
    }
  });
}
