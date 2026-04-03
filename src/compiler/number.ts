import type { CompiledValidator } from './index.js';
import { addError } from './context.js';

export function compileMinimum(min: number, schemaPath: string): CompiledValidator {
  return (data, path, ctx) => {
    if (typeof data !== 'number') return true;
    if (data >= min) return true;
    addError(ctx, path, `${schemaPath}/minimum`, 'minimum', `must be >= ${min}`, { minimum: min, actual: data });
    return false;
  };
}

export function compileMaximum(max: number, schemaPath: string): CompiledValidator {
  return (data, path, ctx) => {
    if (typeof data !== 'number') return true;
    if (data <= max) return true;
    addError(ctx, path, `${schemaPath}/maximum`, 'maximum', `must be <= ${max}`, { maximum: max, actual: data });
    return false;
  };
}

export function compileExclusiveMinimum(min: number, schemaPath: string): CompiledValidator {
  return (data, path, ctx) => {
    if (typeof data !== 'number') return true;
    if (data > min) return true;
    addError(ctx, path, `${schemaPath}/exclusiveMinimum`, 'exclusiveMinimum', `must be > ${min}`, { exclusiveMinimum: min, actual: data });
    return false;
  };
}

export function compileExclusiveMaximum(max: number, schemaPath: string): CompiledValidator {
  return (data, path, ctx) => {
    if (typeof data !== 'number') return true;
    if (data < max) return true;
    addError(ctx, path, `${schemaPath}/exclusiveMaximum`, 'exclusiveMaximum', `must be < ${max}`, { exclusiveMaximum: max, actual: data });
    return false;
  };
}

export function compileMultipleOf(divisor: number, schemaPath: string): CompiledValidator {
  return (data, path, ctx) => {
    if (typeof data !== 'number') return true;
    const remainder = Math.abs(data / divisor - Math.round(data / divisor));
    if (remainder < 1e-10) return true;
    addError(ctx, path, `${schemaPath}/multipleOf`, 'multipleOf', `must be a multiple of ${divisor}`, { multipleOf: divisor, actual: data });
    return false;
  };
}
