import { test, expect } from './fixtures';

const PAGE = '/tests/lib/unobtrusive.html';

test.describe('unobtrusive: parsing ASP.NET markup', () => {
  test('maps data-val-* attributes to rules', async ({ page }) => {
    await page.goto(PAGE);

    const rules = await page.evaluate(() => {
      const r = (selector: string) => {
        const { __dummy__, ...rest } = dv.rules(selector);
        return { dummy: __dummy__ === true, ...rest };
      };
      return {
        name: r('#Name'),
        email: r('#Email'),
        age: r('#Age'),
        price: r('#Price'),
        code: r('#Code'),
        website: r('#Website'),
        card: r('#Card'),
        nick: r('#Nick'),
        short: r('#Short'),
        avatar: r('#Avatar'),
        acceptTerms: r('#AcceptTerms'),
        color: r('#Color'),
        birthday: r('#Birthday'),
        city: r('#Address_City'),
      };
    });

    expect(rules).toEqual({
      // maxlength comes from the HTML maxlength attribute ASP.NET also writes
      name: {
        dummy: true,
        required: true,
        maxlength: 20,
        rangelength: [3, 20],
      },
      email: { dummy: true, required: true, email: true },
      age: { dummy: true, required: true, number: true, range: [18, 120] },
      price: { dummy: true, required: true, number: true },
      code: { dummy: true, regex: '^[A-Z]{3}$' },
      website: { dummy: true, url: true },
      card: { dummy: true, creditcard: true },
      nick: { dummy: true, minlength: 2 },
      short: { dummy: true, maxlength: 5 },
      avatar: { dummy: true, extension: '.png,.jpg' },
      // non-nullable bool: data-val-required is skipped for checkboxes
      acceptTerms: { dummy: true },
      color: { dummy: true, required: true },
      // date comes from type="date"
      birthday: { dummy: true, required: true, date: true },
      city: { dummy: true, required: true },
    });
  });

  test('equalto resolves the *. model prefix to the other field', async ({
    page,
  }) => {
    await page.goto(PAGE);

    const result = await page.evaluate(() => ({
      password: dv.rules('#ConfirmPassword')['equalto']?.id,
      city: dv.rules('#Address_ConfirmCity')['equalto']?.id,
    }));

    expect(result).toEqual({ password: 'Password', city: 'Address_City' });
  });

  test('equalto whose other field is not in the form is dropped', async ({
    page,
  }) => {
    await page.goto(PAGE);

    const result = await page.evaluate(() => {
      document.body.insertAdjacentHTML(
        'beforeend',
        `<form id="missingOther">
           <input name="Name" data-val="true" data-val-required="Name is required.">
           <input name="Confirm" id="MissingConfirm" data-val="true"
             data-val-equalto="must match" data-val-equalto-other="*.Missing"></form>`,
      );
      dv.unobtrusive.parse('#missingOther');
      const v = dv.validate('#missingOther')!;
      const { __dummy__, ...rules } = dv.rules('#MissingConfirm');
      return {
        rules,
        valid: v.form(),
        messages: v.errorList.map((e) => e.message),
      };
    });

    expect(result).toEqual({
      rules: {},
      valid: false,
      messages: ['Name is required.'],
    });
  });

  test('leaves forms without data-val alone', async ({ page }) => {
    await page.goto(PAGE);

    const submitted = await page.evaluate(() => {
      const form = document.querySelector('#plainForm') as HTMLFormElement;
      const event = new SubmitEvent('submit', { cancelable: true });
      form.dispatchEvent(event);
      return !event.defaultPrevented;
    });

    expect(submitted).toBe(true);
  });
});

