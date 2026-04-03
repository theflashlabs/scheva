import type { CompiledValidator } from './index.js';
import type { CompilationContext } from './context.js';
import type { SchemaNode } from '../core/schema-node.js';
import { addError } from './context.js';
import { compileNode } from './index.js';

export function compileItems(itemSchema: SchemaNode, schemaPath: string, compilationCtx: CompilationContext): CompiledValidator {
  const itemValidator = compileNode(itemSchema, compilationCtx);
  return (data, path, ctx) => {
    if (!Array.isArray(data)) return true;
    if (ctx.annotations) ctx.annotations.evaluatedItems = data.length - 1;
    let valid = true;
    for (let i = 0; i < data.length; i++) {
      if (!itemValidator(data[i], `${path}/${i}`, ctx)) {
        valid = false;
        if (ctx.bailed) return false;
      }
    }
    return valid;
  };
}

export function compilePrefixItems(
  prefixSchemas: SchemaNode[],
  itemSchema: SchemaNode | undefined,
  schemaPath: string,
  compilationCtx: CompilationContext,
): CompiledValidator {
  const prefixValidators = prefixSchemas.map(s => compileNode(s, compilationCtx));
  const restValidator = itemSchema ? compileNode(itemSchema, compilationCtx) : undefined;

  return (data, path, ctx) => {
    if (!Array.isArray(data)) return true;
    let valid = true;
    for (let i = 0; i < data.length; i++) {
      if (i < prefixValidators.length) {
        if (!prefixValidators[i](data[i], `${path}/${i}`, ctx)) {
          valid = false;
          if (ctx.bailed) return false;
        }
      } else if (restValidator) {
        if (!restValidator(data[i], `${path}/${i}`, ctx)) {
          valid = false;
          if (ctx.bailed) return false;
        }
      }
    }
    if (ctx.annotations) {
      const maxPrefixIdx = Math.min(data.length - 1, prefixValidators.length - 1);
      const maxRestIdx = restValidator ? data.length - 1 : maxPrefixIdx;
      ctx.annotations.evaluatedItems = Math.max(ctx.annotations.evaluatedItems, maxRestIdx);
    }
    return valid;
  };
}

export function compileMinItems(min: number, schemaPath: string): CompiledValidator {
  return (data, path, ctx) => {
    if (!Array.isArray(data)) return true;
    if (data.length >= min) return true;
    addError(ctx, path, `${schemaPath}/minItems`, 'minItems', `must have at least ${min} items`, { minItems: min, actual: data.length });
    return false;
  };
}

export function compileMaxItems(max: number, schemaPath: string): CompiledValidator {
  return (data, path, ctx) => {
    if (!Array.isArray(data)) return true;
    if (data.length <= max) return true;
    addError(ctx, path, `${schemaPath}/maxItems`, 'maxItems', `must have at most ${max} items`, { maxItems: max, actual: data.length });
    return false;
  };
}

function deepEqual(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (a === null || b === null) return false;
  if (typeof a !== typeof b) return false;
  if (typeof a !== 'object') return false;
  if (Array.isArray(a)) {
    if (!Array.isArray(b)) return false;
    if (a.length !== b.length) return false;
    return a.every((val, i) => deepEqual(val, b[i]));
  }
  const aObj = a as Record<string, unknown>;
  const bObj = b as Record<string, unknown>;
  const aKeys = Object.keys(aObj);
  if (aKeys.length !== Object.keys(bObj).length) return false;
  return aKeys.every(key => deepEqual(aObj[key], bObj[key]));
}

export function compileUniqueItems(schemaPath: string): CompiledValidator {
  return (data, path, ctx) => {
    if (!Array.isArray(data)) return true;
    for (let i = 0; i < data.length; i++) {
      for (let j = i + 1; j < data.length; j++) {
        if (deepEqual(data[i], data[j])) {
          addError(ctx, path, `${schemaPath}/uniqueItems`, 'uniqueItems', `must have unique items (items ${i} and ${j} are equal)`, { i, j });
          return false;
        }
      }
    }
    return true;
  };
}

export function compileContains(
  containsSchema: SchemaNode,
  minContains: number | undefined,
  maxContains: number | undefined,
  schemaPath: string,
  compilationCtx: CompilationContext,
): CompiledValidator {
  const containsValidator = compileNode(containsSchema, compilationCtx);
  const min = minContains ?? 1;
  const max = maxContains ?? Infinity;

  return (data, path, ctx) => {
    if (!Array.isArray(data)) return true;
    let count = 0;
    for (let i = 0; i < data.length; i++) {
      const tempCtx = { errors: [], allErrors: false, bailed: false };
      if (containsValidator(data[i], `${path}/${i}`, tempCtx)) {
        count++;
      }
    }
    if (count >= min && count <= max) return true;
    if (count < min) {
      addError(ctx, path, `${schemaPath}/contains`, 'contains', `must contain at least ${min} matching items`, { minContains: min, actual: count });
    } else {
      addError(ctx, path, `${schemaPath}/contains`, 'contains', `must contain at most ${max} matching items`, { maxContains: max, actual: count });
    }
    return false;
  };
}
