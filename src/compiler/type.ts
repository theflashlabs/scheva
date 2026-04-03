import type { JsonSchemaType } from '../core/schema-node.js';
import type { ValidationContext } from './context.js';
import { addError } from './context.js';

export type KeywordValidator = (
  data: unknown,
  path: string,
  ctx: ValidationContext,
) => boolean;

function getType(data: unknown): string {
  if (data === null) return 'null';
  if (Array.isArray(data)) return 'array';
  return typeof data;
}

function isInteger(data: unknown): boolean {
  return typeof data === 'number' && Number.isInteger(data);
}

export function compileType(types: JsonSchemaType[], schemaPath: string): KeywordValidator {
  return (data, path, ctx) => {
    const actual = getType(data);
    for (const t of types) {
      if (t === 'integer') {
        if (isInteger(data)) return true;
      } else if (actual === t) {
        return true;
      }
    }
    addError(ctx, path, `${schemaPath}/type`, 'type', `must be ${types.join(' or ')}`, {
      expected: types,
      actual,
    });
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
  const bKeys = Object.keys(bObj);
  if (aKeys.length !== bKeys.length) return false;
  return aKeys.every(key => deepEqual(aObj[key], bObj[key]));
}

export function compileEnum(values: unknown[], schemaPath: string): KeywordValidator {
  return (data, path, ctx) => {
    for (const val of values) {
      if (deepEqual(data, val)) return true;
    }
    addError(ctx, path, `${schemaPath}/enum`, 'enum', `must be one of the allowed values`, {
      allowedValues: values,
      actual: data,
    });
    return false;
  };
}

export function compileConst(value: unknown, schemaPath: string): KeywordValidator {
  return (data, path, ctx) => {
    if (deepEqual(data, value)) return true;
    addError(ctx, path, `${schemaPath}/const`, 'const', `must be equal to constant`, {
      expected: value,
      actual: data,
    });
    return false;
  };
}