test.describe('unobtrusive: validating', () => {
  test('uses the messages from the attributes', async ({ page }) => {
    await page.goto(PAGE);

    const result = await page.evaluate(() => {
      const set = (selector: string, value: string) =>
        ((document.querySelector(selector) as HTMLInputElement).value = value);
      set('#Name', 'ab');
      set('#Email', 'nope');
      set('#Code', 'abc');
      set('#Age', '7');
      set('#Avatar', 'me.gif');
      set('#Password', 'secret');
      set('#ConfirmPassword', 'secrets');
      set('#Address_City', 'Paris');
      set('#Address_ConfirmCity', 'Lyon');

      dv.valid('#aspnetForm');
      const v = dv.validate('#aspnetForm')!;
      return Object.fromEntries(
        v.errorList.map((e) => [e.element.id, e.message]),
      );
    });

    expect(result).toEqual({
      Name: 'The field Name must be a string with a minimum length of 3 and a maximum length of 20.',
      Email: 'The Email field is not a valid e-mail address.',
      ConfirmPassword: "'ConfirmPassword' and 'Password' do not match.",
      Age: 'The field Age must be between 18 and 120.',
      Code: 'Three capital letters.',
      Avatar:
        'The Avatar field only accepts files with the following extensions: .png, .jpg',
      Color: 'The Color field is required.',
      Address_ConfirmCity: "'Confirm city' and 'City' do not match.",
    });
  });

  test('a valid form submits, unchecked bool checkbox included', async ({
    page,
  }) => {
    await page.goto(PAGE);

    const valid = await page.evaluate(() => {
      const set = (selector: string, value: string) =>
        ((document.querySelector(selector) as HTMLInputElement).value = value);
      set('#Name', 'Ada');
      set('#Email', 'ada@example.com');
      set('#Password', 'secret');
      set('#ConfirmPassword', 'secret');
      set('#Age', '36');
      set('#Avatar', 'ada.PNG');
      set('#Color', 'Red');
      set('#Birthday', '1815-12-10');
      set('#Address_City', 'London');
      set('#Address_ConfirmCity', 'London');
      return dv.valid('#aspnetForm');
    });

    expect(valid).toBe(true);
  });
  test('data-val-date (ASP.NET MVC 5) accepts dates new Date() parses', async ({
    page,
  }) => {
    await page.goto(PAGE);

    const result = await page.evaluate(() => {
      document.querySelector('#partial')!.innerHTML = `
        <input name="Due" id="Due" type="text" data-val="true"
          data-val-date="The field Due must be a date." />`;
      dv.unobtrusive.parse('#partial');
      const due = document.querySelector('#Due') as HTMLInputElement;

      return ['12/31/2020', '2020-12-31', 'Dec 31 2020', '', 'soon'].map(
        (value) => {
          due.value = value;
          return [value, dv.valid('#Due')];
        },
      );
    });

    expect(result).toEqual([
      ['12/31/2020', true],
      ['2020-12-31', true],
      ['Dec 31 2020', true],
      ['', true],
      ['soon', false],
    ]);
  });
});

