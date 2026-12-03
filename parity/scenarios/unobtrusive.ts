import {
  click,
  requiredInput,
  valmsg,
  valsummary,
  type Scenario,
} from '../harness';

const go = '<button type="submit" id="go">Go</button>';

export const unobtrusive: Scenario[] = [
  // ---------- typical ASP.NET flows (expected to match) ----------
  {
    name: 'register form submitted empty: messages, summary, focus',
    unobtrusive: true,
    body: `<form action="/submit" method="post">${valsummary}
      <input type="email" name="Email" id="Email" data-val="true" data-val-email="Bad email" data-val-required="Email req">${valmsg('Email')}
      <input type="password" name="Password" id="Password" data-val="true" data-val-length="Pw 6-100" data-val-length-min="6" data-val-length-max="100" data-val-required="Pw req" maxlength="100">${valmsg('Password')}
      <select name="Country" id="Country" data-val="true" data-val-required="Country req"><option value="">--</option><option>US</option></select>${valmsg('Country')}
      <input type="radio" name="Plan" value="a" data-val="true" data-val-required="Plan req"><input type="radio" name="Plan" value="b">${valmsg('Plan')}
      <input type="number" name="Age" id="Age" data-val="true" data-val-number="Age num" data-val-range="Age 18-99" data-val-range-min="18" data-val-range-max="99">${valmsg('Age')}
      <input type="checkbox" name="Remember" id="Remember" value="true" data-val="true" data-val-required="rem req"><input type="hidden" name="Remember" value="false">
      ${go}</form>`,
    act: async (page) => {
      await page.fill('#Age', '5');
      await page.fill('#Password', 'abc');
      await page.click('body');
      await click('#go')(page);
    },
  },
  {
    name: 'after a submit, the field is revalidated on keyup',
    unobtrusive: true,
    body: `<form action="/submit" method="post">${valsummary}
      <input type="text" name="Name" id="Name" data-val="true" data-val-required="Name req" data-val-regex="Letters only" data-val-regex-pattern="[a-z]+">${valmsg('Name')}${go}</form>`,
    act: async (page) => {
      await click('#go')(page);
      await page.type('#Name', 'ab1');
    },
  },
  {
    name: 'blur: nothing for an untouched empty field, message for an invalid one',
    unobtrusive: true,
    body: `<form action="/submit" method="post">
      ${requiredInput('A')}
      <input type="text" name="B" id="B" data-val="true" data-val-email="B email">${valmsg('B')}${go}</form>`,
    act: async (page) => {
      await page.click('#A');
      await page.click('#B');
      await page.type('#B', 'nope');
      await page.click('body');
    },
  },
  {
    name: 'server-rendered error is cleared when the field is fixed',
    unobtrusive: true,
    body: `<form action="/submit" method="post">
      <input type="text" name="A" id="A" class="input-validation-error" data-val="true" data-val-required="A req" value="">
      <span data-valmsg-for="A" data-valmsg-replace="true" class="field-validation-error">Server says A is bad</span>${go}</form>`,
    act: async (page) => {
      await page.fill('#A', 'ok');
      await page.click('body');
    },
  },
  {
    name: 'data-valmsg-replace="false" keeps the container content',
    unobtrusive: true,
    body: `<form action="/submit" method="post">
      <input type="text" name="A" id="A" data-val="true" data-val-required="A req">
      <span data-valmsg-for="A" data-valmsg-replace="false" class="field-validation-valid">*</span>${go}</form>`,
    act: click('#go'),
  },
  {
    name: 'content added later and parsed is validated',
    unobtrusive: true,
    body: `<form id="f" action="/submit" method="post">${requiredInput('A')}<div id="more"></div>${go}</form>`,
    act: async (page) => {
      await page.evaluate(() => {
        const w = window as any;
        document.querySelector('#more')!.innerHTML =
          '<input type="text" name="B" id="B" data-val="true" data-val-required="B req"><span data-valmsg-for="B" data-valmsg-replace="true"></span>';
        if (w.jQuery) {
          // jQuery needs its known workaround to pick up new rules
          w.$('#f').removeData('validator').removeData('unobtrusiveValidation');
          w.$.validator.unobtrusive.parse('#f');
        } else {
          w.dv.unobtrusive.parse('#more');
        }
      });
      await page.fill('#A', 'x');
      await click('#go')(page);
    },
  },
  {
    name: 'valid() on a field and on the form',
    unobtrusive: true,
    body: `<form id="f" action="/submit" method="post">${requiredInput('A')}${requiredInput('B')}${go}</form>`,
    act: (page) =>
      page.evaluate(() => {
        const w = window as any;
        w.__out = w.jQuery
          ? [w.$('#A').valid(), w.$('#f').valid()]
          : [w.dv.valid('#A'), w.dv.valid('#f')];
      }),
  },
  {
    name: 'textarea with minlength and maxlength adapters',
    unobtrusive: true,
    body: `<form action="/submit" method="post"><textarea name="T" id="T" data-val="true" data-val-minlength="min 5" data-val-minlength-min="5" data-val-maxlength="max 8" data-val-maxlength-max="8"></textarea>${valmsg('T')}${go}</form>`,
    act: async (page) => {
      await page.fill('#T', 'abc');
      await click('#go')(page);
    },
  },
  {
    name: 'required multi-select',
    unobtrusive: true,
    body: `<form action="/submit" method="post"><select multiple name="M" id="M" data-val="true" data-val-required="pick"><option>a</option><option>b</option></select>${valmsg('M')}${go}</form>`,
    act: async (page) => {
      await click('#go')(page);
      await page.selectOption('#M', 'a');
    },
  },
  {
    name: 'two unobtrusive forms on one page',
    unobtrusive: true,
    body: `<form id="f1" action="/submit" method="post"><input type="text" name="A" id="A" data-val="true" data-val-required="A req">${valmsg('A')}<button id="go1">Go</button></form>
      <form id="f2" action="/submit" method="post"><input type="text" name="A" id="A2" data-val="true" data-val-required="A2 req">${valmsg('A')}<button id="go2">Go</button></form>`,
    act: click('#go1'),
  },
  {
    name: 'field with an existing aria-describedby (help text)',
    unobtrusive: true,
    body: `<form action="/submit" method="post"><input type="text" name="Email" id="Email" aria-describedby="emailHelp" data-val="true" data-val-required="Email req"><small id="emailHelp">help</small>${valmsg('Email')}${go}</form>`,
    act: async (page) => {
      await click('#go')(page);
      await page.type('#Email', 'a');
      await page.press('#Email', 'Backspace');
    },
  },
  {
    name: 'validator.showErrors() with errors from the server',
    unobtrusive: true,
    body: `<form id="f" action="/submit" method="post">${valsummary}<input type="text" name="Email" id="Email" data-val="true" data-val-required="Email req" value="a@b.c">${valmsg('Email')}${go}</form>`,
    act: (page) =>
      page.evaluate(() => {
        const w = window as any;
        const v = w.jQuery ? w.$('#f').validate() : w.dv.validate('#f');
        v.showErrors({ Email: 'Already registered' });
      }),
  },
  {
    name: 'required radio group, fixed by clicking',
    unobtrusive: true,
    body: `<form id="f" action="/submit" method="post"><input type="radio" name="Plan" id="P1" value="a" data-val="true" data-val-required="Plan req"><input type="radio" name="Plan" id="P2" value="b">${valmsg('Plan')}${go}</form>`,
    act: async (page) => {
      await click('#go')(page);
      await page.click('#P2');
    },
  },

  // ---------- known divergences ----------
  {
    name: 'formnovalidate submit button skips validation',
    issue: 59,
    unobtrusive: true,
    body: `<form action="/submit" method="post">${requiredInput('Name')}${go}
      <button type="submit" id="skip" name="cmd" value="draft" formnovalidate>Save draft</button></form>`,
    act: click('#skip'),
  },
  {
    name: 'class="cancel" submit button skips validation',
    issue: 59,
    unobtrusive: true,
    body: `<form action="/submit" method="post">${requiredInput('Name')}
      <input type="submit" id="skip" class="cancel" name="cmd" value="Cancel"></form>`,
    act: click('#skip'),
  },
  {
    name: 'ignore: [] validates hidden fields',
    issue: 56,
    unobtrusive: true,
    body: `<form action="/submit" method="post">${requiredInput('Name')}
      <input type="hidden" name="Hid" data-val="true" data-val-required="Hid is required">${valmsg('Hid')}${go}</form>`,
    jq: `$.validator.setDefaults({ ignore: [] });`,
    dv: `Object.assign(dv.unobtrusive.options, { ignore: [] });`,
    act: async (page) => {
      await page.fill('#Name', 'x');
      await click('#go')(page);
    },
  },
  {
    name: 'ignore with a compound :hidden selector',
    issue: 56,
    unobtrusive: true,
    body: `<form action="/submit" method="post">${requiredInput('Name')}
      <input type="text" name="Skip" class="skipme" data-val="true" data-val-required="Skip is required">${valmsg('Skip')}${go}</form>`,
    jq: `$.validator.setDefaults({ ignore: ':hidden, .skipme' });`,
    dv: `Object.assign(dv.unobtrusive.options, { ignore: ':hidden, .skipme' });`,
    act: click('#go'),
  },
  {
    name: 'fields inside <fieldset disabled> are not validated',
    issue: 58,
    unobtrusive: true,
    body: `<form action="/submit" method="post">${requiredInput('Name')}<fieldset disabled>${requiredInput('Later')}</fieldset>${go}</form>`,
    act: async (page) => {
      await page.fill('#Name', 'x');
      await click('#go')(page);
    },
  },
  {
    name: '[Compare]: changing Password rechecks ConfirmPassword',
    issue: 57,
    unobtrusive: true,
    // jQuery marks the target with a helper class
    ignore: ['fields'],
    body: `<form action="/submit" method="post">
      <input type="password" name="Input.Password" id="Input_Password" data-val="true" data-val-required="pw req">${valmsg('Input.Password')}
      <input type="password" name="Input.ConfirmPassword" id="Input_ConfirmPassword" data-val="true" data-val-equalto="Passwords do not match" data-val-equalto-other="*.Password">${valmsg('Input.ConfirmPassword')}
      ${go}</form>`,
    act: async (page) => {
      await page.fill('#Input_Password', 'abc');
      await page.fill('#Input_ConfirmPassword', 'abc');
      await page.click('#Input_Password');
      await page.fill('#Input_Password', 'abcd');
      await page.click('body');
    },
  },
  {
    name: '[Compare] target not in the form: rule dropped, other rules still run',
    issue: 57,
    unobtrusive: true,
    body: `<form action="/submit" method="post">${requiredInput('Name')}
      <input type="text" name="Confirm" id="Confirm" data-val="true" data-val-equalto="must match" data-val-equalto-other="*.Missing">${valmsg('Confirm')}
      ${go}</form>`,
    act: click('#go'),
  },
  {
    name: 'adapter registered by a later deferred script',
    issue: 61,
    unobtrusive: true,
    defer: true,
    body: `<form action="/submit" method="post">
      <input type="checkbox" name="Terms" id="Terms" value="true" data-val="true" data-val-mustbetrue="You must accept">${valmsg('Terms')}${go}</form>`,
    jq: `$.validator.addMethod('mustbetrue', (v, el) => el.checked); $.validator.unobtrusive.adapters.addBool('mustbetrue');`,
    dv: `dv.addMethod('mustbetrue', ({ element }) => element.checked, 'x'); dv.unobtrusive.adapters.addBool('mustbetrue');`,
    act: click('#go'),
  },
  {
    name: 'culture override of date reaches data-val-date fields',
    issue: 62,
    unobtrusive: true,
    jq: `$.validator.methods.date = function (v, el) { return this.optional(el) || /^\\d{2}\\/\\d{2}\\/\\d{4}$/.test(v); };`,
    dv: `dv.localize({ date: ({ blank, value }) => blank || /^\\d{2}\\/\\d{2}\\/\\d{4}$/.test(value) });`,
    body: `<form action="/submit" method="post"><input type="text" name="D" id="D" data-val="true" data-val-date="Bad date">${valmsg('D')}${go}</form>`,
    act: async (page) => {
      await page.fill('#D', '31/12/2020');
      await click('#go')(page);
    },
  },
  {
    name: '<input> without a type: fixing it clears the error on keyup',
    issue: 63,
    unobtrusive: true,
    body: `<form action="/submit" method="post"><input name="Name" id="Name" data-val="true" data-val-required="Name is required">${valmsg('Name')}${go}</form>`,
    act: async (page) => {
      await click('#go')(page);
      await page.type('#Name', 'abc');
    },
  },
  {
    name: 'two data-valmsg-for containers for one field',
    issue: 64,
    unobtrusive: true,
    body: `<form action="/submit" method="post">${requiredInput('Name')}${valmsg('Name')}${go}</form>`,
    act: click('#go'),
  },
  {
    name: 'unobtrusive.options.invalidHandler gets the validator',
    issue: 66,
    unobtrusive: true,
    body: `<form action="/submit" method="post">${requiredInput('Name')}${requiredInput('Other')}${go}</form>`,
    jq: `$.validator.unobtrusive.options = { invalidHandler(e, v) { window.__out = v ? v.numberOfInvalids() : 'no validator arg'; } };`,
    dv: `Object.assign(dv.unobtrusive.options, { invalidHandler(e, v) { window.__out = v ? v.numberOfInvalids() : 'no validator arg'; } });`,
    act: click('#go'),
  },
  {
    name: 'creditcard with a stray letter',
    issue: 65,
    unobtrusive: true,
    body: `<form action="/submit" method="post"><input type="text" name="Cc" id="Cc" data-val="true" data-val-creditcard="Bad card">${valmsg('Cc')}${go}</form>`,
    act: async (page) => {
      await page.fill('#Cc', '4111 1111 1111 1111x');
      await click('#go')(page);
    },
  },
  {
    name: 'overriding number with addMethod (culture fix)',
    issue: 66,
    unobtrusive: true,
    body: `<form action="/submit" method="post"><input type="text" name="Price" id="Price" data-val="true" data-val-number="Bad number">${valmsg('Price')}${go}</form>`,
    jq: `$.validator.addMethod('number', function (v, el) { return this.optional(el) || /^-?\\d+(,\\d+)?$/.test(v); });`,
    dv: `dv.addMethod('number', ({ blank, value }) => blank || /^-?\\d+(,\\d+)?$/.test(value), 'Bad number');`,
    act: async (page) => {
      await page.fill('#Price', '1,5');
      await click('#go')(page);
    },
  },
  {
    name: 'hidden input named "id" in the form',
    issue: 68,
    unobtrusive: true,
    body: `<form action="/submit" method="post"><input type="hidden" name="id" value="5">${requiredInput('Title')}${go}</form>`,
    act: click('#go'),
  },
];
