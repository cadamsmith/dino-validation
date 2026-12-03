/**
 * @fileoverview Unobtrusive validation for dino-validation.
 *
 * Reads the `data-val-*` attributes that ASP.NET (Core MVC, Razor Pages,
 * MVC 5) writes for DataAnnotations, and turns them into dino-validation
 * rules and messages. It follows Microsoft's jquery.validate.unobtrusive.js:
 * the same adapters, display conventions (`data-valmsg-for`,
 * `data-valmsg-summary`, `field-validation-*`, `validation-summary-*`,
 * `input-validation-error`) and the same `adapters.add/addBool/addSingleVal/addMinMax` API.
 *
 * Load it after dino-validation. Forms are parsed automatically on
 * DOMContentLoaded, or in a later task if the DOM is already parsed (defer
 * and module scripts), so adapters and options set by code that runs right
 * after it still apply; call `dv.unobtrusive.parse(selector)` for content
 * added later.
 *
 * Ported from jquery-validation-unobtrusive
 * (https://github.com/aspnet/jquery-validation-unobtrusive),
 * Copyright (c) .NET Foundation and Contributors, MIT License
 * (see THIRD_PARTY_NOTICES.md). Changed: rewritten without jQuery for
 * dino-validation, as described in docs/unobtrusive.md.
 */

import { validate, methods, messages } from './index';
import { escapeCssMeta } from './helpers';
import type { Validator } from './validator';
import type {
  FormControlElement,
  ValidationError,
  ValidationRuleset,
  ValidatorSettings,
} from './types';

/** What an adapter receives for one `data-val-{name}` attribute on one element. */
export interface AdapterOptions {
  /** the element being parsed */
  element: FormControlElement;
  /** the form the element belongs to */
  form: HTMLFormElement;
  /** the error message, i.e. the value of `data-val-{name}` */
  message: string;
  /** values of `data-val-{name}-{param}`, undefined when absent */
  params: Record<string, string | undefined>;
  /** the element's rules: add rule name → parameter */
  rules: ValidationRuleset;
  /** the element's messages: add rule name → message */
  messages: Record<string, string>;
}

export interface Adapter {
  name: string;
  params: string[];
  adapt: (options: AdapterOptions) => void;
}

/** Settings for the validators it creates, as with `$.validator.setDefaults`. */
type ValidatorDefaults = Partial<
  Omit<
    ValidatorSettings,
    'rules' | 'messages' | 'errorPlacement' | 'invalidHandler' | 'success'
  >
>;

export interface UnobtrusiveOptions extends ValidatorDefaults {
  /** class for invalid fields and new error elements (default `input-validation-error`) */
  errorClass?: string;
  /** tag of new error elements (default `span`) */
  errorElement?: string;
  /** called after the built-in placement, with `this` as the form */
  errorPlacement?: (
    this: HTMLFormElement,
    error: HTMLElement,
    element: FormControlElement,
  ) => void;
  /** called after the summary is updated, with `this` as the form */
  invalidHandler?: (
    this: HTMLFormElement,
    event: CustomEvent<ValidationError[]>,
    validator: Validator,
  ) => void;
  /** called after a field's message is cleared, with `this` as the form */
  success?: (
    this: HTMLFormElement,
    labels: HTMLElement[],
    element: FormControlElement,
  ) => void;
}

export type Adapters = Adapter[] & {
  /**
   * Adds an adapter for `data-val-{adapterName}`.
   * @param adapterName - name after `data-val-`
   * @param params - names of `data-val-{adapterName}-{param}` attributes to read
   * @param fn - sets rules and messages from the attributes
   */
  add(
    adapterName: string,
    params: string[] | ((options: AdapterOptions) => void),
    fn?: (options: AdapterOptions) => void,
  ): Adapters;
  /** Adds an adapter that sets a rule to `true` (rule name defaults to the adapter name). */
  addBool(adapterName: string, ruleName?: string): Adapters;
  /** Adds an adapter that sets a rule from one param (default param name `val`). */
  addSingleVal(
    adapterName: string,
    attribute?: string,
    ruleName?: string,
  ): Adapters;
  /** Adds an adapter that sets a min rule, a max rule, or a [min, max] rule. */
  addMinMax(
    adapterName: string,
    minRuleName: string | undefined,
    maxRuleName: string | undefined,
    minMaxRuleName?: string,
    minAttribute?: string,
    maxAttribute?: string,
  ): Adapters;
};

interface FormInfo {
  rules: Record<string, ValidationRuleset>;
  messages: Record<string, Record<string, string>>;
  attached: boolean;
}

const formInfos = new WeakMap<HTMLFormElement, FormInfo>();

