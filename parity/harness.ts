/**
 * Parity harness: runs the same page and the same user actions on the jQuery
 * stack (jquery-validation + jquery.validate.unobtrusive) and on
 * dino-validation, and returns a snapshot of what the user would see.
 *
 * Pages are served from a fake origin through page.route(), so no web server
 * is needed. The jQuery stack also loads additional-methods.js, because
 * dino-validation includes creditcard, extension, etc. as built-in methods.
 */
import path from 'node:path';
import type { Browser, Page } from '@playwright/test';

export type Lib = 'jq' | 'dv';

/** Keys of the snapshot a scenario can leave out of the comparison. */
export type SnapshotKey =
  | 'fields'
  | 'messages'
  | 'summary'
  | 'labels'
  | 'aria'
  | 'errorElements'
  | 'focus'
  | 'out'
  | 'requests'
  | 'errors';

export interface Scenario {
  name: string;
  /** form markup, placed in <body> */
  body: string;
  /** load the unobtrusive script too */
  unobtrusive?: boolean;
  /** load the libraries (and the setup script) with defer */
  defer?: boolean;
  /** setup script run after the libraries, per library */
  jq?: string;
  dv?: string;
  /** user actions */
  act: (page: Page) => Promise<unknown>;
  /** JSON answer of /remote/*, or a function of the request; { status } for an HTTP error */
  remoteResponse?: unknown | ((url: URL, body: string) => unknown);
  /** delay before /remote/* answers, in ms (or a function of the request URL) */
  remoteDelay?: number | ((url: URL) => number);
  /** snapshot keys where dino-validation intentionally differs */
  ignore?: SnapshotKey[];
  /**
   * The GitHub issue tracking a known divergence. The test is expected to
   * fail until the issue is fixed; remove this when it starts passing.
   */
  issue?: number;
}

const ORIGIN = 'https://parity.test';
const root = path.resolve(__dirname, '..');
const lib = (p: string) => path.join(root, p);

const files: Record<string, string> = {
  '/jquery.js': lib('node_modules/jquery/dist/jquery.min.js'),
  '/jquery.validate.js': lib(
    'node_modules/jquery-validation/dist/jquery.validate.js',
  ),
  '/additional-methods.js': lib(
    'node_modules/jquery-validation/dist/additional-methods.js',
  ),
  '/jquery.validate.unobtrusive.js': lib(
    'node_modules/jquery-validation-unobtrusive/dist/jquery.validate.unobtrusive.js',
  ),
  '/dv.js': lib('dist/dv.js'),
  '/dv.unobtrusive.js': lib('dist/dv.unobtrusive.js'),
};

function html(which: Lib, s: Scenario): string {
  const d = s.defer ? ' defer' : '';
  const script = (src: string) => `<script src="${src}"${d}></script>`;
  const libs =
    which === 'jq'
      ? [
          '/jquery.js',
          '/jquery.validate.js',
          '/additional-methods.js',
          ...(s.unobtrusive ? ['/jquery.validate.unobtrusive.js'] : []),
        ]
      : ['/dv.js', ...(s.unobtrusive ? ['/dv.unobtrusive.js'] : [])];
  // a deferred setup script runs after the deferred libraries; an inline one can't be deferred
  const setup = s.defer
    ? '<script src="/setup.js" defer></script>'
    : `<script>${s[which] ?? ''}</script>`;
  return `<!doctype html><html><head><meta charset="utf-8"></head><body>${s.body}
${libs.map(script).join('')}${setup}</body></html>`;
}

/** What the user sees, read in the page after the actions. */
function snapshot() {
  const visible = (e: Element) =>
    !!(
      (e as HTMLElement).offsetWidth ||
      (e as HTMLElement).offsetHeight ||
      e.getClientRects().length
    );
  const controls = Array.from(
    document.querySelectorAll<HTMLInputElement>('input, select, textarea'),
  ).filter((e) => e.name && e.type !== 'hidden');
  return {
    fields: controls.map(
      (e) => `${e.name}: ${Array.from(e.classList).sort().join(' ')}`,
    ),
    messages: Array.from(
      document.querySelectorAll<HTMLElement>('[data-valmsg-for]'),
    ).map(
      (c) =>
        `${c.dataset['valmsgFor']}: ${Array.from(c.classList).sort().join(' ')}: ${c.textContent!.trim()}`,
    ),
    summary: Array.from(
      document.querySelectorAll('[data-valmsg-summary] li'),
    ).map((li) => li.textContent),
    labels: Array.from(document.querySelectorAll('label.error, span.error'))
      .filter(visible)
      .map((l) => l.textContent),
    aria: controls.map(
      (e) =>
        `${e.name}: ${e.getAttribute('aria-invalid')}: ${e.getAttribute('aria-describedby')}`,
    ),
    errorElements: Array.from(
      document.querySelectorAll<HTMLElement>('[id$="-error"]'),
    ).map(
      (e) =>
        `${e.id}: ${e.style.display === 'none' ? 'hidden' : 'shown'}: ${e.textContent}`,
    ),
    focus: (document.activeElement as HTMLInputElement | null)?.name ?? null,
    /** anything the scenario's script stored in window.__out */
    out: (window as unknown as { __out?: unknown }).__out ?? null,
  };
}

