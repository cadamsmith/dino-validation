# 🦖 dino-validation: custom methods

Extend dino-validation with custom validation rules for your specific needs.

**Validator Function Signature:**

```typescript
function({ blank, value, values, length, element, param, signal }):
  boolean | Promise<boolean | string>
```

**Input Parameters:**

- `blank` (boolean): `true` if field is empty
- `value` (string): Field's value
- `values` (string[]): For radio/checkbox groups, array of selected values
- `length` (number): For text inputs, character count; for select/checkboxes/radios, number of selected/checked items
- `element` (FormControlElement): The input element
- `param` (any): Parameter passed in rule definition
- `signal` (AbortSignal): aborted when the result is no longer needed (see [async methods](#async-methods))

**Return Value:** `true` if valid, `false` if invalid, or a promise (see [async methods](#async-methods))

## async methods

A method can return a promise, for checks that need the server or other async work. The built-in [`remote`](methods.md#remote) method works this way. The promise resolves to:

- `true` (or `"true"`) when valid
- `false` when invalid, to show the method's message
- a string when invalid, to show that string as the message

A rejected promise counts as invalid, with the method's message.

While a promise is pending:

- The field gets the [`pendingClass`](configuration.md#pendingclass) (`pending`) and keeps the message it had. It is not marked valid or invalid yet.
- `dv.valid()` and `validator.form()` do not count it as an error, as in jQuery Validation. Use [`dv.validAsync()`](api-reference.md#dvvalidasyncselector) to wait for the answer.
- Submitting the form waits for it. If everything is valid when it settles, the form is submitted again, with the same submit button. Otherwise the errors are shown and the form is not submitted.
- If the field is validated again (the user types), `signal` is aborted and the result is ignored. Pass `signal` to `fetch()` so the request is cancelled too.

Results are cached per field: while the value and `param` are unchanged, the method is not called again (a failed request is retried on the next validation the user starts). Function values in `param` are called to compare it.

```javascript
dv.addMethod(
  'domainexists',
  async ({ blank, value, signal }) => {
    if (blank) return true;
    const domain = value.split('@')[1];
    const response = await fetch(`/api/domains/${domain}`, { signal });
    return response.ok || `We couldn't find ${domain}.`;
  },
  'Please use an existing email domain.',
);
```

## examples

**URL Slug Validator:**

```javascript
dv.addMethod(
  'slug',
  function ({ blank, value }) {
    // Lowercase letters, numbers, and hyphens only
    return blank || /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value);
  },
  'URL slug must contain lowercase letters, numbers, and hyphens only',
  true,
);

// Usage
dv.validate('#myForm', {
  rules: {
    permalink: { slug: true },
  },
});
```

**Username Validator:**

```javascript
dv.addMethod(
  'username',
  function ({ blank, value }) {
    // 3-20 chars, letters/numbers/_/-, must start with letter
    return blank || /^[a-zA-Z][a-zA-Z0-9_-]{2,19}$/.test(value);
  },
  'Username must start with a letter and be 3-20 characters (alphanumeric, _, -)',
  true,
);

// Usage
dv.validate('#myForm', {
  rules: {
    username: {
      required: true,
      username: true,
    },
  },
});
```

**Strong Password Validator:**

```javascript
dv.addMethod(
  'strongpassword',
  function ({ blank, value }) {
    if (blank) return true;

    const hasUppercase = /[A-Z]/.test(value);
    const hasLowercase = /[a-z]/.test(value);
    const hasNumber = /\d/.test(value);
    const hasSpecial = /[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]/.test(value);
    const isLongEnough = value.length >= 12;

    return (
      hasUppercase && hasLowercase && hasNumber && hasSpecial && isLongEnough
    );
  },
  'Password must contain uppercase, lowercase, number, special character, and be 12+ characters',
  true,
);

// Usage
dv.validate('#myForm', {
  rules: {
    password: {
      required: true,
      strongpassword: true,
    },
  },
});
```

**Greater Than Validator:**

```javascript
dv.addMethod(
  'greaterthan',
  function ({ blank, value, param }) {
    if (blank) return true;

    const otherField = document.querySelector(param);
    return parseFloat(value) > parseFloat(otherField.value);
  },
  'This value must be greater than {0}',
);

// Usage: End date after start date
dv.validate('#myForm', {
  rules: {
    startDate: { required: true, date: true },
    endDate: {
      required: true,
      date: true,
      greaterThan: '#startDate',
    },
  },
  messages: {
    endDate: {
      greaterthan: 'End date must be after start date',
    },
  },
});
```

**Date Range Validator:**

```javascript
dv.addMethod(
  'dateafter',
  function ({ blank, value, param }) {
    if (blank) return true;

    const otherDate = new Date(document.querySelector(param).value);
    return new Date(value) > otherDate;
  },
  'End date must be after start date',
);

// Usage
dv.validate('#myForm', {
  rules: {
    startDate: { required: true, date: true },
    endDate: {
      required: true,
      dateafter: '#startDate',
    },
  },
});
```

**Conditional Required (depends on another field):**

```javascript
dv.addMethod(
  'requiredif',
  function ({ value, param }) {
    const dependentField = document.querySelector(param.selector);
    const dependentValue = param.value;

    if (dependentField.value === dependentValue) {
      // This field is required
      return value.trim().length > 0;
    }
    return true; // Not required
  },
  'This field is required',
);

// Usage: "Other" details required only if category is "other"
dv.validate('#myForm', {
  rules: {
    category: { required: true },
    otherDetails: {
      requiredif: {
        selector: '#category',
        value: 'other',
      },
    },
  },
});
```