/** The message containers (`data-valmsg-for`) of each error element. */
const errorContainers = new WeakMap<HTMLElement, HTMLElement[]>();

/**
 * Settings for the validators it creates (any dino-validation option except
 * rules and messages) and hooks. Set them before the first parse (on
 * DOMContentLoaded, or in a later task if the DOM is already parsed) to affect
 * it; the hooks can be set at any time.
 */
export const options: UnobtrusiveOptions = {};

/** Rule that never fails: keeps fields with `data-val="true"` but no adapters in the form's elements. */
methods.set('__dummy__', () => true);

/**
 * The rule for `data-val-date`. By default jQuery Validation's `date`:
 * anything `new Date()` can parse, such as "12/31/2020", which ASP.NET MVC 5
 * writes for DateTime fields. dino-validation's own `date` only accepts ISO
 * dates. If `date` has been replaced for a culture (`dv.localize({ date })`,
 * or a `methods_*` localization), that one is used, as with jQuery.
 */
methods.set('unobtrusivedate', (input) => {
  const date = methods.get('date');
  if (date && !methods.isDefault('date')) {
    return date(input);
  }
  return input.blank || !/Invalid|NaN/.test(new Date(input.value).toString());
});
messages.set('unobtrusivedate', 'Please enter a valid date.');

function setValidationValues(
  opts: AdapterOptions,
  ruleName: string,
  value: unknown,
): void {
  const rule = ruleName.toLowerCase();
  opts.rules[rule] = value;
  if (opts.message) {
    opts.messages[rule] = opts.message;
  }
}

function splitAndTrim(value: string): string[] {
  return value
    .replace(/^\s+|\s+$/g, '')
    .split(/\s*,\s*/g)
    .filter(Boolean);
}

/** `Address.City` → `Address.` */
function getModelPrefix(fieldName: string): string {
  return fieldName.substring(0, fieldName.lastIndexOf('.') + 1);
}

/** `*.City` with prefix `Address.` → `Address.City` */
function appendModelPrefix(value: string, prefix: string): string {
  return value.indexOf('*.') === 0 ? value.replace('*.', prefix) : value;
}

/** Whether a `data-valmsg-replace` container should hold the error message. */
function shouldReplace(container: HTMLElement): boolean {
  const value = container.getAttribute('data-valmsg-replace');
  return !!value && value.trim().toLowerCase() !== 'false';
}

function findInForm(form: HTMLFormElement, selector: string): HTMLElement[] {
  return Array.from(form.querySelectorAll<HTMLElement>(selector));
}

function onError(
  form: HTMLFormElement,
  error: HTMLElement,
  input: FormControlElement,
  errorClasses: string[],
): void {
  // a field can have several containers (e.g. inline and in a tooltip)
  const containers = findInForm(
    form,
    `[data-valmsg-for='${escapeCssMeta(input.name)}']`,
  );

  containers.forEach((container) => {
    container.classList.remove('field-validation-valid');
    container.classList.add('field-validation-error');
  });
  if (containers.length) {
    errorContainers.set(error, containers);
  }

  // like jQuery, the first container's data-valmsg-replace decides; the
  // others get a copy of the error
  if (containers[0] && shouldReplace(containers[0])) {
    error.classList.remove(...errorClasses);
    containers.forEach((container, i) => {
      container.innerHTML = '';
      container.appendChild(i === 0 ? error : error.cloneNode(true));
    });
  } else {
    // left out of the DOM: the container keeps its own content
    error.style.display = 'none';
  }
}

function onErrors(validator: Validator): void {
  const form = validator.currentForm;
  if (!validator.errorList.length) {
    return;
  }

  findInForm(form, '[data-valmsg-summary=true]').forEach((container) => {
    const list = container.querySelector('ul');
    if (!list) {
      return;
    }

    list.innerHTML = '';
    container.classList.add('validation-summary-errors');
    container.classList.remove('validation-summary-valid');

    for (const error of validator.errorList) {
      const item = document.createElement('li');
      if (validator.settings.escapeHtml) {
        item.textContent = error.message;
      } else {
        item.innerHTML = error.message;
      }
      list.appendChild(item);
    }
  });
}

function onSuccess(labels: HTMLElement[]): void {
  for (const label of labels) {
    const containers = errorContainers.get(label) ?? [];
    errorContainers.delete(label);

    for (const container of containers) {
      container.classList.add('field-validation-valid');
      container.classList.remove('field-validation-error');
      if (shouldReplace(container)) {
        container.innerHTML = '';
      }
    }
  }
}

