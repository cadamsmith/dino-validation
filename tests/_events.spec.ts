import { test, expect } from './fixtures';

test('validate on blur', async ({ page }) => {
  await page.goto('');

  const result = await page.evaluate(() => {
    const errorFirstname = document.querySelector(
      '#errorFirstname',
    ) as HTMLElement;
    dv_testLib.hideElement(errorFirstname);

    const e = document.querySelector('#firstname') as HTMLInputElement;
    const v = dv.validate('#testForm1')!;

    function checkErrors(expected: number) {
      return v.size() === expected;
    }
    function checkLabels(expected: number) {
      return (
        v.errors().filter((el) => dv_testLib.isVisible(el)).length === expected
      );
    }
    function blur(target: HTMLElement) {
      target.dispatchEvent(new Event('focusout', { bubbles: true }));
      target.dispatchEvent(new Event('blur', { bubbles: true }));
    }

    (document.querySelector('#something') as HTMLInputElement).value = '';
    blur(e);
    const ret = [checkErrors(0), checkLabels(0)];

    e.value = 'h';
    blur(e);
    ret.push(checkErrors(1), checkLabels(1));

    e.value = 'hh';
    blur(e);
    ret.push(checkErrors(0), checkLabels(0));

    e.value = '';
    v.form();
    ret.push(checkErrors(3), checkLabels(3));

    blur(e);
    ret.push(checkErrors(1), checkLabels(3));

    e.value = 'h';
    blur(e);
    ret.push(checkErrors(1), checkLabels(3));

    e.value = 'hh';
    blur(e);
    ret.push(checkErrors(0), checkLabels(2));

    return ret;
  });

  expect(result).toEqual(Array(result.length).fill(true));
});

test('validate on keyup', async ({ page }) => {
  await page.goto('');

  const result = await page.evaluate(() => {
    const e = document.querySelector('#firstname') as HTMLInputElement;
    const v = dv.validate('#testForm1')!;

    function checkErrors(expected: number) {
      return v.size() === expected;
    }

    function keyup(target: HTMLElement) {
      target.dispatchEvent(new Event('keyup', { bubbles: true }));
    }

    keyup(e);
    const ret = [checkErrors(0)];

    e.value = 'a';
    keyup(e);
    ret.push(checkErrors(0));

    e.value = '';
    v.form();
    ret.push(checkErrors(2));

    keyup(e);
    ret.push(checkErrors(1));

    e.value = 'hh';
    keyup(e);
    ret.push(checkErrors(0));

    e.value = 'h';
    keyup(e);
    ret.push(checkErrors(1));

    e.value = 'hh';
    keyup(e);
    ret.push(checkErrors(0));

    return ret;
  });

  expect(result).toEqual(Array(result.length).fill(true));
});

test('validate on not keyup, only blur', async ({ page }) => {
  await page.goto('');

  const result = await page.evaluate(() => {
    const e = document.querySelector('#firstname') as HTMLInputElement;
    const v = dv.validate('#testForm1', { onkeyup: false })!;

    function checkErrors(expected: number) {
      return v.size() === expected;
    }

    const ret = [checkErrors(0)];

    e.value = 'a';
    e.dispatchEvent(new Event('keyup', { bubbles: true }));
    ret.push(checkErrors(0));

    e.dispatchEvent(new Event('blur', { bubbles: true }));
    e.dispatchEvent(new Event('focusout', { bubbles: true }));
    ret.push(checkErrors(1));

    return ret;
  });

  expect(result).toEqual(Array(result.length).fill(true));
});

test('validate on keyup and blur', async ({ page }) => {
  await page.goto('');

  const result = await page.evaluate(() => {
    const e = document.querySelector('#firstname') as HTMLInputElement;
    const v = dv.validate('#testForm1')!;

    function checkErrors(expected: number) {
      return v.size() === expected;
    }

    const ret = [checkErrors(0)];

    e.value = 'a';
    e.dispatchEvent(new Event('keyup', { bubbles: true }));
    ret.push(checkErrors(0));

    e.dispatchEvent(new Event('blur', { bubbles: true }));
    e.dispatchEvent(new Event('focusout', { bubbles: true }));
    ret.push(checkErrors(1));

    return ret;
  });

  expect(result).toEqual(Array(result.length).fill(true));
});

