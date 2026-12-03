import { test, expect } from './fixtures';
import type { Page, Route } from '@playwright/test';

/**
 * Mocks GET/POST /check-user. The answer depends on the username:
 * "…taken" → false, "custom" → a message, "slow…" → answers after 300ms,
 * "broken" → HTTP 500, anything else → true.
 * Returns the list of requests made, as "METHOD query-or-body".
 */
async function mockServer(page: Page): Promise<string[]> {
  const requests: string[] = [];
  await page.route('**/check-user**', async (route: Route) => {
    const request = route.request();
    const url = new URL(request.url());
    const fields =
      request.method() === 'GET'
        ? url.searchParams
        : new URLSearchParams(request.postData() ?? '');
    requests.push(`${request.method()} ${fields.toString()}`);

    const username = fields.get('handle') ?? '';
    if (username.startsWith('slow')) {
      await new Promise((resolve) => setTimeout(resolve, 300));
    }
    if (username === 'broken') {
      return route.fulfill({ status: 500, body: 'oops' }).catch(() => {});
    }
    const body = username.endsWith('taken')
      ? false
      : username === 'custom'
        ? '"custom" is already taken, try "custom2".'
        : true;
    await route.fulfill({ json: body }).catch(() => {});
  });
  return requests;
}

/**
 * Adds a form with a username field validated by `remote`.
 * withData: also send the contact field's current value (a function) and 7.
 */
async function addForm(page: Page, withData = false, url = '/check-user') {
  await page.evaluate(
    ({ withData, url }) => {
      const form = document.createElement('form');
      form.id = 'remoteForm';
      form.innerHTML = `
        <input name="handle" id="handle" />
        <input name="contact" id="contact" value="a@b.c" />
        <button type="submit" name="action" value="save">Save</button>`;
      document.body.appendChild(form);
      const contact = () =>
        (document.querySelector('#contact') as HTMLInputElement).value;
      dv.validate(form, {
        rules: {
          handle: {
            remote: withData ? { url, data: { contact, fixed: 7 } } : url,
          },
        },
      });
    },
    { withData, url },
  );
}