test.describe('unobtrusive: display', () => {
  test('[Compare]: changing Password rechecks ConfirmPassword', async ({
    page,
  }) => {
    await page.goto(PAGE);

    const confirm = page.locator('#ConfirmPassword');
    const container = page.locator('[data-valmsg-for="ConfirmPassword"]');

    await page.fill('#Password', 'abc');
    await confirm.fill('abc');
    await confirm.blur();
    await expect(container).toHaveClass('field-validation-valid');

    await page.fill('#Password', 'abcd');
    await page.locator('#Password').blur();
    await expect(container).toHaveClass('field-validation-error');
    await expect(confirm).toHaveClass(/input-validation-error/);

    await confirm.fill('abcd');
    await confirm.blur();
    await expect(container).toHaveClass('field-validation-valid');
  });

  test('shows field errors in data-valmsg-for containers', async ({ page }) => {
    await page.goto(PAGE);
    await page.click('button[type="submit"]');

    const container = page.locator('[data-valmsg-for="Name"]');
    await expect(container).toHaveClass('field-validation-error');
    await expect(container).toHaveText('The Name field is required.');
    await expect(container.locator('span')).toHaveId('Name-error');
    await expect(container.locator('span')).not.toHaveClass(
      /input-validation-error/,
    );
    await expect(page.locator('#Name')).toHaveClass(/input-validation-error/);
    await expect(page.locator('#Name')).toHaveAttribute(
      'aria-describedby',
      'Name-error',
    );

    // fields without errors stay as they were
    await expect(page.locator('[data-valmsg-for="Code"]')).toHaveClass(
      'field-validation-valid',
    );
    await expect(page.locator('[data-valmsg-for="Code"]')).toBeEmpty();
  });

  test('fills the validation summary', async ({ page }) => {
    await page.goto(PAGE);
    await page.click('button[type="submit"]');

    const summary = page.locator('[data-valmsg-summary="true"]');
    await expect(summary).toHaveClass('validation-summary-errors');
    await expect(summary.locator('li')).toHaveText([
      'The Name field is required.',
      'The Email field is required.',
      'The Password field is required.',
      'The field Age must be between 18 and 120.',
      'The Color field is required.',
      'The City field is required.',
      'The Confirm city field is required.',
    ]);
  });

  test('break, fix, break again: one message at a time', async ({ page }) => {
    await page.goto(PAGE);
    await page.click('button[type="submit"]');

    const name = page.locator('#Name');
    const container = page.locator('[data-valmsg-for="Name"]');

    // validation runs on keyup, so end each change with a real key press
    const type = async (value: string) => {
      if (value === '') {
        await name.fill('x');
        await name.press('Backspace');
      } else {
        await name.fill(value.slice(0, -1));
        await name.press(value.slice(-1));
      }
    };

    await type('Ada');
    await expect(container).toHaveClass('field-validation-valid');
    await expect(container).toBeEmpty();
    await expect(name).not.toHaveClass(/input-validation-error/);
    await expect(name).toHaveClass(/valid/);

    await type('A');
    await expect(container).toHaveClass('field-validation-error');
    await expect(container.locator('span')).toHaveCount(1);
    await expect(container).toHaveText(
      'The field Name must be a string with a minimum length of 3 and a maximum length of 20.',
    );

    await type('');
    await expect(container.locator('span')).toHaveCount(1);
    await expect(container).toHaveText('The Name field is required.');

    await type('Ada');
    await expect(container).toBeEmpty();
    // no stray error elements left behind anywhere in the form
    await expect(page.locator('#aspnetForm [id="Name-error"]')).toHaveCount(0);
  });

  test('data-valmsg-replace="false" keeps the container content', async ({
    page,
  }) => {
    await page.goto(PAGE);

    const result = await page.evaluate(() => {
      const valid = dv.valid('#noReplaceForm');
      const container = document.querySelector(
        '[data-valmsg-for="Static"]',
      ) as HTMLElement;
      const form = document.querySelector('#noReplaceForm')!;
      return {
        valid,
        containerClass: container.className,
        containerHtml: container.innerHTML,
        errorElements: form.querySelectorAll('span[id$="-error"]').length,
        staticClass: document.querySelector('#Static')!.className,
        bareClass: document.querySelector('#Bare')!.className,
      };
    });

    expect(result).toEqual({
      valid: false,
      containerClass: 'field-validation-error',
      containerHtml: '*',
      errorElements: 0,
      staticClass: 'input-validation-error',
      bareClass: 'input-validation-error',
    });

    await page.fill('#Static', 'x');
    await page.locator('#Static').blur();
    await expect(page.locator('[data-valmsg-for="Static"]')).toHaveClass(
      'field-validation-valid',
    );
    await expect(page.locator('[data-valmsg-for="Static"]')).toHaveText('*');
  });

  test('form reset clears messages, summary and classes', async ({ page }) => {
    await page.goto(PAGE);
    await page.click('button[type="submit"]');
    await expect(page.locator('[data-valmsg-for="Name"]')).toHaveClass(
      'field-validation-error',
    );

    await page.evaluate(() =>
      (document.querySelector('#aspnetForm') as HTMLFormElement).reset(),
    );

    const result = await page.evaluate(() => {
      const form = document.querySelector('#aspnetForm')!;
      return {
        fieldErrors: form.querySelectorAll('.field-validation-error').length,
        filledContainers: Array.from(
          form.querySelectorAll('[data-valmsg-for]'),
        ).filter((el) => el.textContent !== '').length,
        summary: form.querySelector('[data-valmsg-summary]')!.className,
        invalidInputs: form.querySelectorAll('.input-validation-error').length,
      };
    });

    expect(result).toEqual({
      fieldErrors: 0,
      filledContainers: 0,
      summary: 'validation-summary-valid',
      invalidInputs: 0,
    });
  });
});

