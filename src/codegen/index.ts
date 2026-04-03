import type { SchemaNode } from '../core/schema-node.js';
import type { ValidationResult, ValidateCallOptions, CompileOptions } from '../core/types.js';
import { compile as closureCompile } from '../compiler/index.js';

export function compile<T = unknown>(
  node: SchemaNode,
  options?: CompileOptions,
): (data: unknown, callOptions?: ValidateCallOptions) => ValidationResult<T> {
  const validator = closureCompile<T>(node, options);

  try {
    // Wrap in new Function for V8 JIT — the wrapper itself gets optimized
    const jitWrapper = new Function(
      'validator',
      `return function schevaValidate(data, options) {
        return validator(data, options);
      }`,
    )(validator);
    return jitWrapper;
  } catch {
    // CSP blocks new Function — fall back to closure
    return validator;
  }
}
