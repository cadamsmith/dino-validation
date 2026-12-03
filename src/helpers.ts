import { FormControlElement } from './types';

/**
 * Returns true if the element is visible in the DOM.
 * @param el - element to check visibility
 * @return true if element is visible, false otherwise
 */
export function isVisible(el: HTMLElement): boolean {
  return !!(el.offsetWidth || el.offsetHeight || el.getClientRects().length);
}

/**
 * Returns the number of truthy properties in an object.
 * @param obj - object to count properties
 * @return count of truthy properties
 */
export function objectLength(obj: any): number {
  let count = 0;
  for (const key in obj) {
    // This check allows counting elements with empty error message as invalid elements
    if (obj[key] !== undefined && obj[key] !== null && obj[key] !== false) {
      count++;
    }
  }
  return count;
}

/**
 * Finds all form elements with the specified name attribute.
 * @param form - form element to search within
 * @param name - name attribute to search for
 * @return array of matching elements
 */
export function findByName(
  form: HTMLFormElement,
  name: string,
): FormControlElement[] {
  const selector = `[name='${escapeCssMeta(name)}']`;

  const elements = Array.from(form.querySelectorAll(selector));

  // getAttribute: a field named "id" shadows form.id
  const formId = form.getAttribute('id');
  if (formId) {
    const outsideElements = Array.from(
      document.querySelectorAll(selector),
    ).filter((el) => el.matches(`[form="${escapeCssMeta(formId)}"]`));
    elements.push(...outsideElements);
  }

  return elements as FormControlElement[];
}

/**
 * Returns true if the element is a radio button or checkbox.
 * @param element - element to check
 * @return true if element is radio or checkbox, false otherwise
 */
export function isCheckableElement(element: FormControlElement): boolean {
  return /radio|checkbox/i.test(element.type || '');
}

/**
 * Escapes CSS meta-characters in a string for use in CSS selectors.
 * See https://api.jquery.com/category/selectors/ for CSS meta-characters that should be escaped.
 * @param text - text to escape
 * @return escaped text safe for CSS selectors
 */
