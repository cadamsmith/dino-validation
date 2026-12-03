import {
  depend,
  elementValue,
  escapeCssMeta,
  findByName,
  getValueLength,
  hideElement,
  idOrName,
  ignoreMatcher,
  isBlankElement,
  isCheckableElement,
  isVisible,
  objectLength,
  showElement,
} from './helpers';
import { getRules, normalizeRule } from './rules';
import { getMessage } from './messages';
import { validatorStore } from './validatorStore';
import { store as methodStore } from './methods';
import { FormEventManager } from './eventManager';
import {
  FormControlElement,
  ValidationError,
  ValidationMessage,
  ValidationRuleset,
  ValidatorSettings,
} from './types';

/** A cached result of an async method, for one field and method. */
interface AsyncResult {
  /** value and parameters the result is for */
  key: string;
  /** true if valid, otherwise the error message (or null for the default) */
  result: true | string | null;
  /** the request failed: retried on the next validation the user starts */
  failed: boolean;
}

function isPromiseLike(value: unknown): value is PromiseLike<unknown> {
  return !!value && typeof (value as PromiseLike<unknown>).then === 'function';
}

/** Identifies the input of an async method: its values and parameters. */
function asyncKey(values: string[], param: unknown): string {
  try {
    return JSON.stringify([values, param], (_key, value) =>
      typeof value === 'function' ? value() : value,
    );
  } catch {
    return JSON.stringify(values);
  }
}
import { ValidatorDefaults } from './defaults';

/**
 * Methods that, like jQuery's, pass a blank field as "optional" (jQuery's
 * "dependency-mismatch"). When one is a blank field's only rule, the field is
 * neutral: neither an error nor a success.
 */
const OPTIONAL_METHODS = new Set([
  'minlength',
  'maxlength',
  'rangelength',
  'min',
  'max',
  'range',
  'email',
  'url',
  'date',
  'unobtrusivedate',
  'number',
  'digits',
  'creditcard',
  'extension',
  'remote',
]);

export class Validator {
  currentForm: HTMLFormElement;
  errorContext!: HTMLElement;
  submitted: Record<string, string> = {};
  /** fields validated so far: their message, or false when valid */
  invalid: Record<string, string | false> = {};
  successList: FormControlElement[] = [];
  errorList: ValidationError[] = [];
  errorMap: Record<string, string> = {};
  toShow: HTMLElement[] = [];
  toHide: HTMLElement[] = [];
  currentElements: FormControlElement[] = [];
  labelContainer: HTMLElement | null = null;
  containers: HTMLElement[] = [];
  lastActive: FormControlElement | null = null;

  /** normalized rules */
  rules: Record<string, ValidationRuleset> = {};

  /** event delegation manager */
  private eventManager!: FormEventManager;

  /** whether init() added the novalidate attribute (so destroy() removes it) */
  private addedNoValidate = false;

  /** number of async validations (e.g. remote) still running */
  pendingRequest = 0;

  /** running async validations by field name */
  private pending: Record<
    string,
    { controller: AbortController; method: string; key: string }
  > = {};

  /** cached async results by field name, then method */
  private asyncResults: Record<string, Record<string, AsyncResult>> = {};

  /** a submit is waiting for the running async validations */
  private formSubmitted = false;

  /** the button that started the held submit */
  private heldSubmitter: HTMLElement | null = null;

  /** while > 0, cached failed requests are reused instead of retried */
  private reuseFailed = 0;

  /** the ignore setting, and the test built from it */
  private ignoreTest?: [
    ValidatorSettings['ignore'],
    (el: HTMLElement) => boolean,
  ];

  /** fields whose equalto rule has run: rechecked when the other field blurs */
  private equalToChecked = new Set<string>();

  /** callbacks waiting for pendingRequest to reach 0 */
  private settleWaiters: (() => void)[] = [];

  settings: ValidatorSettings = ValidatorDefaults;

