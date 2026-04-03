import type { Schema, CompileOptions, ValidateOptions, ValidatorFn, ValidationResult } from './core/types.js';
import { parse } from './core/parser.js';
import { compile as closureCompile } from './compiler/index.js';

export type { Schema, CompileOptions, ValidateOptions, ValidatorFn, ValidationResult, SchemaError, ValidateCallOptions, FormatMap, FormatValidator } from './core/types.js';
export type { Static } from './types/static.js';

export function compile<T = unknown>(
  schema: Schema,
  options?: CompileOptions,
): ValidatorFn<T> {
  const node = parse(schema, { maxDepth: options?.maxDepth });
  return closureCompile<T>(node, options);
}

const validateCache = new WeakMap<object, ValidatorFn>();

export function validate<T = unknown>(
  schema: Schema,
  data: unknown,
  options?: ValidateOptions,
): ValidationResult<T> {
  const { allErrors, ...compileOpts } = options ?? {};

  let validator: ValidatorFn<T>;

  if (typeof schema === 'object' && schema !== null) {
    const cached = validateCache.get(schema);
    if (cached) {
      validator = cached as ValidatorFn<T>;
    } else {
      validator = compile<T>(schema, compileOpts);
      validateCache.set(schema, validator);
    }
  } else {
    validator = compile<T>(schema, compileOpts);
  }

  return validator(data, { allErrors });
}
