import type { Annotations } from '../core/trace.js';
import type { SchemaError, ValidateCallOptions } from '../core/types.js';

export interface CompilationContext {
  maxDepth: number;
  needsAnnotations: boolean;
  formats?: Record<string, (value: string) => boolean>;
  dynamicAnchors: Map<string, import('../core/schema-node.js').SchemaNode>;
}

export interface ValidationContext {
  errors: SchemaError[];
  allErrors: boolean;
  bailed: boolean;
  annotations?: Annotations;
}

export function createValidationContext(options?: ValidateCallOptions): ValidationContext {
  return {
    errors: [],
    allErrors: options?.allErrors ?? false,
    bailed: false,
  };
}

export function addError(
  ctx: ValidationContext,
  path: string,
  schemaPath: string,
  keyword: string,
  message: string,
  params: Record<string, unknown>,
): void {
  ctx.errors.push({ path, schemaPath, keyword, message, params });
  if (!ctx.allErrors) {
    ctx.bailed = true;
  }
}