  /**
   * Initializes a new validator instance for the given form with optional configuration settings.
   * @param form - form element to validate
   * @param options - optional user configuration settings
   */
  constructor(form: HTMLFormElement, options?: Partial<ValidatorSettings>) {
    this.currentForm = form;
    this.settings = { ...this.settings, ...options };

    this.normalizeSettings();
    this.init();
  }

  /**
   * Normalizes Validator settings.
   * Currently, this only binds function settings to validator instance.
   */
  normalizeSettings(): void {
    // bind function settings to this validator instance
    [
      'onfocusin',
      'onfocusout',
      'onkeyup',
      'onclick',
      'highlight',
      'unhighlight',
      'errorPlacement',
      'submitHandler',
    ].forEach((key) => {
      const setting = this.settings[key as keyof ValidatorSettings];
      if (setting && typeof setting === 'function') {
        (this.settings as any)[key] = setting.bind(this);
      }
    });

    // like jQuery: invalidHandler(event, validator)
    const invalidHandler = this.settings.invalidHandler;
    if (invalidHandler) {
      this.settings.invalidHandler = (event) =>
        invalidHandler.call(this, event, this);
    }

    // give each validator its own messages map, so setRules() never writes
    // into the shared defaults or the caller's options object
    this.settings.messages = { ...this.settings.messages };

    // transform method names to lowercase in messages
    if (this.settings.messages) {
      Object.keys(this.settings.messages).forEach((elementName) => {
        const messages = this.settings.messages[elementName];

        // Only transform if it's an object (not a string)
        if (typeof messages === 'object' && messages !== null) {
          const normalizedMessages: Record<string, ValidationMessage> = {};

          Object.keys(messages).forEach((methodName) => {
            normalizedMessages[methodName.toLowerCase()] =
              messages[methodName]!;
          });

          this.settings.messages[elementName] = normalizedMessages;
        }
      });
    }
  }

  /**
   * Sets up DOM references and attaches event handlers to the form.
   */
  init(): void {
    // turn off the browser's own validation (popups, blocked submits),
    // which would otherwise run before ours for required, type="email", etc.
    if (!this.currentForm.hasAttribute('novalidate')) {
      this.currentForm.setAttribute('novalidate', 'novalidate');
      this.addedNoValidate = true;
    }

    if (this.settings.errorLabelContainer) {
      this.labelContainer = document.querySelector(
        this.settings.errorLabelContainer,
      );
    }
    this.errorContext = this.labelContainer || this.currentForm;

    // every element errorContainer matches is shown and hidden; error labels
    // only go in the first element errorLabelContainer matches
    const containers = [this.labelContainer];
    if (this.settings.errorContainer) {
      containers.push(
        ...document.querySelectorAll<HTMLElement>(this.settings.errorContainer),
      );
    }
    this.containers = containers.filter(Boolean) as HTMLElement[];

    this.rules = {};
    Object.entries(this.settings.rules).forEach(([key, value]) => {
      this.rules[key] = normalizeRule(value);
    });

    // like jQuery's equalTo: leaving the other field rechecks this one
    const onfocusout = this.settings.onfocusout;
    if (onfocusout) {
      this.settings.onfocusout = (element, event) => {
        onfocusout(element, event);
        this.recheckEqualTo(element);
      };
    }

    this.eventManager = new FormEventManager(
      this.currentForm,
      this.settings,
      () => this.form(),
      () => this.focusInvalid(),
      (element) => this.shouldIgnore(element),
      (submitter) => this.holdSubmit(submitter),
    );
    this.eventManager.attachEventHandlers();
  }