test.describe('unobtrusive: API', () => {
  test('classic scripts: forms are parsed before later DOMContentLoaded listeners', async ({
    page,
  }) => {
    // the usual ASP.NET layout: script tags at the end of <body>, then page
    // code that uses the validator on DOMContentLoaded (jQuery's $(fn))
    await page.route('**/classic.html', (route) =>
      route.fulfill({
        contentType: 'text/html',
        body: `<!doctype html><body>
          <form id="f"><input name="A" data-val="true" data-val-required="A is required"></form>
          <script src="/dist/dv.js"></script>
          <script src="/dist/dv.unobtrusive.js"></script>
          <script>
            document.addEventListener('DOMContentLoaded', () => {
              window.__errorClass = dv.validate('#f').settings.errorClass;
            });
          </script></body>`,
      }),
    );
    await page.goto('/classic.html');

    expect(await page.evaluate(() => (window as any).__errorClass)).toBe(
      'input-validation-error',
    );
  });

  test('parses in a later task, so code right after the script can add adapters', async ({
    page,
  }) => {
    // the page is already loaded when the scripts are added: the old code
    // parsed synchronously, before the adapter below was registered
    await page.route('**/blank.html', (route) =>
      route.fulfill({
        contentType: 'text/html',
        body: '<!doctype html><body></body>',
      }),
    );
    await page.goto('/blank.html');
    const result = await page.evaluate(async () => {
      document.body.insertAdjacentHTML(
        'beforeend',
        `<form id="lateAdapter"><input type="checkbox" name="Terms" id="LateTerms"
           data-val="true" data-val-mustbetrue="You must accept"></form>`,
      );
      const load = (src: string) =>
        new Promise((resolve) => {
          const script = document.createElement('script');
          script.src = src;
          script.onload = resolve;
          document.head.appendChild(script);
        });
      await load('/dist/dv.js');
      await load('/dist/dv.unobtrusive.js');
      // right after the script, as a later deferred script would
      dv.addMethod(
        'mustbetrue',
        ({ element }) => (element as HTMLInputElement).checked,
        'x',
      );
      dv.unobtrusive.adapters.addBool('mustbetrue');

      await new Promise((resolve) => setTimeout(resolve, 50));
      return Object.keys(dv.rules('#LateTerms'));
    });

    expect(result).toContain('mustbetrue');
  });

  test('parse() picks up content added later, even after the validator exists', async ({
    page,
  }) => {
    await page.goto(PAGE);

    const result = await page.evaluate(() => {
      const partial = document.querySelector('#partial')!;
      partial.innerHTML = `
        <input name="First" id="First" data-val="true" data-val-required="First is required." />
        <span data-valmsg-for="First" data-valmsg-replace="true"></span>`;
      dv.unobtrusive.parse('#partial');
      const first = dv.valid('#dynamicForm');

      // a second partial, loaded once the form already has a validator
      partial.insertAdjacentHTML(
        'beforeend',
        `<input name="Second" id="Second" value="ab" data-val="true"
           data-val-minlength="Second needs 3." data-val-minlength-min="3" />`,
      );
      (document.querySelector('#First') as HTMLInputElement).value = 'ok';
      dv.unobtrusive.parse('#partial');
      const v = dv.validate('#dynamicForm')!;
      const second = v.form();

      return {
        first,
        second,
        messages: v.errorList.map((e) => e.message),
      };
    });

    expect(result).toEqual({
      first: false,
      second: false,
      messages: ['Second needs 3.'],
    });
  });

  test('parseElement() replaces the rules an element had', async ({ page }) => {
    await page.goto(PAGE);

    const result = await page.evaluate(() => {
      const nick = document.querySelector('#Nick')!;
      nick.setAttribute('data-val-minlength-min', '4');
      nick.removeAttribute('data-val-minlength');
      nick.setAttribute('data-val-required', 'Nick is required.');
      dv.unobtrusive.parseElement(nick);
      const { __dummy__, ...rules } = dv.rules('#Nick');
      return rules;
    });

    expect(result).toEqual({ required: true });
  });

  test('custom adapters work like jquery.validate.unobtrusive', async ({
    page,
  }) => {
    await page.goto(PAGE);

    const result = await page.evaluate(() => {
      dv.addMethod(
        'mustbetrue',
        ({ element }) => (element as unknown as HTMLInputElement).checked,
        'Must be checked.',
      );
      dv.unobtrusive.adapters
        .addBool('mustbetrue')
        .add('evenlength', ['multiple'], (options) => {
          options.rules['minlength'] = Number(options.params['multiple']);
          options.messages['minlength'] = options.message;
        });

      const partial = document.querySelector('#partial')!;
      partial.innerHTML = `
        <input type="checkbox" name="Terms" id="Terms" value="true"
          data-val="true" data-val-mustbetrue="Accept the terms." />
        <input name="Code" id="Code2" value="a"
          data-val="true" data-val-evenlength="Too short." data-val-evenlength-multiple="2" />`;
      dv.unobtrusive.parse('#dynamicForm');

      const v = dv.validate('#dynamicForm')!;
      v.form();
      return v.errorList.map((e) => [e.element.id, e.method, e.message]);
    });

    expect(result).toEqual([
      ['Terms', 'mustbetrue', 'Accept the terms.'],
      ['Code2', 'minlength', 'Too short.'],
    ]);
  });

  test('options hooks run with the form as this', async ({ page }) => {
    await page.goto(PAGE);

    const result = await page.evaluate(() => {
      const calls: string[] = [];
      dv.unobtrusive.options.invalidHandler = function () {
        calls.push(`invalid:${this.id}`);
      };
      dv.unobtrusive.options.errorPlacement = function (_error, element) {
        calls.push(`placed:${this.id}:${element.name}`);
      };
      dv.unobtrusive.options.success = function (_labels, element) {
        calls.push(`success:${this.id}:${element.name}`);
      };

      const static_ = document.querySelector('#Static') as HTMLInputElement;
      dv.valid('#noReplaceForm');
      static_.value = 'x';
      dv.valid('#Static');
      return calls;
    });

    expect(result).toEqual([
      'invalid:noReplaceForm',
      'placed:noReplaceForm:Static',
      'placed:noReplaceForm:Bare',
      'placed:noReplaceForm:Static',
      'success:noReplaceForm:Static',
    ]);
  });
});

