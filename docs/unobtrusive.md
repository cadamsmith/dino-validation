# 🦖 dino-validation: unobtrusive validation for ASP.NET

ASP.NET writes your DataAnnotations (`[Required]`, `[StringLength]`, `[Compare]`, …) into the HTML as `data-val-*` attributes. Microsoft's `jquery.validate.unobtrusive.js` reads them and sets up jQuery Validation. `dv.unobtrusive.js` does the same for dino-validation, so client-side validation keeps working without jQuery.

It works with the markup from ASP.NET Core MVC and Razor Pages tag helpers (`asp-for`, `asp-validation-for`, `asp-validation-summary`) and from ASP.NET MVC 5 HTML helpers. It uses the same adapters, CSS classes and JavaScript API as Microsoft's script.

## setup

### script tags

In `Views/Shared/_ValidationScriptsPartial.cshtml` (or `Pages/Shared/…`), replace:

```html
<script src="~/lib/jquery-validation/dist/jquery.validate.min.js"></script>
<script src="~/lib/jquery-validation-unobtrusive/dist/jquery.validate.unobtrusive.min.js"></script>
```

with:

```html
<script src="https://cdn.jsdelivr.net/npm/dino-validation@VERSION/dist/dv.min.js"></script>
<script src="https://cdn.jsdelivr.net/npm/dino-validation@VERSION/dist/dv.unobtrusive.min.js"></script>
```

That's all: forms are parsed when the DOM is ready, just as before. If nothing else on your site uses jQuery, you can also remove it from `_Layout.cshtml`.

### npm (esm)

```bash
npm install dino-validation
```

```javascript
import 'dino-validation/unobtrusive';
```

Importing it parses the page. To use the API:

```javascript
import { parse, adapters } from 'dino-validation/unobtrusive';
```

| ~gzipped                 | jQuery stack    | dino-validation |
| ------------------------ | --------------- | --------------- |
| validation + unobtrusive | 8.2 KB + 2.2 KB | 8.2 KB + 2.6 KB |
| plus jQuery              | 27.0 KB         | —               |
| **total**                | **~37 KB**      | **~11 KB**      |

## attribute support