  /**
   * Sets the rules (and optionally the messages) for a field by name after
   * the validator has been created, replacing any rules set for it before.
   * Useful when fields are added to the form dynamically.
   * Rules from HTML attributes, data attributes and classes still apply.
   * @param name - name attribute of the field
   * @param rules - rules for the field, or null to remove them
   * @param messages - custom messages for the field, keyed by method name
   * @example
   * validator.setRules('email', { required: true, email: true }, {
   *   required: 'We need your email.',
   * });
   */
  setRules(
    name: string,
    rules: ValidationRuleset | string | null,
    messages?: Record<string, ValidationMessage> | string,
  ): void {
    if (rules === null) {
      delete this.rules[name];
      delete this.settings.messages[name];
      return;
    }

    this.rules[name] = normalizeRule(rules);

    if (typeof messages === 'string') {
      this.settings.messages[name] = messages;
    } else if (messages) {
      this.settings.messages[name] = Object.fromEntries(
        Object.entries(messages).map(([method, msg]) => [
          method.toLowerCase(),
          msg,
        ]),
      );
    }
  }

  /**
   * Resets the validator state.
   */
  reset(): void {
    this.successList = [];
    this.errorList = [];
    this.errorMap = {};
    this.toShow = [];
    this.toHide = [];
    this.currentElements = [];
  }

  /**
   * Validates all form elements.
   * @return true if the form is valid, false otherwise
   */
  form(): boolean {
    this.retryFailedRequests();
    this.prepareForm();
    this.currentElements = this.elements();
    for (const element of this.currentElements) {
      this.check(element);
    }

    this.submitted = { ...this.submitted, ...this.errorMap };
    this.invalid = { ...this.errorMap };
    if (!this.valid()) {
      this.eventManager.triggerInvalidForm(this.errorList);
    }
    this.showErrors();
    this.notifySettled();
    return this.valid();
  }

  /**
   * Validates a single element within the form.
   * @param element - element to validate
   * @return true if the element is valid, false otherwise
   */
  element(element: FormControlElement): boolean {
    this.retryFailedRequests();
    const target = this.validationTargetFor(element);
    if (target === undefined) {
      delete this.invalid[element.name];
      return true;
    }

    this.prepareElement(target);
    this.currentElements = [target];

    const result = this.check(target);
    // keep valid fields as false (not deleted): onkeyup revalidates every
    // field that has been validated once, as jQuery does
    this.invalid[target.name] = result ? false : 'Invalid';

    if (!this.numberOfInvalids()) {
      this.toHide.push(...this.containers);
    }
    this.showErrors();

    // add aria-invalid status for screen readers
    element.setAttribute('aria-invalid', (!result).toString());

    this.notifySettled();
    return result;
  }

  prepareElement(element: FormControlElement): void {
    this.reset();
    this.toHide = this.errorsFor(element);
  }

  /**
   * Returns true if there are currently no validation errors.
   * @return {boolean} - true if there are no validation errors, false otherwise
   */
  valid(): boolean {
    return this.size() === 0;
  }

  /**
   * Returns the number of validation errors.
   * @return number of validation errors
   */
  size(): number {
    return this.errorList.length;
  }

  /**
   * Returns a list of all form elements that need to be validated.
   * @return list of form elements
   */
  elements(): FormControlElement[] {
    const rulesCache: Record<string, boolean> = {};

    const selector = 'input, select, textarea';
    // :disabled also matches fields inside <fieldset disabled>
    const notSelector =
      'input[type="submit"], [type="reset"], [type="image"], :disabled';

    const elements = (
      Array.from(this.currentForm.querySelectorAll(selector)) as HTMLElement[]
    ).filter(
      (el) => !el.matches(notSelector) && !this.shouldIgnore(el),
    ) as FormControlElement[];

    // getAttribute: a field named "id" shadows form.id
    const formId = this.currentForm.getAttribute('id');
    if (formId) {
      const escapedId = escapeCssMeta(formId);

      const outsideElements = (
        Array.from(document.querySelectorAll(selector)) as HTMLElement[]
      ).filter(
        (el) =>
          el.matches(`[form="${escapedId}"]`) &&
          !el.matches(notSelector) &&
          !this.shouldIgnore(el),
      ) as FormControlElement[];

      elements.push(...outsideElements);
    }

    return elements.filter((el) => {
      const form = el.form;
      if (form !== this.currentForm) {
        return false;
      }

      const name = el.name || el.getAttribute('name');
      if (
        !name ||
        name in rulesCache ||
        !objectLength(getRules(el, this.rules))
      ) {
        return false;
      }

      rulesCache[name] = true;
      return true;
    });
  }