test.describe('remote', () => {
  test('pending while the request runs, then shows the answer', async ({
    page,
  }) => {
    await mockServer(page);
    await page.goto('');
    await addForm(page);

    const result = await page.evaluate(async () => {
      const v = dv.validate('#remoteForm')!;
      const field = document.querySelector('#handle') as HTMLInputElement;

      field.value = 'taken';
      const syncResult = v.element(field as any);
      const pending = {
        count: v.pendingRequest,
        className: field.className,
      };

      await v.settled();
      return {
        syncResult,
        pending,
        after: {
          count: v.pendingRequest,
          className: field.className,
          message: document.querySelector('#handle-error')?.textContent,
          ariaInvalid: field.getAttribute('aria-invalid'),
          invalid: v.numberOfInvalids(),
        },
      };
    });

    expect(result).toEqual({
      syncResult: true,
      pending: { count: 1, className: 'pending' },
      after: {
        count: 0,
        className: 'error',
        message: 'Please fix this field.',
        ariaInvalid: 'true',
        invalid: 1,
      },
    });
  });

  test('validAsync resolves with the final answer', async ({ page }) => {
    await mockServer(page);
    await page.goto('');
    await addForm(page);

    const result = await page.evaluate(async () => {
      const field = document.querySelector('#handle') as HTMLInputElement;
      const answers: [string, boolean, string | undefined][] = [];
      for (const value of ['free', 'taken', 'custom', '']) {
        field.value = value;
        answers.push([
          value,
          await dv.validAsync('#handle'),
          document.querySelector('#handle-error')?.textContent ?? undefined,
        ]);
      }
      answers.push(['form', await dv.validAsync('#remoteForm'), undefined]);
      return answers;
    });

    expect(result).toEqual([
      ['free', true, undefined],
      ['taken', false, 'Please fix this field.'],
      ['custom', false, '"custom" is already taken, try "custom2".'],
      ['', true, ''],
      ['form', true, undefined],
    ]);
  });

  test('sends the field and data with GET, or in the body with POST', async ({
    page,
  }) => {
    const requests = await mockServer(page);
    await page.goto('');
    await addForm(page, true, '/check-user?v=1');

    await page.evaluate(async () => {
      (document.querySelector('#handle') as HTMLInputElement).value = 'ada';
      await dv.validAsync('#handle');

      const post = document.createElement('form');
      post.innerHTML = '<input name="handle" id="u2" value="bob" />';
      document.body.appendChild(post);
      dv.validate(post, {
        rules: { handle: { remote: { url: '/check-user', type: 'post' } } },
      });
      await dv.validAsync('#u2');
    });

    expect(requests).toEqual([
      'GET v=1&handle=ada&contact=a%40b.c&fixed=7',
      'POST handle=bob',
    ]);
  });

  test('asks again only when the value or data changes', async ({ page }) => {
    const requests = await mockServer(page);
    await page.goto('');
    await addForm(page, true);

    await page.evaluate(async () => {
      const field = document.querySelector('#handle') as HTMLInputElement;
      field.value = 'ada';
      await dv.validAsync('#handle');
      await dv.validAsync('#handle');
      await dv.validAsync('#remoteForm');
      (document.querySelector('#contact') as HTMLInputElement).value = 'x@y.z';
      await dv.validAsync('#handle');
      field.value = 'bob';
      await dv.validAsync('#handle');
    });

    expect(requests).toEqual([
      'GET handle=ada&contact=a%40b.c&fixed=7',
      'GET handle=ada&contact=x%40y.z&fixed=7',
      'GET handle=bob&contact=x%40y.z&fixed=7',
    ]);
  });

  test('a newer value replaces a running request', async ({ page }) => {
    await mockServer(page);
    await page.goto('');
    await addForm(page);

    const result = await page.evaluate(async () => {
      const v = dv.validate('#remoteForm')!;
      const field = document.querySelector('#handle') as HTMLInputElement;

      field.value = 'slow-and-free';
      v.element(field as any);
      field.value = 'taken';
      v.element(field as any);
      const count = v.pendingRequest;

      await v.settled();
      // let the slow response arrive too: it must be ignored
      await new Promise((resolve) => setTimeout(resolve, 500));
      return {
        count,
        message: document.querySelector('#handle-error')?.textContent,
        valid: v.numberOfInvalids() === 0,
      };
    });

    expect(result).toEqual({
      count: 1,
      message: 'Please fix this field.',
      valid: false,
    });
  });

  test('a failed request is an error, retried on the next validation', async ({
    page,
  }) => {
    const requests = await mockServer(page);
    await page.goto('');
    await addForm(page);

    const result = await page.evaluate(async () => {
      (document.querySelector('#handle') as HTMLInputElement).value = 'broken';
      const first = await dv.validAsync('#handle');
      const message = document.querySelector('#handle-error')?.textContent;
      const second = await dv.validAsync('#handle');
      return { first, message, second };
    });

    expect(result).toEqual({
      first: false,
      message: 'Please fix this field.',
      second: false,
    });
    expect(requests).toEqual(['GET handle=broken', 'GET handle=broken']);
  });

  test('resetForm() stops running requests', async ({ page }) => {
    await mockServer(page);
    await page.goto('');
    await addForm(page);

    const result = await page.evaluate(async () => {
      const v = dv.validate('#remoteForm')!;
      const field = document.querySelector('#handle') as HTMLInputElement;
      field.value = 'slow-taken';
      v.element(field as any);
      v.resetForm();
      const settled = await Promise.race([
        v.settled().then(() => true),
        new Promise((resolve) => setTimeout(() => resolve(false), 100)),
      ]);
      await new Promise((resolve) => setTimeout(resolve, 500));
      return {
        settled,
        count: v.pendingRequest,
        className: field.className,
        errors: document.querySelectorAll('#remoteForm .error').length,
      };
    });

    expect(result).toEqual({
      settled: true,
      count: 0,
      className: '',
      errors: 0,
    });
  });

  test('a blank field sends no request', async ({ page }) => {
    const requests = await mockServer(page);
    await page.goto('');
    await addForm(page);

    const valid = await page.evaluate(() => dv.validAsync('#remoteForm'));

    expect(valid).toBe(true);
    expect(requests).toEqual([]);
  });
});

test.describe('remote: submitting', () => {
  test('a submit waits for the request, then goes through', async ({
    page,
  }) => {
    const requests = await mockServer(page);
    await page.goto('');
    await page.evaluate(() => {
      (window as any).submits = [];
    });
    await addForm(page);
    await page.evaluate(() => {
      const v = dv.validate('#remoteForm')!;
      v.settings.submitHandler = (form, event) => {
        (window as any).submits.push([
          form.id,
          event.submitter?.getAttribute('value'),
          (form.querySelector('input[type="hidden"]') as HTMLInputElement)
            ?.value,
        ]);
        return false;
      };
    });

    await page.fill('#handle', 'slow-free');
    await page.click('#remoteForm button[type="submit"]');

    expect(await page.evaluate(() => (window as any).submits)).toEqual([]);
    await expect
      .poll(() => page.evaluate(() => (window as any).submits))
      .toEqual([['remoteForm', 'save', 'save']]);
    await expect(page.locator('#handle')).not.toHaveClass(/pending/);
    expect(requests).toEqual(['GET handle=slow-free']);
  });

  test('a submit waits for the request, then stops if invalid', async ({
    page,
  }) => {
    await mockServer(page);
    await page.goto('');
    await addForm(page);
    await page.evaluate(() => {
      (window as any).events = [];
      const v = dv.validate('#remoteForm')!;
      v.settings.submitHandler = () => {
        (window as any).events.push('submitted');
        return false;
      };
      document
        .querySelector('#remoteForm')!
        .addEventListener('invalid-form', () =>
          (window as any).events.push('invalid-form'),
        );
    });

    await page.fill('#handle', 'slow-taken');
    await page.click('#remoteForm button[type="submit"]');

    await expect(page.locator('#handle-error')).toHaveText(
      'Please fix this field.',
    );
    await expect
      .poll(() => page.evaluate(() => (window as any).events))
      .toEqual(['invalid-form']);
    await expect(page.locator('#handle')).toBeFocused();
  });

  test('editing the field while a submit waits drops the submit', async ({
    page,
  }) => {
    await mockServer(page);
    await page.goto('');
    await addForm(page);
    await page.evaluate(() => {
      (window as any).submits = 0;
      dv.validate('#remoteForm')!.settings.submitHandler = () => {
        (window as any).submits++;
        return false;
      };
    });

    await page.fill('#handle', 'slow-free');
    await page.click('#remoteForm button[type="submit"]');
    await page.evaluate(() => {
      const v = dv.validate('#remoteForm')!;
      const field = document.querySelector('#handle') as HTMLInputElement;
      field.value = '';
      v.element(field as any);
    });
    await page.waitForTimeout(500);

    expect(await page.evaluate(() => (window as any).submits)).toBe(0);
  });
});