| DataAnnotation                         | `data-val-*`                                             | dino-validation rule                                                             |
| -------------------------------------- | -------------------------------------------------------- | -------------------------------------------------------------------------------- |
| `[Required]`                           | `data-val-required`                                      | `required` (not on checkboxes, see below)                                        |
| `[StringLength]`                       | `data-val-length` (`-min`, `-max`)                       | `rangelength` / `minlength` / `maxlength`                                        |
| `[MinLength]`                          | `data-val-minlength` (`-min`)                            | `minlength`                                                                      |
| `[MaxLength]`                          | `data-val-maxlength` (`-max`)                            | `maxlength`                                                                      |
| `[Range]`                              | `data-val-range` (`-min`, `-max`)                        | `range` / `min` / `max`                                                          |
| `[RegularExpression]`                  | `data-val-regex` (`-pattern`)                            | `regex`                                                                          |
| `[Compare]`                            | `data-val-equalto` (`-other`)                            | `equalto`                                                                        |
| `[EmailAddress]`                       | `data-val-email`                                         | `email`                                                                          |
| `[Url]`                                | `data-val-url`                                           | `url`                                                                            |
| `[CreditCard]`                         | `data-val-creditcard`                                    | `creditcard`                                                                     |
| `[FileExtensions]`                     | `data-val-fileextensions` (`-extensions`)                | `extension`                                                                      |
| numeric properties (`int`, `decimal`…) | `data-val-number`                                        | `number`                                                                         |
| ASP.NET MVC 5 `DateTime`               | `data-val-date`                                          | `unobtrusivedate` (anything `new Date()` parses, as in jQuery Validation)        |
| custom attributes                      | `data-val-digits`                                        | `digits`                                                                         |
| custom attributes                      | `data-val-password` (`-min`, `-nonalphamin`, `-regex`)   | `minlength`, `nonalphamin`, `regex`                                              |
| `[Remote]`                             | `data-val-remote` (`-url`, `-type`, `-additionalfields`) | `remote`: the field and its `AdditionalFields` are sent to the action; see below |
| `[Phone]`                              | `data-val-phone`                                         | none (Microsoft's script has no adapter either)                                  |

Notes:

- The error message is always the value of `data-val-{name}`, so your server-side `ErrorMessage` and resource strings are used.
- Rules from plain HTML attributes apply too, as in jQuery Validation: ASP.NET writes `type="email"`, `type="number"`, `type="date"` and `maxlength="…"`, which add `email`, `number`, `date` and `maxlength`.
- `[Compare]` writes `data-val-equalto-other="*.Password"`. The `*.` is replaced with the field's model prefix, so `Address.ConfirmCity` is compared with `Address.City`.
- A non-nullable `bool` gets `data-val-required`, but an unchecked checkbox means `false`, which is a value. Like Microsoft's script, the `required` adapter skips checkboxes. To require a checked box, add a custom adapter (see below).
- `number` and `range` expect `.` as the decimal separator, as in jQuery Validation. For other cultures, replace the method with `dv.addMethod` or `dv.localize` (as with jQuery's `$.validator.addMethod`), or use `type="number"` inputs. The same goes for dates: replacing `date` (`dv.addMethod`, `dv.localize`, or a `methods_*` localization file) also changes `data-val-date` fields, as the classic MVC 5 culture fix does with jQuery.

### [Remote]

`[Remote("IsUserNameAvailable", "Users", AdditionalFields = nameof(Email))]` works as with jQuery: the field and its additional fields are sent to the action (GET by default, or `HttpMethod = "POST"`), which returns `Json(true)`, `Json(false)` (shows the attribute's message) or `Json("a message")`. While the request runs, the field gets the `pending` class, and a submit waits for the answer. See [`remote`](methods.md#remote).

## display

The same markup and classes as `jquery.validate.unobtrusive.js`:

| Element                                | Invalid                                           | Valid                             |
| -------------------------------------- | ------------------------------------------------- | --------------------------------- |
| the field                              | `input-validation-error`                          | `valid`                           |
| `<span data-valmsg-for="Name">`        | `field-validation-error`, holds the message       | `field-validation-valid`, emptied |
| `<div data-valmsg-summary="true"><ul>` | `validation-summary-errors`, one `<li>` per error | (until reset)                     |

- With `data-valmsg-replace="false"`, the container keeps its own content (such as `*`) and only its class changes.
- A field without a `data-valmsg-for` container shows no message of its own; it still gets the class and appears in the summary.
- Resetting the form (`<button type="reset">` or `form.reset()`) resets the validator, the summary and the containers.
- Messages are inserted as HTML, as in jQuery Validation. The browser decodes ASP.NET's attribute encoding before the message is used, so if a message can contain user input, set `escapeHtml: true` in `dv.unobtrusive.options`.

## api

Available as `dv.unobtrusive` with the script tag, or as named exports of `dino-validation/unobtrusive`.

### dv.unobtrusive.parse(selector)

Parses every element with `data-val="true"` in the selector (a CSS selector, an element or `document`) and attaches validation to their forms. Call it after adding content, for example a partial view loaded with `fetch`:

```javascript
const html = await (await fetch('/Orders/AddressPartial')).text();
document.querySelector('#address').innerHTML = html;
dv.unobtrusive.parse('#address');
```

Unlike jQuery Validation, this also works when the form already has a validator: the new rules are added to it. There is no need for the `removeData('validator')` workaround.

### dv.unobtrusive.parseElement(element, skipAttach)

Parses one element. Parsing an element again replaces its rules. With `skipAttach = true`, the form is not updated until you call `parse` on it.

### dv.unobtrusive.adapters

The list of adapters, with the same helpers as Microsoft's script. Each returns `adapters`, so calls can be chained. Register adapters before the first parse, or call `parse` again afterwards. The first parse runs on `DOMContentLoaded` when the script runs while the page loads, or in a later task if the DOM is already parsed (`defer` and module scripts, `import 'dino-validation/unobtrusive'`, scripts added later). Either way, code that runs right after the script (an inline script, a later `defer` script, or the body of the importing module) is in time, and `DOMContentLoaded` listeners the page adds afterwards see the parsed forms.

```javascript
// data-val-mustbetrue="…": the rule has no parameters
dv.addMethod(
  'mustbetrue',
  ({ element }) => element.checked,
  'Must be checked.',
);
dv.unobtrusive.adapters.addBool('mustbetrue');

// data-val-maxwords="…" data-val-maxwords-max="50": one parameter
dv.addMethod(
  'maxwords',
  ({ blank, value, param }) =>
    blank || value.trim().split(/\s+/).length <= param,
  'Please enter {0} words or fewer.',
);
dv.unobtrusive.adapters.addSingleVal('maxwords', 'max');

// anything else
dv.unobtrusive.adapters.add('daterange', ['start', 'end'], (options) => {
  options.rules['min'] = options.params.start;
  options.rules['max'] = options.params.end;
  options.messages['min'] = options.message;
  options.messages['max'] = options.message;
});
```

- `add(name, params, fn)`: `fn` receives `{ element, form, message, params, rules, messages }` and sets entries in `rules` and `messages`.
- `addBool(name, ruleName = name)`
- `addSingleVal(name, attribute = 'val', ruleName = name)`
- `addMinMax(name, minRuleName, maxRuleName, minMaxRuleName, minAttribute = 'min', maxAttribute = 'max')`

Porting an existing adapter usually means changing `$.validator.unobtrusive.adapters` to `dv.unobtrusive.adapters` and rewriting the `$.validator.addMethod` call as `dv.addMethod` (see [migrating from jquery-validation](jqv-migration.md)). Rule names are lowercase in dino-validation.

### dv.unobtrusive.options

Settings and hooks for the validators it creates. It takes the place of both `$.validator.unobtrusive.options` and `$.validator.setDefaults`: any [configuration](configuration.md) option except `rules` and `messages` can be set here. Set them before the first parse (see [adapters](#dvunobtrusiveadapters); hooks can be set at any time):

```javascript
// Bootstrap 5 styling, and validate hidden inputs behind select2/TinyMCE
Object.assign(dv.unobtrusive.options, {
  errorClass: 'is-invalid', // default 'input-validation-error'
  validClass: 'is-valid', // default 'valid'
  ignore: '', // default ':hidden'
  invalidHandler(event, validator) {
    // this is the form; event.detail is the error list
    console.log(validator.numberOfInvalids());
  },
});
```

The `errorPlacement(error, element)`, `invalidHandler(event, validator)` and `success(labels, element)` hooks are called after the built-in handling, with `this` as the form. Other function options (such as `highlight`) behave as in `dv.validate`.

If you create a form's validator yourself with `dv.validate(form, …)` before it is parsed, that validator is kept and the unobtrusive display (containers and summary) is not set up for it. Use `dv.unobtrusive.options` instead.

## differences from jquery.validate.unobtrusive

- `remote` uses `fetch`, and its answer is cached until the field or its additional fields change.
- `data-val-accept` (MIME types) has no adapter, as dino-validation has no `accept` method.
- `data-val-date` maps to `unobtrusivedate` (jQuery Validation's lenient `date`), because dino-validation's own `date` only accepts ISO dates (`yyyy-mm-dd`), which is what `type="date"` inputs give. Once `date` has been replaced, `unobtrusivedate` uses the replacement.
- `parse` adds rules to forms that already have a validator.
- Form reset also empties the message containers.
- `$(form).data('unobtrusiveValidation').validate()` → `dv.validAsync(form)` (or `dv.valid(form)`, which doesn't wait for `[Remote]` answers).
