import type { CompiledValidator } from './index.js';
import type { CompilationContext } from './context.js';
import type { SchemaNode } from '../core/schema-node.js';
import { addError } from './context.js';
import { compileNode } from './index.js';

export function compileUnevaluatedProperties(
  schema: SchemaNode,
  schemaPath: string,
  compilationCtx: CompilationContext,
): CompiledValidator {
  // If schema is a boolean false node, reject any unevaluated property
  const isFalseSchema = schema.kind === 'boolean' && !schema.value;
  const unevalValidator = isFalseSchema ? undefined : compileNode(schema, compilationCtx);

  return (data, path, ctx) => {
    if (typeof data !== 'object' || data === null || Array.isArray(data)) return true;
    if (!ctx.annotations) return true;
    const obj = data as Record<string, unknown>;
    let valid = true;
    for (const key of Object.keys(obj)) {
      if (!ctx.annotations.evaluatedProperties.has(key)) {
        if (isFalseSchema) {
          addError(ctx, path, `${schemaPath}/unevaluatedProperties`, 'unevaluatedProperties',
            `property "${key}" is unevaluated and not allowed`, { unevaluatedProperty: key });
          valid = false;
          if (ctx.bailed) return false;
        } else {
          if (!unevalValidator!(obj[key], `${path}/${key}`, ctx)) {
            valid = false;
            if (ctx.bailed) return false;
          }
        }
      }
    }
    return valid;
  };
}

export function compileUnevaluatedItems(
  schema: SchemaNode,
  schemaPath: string,
  compilationCtx: CompilationContext,
): CompiledValidator {
  const isFalseSchema = schema.kind === 'boolean' && !schema.value;
  const unevalValidator = isFalseSchema ? undefined : compileNode(schema, compilationCtx);

  return (data, path, ctx) => {
    if (!Array.isArray(data)) return true;
    if (!ctx.annotations) return true;
    let valid = true;
    for (let i = ctx.annotations.evaluatedItems + 1; i < data.length; i++) {
      if (isFalseSchema) {
        addError(ctx, path, `${schemaPath}/unevaluatedItems`, 'unevaluatedItems',
          `item at index ${i} is unevaluated and not allowed`, { unevaluatedIndex: i });
        valid = false;
        if (ctx.bailed) return false;
      } else {
        if (!unevalValidator!(data[i], `${path}/${i}`, ctx)) {
          valid = false;
          if (ctx.bailed) return false;
        }
      }
    }
    return valid;
  };
}
