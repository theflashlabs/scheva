import { describe, it, expect } from 'vitest';
import type {
  SchemaError,
  ValidationResult,
  ValidatorFn,
  CompileOptions,
  ValidateCallOptions,
  ValidateOptions,
} from '../../src/core/types.js';

describe('core types', () => {
  it('ValidationResult discriminated union narrows correctly', () => {
    const success: ValidationResult<{ name: string }> = {
      valid: true,
      data: { name: 'test' },
    };

    const failure: ValidationResult<{ name: string }> = {
      valid: false,
      data: undefined,
      errors: [
        {
          path: '/name',
          schemaPath: '/properties/name/type',
          keyword: 'type',
          message: 'must be string',
          params: { expected: 'string', actual: 'number' },
        },
      ],
    };

    if (success.valid) {
      expect(success.data.name).toBe('test');
    }

    if (!failure.valid) {
      expect(failure.errors).toHaveLength(1);
      expect(failure.errors[0].path).toBe('/name');
    }
  });

  it('ValidatorFn accepts ValidateCallOptions', () => {
    const fn: ValidatorFn<string> = (data, options?) => {
      if (typeof data === 'string') {
        return { valid: true, data };
      }
      return {
        valid: false,
        data: undefined,
        errors: [{
          path: '',
          schemaPath: '/type',
          keyword: 'type',
          message: 'must be string',
          params: { expected: 'string', actual: typeof data },
        }],
      };
    };

    const result = fn('hello');
    expect(result.valid).toBe(true);

    const result2 = fn(42, { allErrors: true });
    expect(result2.valid).toBe(false);
  });
});
