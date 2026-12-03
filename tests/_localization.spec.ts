import { test, expect } from './fixtures';

test('French localization - basic message replacement', async ({ page }) => {
  await page.goto('');

  // Load French localization after main script
  await page.addScriptTag({
    path: './dist/localization/messages_fr.js',
  });

  const result = await page.evaluate(() => {
    // Test a few key messages
    return {
      required: dv.messages.get('required'),
      email: dv.messages.get('email'),
      minlength: dv.messages.get('minlength'),
      range: dv.messages.get('range'),
    };
  });

  expect(result).toEqual({
    required: 'Ce champ est obligatoire.',
    email: 'Veuillez fournir une adresse électronique valide.',
    minlength: 'Veuillez fournir au moins {0} caractères.',
    range: 'Veuillez fournir une valeur entre {0} et {1}.',
  });
});

test('localized messages with camelCase keys (equalTo, dateISO) are used', async ({
  page,
}) => {
  await page.goto('');
  await page.addScriptTag({ path: './dist/localization/messages_fr.js' });

  const result = await page.evaluate(() => ({
    equalto: dv.messages.get('equalto'),
    equalTo: dv.messages.get('equalTo'),
    dateiso: dv.messages.get('dateiso'),
  }));

  expect(result).toEqual({
    equalto: 'Veuillez fournir encore la même valeur.',
    equalTo: 'Veuillez fournir encore la même valeur.',
    dateiso: 'Veuillez fournir une date valide (ISO).',
  });
});