export function escapeCssMeta(text: string): string {
  if (text === undefined) {
    return '';
  }

  return text.replace(/([\\!"#$%&'()*+,./:;<=>?@\[\]^`{|}~])/g, '\\$1');
}

/**
 * Gets the value of a form element, handling special cases for different input types.
 * @param element - form control element to get value of
 * @param form - current html form being validated
 * @return element value or array of values for checkboxes/radios
 */
export function elementValue(
  element: FormControlElement,
  form: HTMLFormElement,
): string | string[] {
  if (element.type === 'radio' || element.type === 'checkbox') {
    const checked = findByName(form, element.name).filter((el) =>
      el.matches(':checked'),
    );
    return checked.map((el) => el.value);
  }
  if (element.type === 'number' && typeof element.validity !== 'undefined') {
    return element.validity.badInput ? 'NaN' : element.value;
  }
  if (element.type === 'file') {
    return fileInputValue(element);
  }

  return element.value.replace(/\r/g, '');
}

/**
 * Get the value of a file input element.
 * @param element - file input element
 * @return file path or file name
 */
export function fileInputValue(element: FormControlElement): string {
  const value = element.value;

  // Modern browser (chrome & safari)
  if (value.substring(0, 12) === 'C:\\fakepath\\') {
    return value.substring(12);
  }

  // Legacy browsers
  // Unix-based path
  let idx = value.lastIndexOf('/');
  if (idx >= 0) {
    return value.substring(idx + 1);
  }

  // Windows-based path
  idx = value.lastIndexOf('\\');
  if (idx >= 0) {
    return value.substring(idx + 1);
  }

  // Just the file name
  return value;
}

/**
 * Formats a string by replacing {0}, {1}, etc. placeholders with provided parameters.
 * @param source - template string with placeholders
 * @param params - parameters to substitute into placeholders
 * @return formatted string or curried function if only source provided
 */
export function format(
  source: string,
  params?: any,
): ((...args: any[]) => string) | string {
  // If no params provided, return a curried function
  if (params === undefined) {
    return function (args: any[]) {
      return formatString(source, args);
    };
  }

  if (!Array.isArray(params)) {
    params = [params];
  }

  return formatString(source, params);
}

/**
 * Internal helper to format a string with parameters.
 * @param source - template string with placeholders
 * @param params - parameters to substitute
 * @return formatted string
 */
function formatString(source: string, params: any[]): string {
  if (!Array.isArray(params)) {
    params = [params];
  }

  params.forEach((param: any, index: number) => {
    // a replacement function: $&, $' and $` in the parameter stay as they are
    source = source.replace(new RegExp(`\\{${index}\\}`, 'g'), () =>
      String(param),
    );
  });

  return source;
}

/**
 * Returns the id or name attribute of an element, preferring name for checkable elements.
 * @param element - element to get identifier from
 * @return element id or name
 */
export function idOrName(element: FormControlElement): string {
  return (
    (isCheckableElement(element) ? element.name : element.id) || element.name
  );
}

/**
 * Gets the length of a form element's value, handling special cases for selects and checkables.
 * @param element - form control element
 * @param form - html form element
 * @return length of the element's value
 */
export function getValueLength(
  element: FormControlElement,
  form: HTMLFormElement,
): number {
  const nodeName = element.nodeName.toLowerCase();
  const value = elementValue(element, form);

  if (nodeName === 'select') {
    return element.querySelectorAll('option:checked').length;
  } else if (nodeName === 'input' && isCheckableElement(element)) {
    return findByName(form, element.name).filter((el) => el.matches(':checked'))
      .length;
  }

  return value.length;
}

/**
 * Returns true if the element has no value or is considered blank.
 * @param element - form control element to check
 * @param form - current form element
 * @return true if element is blank, false otherwise
 */
export function isBlankElement(
  element: FormControlElement,
  form: HTMLFormElement,
): boolean {
  const value = elementValue(element, form);

  if (element.nodeName.toLowerCase() === 'select' && element.selectedOptions) {
    const selected = Array.from(element.selectedOptions).map((o) => o.value);

    return selected.length === 0 || !selected[0];
  }

  if (isCheckableElement(element)) {
    return getValueLength(element, form) === 0;
  }

  return value === undefined || value === null || value.length === 0;
}

const displayDataMap = new WeakMap();

/**
 * Shows an element by restoring its original display value.
 * Matches jQuery's .show() behavior.
 * @param element - Element to show
 */
export function showElement(element: HTMLElement): void {
  const storedDisplay = displayDataMap.get(element);
  if (storedDisplay) {
    element.style.display = storedDisplay;
    displayDataMap.delete(element);
  } else {
    element.style.display = '';
  }
}

/**
 * Hides an element by setting display to none, storing the original display value.
 * Matches jQuery's .hide() behavior.
 * @param element - Element to hide
 */
export function hideElement(element: HTMLElement): void {
  if (element.style.display !== 'none') {
    // Store current display value
    displayDataMap.set(
      element,
      element.style.display || getComputedStyle(element).display,
    );
    element.style.display = 'none';
  }
}

/**
 * Splits a selector list on its top-level commas, so `:not(a, b)` and
 * `[title="a,b"]` stay whole.
 * @param selector - selector list
 * @return the selectors, trimmed, without empty ones
 */
function splitSelectorList(selector: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let quote = '';
  let start = 0;

  for (let i = 0; i < selector.length; i++) {
    const c = selector[i]!;
    if (quote) {
      if (c === '\\') i++;
      else if (c === quote) quote = '';
    } else if (c === '\\') {
      i++;
    } else if (c === '"' || c === "'") {
      quote = c;
    } else if (c === '(' || c === '[') {
      depth++;
    } else if (c === ')' || c === ']') {
      depth--;
    } else if (c === ',' && depth === 0) {
      parts.push(selector.slice(start, i));
      start = i + 1;
    }
  }
  parts.push(selector.slice(start));

  return parts.map((part) => part.trim()).filter(Boolean);
}

/**
 * Builds the test for the `ignore` setting: a selector list, or an array of
 * them, where jQuery's `:hidden` means "not visible", also inside a compound
 * selector such as `:hidden:not(.select2-hidden-accessible)`.
 * An empty string or array ignores nothing. A selector the browser rejects
 * ignores nothing (with a warning), so it can't turn validation off.
 * @param ignore - the `ignore` setting
 * @return function returning true for elements to ignore
 */
export function ignoreMatcher(
  ignore: string | string[] | null | undefined | false,
): (element: HTMLElement) => boolean {
  const selectors = (Array.isArray(ignore) ? ignore : [ignore || ''])
    .flatMap((s) => splitSelectorList(String(s)))
    .map((selector) => {
      // :hidden alone, or as part of a compound selector: the rest of the
      // selector must match too ("form :hidden" → "form *")
      const hidden = /:hidden(?![\w-])/.test(selector);
      const rest = selector
        .replace(/(^|[\s>+~])?:hidden(?![\w-])/g, (_m, before) =>
          before === undefined ? '' : `${before}*`,
        )
        .trim();
      return { hidden, rest: rest === '*' ? '' : rest };
    });

  if (!selectors.length) {
    return () => false;
  }

  const warned = new Set<string>();
  return (element) =>
    selectors.some(({ hidden, rest }) => {
      if (hidden && isVisible(element)) {
        return false;
      }
      if (!rest) {
        return true;
      }
      try {
        return element.matches(rest);
      } catch {
        if (!warned.has(rest)) {
          warned.add(rest);
          console.warn(`dv: ignore selector "${rest}" is not valid, skipped`);
        }
        return false;
      }
    });
}

/**
 * Whether a conditional parameter holds for the element, as jQuery's
 * `depend`: a boolean, a selector (true if it matches in the element's
 * form, e.g. '#other:checked') or a function of the element.
 * @param param - the parameter
 * @param element - the element being validated
 * @return true if the rule applies
 */
export function depend(param: unknown, element: FormControlElement): boolean {
  if (typeof param === 'boolean') {
    return param;
  }
  if (typeof param === 'function') {
    return !!param.call(element, element);
  }
  if (typeof param === 'string') {
    try {
      return !!element.form?.querySelector(param);
    } catch {
      // not a selector
      return true;
    }
  }
  return true;
}
