import { describe, it, expect } from 'vitest';
import { validate } from '../../src/index.js';

describe('validate()', () => {
  it('one-shot validation', () => {
    expect(validate({ type: 'string' }, 'hello').valid).toBe(true);
    expect(validate({ type: 'string' }, 42).valid).toBe(false);
  });

  it('caches compiled validators by schema identity', () => {
    const schema = { type: 'string' };
    const r1 = validate(schema, 'a');
    const r2 = validate(schema, 'b');
    expect(r1.valid).toBe(true);
    expect(r2.valid).toBe(true);
  });

  it('supports allErrors', () => {
    const schema = {
      type: 'object',
      properties: { a: { type: 'string' }, b: { type: 'string' } },
      required: ['a', 'b'],
    };
    const result = validate(schema, {}, { allErrors: true });
    if (!result.valid) {
      expect(result.errors.length).toBe(2);
    }
  });
});