test('custom async methods can return a promise of a message', async ({
  page,
}) => {
  await page.goto('');

  const result = await page.evaluate(async () => {
    dv.addMethod(
      'even',
      ({ blank, value, signal }) =>
        blank ||
        new Promise<boolean | string>((resolve) =>
          setTimeout(() => {
            if (!signal?.aborted) {
              resolve(Number(value) % 2 === 0 || `${value} is odd.`);
            }
          }, 20),
        ),
      'Must be even.',
    );

    const form = document.createElement('form');
    form.innerHTML = '<input name="n" id="n" value="3" />';
    document.body.appendChild(form);
    dv.validate(form, { rules: { n: { even: true } } });

    const odd = await dv.validAsync('#n');
    const message = document.querySelector('#n-error')?.textContent;
    (document.querySelector('#n') as HTMLInputElement).value = '4';
    const even = await dv.validAsync('#n');
    return { odd, message, even };
  });

  expect(result).toEqual({ odd: false, message: '3 is odd.', even: true });
});

test('validAsync waits for a request started while it waits', async ({
  page,
}) => {
  const requests = await mockServer(page);
  await page.goto('');
  await addForm(page);

  const result = await page.evaluate(async () => {
    const v = dv.validate('#remoteForm')!;
    const field = document.querySelector('#handle') as HTMLInputElement;
    field.value = 'slow-free';
    const answer = dv.validAsync('#handle');

    // the user changes the field before the first answer arrives
    field.value = 'slow-taken';
    v.element(field as any);

    return await answer;
  });

  expect(result).toBe(false);
  // (whether the aborted first request reaches the network depends on the browser)
  expect(requests[requests.length - 1]).toBe('GET handle=slow-taken');
});

test('rules after remote run once the server says valid', async ({ page }) => {
  await mockServer(page);
  await page.goto('');

  const result = await page.evaluate(async () => {
    const form = document.createElement('form');
    form.innerHTML = '<input name="handle" id="handle2" value="abc" />';
    document.body.appendChild(form);
    const v = dv.validate(form, {
      rules: { handle: { remote: '/check-user', minlength: 5 } },
    })!;

    v.element(form.querySelector('input') as any);
    await v.settled();
    return {
      invalid: v.numberOfInvalids(),
      message: document.querySelector('#handle2-error')?.textContent,
    };
  });

  expect(result).toEqual({
    invalid: 1,
    message: 'Please enter at least 5 characters.',
  });
});

test('validating again with the same value reuses the running request', async ({
  page,
}) => {
  await page.goto('');

  const calls = await page.evaluate(async () => {
    let calls = 0;
    dv.addMethod(
      'slowcheck',
      () => {
        calls++;
        return new Promise<boolean>((resolve) =>
          setTimeout(() => resolve(true), 50),
        );
      },
      'Nope.',
    );
    const form = document.createElement('form');
    form.innerHTML = '<input name="slow" id="slow" value="x" />';
    document.body.appendChild(form);
    const v = dv.validate(form, { rules: { slow: { slowcheck: true } } })!;

    // as on blur, then submit
    v.element(form.querySelector('input') as any);
    v.form();
    await v.settled();
    return calls;
  });

  expect(calls).toBe(1);
});

test("remote's own message is formatted with the value", async ({ page }) => {
  await mockServer(page);
  await page.goto('');
  await addForm(page, true);

  const message = await page.evaluate(async () => {
    const v = dv.validate('#remoteForm')!;
    v.setRules(
      'handle',
      { remote: '/check-user' },
      { remote: "'{0}' is already taken" },
    );
    (document.querySelector('#handle') as HTMLInputElement).value = 'bobtaken';
    await dv.validAsync('#handle');
    return v.errorList[0]?.message;
  });

  expect(message).toBe("'bobtaken' is already taken");
});
