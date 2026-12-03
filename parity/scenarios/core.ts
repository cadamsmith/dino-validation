import { click, type Scenario } from '../harness';

const go = '<button type="submit" id="go">Go</button>';

/** Same options for both libraries: `$('#f').validate(o)` and `dv.validate('#f', o)`. */
const validate = (options: string, before = '') => ({
  jq: `${before} $('#f').validate(${options});`,
  dv: `${before} dv.validate('#f', ${options});`,
});

export const core: Scenario[] = [
  // ---------- expected to match ----------
  {
    name: 'checkbox group: required + minlength 2',
    body: `<form id="f" action="/submit" method="post"><input type="checkbox" name="c" value="1" id="c1"><input type="checkbox" name="c" value="2" id="c2"><input type="checkbox" name="c" value="3">${go}</form>`,
    ...validate(`{ rules: { c: { required: true, minlength: 2 } } }`),
    act: async (page) => {
      await page.click('#c1');
      await click('#go')(page);
      await page.click('#c2');
    },
  },

  ...(['invalid', 'valid'] as const).map((kind) => {
    // one field per core jQuery method, filled with a value it rejects or accepts
    const fields: [string, string, string, string][] = [
      // name, rule, invalid value, valid value
      ['email', 'email: true', 'a@', 'a@b.co'],
      ['url', 'url: true', 'example', 'https://example.com'],
      ['number', 'number: true', '1.2.3', '-1,234.5'],
      ['digits', 'digits: true', '12a', '123'],
      ['iso', 'dateISO: true', '12/31/1990', '1990-12-31'],
      ['min', 'min: 5', '4', '5'],
      ['max', 'max: 5', '6', '5'],
      ['range', 'range: [1, 5]', '6', '3'],
      ['minl', 'minlength: 3', 'ab', 'abc'],
      ['maxl', 'maxlength: 3', 'abcd', 'abc'],
      ['rangel', 'rangelength: [2, 3]', 'a', 'ab'],
    ];
    const value = (f: (typeof fields)[number]) =>
      kind === 'invalid' ? f[2] : f[3];
    return {
      name: `core methods: ${kind} values`,
      body: `<form id="f" action="/submit" method="post">${fields
        .map((f) => `<input name="${f[0]}" id="${f[0]}" value="${value(f)}">`)
        .join('')}${go}</form>`,
      ...validate(
        `{ rules: { ${fields.map((f) => `${f[0]}: { ${f[1]} }`).join(', ')} } }`,
      ),
      act: click('#go'),
    };
  }),

  // ---------- known divergences ----------
  {
    name: 'conditional rule: required { depends: fn }',
    body: `<form id="f" action="/submit" method="post"><input name="a" id="a"><input type="checkbox" id="chk">${go}</form>`,
    ...validate(
      `{ rules: { a: { required: { depends: () => document.querySelector('#chk').checked } } } }`,
    ),
    act: click('#go'),
  },
  {
    name: 'conditional rule: required: function',
    body: `<form id="f" action="/submit" method="post"><input name="a" id="a"><input type="checkbox" id="chk">${go}</form>`,
    ...validate(
      `{ rules: { a: { required: () => document.querySelector('#chk').checked } } }`,
    ),
    act: click('#go'),
  },
  {
    name: 'conditional rule: required: "#chk:checked"',
    body: `<form id="f" action="/submit" method="post"><input name="a" id="a"><input type="checkbox" id="chk">${go}</form>`,
    ...validate(`{ rules: { a: { required: '#chk:checked' } } }`),
    act: click('#go'),
  },
  {
    name: 'remote listed before minlength runs last',
    body: `<form id="f" action="/submit" method="post"><input name="u" id="u">${go}</form>`,
    ...validate(`{ rules: { u: { remote: '/remote', minlength: 5 } } }`),
    act: async (page) => {
      await page.fill('#u', 'ab');
      await click('#go')(page);
    },
  },
  {
    name: 'destroy() then validate() again: only the new invalidHandler runs',
    body: `<form id="f" action="/submit" method="post"><input name="a" id="a" required>${go}</form>`,
    jq: `window.__out = []; $('#f').validate({ invalidHandler() { __out.push('old'); } }).destroy(); $('#f').validate({ invalidHandler() { __out.push('new'); } });`,
    dv: `window.__out = []; dv.validate('#f', { invalidHandler() { __out.push('old'); } }).destroy(); dv.validate('#f', { invalidHandler() { __out.push('new'); } });`,
    act: click('#go'),
  },
  {
    name: 'message {0} with a parameter containing $&',
    body: `<form id="f" action="/submit" method="post"><input name="a" id="a" value="zzz">${go}</form>`,
    // jQuery's regex method comes from unobtrusive: add a minimal one
    ...validate(
      `{ rules: { a: { regex: 'a$&b' } }, messages: { a: { regex: 'Must match {0}' } } }`,
      `if (window.jQuery) $.validator.addMethod('regex', (v, el, p) => new RegExp('^' + p + '$').test(v));`,
    ),
    act: click('#go'),
  },
  {
    name: 'blank optional field with a single rule: success not called',
    body: `<form id="f" action="/submit" method="post"><input name="a" id="a"><input name="b" id="b" required>${go}</form>`,
    jq: `window.__out = []; $('#f').validate({ rules: { a: { email: true } }, success(l, el) { __out.push($(el).attr('name')); } });`,
    dv: `window.__out = []; dv.validate('#f', { rules: { a: { email: true } }, success(l, el) { __out.push(el.name); } });`,
    act: click('#go'),
  },
  {
    name: 'form with an input named "id"',
    body: `<form id="f" action="/submit" method="post"><input name="id" value="1"><input name="username" id="username" required>${go}</form>
      <input name="email" id="email" form="f" required>`,
    ...validate(`{}`),
    act: click('#go'),
  },
  {
    name: '#1508: a field validated on blur is revalidated on keyup',
    body: `<form id="f" action="/submit" method="post"><input name="box1" id="box1"><input name="box2" id="box2" value="something">${go}</form>`,
    ...validate(
      `{ rules: { box1: { required: true }, box2: { required: true } } }`,
    ),
    act: async (page) => {
      await page.click('#box1');
      await page.keyboard.type('something');
      await page.keyboard.press('Tab');
      await page.keyboard.press('Shift+Tab');
      await page.keyboard.press('ControlOrMeta+a');
      await page.keyboard.press('Backspace');
    },
  },
  {
    name: 'message given as a function(params, element)',
    body: `<form id="f" action="/submit" method="post"><input name="a" id="a" value="ab">${go}</form>`,
    ...validate(
      `{ rules: { a: { minlength: 5 } }, messages: { a: { minlength: (p, el) => 'need ' + p + ' for ' + el.name } } }`,
    ),
    act: click('#go'),
  },
  {
    name: 'errorContainer selector matching two elements',
    body: `<div class="box" style="display:none">errors!</div><div class="box" style="display:none">errors!</div>
      <form id="f" action="/submit" method="post"><input name="a" id="a" required>${go}</form>`,
    ...validate(`{ errorContainer: '.box' }`),
    act: async (page) => {
      await click('#go')(page);
      await page.evaluate(() => {
        (window as any).__out = Array.from(
          document.querySelectorAll<HTMLElement>('.box'),
        ).map((b) => b.style.display);
      });
    },
  },
];