  /**
   * Returns an array of currently valid elements from the last validation.
   * @return list of valid form elements
   */
  validElements(): FormControlElement[] {
    const invalid = this.invalidElements();
    // fields with a running async validation are not known to be valid yet
    return this.currentElements.filter(
      (el) => !invalid.includes(el) && !(el.name in this.pending),
    );
  }

  /**
   * Returns an array of currently invalid elements from the last validation.
   * @return list of invalid form elements
   */
  invalidElements(): FormControlElement[] {
    return this.errorList.map((e) => e.element);
  }

  /**
   * Runs all validation rules against an element and returns true if valid.
   * @param element - element to validate
   * @return true if the element is valid, false otherwise
   */
  check(element: FormControlElement): boolean {
    element = this.validationTargetFor(element);

    const rules = getRules(element, this.rules);
    const elValue = elementValue(element, this.currentForm);

    const value = (Array.isArray(elValue) ? elValue[0] : elValue) ?? '';
    const values = Array.isArray(elValue) ? elValue : [elValue];

    const length = getValueLength(element, this.currentForm);
    const blank = isBlankElement(element, this.currentForm);

    // a running async validation for a previous value is out of date
    const running = this.pending[element.name];
    if (
      running &&
      (!(running.method in rules) ||
        running.key !== asyncKey(values, rules[running.method]))
    ) {
      this.abortRequest(element);
    }

    // a lone rule that doesn't apply (blank optional field, or required
    // whose condition is false) leaves the field neutral: no success
    const ruleCount = Object.keys(rules).length;
    let neutral = false;

    for (const method in rules) {
      const rule = { method, parameters: rules[method] };

      const methodFunc = methodStore.get(method);
      if (!methodFunc) {
        // console.error, not warn: the .min.js builds drop console.warn, and
        // a skipped rule must not go unnoticed (a typo, or a jQuery method
        // dino-validation doesn't have)
        console.error(
          `dv: validation method "${method}" not found, skipping it`,
        );
        continue;
      }

      // async methods: reuse the result while the value is unchanged
      const cached = this.asyncResults[element.name]?.[method];
      if (cached && cached.key === asyncKey(values, rule.parameters)) {
        if (cached.result === true) {
          continue;
        }
        // like jQuery, remote's own message is formatted with the value
        // ("'{0}' is already taken"), not with the request options
        this.formatAndAdd(
          element,
          rule,
          cached.result ??
            (method === 'remote'
              ? this.getMessage(element, { method, parameters: value })
              : undefined),
        );
        return false;
      }

      if (method === 'equalto') {
        this.equalToChecked.add(element.name);
      }

      if (this.pending[element.name]?.method !== method) {
        const controller = new AbortController();
        const result = methodFunc({
          blank,
          value: value,
          values,
          length,
          element,
          param: rule.parameters,
          signal: controller.signal,
        });

        if (!isPromiseLike(result)) {
          if (!result) {
            this.formatAndAdd(element, rule);
            return false;
          }
          neutral =
            ruleCount === 1 &&
            (method === 'required'
              ? !depend(rule.parameters, element)
              : blank && OPTIONAL_METHODS.has(method));
          continue;
        }

        const key = asyncKey(values, rule.parameters);
        this.startRequest(element, { controller, method, key });
        result.then(
          (response) => this.finishRequest(element, key, controller, response),
          () => this.finishRequest(element, key, controller, null),
        );
      }

      // Pending: not an error (yet). Keep the current message visible and
      // stop here; the field is validated again when the answer arrives.
      const shown = this.errorsFor(element);
      this.toHide = this.toHide.filter((el) => !shown.includes(el));
      return true;
    }

    if (!neutral && objectLength(rules)) {
      this.successList.push(element);
    }
    return true;
  }