test('ESM build shares the core module', async ({ page }) => {
  await page.goto('/tests/lib/esm.html');

  const result = await page.evaluate(async () => {
    const form = document.querySelector('#form')!;
    const field = form.querySelector('[name="field"]')!;
    field.setAttribute('data-val', 'true');
    field.setAttribute('data-val-required', 'Field is required.');

    const path = '../../dist/dv.unobtrusive.esm.mjs';
    const unobtrusive = await import(path);
    unobtrusive.parse(form);

    const v = dv.validate('#form')!;
    return {
      valid: v.form(),
      message: v.errorList[0]?.message,
      errorClass: v.settings.errorClass,
    };
  });

  expect(result).toEqual({
    valid: false,
    message: 'Field is required.',
    errorClass: 'input-validation-error',
  });
});

test('options accepts validator settings, like $.validator.setDefaults', async ({
  page,
}) => {
  await page.goto(PAGE);

  const result = await page.evaluate(() => {
    Object.assign(dv.unobtrusive.options, {
      ignore: '',
      validClass: 'is-valid',
      escapeHtml: true,
    });

    const form = document.createElement('form');
    form.innerHTML = `
      <input type="hidden" name="Tags" data-val="true" data-val-required="<b>Pick</b> a tag." />
      <span data-valmsg-for="Tags" data-valmsg-replace="true"></span>
      <input name="Title" value="ok" data-val="true" data-val-required="Title?" />
      <div data-valmsg-summary="true"><ul></ul></div>`;
    document.body.appendChild(form);
    dv.unobtrusive.parse(form);

    const v = dv.validate(form)!;
    const valid = v.form();
    return {
      valid,
      errors: v.errorList.map((e) => e.element.name),
      message: form.querySelector('[data-valmsg-for="Tags"]')!.innerHTML,
      summary: form.querySelector('li')!.innerHTML,
      titleClass: form.querySelector('[name="Title"]')!.className,
      errorClass: v.settings.errorClass,
    };
  });

  expect(result).toEqual({
    valid: false,
    errors: ['Tags'],
    message:
      '<span id="Tags-error" class="">&lt;b&gt;Pick&lt;/b&gt; a tag.</span>',
    summary: '&lt;b&gt;Pick&lt;/b&gt; a tag.',
    titleClass: 'is-valid',
    errorClass: 'input-validation-error',
  });
});

