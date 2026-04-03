import type { CompiledValidator } from './index.js';
import { addError } from './context.js';

function stringLength(str: string): number {
  return [...str].length;
}

export function compileMinLength(min: number, schemaPath: string): CompiledValidator {
  return (data, path, ctx) => {
    if (typeof data !== 'string') return true;
    if (stringLength(data) >= min) return true;
    addError(ctx, path, `${schemaPath}/minLength`, 'minLength', `must have at least ${min} characters`, { minLength: min, actual: stringLength(data) });
    return false;
  };
}

export function compileMaxLength(max: number, schemaPath: string): CompiledValidator {
  return (data, path, ctx) => {
    if (typeof data !== 'string') return true;
    if (stringLength(data) <= max) return true;
    addError(ctx, path, `${schemaPath}/maxLength`, 'maxLength', `must have at most ${max} characters`, { maxLength: max, actual: stringLength(data) });
    return false;
  };
}

export function compilePattern(pattern: string, schemaPath: string): CompiledValidator {
  const regex = new RegExp(pattern, 'u');
  return (data, path, ctx) => {
    if (typeof data !== 'string') return true;
    if (regex.test(data)) return true;
    addError(ctx, path, `${schemaPath}/pattern`, 'pattern', `must match pattern "${pattern}"`, { pattern, actual: data });
    return false;
  };
}