  /**
   * Validates again the fields whose equalto rule points at the element
   * (and has run before), e.g. ConfirmPassword when Password changes.
   */
  private recheckEqualTo(element: FormControlElement): void {
    this.equalToChecked.forEach((name) => {
      const field = findByName(this.currentForm, name)[0];
      if (!field || field === element) {
        return;
      }
      const param = getRules(field, this.rules)['equalto'];
      let target: Element | null = null;
      try {
        target =
          param instanceof Element ? param : document.querySelector(param);
      } catch {
        // not a selector: the equalto rule itself reports it
      }
      if (target === element) {
        this.element(field);
      }
    });
  }

  /**
   * Returns a promise that resolves once no async validations are running.
   */
  settled(): Promise<void> {
    if (this.pendingRequest === 0) {
      return Promise.resolve();
    }
    return new Promise((resolve) => this.settleWaiters.push(resolve));
  }

  /**
   * Runs fn reusing the results of failed requests instead of retrying them.
   * @internal
   */
  withCachedResults<T>(fn: () => T): T {
    this.reuseFailed++;
    try {
      return fn();
    } finally {
      this.reuseFailed--;
    }
  }

  private retryFailedRequests(): void {
    if (this.reuseFailed) {
      return;
    }
    Object.values(this.asyncResults).forEach((byMethod) => {
      Object.keys(byMethod).forEach((method) => {
        if (byMethod[method]!.failed) {
          delete byMethod[method];
        }
      });
    });
  }

  private startRequest(
    element: FormControlElement,
    request: { controller: AbortController; method: string; key: string },
  ): void {
    this.abortRequest(element);
    this.pending[element.name] = request;
    this.pendingRequest++;
    if (this.settings.pendingClass) {
      element.classList.add(this.settings.pendingClass);
    }
  }

  private abortRequest(element: FormControlElement): void {
    const running = this.pending[element.name];
    if (!running) {
      return;
    }

    running.controller.abort();
    this.endRequest(element);

    // the user changed the field while a submit was waiting: drop the submit
    if (this.pendingRequest === 0) {
      this.formSubmitted = false;
      this.heldSubmitter = null;
    }
  }

  private endRequest(element: FormControlElement): void {
    delete this.pending[element.name];
    this.pendingRequest = Math.max(0, this.pendingRequest - 1);
    if (this.settings.pendingClass) {
      element.classList.remove(this.settings.pendingClass);
    }
  }

  private finishRequest(
    element: FormControlElement,
    key: string,
    controller: AbortController,
    response: unknown,
  ): void {
    // a newer validation, a reset or destroy() replaced this one
    const running = this.pending[element.name];
    if (controller.signal.aborted || running?.controller !== controller) {
      return;
    }
    this.endRequest(element);

    const valid = response === true || response === 'true';
    (this.asyncResults[element.name] ??= {})[running.method] = {
      key,
      result: valid
        ? true
        : typeof response === 'string' && response !== ''
          ? response
          : null,
      failed: response === null,
    };

    // validate the field again: the answer is cached now, and any rules
    // after the async one run too (unless the field or validator is gone)
    if (validatorStore.get(this.currentForm) === this && element.isConnected) {
      this.withCachedResults(() => this.element(element));
    }

    if (this.pendingRequest === 0) {
      this.resumeSubmit();
      this.notifySettled();
    }
  }

  /** Called on submit while async validations are running. */
  private holdSubmit(submitter: HTMLElement | null): boolean {
    if (this.pendingRequest === 0) {
      return false;
    }
    this.formSubmitted = true;
    this.heldSubmitter = submitter;
    return true;
  }