test.describe('unobtrusive: after a server post-back', () => {
  const POSTBACK = '/tests/lib/unobtrusive-postback.html';

  test('fixing a field clears the server-rendered error', async ({ page }) => {
    await page.goto(POSTBACK);

    const name = page.locator('#Name');
    const container = page.locator('[data-valmsg-for="Name"]');
    await expect(container).toHaveText('The Name field is required.');
    await expect(name).toHaveClass(/input-validation-error/);

    await name.fill('Ada');
    await name.blur();

    await expect(container).toHaveClass('field-validation-valid');
    await expect(container).toBeEmpty();
    await expect(name).not.toHaveClass(/input-validation-error/);
  });

  test('submitting again replaces the server-rendered errors', async ({
    page,
  }) => {
    await page.goto(POSTBACK);

    await page.fill('#Age', '30');
    // blur first: fixing Age removes its message, which moves the button
    await page.locator('#Age').blur();
    await page.click('button[type="submit"]');

    // Email is still "bad": one message, from the client
    const email = page.locator('[data-valmsg-for="Email"]');
    await expect(email).toHaveText(
      'The Email field is not a valid e-mail address.',
    );
    await expect(email.locator('span')).toHaveCount(1);

    // Age was fixed
    await expect(page.locator('[data-valmsg-for="Age"]')).toBeEmpty();
    await expect(page.locator('#Age')).not.toHaveClass(
      /input-validation-error/,
    );

    await expect(page.locator('[data-valmsg-summary] li')).not.toContainText([
      'The field Age must be between 18 and 120.',
    ]);
  });
});