export type Snapshot = Partial<ReturnType<typeof snapshot>> & {
  submitted?: string;
  requests?: string[];
  errors?: string[];
};

/** Runs one scenario on one library in a fresh browser context. */
export async function run(
  browser: Browser,
  which: Lib,
  s: Scenario,
): Promise<Snapshot> {
  const context = await browser.newContext();
  const page = await context.newPage();
  const requests: string[] = [];
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message.split('\n')[0]!));

  await page.route(`${ORIGIN}/**`, async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const body = request.postData() ?? '';
    const file = files[url.pathname];
    if (file) {
      return route.fulfill({ path: file, contentType: 'text/javascript' });
    }
    if (url.pathname === '/setup.js') {
      return route.fulfill({
        body: s[which] ?? '',
        contentType: 'text/javascript',
      });
    }
    if (url.pathname === '/') {
      return route.fulfill({ body: html(which, s), contentType: 'text/html' });
    }
    if (url.pathname.startsWith('/remote')) {
      requests.push(
        `${request.method()} ${url.pathname}${url.search} ${body}`.trim(),
      );
      const answer =
        typeof s.remoteResponse === 'function'
          ? s.remoteResponse(url, body)
          : (s.remoteResponse ?? true);
      const delay =
        typeof s.remoteDelay === 'function'
          ? s.remoteDelay(url)
          : (s.remoteDelay ?? 0);
      if (delay) {
        await new Promise((resolve) => setTimeout(resolve, delay));
      }
      const status = (answer as { status?: number } | null)?.status;
      return route
        .fulfill(
          status
            ? { status, body: '' }
            : {
                body: JSON.stringify(answer),
                contentType: 'application/json',
              },
        )
        .catch(() => {}); // the page may have aborted the request
    }
    if (url.pathname === '/submit') {
      requests.push(`SUBMIT ${request.method()} ${body || url.search}`);
      return route.fulfill({ body: 'submitted', contentType: 'text/html' });
    }
    return route.fulfill({ status: 404, body: '' });
  });

  try {
    await page.goto(`${ORIGIN}/`);
    await page.waitForTimeout(50);
    await s.act(page);
    await page.waitForTimeout(150);
    // the form was posted: wait for the navigation, which on a slow machine
    // may not have finished yet (evaluating then fails mid-navigation)
    if (requests.some((r) => r.startsWith('SUBMIT'))) {
      await page.waitForURL('**/submit');
    }

    const result: Snapshot = page.url().endsWith('/submit')
      ? { submitted: 'yes' }
      : await page.evaluate(snapshot);
    result.requests = requests;
    result.errors = errors;
    for (const key of s.ignore ?? []) {
      delete result[key];
    }
    return result;
  } finally {
    await context.close();
  }
}

/** Clicks with element.click(), which a layout shift can't make miss. */
export const click = (selector: string) => (page: Page) =>
  page.$eval(selector, (el) => (el as HTMLElement).click());

/** An empty ASP.NET message container for a field. */
export const valmsg = (name: string) =>
  `<span data-valmsg-for="${name}" data-valmsg-replace="true" class="field-validation-valid"></span>`;

/** An ASP.NET validation summary (asp-validation-summary="All"). */
export const valsummary = `<div data-valmsg-summary="true" class="validation-summary-valid"><ul><li style="display:none"></li></ul></div>`;

/** A text input with data-val-required, and its message container. */
export const requiredInput = (name: string, extra = '') =>
  `<input type="text" name="${name}" id="${name}" data-val="true" data-val-required="${name} is required" ${extra}>${valmsg(name)}`;
