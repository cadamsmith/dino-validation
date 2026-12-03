import { test, expect } from './fixtures';
import { FormControlElement } from '../src/types';

test('addMethod', async ({ page }) => {
  await page.goto('');

  const result = await page.evaluate(() => {
    dv.addMethod(
      'hi',
      function ({ value }) {
        return value === 'hi';
      },
      'hi me too',
    );

    const method = dv.methods.get('hi')!;
    const e = document.querySelector('#text1') as FormControlElement;

    const input = () => ({
      blank: !!e.value,
      value: e.value,
      values: [e.value],
      length: e.value.length,
      element: e,
      param: undefined,
    });

    const ret: any[] = [method(input())];

    e.value = 'hi';
    ret.push(method(input()), dv.messages.get('hi'));

    return ret;
  });

  expect(result).toEqual([false, true, 'hi me too']);
});

test('addMethod2', async ({ page }) => {
  await page.goto('');

  const result = await page.evaluate(() => {
    const ret = [];

    dv.addMethod(
      'complicatedpassword',
      function ({ blank, value }) {
        return (
          blank || (value !== null && /\D/.test(value) && /\d/.test(value))
        );
      },
      'Your password must contain at least one number and one letter',
    );

    const v = dv.validate('#form', {
      rules: {
        action: { complicatedpassword: true },
      },
    })!;

    const e = document.querySelector('#text1') as FormControlElement;
    e.value = '';

    ret.push(v.element(e), v.size());
    e.value = 'ko';
    ret.push(v.element(e));
    e.value = 'ko1';
    ret.push(v.element(e));

    return ret;
  });

  expect(result).toEqual([true, 0, false, true]);
});

test('addMethod replaces an existing method, as jQuery does', async ({
  page,
}) => {
  await page.goto('');

  const result = await page.evaluate(() => {
    document.body.insertAdjacentHTML(
      'beforeend',
      '<form id="overrideForm"><input name="price" id="overridePrice" value="1,5"></form>',
    );
    const v = dv.validate('#overrideForm', {
      rules: { price: { number: true } },
    })!;
    const before = v.form();

    // a culture fix: decimal comma, no message (keeps the existing one)
    dv.addMethod(
      'number',
      ({ blank, value }) => blank || /^-?\d+(,\d+)?$/.test(value),
    );
    const after = v.form();

    const input = document.querySelector('#overridePrice') as HTMLInputElement;
    input.value = '1.5';
    v.form();
    const message = v.errorList[0]?.message;

    dv.addMethod('number', () => false, 'Custom number message');
    v.form();

    return {
      before,
      after,
      message,
      isDefault: dv.methods.isDefault('number'),
      newMessage: v.errorList[0]?.message,
    };
  });

  expect(result).toEqual({
    before: false,
    after: true,
    message: 'Please enter a valid number.',
    isDefault: false,
    newMessage: 'Custom number message',
  });
});