test.describe('unobtrusive: [Remote]', () => {
  // the fixture's UserName field: data-val-remote-url="/?action=CheckUser&controller=Users"
  // and data-val-remote-additionalfields="*.UserName,*.Email"
  async function mockCheckUser(page: import('@playwright/test').Page) {
    const requests: string[] = [];
    await page.route(
      (url) => url.searchParams.get('action') === 'CheckUser',
      async (route) => {
        const url = new URL(route.request().url());
        requests.push(`${route.request().method()} ${url.search}`);
        const name = url.searchParams.get('UserName');
        await route.fulfill({
          json:
            name === 'admin'
              ? false
              : name === 'ada'
                ? 'ada is taken. Try ada2.'
                : true,
        });
      },
    );
    return requests;
  }

  test('sends the field and its additional fields', async ({ page }) => {
    const requests = await mockCheckUser(page);
    await page.goto(PAGE);

    const valid = await page.evaluate(() => {
      (document.querySelector('#Email') as HTMLInputElement).value =
        'grace@example.com';
      (document.querySelector('#UserName') as HTMLInputElement).value = 'grace';
      return dv.validAsync('#UserName');
    });

    expect(valid).toBe(true);
    expect(requests).toEqual([
      'GET ?action=CheckUser&controller=Users&UserName=grace&Email=grace%40example.com',
    ]);
  });

  test('shows the attribute message, or the message the server sends', async ({
    page,
  }) => {
    await mockCheckUser(page);
    await page.goto(PAGE);

    const container = page.locator('[data-valmsg-for="UserName"]');
    const userName = page.locator('#UserName');

    await userName.fill('admin');
    await userName.blur();
    await expect(container).toHaveText("'UserName' is invalid.");
    await expect(container).toHaveClass('field-validation-error');
    await expect(userName).toHaveClass(/input-validation-error/);

    await userName.fill('ada');
    await userName.blur();
    await expect(container).toHaveText('ada is taken. Try ada2.');

    await userName.fill('grace');
    await userName.blur();
    await expect(container).toBeEmpty();
    await expect(container).toHaveClass('field-validation-valid');
    await expect(userName).not.toHaveClass(/input-validation-error/);
  });
});

test('data-val-date uses a culture override of date', async ({ page }) => {
  await page.goto(PAGE);

  const result = await page.evaluate(() => {
    document.body.insertAdjacentHTML(
      'beforeend',
      `<form id="dateForm"><input name="D" id="DateD" data-val="true" data-val-date="Bad date"></form>`,
    );
    dv.unobtrusive.parse('#dateForm');
    const input = document.querySelector('#DateD') as HTMLInputElement;
    const check = (value: string) => {
      input.value = value;
      return dv.valid(input);
    };

    const before = [check('12/31/2020'), check('31/12/2020')];
    const wasDefault = dv.methods.isDefault('date');
    dv.localize({
      date: ({ blank, value }) => blank || /^\d{2}\/\d{2}\/\d{4}$/.test(value),
    });
    return {
      before,
      wasDefault,
      isDefault: dv.methods.isDefault('date'),
      after: [check('31/12/2020'), check('2020-12-31')],
    };
  });

  expect(result).toEqual({
    before: [true, false],
    wasDefault: true,
    isDefault: false,
    after: [true, false],
  });
});

test('every data-valmsg-for container of a field is updated', async ({
  page,
}) => {
  await page.goto(PAGE);

  const result = await page.evaluate(() => {
    document.body.insertAdjacentHTML(
      'beforeend',
      `<form id="twoContainers">
         <input name="T" id="TwoT" data-val="true" data-val-required="T is required">
         <span id="c1" class="field-validation-valid" data-valmsg-for="T" data-valmsg-replace="true"></span>
         <span id="c2" class="field-validation-valid" data-valmsg-for="T" data-valmsg-replace="true"></span>
       </form>`,
    );
    dv.unobtrusive.parse('#twoContainers');
    const state = () =>
      ['#c1', '#c2'].map((id) => {
        const c = document.querySelector(id)!;
        return `${c.className}: ${c.textContent}`;
      });

    dv.valid('#twoContainers');
    const invalid = state();
    (document.querySelector('#TwoT') as HTMLInputElement).value = 'x';
    dv.valid('#twoContainers');
    return { invalid, valid: state() };
  });

  expect(result).toEqual({
    invalid: [
      'field-validation-error: T is required',
      'field-validation-error: T is required',
    ],
    valid: ['field-validation-valid: ', 'field-validation-valid: '],
  });
});