  /** Submits the held submit once everything is valid, as the user meant to. */
  private resumeSubmit(): void {
    if (!this.formSubmitted) {
      return;
    }
    this.formSubmitted = false;
    const submitter = this.heldSubmitter;
    this.heldSubmitter = null;

    this.withCachedResults(() => {
      if (!this.form()) {
        this.focusInvalid();
        return;
      }
      if (this.holdSubmit(submitter)) {
        return;
      }

      const form = this.currentForm;
      const isSubmitter =
        submitter instanceof HTMLElement &&
        (submitter as HTMLButtonElement).form === form &&
        submitter.matches(
          'button[type="submit"], button:not([type]), input[type="submit"], input[type="image"]',
        );
      form.requestSubmit(isSubmitter ? submitter : undefined);
    });
  }

  private notifySettled(): void {
    if (this.pendingRequest !== 0) {
      return;
    }
    const waiters = this.settleWaiters;
    this.settleWaiters = [];
    waiters.forEach((resolve) => resolve());
  }

  /**
   * Returns all error label elements currently in the DOM.
   * @return array of error label elements
   */
  errors(): HTMLElement[] {
    const errorClass = this.errorClasses.join('.');
    return Array.from(
      this.errorContext.querySelectorAll(
        `${this.settings.errorElement}.${errorClass}`,
      ),
    );
  }

  showErrors(errors?: Record<string, string>) {
    if (errors) {
      // Add items to error list and map
      this.errorMap = { ...this.errorMap, ...errors };
      this.errorList = Object.entries(this.errorMap).map(([name, message]) => ({
        message,
        method: message,
        element: findByName(this.currentForm, name)[0]!,
      }));

      // Remove items from success list
      this.successList = this.successList.filter((e) => !(e.name in errors));
    }

    if (this.settings.showErrors) {
      return this.settings.showErrors.call(this, this.errorMap, this.errorList);
    }

    return this.defaultShowErrors();
  }

  defaultShowErrors(): void {
    for (const error of this.errorList) {
      if (this.settings.highlight) {
        this.settings.highlight(
          error.element,
          this.errorClasses,
          this.validClasses,
        );
      }
      this.showLabel(error.element, error.message);
    }

    if (this.errorList.length) {
      this.toShow = this.toShow.concat(this.containers);
    }

    if (this.settings.success) {
      for (const element of this.successList) {
        this.showLabel(element);
      }
    }

    if (this.settings.unhighlight) {
      for (const element of this.validElements()) {
        this.settings.unhighlight(
          element,
          this.errorClasses,
          this.validClasses,
        );
      }
    }

    this.toHide = this.toHide.filter((el) => !this.toShow.includes(el));
    this.hideErrors();
    this.addWrapper(...this.toShow).forEach(showElement);
  }

  formatAndAdd(
    element: FormControlElement,
    rule: { method: string; parameters: any },
    message: string = this.getMessage(element, rule),
  ): void {
    this.errorList.push({ message, element, method: rule.method });
    this.errorMap[element.name] = message;
    this.submitted[element.name] = message;
  }

  prepareForm(): void {
    this.reset();
    this.toHide = this.errors().concat(this.containers);
  }

  hideErrors(element?: FormControlElement): void {
    // we're either hiding all errors, or just the errors for a specific element
    let targets = this.toHide;
    if (element) {
      targets = this.errorsFor(element);
    }

    for (const el of targets) {
      if (!this.containers.includes(el)) {
        el.innerText = '';
      }

      this.addWrapper(el).forEach(hideElement);
    }
  }

  addWrapper(...elements: HTMLElement[]): HTMLElement[] {
    const result = Array.isArray(elements) ? elements : [elements];

    if (!this.settings.wrapper) {
      return result;
    }

    const wrappers = result
      .map((el) => el.parentElement)
      .filter((el) => el && el.matches(this.settings.wrapper!));

    result.push(...(wrappers as HTMLElement[]));

    return result;
  }

