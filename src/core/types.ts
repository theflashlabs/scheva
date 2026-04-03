/** JSON Schema value — the raw input before parsing */
export type Schema = boolean | SchemaObject;

export interface SchemaObject {
  [key: string]: unknown;
}

/** Error produced by a validation failure */
export interface SchemaError {
  /** JSON Pointer (RFC 6901) to the failing data location */
  path: string;
  /** JSON Pointer into the schema that triggered the error */
  schemaPath: string;
  /** The keyword that failed (e.g., "type", "minimum") */
  keyword: string;
  /** Human-readable error message */
  message: string;
  /** Keyword-specific parameters for programmatic use */
  params: Record<string, unknown>;
}

/** Discriminated union result — success carries typed data, failure carries errors */
export type ValidationResult<T = unknown> =
  | { valid: true; data: T }
  | { valid: false; data: undefined; errors: SchemaError[] };

/** Options passed at validation time (not compile time) */
export interface ValidateCallOptions {
  /** Collect all errors instead of bailing on first. Default: false */
  allErrors?: boolean;
}

/** A compiled validator function */
export type ValidatorFn<T = unknown> = (
  data: unknown,
  options?: ValidateCallOptions,
) => ValidationResult<T>;

/** Format validator: returns true if the string matches the format */
export type FormatValidator = (value: string) => boolean;

/** Map of format name → validator function */
export type FormatMap = Record<string, FormatValidator>;

/** Options for compile() */
export interface CompileOptions {
  /** Format validators to use. Import from 'scheva/formats'. */
  formats?: FormatMap;
  /** Maximum schema nesting depth. Default: 128 */
  maxDepth?: number;
}

/** Options for the one-shot validate() function */
export interface ValidateOptions extends CompileOptions, ValidateCallOptions {}
