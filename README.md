# 🦖 dino-validation

[![npm version](https://img.shields.io/npm/v/dino-validation.svg)](https://www.npmjs.com/package/dino-validation)
[![bundle size](https://deno.bundlejs.com/badge?q=dino-validation)](https://bundlejs.com/?q=dino-validation)

[![CI](https://github.com/cadamsmith/dino-validation/actions/workflows/ci.yml/badge.svg)](https://github.com/cadamsmith/dino-validation/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](https://opensource.org/licenses/MIT)
[![PRs Welcome](https://img.shields.io/badge/PRs-welcome-brightgreen.svg)](CONTRIBUTING.md)
[![GitHub issues](https://img.shields.io/github/issues/cadamsmith/dino-validation)](https://github.com/cadamsmith/dino-validation/issues)

A vanilla JavaScript form validation library - no jQuery required.

This library is a partial port of the [jQuery Validation Plugin](https://github.com/jquery-validation/jquery-validation) by Jörn Zaefferer.

> **Using ASP.NET?** Swap two script tags and your DataAnnotations validation keeps working, with no jQuery. See [asp.net (unobtrusive validation)](#aspnet-unobtrusive-validation).

## features

- **18 built-in validation methods** - required, email, URL, number, date, minlength, and more
- **Significantly smaller than jQuery Validation + jQuery** - Pure vanilla JavaScript with zero dependencies
- **Declarative or programmatic API** - Define rules in HTML attributes or JavaScript
- **Zero dependencies** - No jQuery required, works everywhere
- **Modern ES6+** - ESM and UMD builds for all environments
- **Localization support** - Customize error messages/methods for any locale
- **Async validation** - Server-side checks with `remote` (or your own async methods), with submits held until the answer arrives
- **ASP.NET unobtrusive validation** - Drop-in replacement for `jquery.validate.unobtrusive.js`: reads the `data-val-*` attributes from your DataAnnotations
- **Tested against jQuery Validation itself** - A [parity suite](#tested-against-jquery-validation) runs the same forms on both libraries and compares the results

## tested against jquery-validation

Every pull request runs a [parity suite](parity/README.md): 46 scenarios, each run on **jquery-validation 1.22.1 + jquery.validate.unobtrusive 4.0.0** and then on dino-validation, in Chromium, Firefox and WebKit. For each one it compares what the user would see: field classes and `aria-*` attributes, error labels, `data-valmsg-for` messages, the validation summary, focus, `remote` requests, and whether the form submitted.

A few differences are deliberate. The suite lists them in [parity/README.md](parity/README.md#intentional-differences), and the API differences are in [migrating from jquery-validation](docs/jqv-migration.md).

## examples

Explore interactive examples to see dino-validation in action:

- 📝 **[[quick start]](https://codepen.io/cadamsmith/pen/LEZZegj)**
  Simple contact form showing the minimal setup needed to get started. Includes required fields, email validation, and custom error messages.

- 🔄 **[[jquery-validation vs dino-validation]](https://codepen.io/cadamsmith/pen/NPrxMgQ)**
  Side-by-side comparison demonstrating feature parity between jquery-validation and dino-validation. See how the same form behaves identically with both libraries.

- 📋 **[[declarative config]](https://codepen.io/cadamsmith/pen/EayyoMZ)**
  Define all validation rules using HTML data attributes - no JavaScript configuration needed. Perfect for simple forms.

- ⭐ **[[custom methods]](https://codepen.io/cadamsmith/pen/wBWWywb)**
  Extend the library's capabilities by creating custom validation methods for specific business requirements. Demonstrates an age verification method with complex date validation logic.

- 📍 **[[error placement]](https://codepen.io/cadamsmith/pen/QwEKGrj)**
  Customize where and how validation errors are displayed. Showcases six different error placement strategies: default placement, designated containers, tooltips, grid layouts, error summaries, and inline errors.

## installation

### umd (cdn)

For direct browser usage via CDN - no build tools required:

```html
<script src="https://cdn.jsdelivr.net/npm/dino-validation@1/dist/dv.min.js"></script>
<script>
  dv.validate('#myForm', {
    rules: {
      email: { required: true, email: true },
    },
  });
</script>
```

### esm (npm)

For modern build tools (Vite, webpack, Rollup, etc.):

```bash
npm install dino-validation
```

```javascript
import dv from 'dino-validation';

const validator = dv.validate('#myForm', {
  rules: {
    email: { required: true, email: true },
  },
});
```

### asp.net (unobtrusive validation)

In `_ValidationScriptsPartial.cshtml`, replace the jquery-validation and jquery-validation-unobtrusive scripts with:

```html
<script src="https://cdn.jsdelivr.net/npm/dino-validation@1/dist/dv.min.js"></script>
<script src="https://cdn.jsdelivr.net/npm/dino-validation@1/dist/dv.unobtrusive.min.js"></script>
```

Your `[Required]`, `[StringLength]`, `[Compare]`… attributes, `asp-validation-for` messages and `asp-validation-summary` work as before. See [unobtrusive validation for ASP.NET](docs/unobtrusive.md).

## size comparison

dino-validation is **significantly smaller** than the jQuery-based alternative:

<!-- size-table:start -->

| Library                                       | Size (minified + gzipped)      | Dependencies    |
| --------------------------------------------- | ------------------------------ | --------------- |
| **dino-validation** 0.4.0                     | **7.2 KB**                     | None ✓          |
| **jquery-validation** 1.22.1 (+ jQuery 4.1.0) | 8.2 KB + 27.0 KB = **35.1 KB** | Requires jQuery |

<!-- size-table:end -->

🦖 **Zero dependencies, modern vanilla JavaScript**

_Measured from each package's latest minified build on npm (`gzip -9`). Updated automatically by `npm run size:readme`._

## quick start

<details>
<summary><strong>Declarative Validation (HTML Attributes)</strong></summary>

Define validation rules directly in HTML using html attributes:

```html
<form id="contactForm">
  <div>
    <label for="email">Email:</label>
    <!-- rules: email, required -->
    <input
      type="email"
      name="email"
      id="email"
      required="true"
      placeholder="your@email.com"
    />
  </div>

  <div>
    <label for="message">Message:</label>
    <!-- rules: required, minlength -->
    <textarea
      name="message"
      id="message"
      required="true"
      minlength="10"
      placeholder="Your message (min 10 characters)"
    ></textarea>
  </div>

  <button type="submit">Send</button>
</form>

<script>
  // Initialize validator
  dv.validate('#contactForm');
</script>
```

</details>

<details>
<summary><strong>Programmatic Validation (JavaScript)</strong></summary>

Define validation rules in JavaScript for more control:

```javascript
dv.validate('#contactForm', {
  rules: {
    email: {
      required: true,
      email: true,
    },
    message: {
      required: true,
      minlength: 10,
    },
  },
  messages: {
    email: {
      required: 'Please enter your email address',
      email: 'Please enter a valid email address',
    },
    message: {
      required: 'Please enter a message',
      minlength: 'Your message must be at least 10 characters long',
    },
  },
});
```

</details>

<details>
<summary><strong>Checking Validation Status</strong></summary>

```javascript
// Check if entire form is valid
if (dv.valid('#contactForm')) {
  console.log('Form is ready to submit!');
}

// Check specific field
if (dv.valid('#email')) {
  console.log('Email is valid');
}

// Check multiple fields
if (dv.valid('#email, #message')) {
  console.log('Both fields are valid');
}

// Using element reference
const emailInput = document.getElementById('email');
if (dv.valid(emailInput)) {
  console.log('Email is valid');
}
```

</details>

## documentation

- 📚 **[[api reference]](docs/api-reference.md)**
  Core API methods (`dv.validate`, `dv.valid`, `dv.rules`, etc.)

- ✅ **[[built-in validation methods]](docs/methods.md)**
  Complete list of all 18 validation methods

- ⚙️ **[[configuration]](docs/configuration.md)**
  Configuration options

- 💬 **[[error messages]](docs/error-messages.md)**
  Customizing validation error messages

- ⭐ **[[custom validation methods]](docs/custom-methods.md)**
  Creating custom validation methods

- 🌍 **[[localization]](docs/localization.md)**
  Support for other locales across the world.

- 🟪 **[[unobtrusive validation for asp.net]](docs/unobtrusive.md)**
  Use with ASP.NET Core MVC, Razor Pages and MVC 5 `data-val-*` attributes

- 🔄 **[[migrating from jquery-validation]](docs/jqv-migration.md)**
  Differences from **jquery-validation** api

## browser support

This library targets modern evergreen browsers with ES6+ support.

The last 2 versions of the following are supported: `[Chrome, Edge, Firefox, Safari, Safari iOS, Chrome Android]`

## coming soon

The following features are planned for future releases:

- **Additional validation methods** - Port community-contributed validation methods from jQuery Validation's `additional-methods.js` dist file
- **Normalizer support** - Ability to transform/normalize field values before validation (e.g., trim whitespace, convert to lowercase)

## contributing

Contributions are welcome! Please see [CONTRIBUTING.md](CONTRIBUTING.md) for guidelines on:

- Setting up your development environment
- Making changes and running tests
- Conventions & Pull request process

## license

MIT License - See [LICENSE](LICENSE) file for details.

This library is based on the [jQuery Validation Plugin](https://github.com/jquery-validation/jquery-validation) by Jörn Zaefferer.

The unobtrusive validation file (`dv.unobtrusive.js`) is ported from [jquery-validation-unobtrusive](https://github.com/aspnet/jquery-validation-unobtrusive), Copyright (c) .NET Foundation and Contributors, released under the MIT License. See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