  showLabel(element: FormControlElement, message?: string): void {
    let errors = this.errorsFor(element);
    const elementID = idOrName(element);
    const describedBy = element.getAttribute('aria-describedby');

    if (errors.length) {
      // Non-label error exists but is not currently associated with element via aria-describedby
      const labelSelector = `label[for='${escapeCssMeta(elementID)}']`;
      const nonLabelExists = errors
        .map((e) => e.closest(labelSelector))
        .every((e) => e === null);

      const noDescriberAssociation = () => {
        if (describedBy === null) {
          return true;
        }
        const firstErrorId = errors[0]?.getAttribute('id') ?? null;
        if (firstErrorId === null) {
          return true;
        }

        const split = describedBy.split(' ');
        return split.indexOf(firstErrorId) === -1;
      };

      if (nonLabelExists && noDescriberAssociation()) {
        const firstErrorId = errors[0]!.getAttribute('id')!;
        this.addErrorAriaDescribedBy(element, firstErrorId);
      }

      // Refresh error/success class
      errors.forEach((el) => {
        el.classList.remove(this.settings.validClass);
        el.classList.add(...this.errorClasses);
        if (this.settings.escapeHtml) {
          el.innerText = message || '';
        } else {
          el.innerHTML = message || '';
        }
      });
    } else {
      const newError = document.createElement(this.settings.errorElement);
      newError.setAttribute('id', `${elementID}-error`);
      newError.classList.add(...this.errorClasses);
      if (this.settings.escapeHtml) {
        newError.innerText = message || '';
      } else {
        newError.innerHTML = message || '';
      }

      // Maintain reference to the element(s) to be placed into the DOM
      let insert = newError;
      if (this.settings.wrapper) {
        const wrapper = document.createElement(this.settings.wrapper);
        wrapper.appendChild(newError);
        insert = wrapper;
      }

      if (this.labelContainer) {
        this.labelContainer.appendChild(insert);
      } else if (element.dataset.errorPlacement) {
        const target = document.querySelector(element.dataset.errorPlacement);
        if (target) {
          target.appendChild(insert);
        } else {
          console.warn(
            `dv: data-error-placement target "${element.dataset.errorPlacement}" not found, using default placement`,
          );
          element.after(insert);
        }
      } else if (this.settings.errorPlacement) {
        this.settings.errorPlacement(insert, element);
      } else {
        element.after(insert);
      }

      // Link error back to the element
      if (newError.matches('label')) {
        // If the error is a label, then associate using 'for'
        newError.setAttribute('for', elementID);
      }
      // If the element is not a child of an associated label, then it's necessary
      // to explicitly apply aria-describedby
      else if (
        !newError.parentElement?.matches(
          `label[for='${escapeCssMeta(elementID)}']`,
        )
      ) {
        this.addErrorAriaDescribedBy(element, newError.getAttribute('id')!);
      }

      errors = [newError];
    }

    if (!message && this.settings.success) {
      errors.forEach((e) => (e.innerText = ''));

      const successSetting = this.settings.success;
      if (typeof successSetting === 'string') {
        errors.forEach((e) => e.classList.add(successSetting));
      } else {
        successSetting(errors, element);
      }
    }

    this.toShow.push(...errors);
  }

  addErrorAriaDescribedBy(element: FormControlElement, errorId: string) {
    let describedBy = element.getAttribute('aria-describedby');

    if (!describedBy) {
      describedBy = errorId;
    } else if (
      !describedBy.match(new RegExp(`\\b${escapeCssMeta(errorId)}\\b`))
    ) {
      describedBy += ` ${errorId}`;
    }

    element.setAttribute('aria-describedby', describedBy);
  }

  errorsFor(element: FormControlElement): HTMLElement[] {
    const name = escapeCssMeta(idOrName(element));
    const describer = element.getAttribute('aria-describedby');

    let selector = `label[for='${name}'], label[for='${name}'] *`;
    if (describer) {
      const escapedDescriber = escapeCssMeta(describer).replace(/\s+/g, ', #');
      selector += `, #${escapedDescriber}`;
    }

    return this.errors().filter((el) => el.matches(selector));
  }

