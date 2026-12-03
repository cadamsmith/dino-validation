import { click, valmsg, valsummary, type Scenario } from '../harness';

const go = '<button type="submit" id="go">Go</button>';

export const remote: Scenario[] = [
  // ---------- expected to match ----------
  {
    name: '[Remote] with a model prefix and AdditionalFields, answer is a message',
    unobtrusive: true,
    remoteResponse: 'Name taken',
    // jQuery sets aria-invalid="false" on this invalid field; dino-validation says "true"
    ignore: ['aria'],
    body: `<form action="/submit" method="post">
      <input type="text" name="Input.UserName" id="Input_UserName" data-val="true" data-val-remote="Remote says no" data-val-remote-url="/remote/check" data-val-remote-additionalfields="*.UserName,*.Email">${valmsg('Input.UserName')}
      <input type="text" name="Input.Email" id="Input_Email" value="a@b.c">
      ${go}</form>`,
    act: async (page) => {
      await page.fill('#Input_UserName', 'bob');
      await page.click('body');
      await page.waitForTimeout(200);
      await click('#go')(page);
      await page.waitForTimeout(200);
    },
  },
  {
    name: '[Remote] POST, valid answer: held submit is sent with the button value',
    unobtrusive: true,
    remoteResponse: true,
    // jQuery sends the request twice; dino-validation reuses the answer
    ignore: ['requests'],
    body: `<form action="/submit" method="post">
      <input type="text" name="UserName" id="UserName" data-val="true" data-val-remote="no" data-val-remote-url="/remote/check" data-val-remote-type="POST">${valmsg('UserName')}
      <button type="submit" id="go" name="cmd" value="save">Save</button></form>`,
    act: async (page) => {
      await page.fill('#UserName', 'bob');
      await click('#go')(page);
      await page.waitForTimeout(300);
    },
  },
  {
    name: '[Remote] held submit, invalid answer: summary and focus',
    unobtrusive: true,
    remoteResponse: 'Taken',
    remoteDelay: 200,
    // jQuery leaves aria-invalid unset here; dino-validation sets it
    ignore: ['aria'],
    body: `<form action="/submit" method="post">${valsummary}<input type="text" name="UserName" id="UserName" data-val="true" data-val-remote="no" data-val-remote-url="/remote">${valmsg('UserName')}${go}</form>`,
    act: async (page) => {
      await page.fill('#UserName', 'bob');
      await click('#go')(page);
      await page.waitForTimeout(400);
    },
  },
  {
    name: '[Remote] typing while a slow request runs: only the latest answer counts',
    unobtrusive: true,
    remoteResponse: (url: URL) =>
      url.search.includes('bobby') ? true : 'bob is taken',
    remoteDelay: (url: URL) => (url.search.includes('bobby') ? 50 : 400),
    body: `<form action="/submit" method="post"><input type="text" name="UserName" id="UserName" data-val="true" data-val-remote="no" data-val-remote-url="/remote">${valmsg('UserName')}<input type="text" name="Other" id="Other">${go}</form>`,
    act: async (page) => {
      await page.fill('#UserName', 'bob');
      await page.click('#Other');
      await page.waitForTimeout(50);
      await page.fill('#UserName', 'bobby');
      await page.click('#Other');
      await page.waitForTimeout(700);
    },
  },
  {
    name: '#2150: valid() with a pending remote still shows other errors',
    remoteDelay: 300,
    // jQuery marks the pending field valid; dino-validation waits for the answer
    ignore: ['fields'],
    body: `<form id="f" action="/submit" method="post"><input name="r" id="r" value="abc"><input name="q" id="q">${go}</form>`,
    jq: `$('#f').validate({ rules: { r: { remote: '/remote' }, q: 'required' } }); window.__out = $('#f').valid();`,
    dv: `dv.validate('#f', { rules: { r: { remote: '/remote' }, q: 'required' } }); window.__out = dv.valid('#f');`,
    act: (page) => page.waitForTimeout(50),
  },

  // ---------- known divergences ----------
  {
    name: '[Remote] message with {0} is formatted with the value',
    issue: 70,
    unobtrusive: true,
    remoteResponse: false,
    // jQuery sets aria-invalid="false" on this invalid field; dino-validation says "true"
    ignore: ['aria'],
    body: `<form action="/submit" method="post"><input type="text" name="UserName" id="UserName" data-val="true" data-val-remote="'{0}' is already taken" data-val-remote-url="/remote">${valmsg('UserName')}${go}</form>`,
    act: async (page) => {
      await page.fill('#UserName', 'bob');
      await page.click('body');
      await page.waitForTimeout(200);
    },
  },
];
