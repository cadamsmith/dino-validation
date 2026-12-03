# parity suite (temporary)

Checks that dino-validation behaves like **jquery-validation 1.22.1 + jquery.validate.unobtrusive 4.0.0**, so ASP.NET apps can switch with as few surprises as possible.

Each scenario is a small page plus a few user actions. The suite runs it twice, once on the jQuery stack and once on dino-validation, and compares what the user would see:

- field classes and `aria-*`
- `data-valmsg-for` containers and the validation summary
- error labels
- focus
- requests to `/remote` and whether the form was submitted
- uncaught errors

```bash
npm run build          # the suite loads dist/
npm run test:parity    # Chromium, Firefox and WebKit
npx playwright test -c parity/playwright.config.ts --project=chromium --grep "Compare"
```

## known divergences

A scenario with `issue: N` is a known divergence, tracked in that GitHub issue. Playwright's `test.fail()` expects it to fail, so the suite stays green.

When you fix the issue, its scenario starts passing, and Playwright reports it as failed ("expected to fail, but passed"). Remove `issue` from the scenario in the same PR.

To see the current diff of the known divergences:

```bash
PARITY_SHOW_KNOWN=1 npx playwright test -c parity/playwright.config.ts --project=chromium --grep "#[0-9]"
```

## intentional differences

Where dino-validation differs on purpose, the scenario leaves that part out of the comparison with `ignore: [...]` and a comment:

- **`[Remote]` request counts:** jQuery sends a request again for a submit it was holding; dino-validation reuses the answer.
- **Fields waiting for a `[Remote]` answer:** jQuery marks them `valid` early; dino-validation waits for the answer.
- **`aria-invalid` on a field the server rejected:** jQuery leaves it `false` or unset; dino-validation sets `true`.

Documented differences (`docs/jqv-migration.md`, `docs/unobtrusive.md`) have no scenarios. Examples: resetting the form empties the message containers, and `focusInvalid` and `groups` are missing.

## adding a scenario

Add it to `scenarios/unobtrusive.ts`, `core.ts` or `remote.ts`. The harness is in `harness.ts`: it serves the page from a fake origin through `page.route()`, and the reference libraries come from the `jquery`, `jquery-validation` and `jquery-validation-unobtrusive` devDependencies.

## removing the suite

1. Delete `parity/`.
2. Remove the `test:parity` script and the `jquery`, `jquery-validation` and `jquery-validation-unobtrusive` devDependencies from `package.json`.
3. Remove the `parity` job, and its entry in `ci-passed`, from `.github/workflows/ci.yml`.