  numberOfInvalids(): number {
    return objectLength(this.invalid);
  }

  destroy(): void {
    this.resetForm();
    validatorStore.delete(this.currentForm);
    this.eventManager.detachEventHandlers();
    if (this.addedNoValidate) {
      this.currentForm.removeAttribute('novalidate');
    }
  }

  resetForm(): void {
    // stop running async validations and forget their results
    Object.entries(this.pending).forEach(([name, { controller }]) => {
      controller.abort();
      if (this.settings.pendingClass) {
        findByName(this.currentForm, name).forEach((el) =>
          el.classList.remove(this.settings.pendingClass),
        );
      }
    });
    this.pending = {};
    this.pendingRequest = 0;
    this.asyncResults = {};
    this.formSubmitted = false;
    this.heldSubmitter = null;
    this.notifySettled();

    this.invalid = {};
    this.submitted = {};
    this.equalToChecked.clear();
    this.prepareForm();
    this.hideErrors();

    this.elements().forEach((el) => el.removeAttribute('aria-invalid'));
    this.resetElements();
  }

  resetElements(): void {
    if (this.settings.unhighlight) {
      for (const element of this.elements()) {
        this.settings.unhighlight(element, this.errorClasses, []);
        findByName(this.currentForm, element.name).forEach((el) =>
          el.classList.remove(...this.validClasses),
        );
      }
    } else {
      this.elements().forEach((el) => {
        el.classList.remove(...this.errorClasses);
        el.classList.remove(...this.validClasses);
      });
    }
  }

  validationTargetFor(element: FormControlElement): FormControlElement {
    let targets = [element];
    if (isCheckableElement(element)) {
      targets = findByName(this.currentForm, element.name);
    }

    return targets.filter((t) => !this.shouldIgnore(t))[0]!;
  }

  /**
   * Returns true if the element should be skipped from receiving validation.
   * @param element - element to check
   * @return true if the element should be skipped, false otherwise
   */
  shouldIgnore(element: HTMLElement): boolean {
    // built again only when the setting changes
    if (!this.ignoreTest || this.ignoreTest[0] !== this.settings.ignore) {
      this.ignoreTest = [
        this.settings.ignore,
        ignoreMatcher(this.settings.ignore),
      ];
    }
    return this.ignoreTest[1](element);
  }

  getMessage(
    element: FormControlElement,
    rule: string | { method: string; parameters?: any },
  ) {
    if (typeof rule === 'string') {
      rule = { method: rule };
    }

    let customMessage: ValidationMessage | undefined;
    const msgSettings = this.settings.messages[element.name];
    if (msgSettings && typeof msgSettings === 'string') {
      customMessage = msgSettings;
    } else if (msgSettings && typeof msgSettings === 'object') {
      customMessage = msgSettings[rule.method];
    }

    return getMessage.call(
      this,
      element,
      rule,
      this.settings.ignoreTitle,
      customMessage,
    );
  }

  focusInvalid(): void {
    const lastActive = this.findLastActive();
    const firstErrorElement = this.errorList.length
      ? this.errorList[0]!.element
      : null;

    const el = lastActive || firstErrorElement;
    if (!el || !isVisible(el)) {
      return;
    }

    // Focus the element
    el.focus();

    // Manually dispatch "focusin"
    const focusInEvent = new Event('focusin', { bubbles: true });
    el.dispatchEvent(focusInEvent);
  }

  findLastActive() {
    const lastActive = this.lastActive;
    if (!lastActive) return;

    const matches = this.errorList.filter(
      (n) => n.element.name === lastActive.name,
    );

    return matches.length === 1 ? lastActive : undefined;
  }

  get errorClasses(): string[] {
    return this.settings.errorClass.split(' ').filter(Boolean);
  }

  get validClasses(): string[] {
    return this.settings.validClass.split(' ').filter(Boolean);
  }
}