test('validate on keyup and blur (2)', async ({ page }) => {
  await page.goto('');

  const result = await page.evaluate(() => {
    const e = document.querySelector('#firstname') as HTMLInputElement;
    const v = dv.validate('#testForm1')!;

    function checkErrors(expected: number) {
      return v.size() === expected;
    }

    v.form();
    const ret = [checkErrors(2)];

    e.value = 'a';
    e.dispatchEvent(new Event('keyup', { bubbles: true }));
    ret.push(checkErrors(1));

    e.value = 'aa';
    e.dispatchEvent(new Event('keyup', { bubbles: true }));
    ret.push(checkErrors(0));

    return ret;
  });

  expect(result).toEqual(Array(result.length).fill(true));
});

test("don't revalidate the field when pressing special characters", async ({
  page,
}) => {
  await page.goto('');

  const result = await page.evaluate(() => {
    const e = document.querySelector('#firstname') as HTMLInputElement;
    const v = dv.validate('#testForm1')!;

    function checkErrors(expected: number) {
      return v.size() === expected;
    }

    function triggerKeyup(element: HTMLElement, keyCode: number) {
      const event = new KeyboardEvent('keyup', { bubbles: true, keyCode });
      element.dispatchEvent(event);
    }

    const excludedKeys = {
      Shift: 16,
      Ctrl: 17,
      Alt: 18,
      'Caps lock': 20,
      End: 35,
      Home: 36,
      'Left arrow': 37,
      'Up arrow': 38,
      'Right arrow': 39,
      'Down arrow': 40,
      Insert: 45,
      'Num lock': 144,
      'Alt GR': 225,
    };

    // To make sure there is only one error, that one of #firstname field
    e.value = '';
    (document.querySelector('#lastname') as HTMLInputElement).value =
      'something';
    (document.querySelector('#something') as HTMLInputElement).value =
      'something';

    // Validate the form
    v.form();
    const ret = [checkErrors(1)];

    e.value = 'aaa';
    Object.values(excludedKeys).forEach((code) => {
      triggerKeyup(e, code);
      ret.push(checkErrors(1));
    });

    e.value = 'aaaa';
    e.dispatchEvent(new Event('keyup', { bubbles: true }));
    ret.push(checkErrors(0));

    return ret;
  });

  expect(result).toEqual(Array(result.length).fill(true));
});

test('Validation triggered on radio and checkbox via click', async ({
  page,
}) => {
  await page.goto('');

  const result = await page.evaluate(() => {
    const form = document.querySelector('#radiocheckbox') as HTMLFormElement;
    dv.validate(form);

    const ret: any[] = [dv.valid(form)];

    const rc01 = document.querySelector('#radiocheckbox-0-1') as HTMLElement;
    const rc11 = document.querySelector('#radiocheckbox-1-1') as HTMLElement;

    rc01.click();
    rc11.click();

    ret.push(form.querySelector('input.error'));

    return ret;
  });

  expect(result).toEqual([false, null]);
});

test('validation triggered on radio.checkbox when using keyboard', async ({
  page,
}) => {
  await page.goto('');

  const result = await page.evaluate(() => {
    let triggeredEvents = 0;

    dv.validate('#form', {
      onfocusin: function () {
        triggeredEvents++;
      },
      onfocusout: function () {
        triggeredEvents++;
      },
      onkeyup: function () {
        triggeredEvents++;
      },
    });

    const events = [
      new Event('focusin', { bubbles: true }),
      new Event('focusout', { bubbles: true }),
      new Event('keyup', { bubbles: true }),
    ];

    let input = document.querySelector('#form [type="radio"]') as HTMLElement;
    for (const event of events) {
      input.dispatchEvent(event);
    }

    input = document.querySelector(
      "#form [type='checkbox']",
    ) as HTMLInputElement;
    for (const event of events) {
      input.dispatchEvent(event);
    }

    return new Promise((resolve) => {
      setTimeout(function () {
        resolve(triggeredEvents);
      });
    });
  });

  expect(result).toBe(6);
});

