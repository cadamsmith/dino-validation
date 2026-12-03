# 🦖 dino-validation: migrating from jquery-validation

If you're familiar with the jQuery Validation Plugin, transitioning to dino-validation is straightforward.

The API is intentionally similar to minimize the learning curve.

## api method mapping

| jQuery Validation                                      | dino-validation                  | Notes                                                                  |
| ------------------------------------------------------ | -------------------------------- | ---------------------------------------------------------------------- |
| `$('#form').validate(options)`                         | `dv.validate('#form', options)`  | Returns Validator instance                                             |
| `$('#form').valid()`                                   | `dv.valid('#form')`              | Returns boolean                                                        |
| `$('#field').valid()`                                  | `dv.valid('#field')`             | Returns boolean                                                        |
| `$.validator.addMethod(...)`                           | `dv.addMethod(...)`              | Add custom validators                                                  |
| `$('#field').rules('add', …)`                          | `validator.setRules(name, …)`    | Replaces the field's rules                                             |
| `$('#field').rules('remove')`                          | `validator.setRules(name, null)` | Removes all of the field's rules; to remove some, set the ones to keep |
| `$.validator.addMethod(name, …)` on an existing method | `dv.localize({ name: fn })`      | `dv.addMethod` doesn't replace an existing method                      |

## key differences

dino-validation is a partial port of jQuery Validation. Here are some differences:

**1. No jQuery Dependency**

- dino-validation uses pure vanilla JavaScript
- No jQuery chain - methods return values directly

**2. Validation Method Signature**

```javascript
// jQuery Validation
jQuery.validator.addMethod(
  'phone',
  function (value, element) {
    // automatically allows class="phone" rule usage since param not passed
    return this.optional(element) || /^\d{3}-\d{3}-\d{4}$/.test(value);
  },
  'Invalid phone format',
);

// dino-validation
dv.addMethod(
  'phone',
  function ({ blank, value, element }) {
    return blank || /^\d{3}-\d{3}-\d{4}$/.test(value);
  },
  'Invalid phone format',
  true, // explicity allow class="phone" rule usage
);
```

**3. Difference in Validation Methods**

All the built-in validation methods are the same as jquery-validation, except for the following differences:

- `date` method was not included, `dateISO` method renamed to `date`
- `step` method was not included
- `remote` uses `fetch` instead of `$.ajax`: the parameter is a URL or `{ url, type, data, headers }` (other `$.ajax` options are not supported), and the server's answer is cached per field until the value changes. See [`remote`](methods.md#remote)
- async methods return a promise instead of `"pending"`; a pending field is not marked valid, and `dv.validAsync()` waits for the answer. See [async methods](custom-methods.md#async-methods)
- additional methods moved to built-in methods: `creditcard`, `regex`, `nonalphamin`, `extension`

**4. Callback Signatures**

- `highlight(element, errorClasses, validClasses)` and `unhighlight(...)` get the classes as **arrays** (jQuery passes strings). Spread them: `element.classList.add(...errorClasses)`. Ported jQuery code that calls `classList.add(errorClass)` adds one bogus class (`a,b`) when there are several classes.
- `invalidHandler(event, validator)` gets the validator as its second argument, as in jQuery; the errors are in `event.detail`.

**5. Missing Options and API**

The following jquery-validation settings were not included:

- `normalizer` - Transform field values before validation
- `groups` - Group multiple fields into a single error message
- `focusInvalid` - enable/disable focusing of invalid elements on form submission
- `customElements` - extra selectors to validate and listen on
- `ariaDescribedByCleanup` - remove the error's id from `aria-describedby` once the field is valid

And these parts of the API:

- `contenteditable` fields are not validated (only `input`, `select` and `textarea`)
- `$.validator.setDefaults(...)`: there are no global defaults for `dv.validate`; pass the options to each call (with unobtrusive validation, use `dv.unobtrusive.options`)
- `$.validator.addClassRules(className, rules)`: `dv.addMethod(name, fn, message, true)` maps a class to one method of the same name
- `$('#field').rules('remove', 'min max')`: see the table above
- `$.validator.autoCreateRanges`
- `$.validator.format`: write `{0}` placeholders in messages, or use a [function message](error-messages.md)

## jquery.validate.unobtrusive (ASP.NET)

If you use Microsoft's `jquery.validate.unobtrusive.js`, swap it for `dv.unobtrusive.js`. See [Unobtrusive validation for ASP.NET](unobtrusive.md).

| jquery.validate.unobtrusive                 | dino-validation                                  |
| ------------------------------------------- | ------------------------------------------------ |
| `$.validator.unobtrusive.parse(selector)`   | `dv.unobtrusive.parse(selector)`                 |
| `$.validator.unobtrusive.adapters.add(...)` | `dv.unobtrusive.adapters.add(...)`               |
| `$.validator.setDefaults({ ... })`          | `Object.assign(dv.unobtrusive.options, { ... })` |
| `$.validator.unobtrusive.options = { ... }` | `Object.assign(dv.unobtrusive.options, { ... })` |
