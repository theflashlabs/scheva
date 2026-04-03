import { describe, it, expect } from 'vitest';
import { compile } from '../../src/index.js';

describe('compile()', () => {
  it('compiles and validates', () => {
    const check = compile({ type: 'string' });
    expect(check('hello').valid).toBe(true);
    expect(check(42).valid).toBe(false);
  });

  it('returns typed data on success', () => {
    const check = compile({ type: 'string' });
    const result = check('hello');
    if (result.valid) {
      expect(result.data).toBe('hello');
    }
  });

  it('returns errors on failure', () => {
    const check = compile({ type: 'string' });
    const result = check(42);
    if (!result.valid) {
      expect(result.errors.length).toBeGreaterThan(0);
      expect(result.errors[0].keyword).toBe('type');
    }
  });

  it('supports allErrors option at validation time', () => {
    const check = compile({
      type: 'object',
      properties: { a: { type: 'string' }, b: { type: 'string' } },
      required: ['a', 'b'],
    });
    const result1 = check({});
    if (!result1.valid) {
      expect(result1.errors.length).toBe(1);
    }
    const result2 = check({}, { allErrors: true });
    if (!result2.valid) {
      expect(result2.errors.length).toBe(2);
    }
  });

  it('data is same reference on success', () => {
    const check = compile({ type: 'object' });
    const input = { name: 'test' };
    const result = check(input);
    if (result.valid) {
      expect(result.data).toBe(input);
    }
  });
});