function onReset(form: HTMLFormElement): void {
  const validator = validate(form);
  validator?.resetForm();

  findInForm(form, '.validation-summary-errors').forEach((el) => {
    el.classList.add('validation-summary-valid');
    el.classList.remove('validation-summary-errors');
  });

  findInForm(form, '.field-validation-error').forEach((el) => {
    el.classList.add('field-validation-valid');
    el.classList.remove('field-validation-error');
    if (shouldReplace(el)) {
      el.innerHTML = '';
    }
  });
}

function formInfo(form: HTMLFormElement): FormInfo {
  let info = formInfos.get(form);
  if (!info) {
    info = { rules: {}, messages: {}, attached: false };
    formInfos.set(form, info);
  }
  return info;
}

function validatorOptions(form: HTMLFormElement): Partial<ValidatorSettings> {
  const {
    errorPlacement: _placement,
    invalidHandler: _invalid,
    success: _success,
    ...defaults
  } = options;

  return {
    ...defaults,
    errorClass: options.errorClass || 'input-validation-error',
    errorElement: options.errorElement || 'span',
    errorPlacement(this: Validator, error, element) {
      onError(form, error, element, this.errorClasses);
      options.errorPlacement?.call(form, error, element);
    },
    invalidHandler(this: Validator, event) {
      onErrors(this);
      options.invalidHandler?.call(form, event, this);
    },
    success(labels, element) {
      onSuccess(labels);
      options.success?.call(form, labels, element);
    },
  };
}

/** Creates the form's validator if needed, and gives it the parsed rules. */
function attachValidation(form: HTMLFormElement): Validator | undefined {
  const info = formInfo(form);
  const validator = validate(form, validatorOptions(form));
  if (!validator) {
    return;
  }

  Object.keys(info.rules).forEach((name) => {
    validator.setRules(name, info.rules[name]!, info.messages[name]);
  });

  if (!info.attached) {
    info.attached = true;
    form.addEventListener('reset', () => onReset(form));
  }

  return validator;
}

/**
 * Parses the `data-val-*` attributes of one element into rules for its form.
 * Parsing an element again replaces the rules it had.
 * @param element - element with `data-val="true"`
 * @param skipAttach - when true, the form's validator is not updated yet
 *   (call `parse` on the form, or `parseElement` without it, afterwards)
 */
export function parseElement(element: Element, skipAttach = false): void {
  const field = element as FormControlElement;
  const form = (field.form ?? element.closest('form')) as HTMLFormElement;
  if (!form || !field.name) {
    return;
  }

  const info = formInfo(form);
  const rules: ValidationRuleset = {};
  const messages: Record<string, string> = {};
  info.rules[field.name] = rules;
  info.messages[field.name] = messages;

  for (const adapter of adapters) {
    const prefix = `data-val-${adapter.name}`;
    const message = element.getAttribute(prefix);
    if (message === null) {
      continue;
    }

    const params: Record<string, string | undefined> = {};
    for (const param of adapter.params) {
      params[param] = element.getAttribute(`${prefix}-${param}`) ?? undefined;
    }

    adapter.adapt({ element: field, form, message, params, rules, messages });
  }

  rules['__dummy__'] = true;

  if (!skipAttach) {
    attachValidation(form);
  }
}

/**
 * Parses every element with `data-val="true"` in (or matching) the selector,
 * and attaches validation to their forms. Safe to call again for content
 * added later, such as a partial view loaded with fetch.
 * @param selector - CSS selector, element or document (default: document)
 */
export function parse(selector: string | ParentNode = document): void {
  const roots: ParentNode[] =
    typeof selector === 'string'
      ? Array.from(document.querySelectorAll(selector))
      : [selector];

  const forms = new Set<HTMLFormElement>();
  for (const root of roots) {
    const elements = Array.from(root.querySelectorAll('[data-val=true]'));
    if (root instanceof Element && root.matches('[data-val=true]')) {
      elements.unshift(root);
    }

    for (const element of elements) {
      parseElement(element, true);
      const form =
        (element as FormControlElement).form ?? element.closest('form');
      if (form) {
        forms.add(form);
      }
    }
  }

  forms.forEach((form) => attachValidation(form));
}

const adapterList: Adapter[] = [];

