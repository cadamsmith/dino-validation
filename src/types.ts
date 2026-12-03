import { Validator } from './validator';

export interface ValidatorSettings {
  /** selector list (or array of them) of fields to skip; `:hidden` means not visible */
  ignore: string | string[];
  errorClass: string;
  validClass: string;
  pendingClass: string;
  errorElement: string;
  wrapper: string | null;
  errorLabelContainer: string | null;
  errorContainer: string | null;
  onfocusin: false | ((element: FormControlElement, event: Event) => void);
  onfocusout: false | ((element: FormControlElement, event: Event) => void);
  onkeyup: false | ((element: FormControlElement, event: Event) => void);
  highlight:
    | false
    | ((
        element: FormControlElement,
        errorClasses: string[],
        validClasses: string[],
      ) => void);
  unhighlight:
    | false
    | ((
        element: FormControlElement,
        errorClasses: string[],
        validClasses: string[],
      ) => void);
  onclick: false | ((element: FormControlElement, event: Event) => void);
  errorPlacement:
    ((error: HTMLElement, element: FormControlElement) => void) | null;
  focusCleanup: boolean;
  rules: Record<string, ValidationRuleset | string>;
  /** by field name: one message, or messages by method (strings or functions) */
  messages: Record<string, string | Record<string, ValidationMessage>>;
  escapeHtml: boolean;
  showErrors:
    | ((
        this: Validator,
        errorMap: Record<string, string>,
        errorList: ValidationError[],
      ) => void)
    | null;
  ignoreTitle: boolean;
  success:
    | null
    | string
    | ((labels: HTMLElement[], element: FormControlElement) => void);
  onsubmit: boolean;
  debug: boolean;
  invalidHandler:
    | null
    | ((
        this: Validator,
        event: CustomEvent<ValidationError[]>,
        validator: Validator,
      ) => void);
  submitHandler:
    null | ((form: HTMLFormElement, event: SubmitEvent) => boolean | undefined);
}

export type ValidationMessage =
  string | ((params: any, element: FormControlElement) => string);

export interface ValidationError {
  element: FormControlElement;
  message: string;
  method: string;
}

export interface ValidationRuleset {
  [key: string]: any;
}

export type ValidationMethodInput = {
  blank: boolean;
  value: string;
  values: string[];
  length: number;
  element: FormControlElement;
  param: any;
  /**
   * Aborted when the result is no longer needed (the field was validated
   * again, or the form was reset). Pass it to fetch() in async methods.
   * Always set when the validator calls the method.
   */
  signal?: AbortSignal;
};

/**
 * Result of an async validation method: true (or "true") when valid;
 * false, or a string to use as the error message, when invalid.
 */
export type AsyncValidationResult = boolean | string;

export type ValidationMethod = (
  input: ValidationMethodInput,
) => boolean | Promise<AsyncValidationResult>;

/** Parameter of the `remote` method: a URL, or request options. */
export type RemoteParam =
  | string
  | {
      url: string;
      /** HTTP method (default GET); `method` is accepted too */
      type?: string;
      method?: string;
      /** extra fields to send; functions are called for their current value */
      data?: Record<string, unknown | (() => unknown)>;
      /** extra request headers */
      headers?: Record<string, string>;
    };

export interface FormControlElement extends HTMLElement {
  form: HTMLFormElement;
  name: string;
  value: string;
  type: string;
  selectedOptions?: HTMLCollectionOf<HTMLOptionElement>;
  validity?: ValidityState;
  files?: FileList;
}