test('validation triggered on button', async ({ page }) => {
  await page.goto('');

  const result = await page.evaluate(() => {
    let triggeredEvents = 0;

    dv.validate('#form', {
      onfocusin: function () {
        triggeredEvents++;
      },
      onfocusout: function () {
        triggeredEvents++;
      },
      onkeyup: function () {
        triggeredEvents++;
      },
    });

    const events = [
      new Event('focusin', { bubbles: true }),
      new Event('focusout', { bubbles: true }),
      new Event('keyup', { bubbles: true }),
    ];

    const inputs = Array.from(
      document.querySelectorAll('#formButton1, #formButton2'),
    );
    for (const event of events) {
      inputs.forEach((i) => i.dispatchEvent(event));
    }

    return new Promise((resolve) => {
      setTimeout(function () {
        resolve(triggeredEvents);
      });
    });
  });

  expect(result).toBe(6);
});

test('validation triggered on radio/checkbox when using mouseclick', async ({
  page,
}) => {
  await page.goto('');

  const result = await page.evaluate(() => {
    let triggeredEvents = 0;
    dv.validate('#form', {
      onclick: function () {
        triggeredEvents++;
      },
    });

    const event = new Event('click', { bubbles: true });

    let input = document.querySelector("#form [type='radio']")!;
    input.dispatchEvent(event);

    input = document.querySelector("#form [type='checkbox']")!;
    input.dispatchEvent(event);

    return new Promise((resolve) => {
      setTimeout(function () {
        resolve(triggeredEvents);
      });
    });
  });

  expect(result).toBe(2);
});

test('calling blur on ignored element', async ({ page }) => {
  await page.goto('');

  const result = await page.evaluate(() => {
    const form = document.querySelector('#ignoredElements') as HTMLFormElement;
    const ss1 = document.getElementById('ss1');

    dv.validate(form, {
      ignore: '.ignore',
      invalidHandler: function () {
        ss1?.blur();
      },
    });

    form.dispatchEvent(new Event('submit', { cancelable: true }));
    return dv.valid(form);
  });

  expect(result).toBe(false);
});

test('an <input> without a type is validated on keyup and blur', async ({
  page,
}) => {
  await page.goto('');

  const result = await page.evaluate(() => {
    document.body.insertAdjacentHTML(
      'beforeend',
      '<form id="untyped"><input name="u" id="u" required></form>',
    );
    const v = dv.validate('#untyped')!;
    const input = document.querySelector('#u') as HTMLInputElement;
    const fire = (type: string) =>
      input.dispatchEvent(new Event(type, { bubbles: true }));

    const results: (boolean | number)[] = [v.form()];
    input.value = 'abc';
    fire('keyup');
    results.push(v.size());
    input.value = '';
    fire('focusout');
    results.push(v.size());
    return results;
  });

  expect(result).toEqual([false, 0, 1]);
});

test('a field validated on blur is revalidated on keyup (jQuery #1508)', async ({
  page,
}) => {
  await page.goto('');
  await page.evaluate(() => {
    (document.querySelector('#box2') as HTMLInputElement).value = 'something';
    dv.validate('#testForm23', {
      rules: { box1: { required: true }, box2: { required: true } },
    });
  });

  const box1 = page.locator('#box1');
  await box1.click();
  await page.keyboard.type('something');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.press('Backspace');

  await expect(box1).toHaveAttribute('aria-invalid', 'true');
  await expect(page.locator('#box1-error')).toHaveText(
    'This field is required.',
  );
});

test('equalto: leaving the other field rechecks the field', async ({
  page,
}) => {
  await page.goto('');
  await page.evaluate(() => {
    document.body.insertAdjacentHTML(
      'beforeend',
      `<form id="eqForm"><input name="pw" id="eqPw"><input name="pw2" id="eqPw2">
         <input name="other" id="eqOther"></form>`,
    );
    dv.validate('#eqForm', { rules: { pw2: { equalto: '#eqPw' } } });
  });

  // not checked yet: leaving pw doesn't validate pw2
  await page.fill('#eqPw', 'a');
  await page.locator('#eqPw').blur();
  await expect(page.locator('#eqPw2')).not.toHaveAttribute('aria-invalid');

  await page.fill('#eqPw2', 'a');
  await page.locator('#eqPw2').blur();
  await expect(page.locator('#eqPw2')).toHaveAttribute('aria-invalid', 'false');

  await page.fill('#eqPw', 'ab');
  await page.locator('#eqPw').blur();
  await expect(page.locator('#eqPw2')).toHaveAttribute('aria-invalid', 'true');
});