export const adapters: Adapters = Object.assign(adapterList, {
  add(
    adapterName: string,
    params: string[] | ((options: AdapterOptions) => void),
    fn?: (options: AdapterOptions) => void,
  ): Adapters {
    if (typeof params === 'function') {
      fn = params;
      params = [];
    }
    adapterList.push({ name: adapterName, params, adapt: fn! });
    return adapters;
  },

  addBool(adapterName: string, ruleName?: string): Adapters {
    return adapters.add(adapterName, (opts) => {
      setValidationValues(opts, ruleName || adapterName, true);
    });
  },

  addSingleVal(
    adapterName: string,
    attribute = 'val',
    ruleName?: string,
  ): Adapters {
    return adapters.add(adapterName, [attribute], (opts) => {
      setValidationValues(
        opts,
        ruleName || adapterName,
        opts.params[attribute],
      );
    });
  },

  addMinMax(
    adapterName: string,
    minRuleName: string | undefined,
    maxRuleName: string | undefined,
    minMaxRuleName?: string,
    minAttribute = 'min',
    maxAttribute = 'max',
  ): Adapters {
    return adapters.add(adapterName, [minAttribute, maxAttribute], (opts) => {
      const min = opts.params[minAttribute];
      const max = opts.params[maxAttribute];

      if (min && max && minMaxRuleName) {
        setValidationValues(opts, minMaxRuleName, [min, max]);
      } else if (min && minRuleName) {
        setValidationValues(opts, minRuleName, min);
      } else if (max && maxRuleName) {
        setValidationValues(opts, maxRuleName, max);
      }
    });
  },
});

// Built-in adapters, matching jquery.validate.unobtrusive.js
adapters
  .addSingleVal('extension', 'extension')
  .addSingleVal('regex', 'pattern')
  .addBool('creditcard')
  .addBool('date', 'unobtrusivedate')
  .addBool('digits')
  .addBool('email')
  .addBool('number')
  .addBool('url')
  .addMinMax('length', 'minlength', 'maxlength', 'rangelength')
  .addMinMax('range', 'min', 'max', 'range')
  .addMinMax('minlength', 'minlength', undefined)
  .addMinMax('maxlength', 'minlength', 'maxlength');

adapters.add('equalto', ['other'], (opts) => {
  const prefix = getModelPrefix(opts.element.name);
  const other = opts.params['other'] ?? '';
  const fullOtherName = appendModelPrefix(other, prefix);
  const target = opts.form.querySelector(
    `[name='${escapeCssMeta(fullOtherName)}']`,
  );

  // like jQuery: no other field in the form, no rule
  if (target) {
    setValidationValues(opts, 'equalto', target);
  }
});

adapters.add('required', (opts) => {
  // ASP.NET adds data-val-required to non-nullable bool checkboxes;
  // unchecked means false, which is a value, so it is not required
  if (
    opts.element.tagName.toUpperCase() !== 'INPUT' ||
    opts.element.type.toUpperCase() !== 'CHECKBOX'
  ) {
    setValidationValues(opts, 'required', true);
  }
});

adapters.add('password', ['min', 'nonalphamin', 'regex'], (opts) => {
  if (opts.params['min']) {
    setValidationValues(opts, 'minlength', opts.params['min']);
  }
  if (opts.params['nonalphamin']) {
    setValidationValues(opts, 'nonalphamin', opts.params['nonalphamin']);
  }
  if (opts.params['regex']) {
    setValidationValues(opts, 'regex', opts.params['regex']);
  }
});

adapters.add('remote', ['url', 'type', 'additionalfields'], (opts) => {
  const prefix = getModelPrefix(opts.element.name);
  const data: Record<string, () => string> = {};

  splitAndTrim(opts.params['additionalfields'] || opts.element.name).forEach(
    (fieldName) => {
      const paramName = appendModelPrefix(fieldName, prefix);
      data[paramName] = () => {
        const fields = findInForm(
          opts.form,
          `[name='${escapeCssMeta(paramName)}']`,
        ) as FormControlElement[];
        const first = fields[0];
        if (!first) {
          return '';
        }

        // a bool checkbox comes with a hidden "false" input of the same name
        if (first.type === 'checkbox') {
          const checked = fields.find(
            (f) => f.type === 'checkbox' && (f as HTMLInputElement).checked,
          );
          const hidden = fields.find((f) => f.type === 'hidden');
          return checked?.value || hidden?.value || '';
        }
        if (first.type === 'radio') {
          const checked = fields.find((f) => (f as HTMLInputElement).checked);
          return checked?.value || '';
        }
        return first.value;
      };
    },
  );

  setValidationValues(opts, 'remote', {
    url: opts.params['url'],
    type: opts.params['type'] || 'GET',
    data,
  });
});

adapters.add('fileextensions', ['extensions'], (opts) => {
  setValidationValues(opts, 'extension', opts.params['extensions']);
});

// Parse when the DOM is ready, never while this script is still running, so
// code after it can still register adapters and set options. While the page
// loads: on DOMContentLoaded, before listeners the page adds later (which can
// then use the validators). Once the DOM is parsed (defer and module
// scripts, ESM imports, scripts added later): in a later task, like jQuery 3.
if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => parse(document));
  } else {
    setTimeout(() => parse(document));
  }
}

export default {
  adapters,
  options,
  parse,
  parseElement,
};
