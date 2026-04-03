import { describe, it, expect } from 'vitest';
import { compile } from '../../src/compiler/index.js';
import { parse } from '../../src/core/parser.js';

function compileSchema(schema: any) {
  return compile(parse(schema));
}

describe('number keywords', () => {
  it('minimum', () => {
    const check = compileSchema({ type: 'number', minimum: 5 });
    expect(check(5).valid).toBe(true);
    expect(check(6).valid).toBe(true);
    expect(check(4).valid).toBe(false);
  });

  it('maximum', () => {
    const check = compileSchema({ type: 'number', maximum: 10 });
    expect(check(10).valid).toBe(true);
    expect(check(9).valid).toBe(true);
    expect(check(11).valid).toBe(false);
  });

  it('exclusiveMinimum', () => {
    const check = compileSchema({ type: 'number', exclusiveMinimum: 5 });
    expect(check(6).valid).toBe(true);
    expect(check(5).valid).toBe(false);
  });

  it('exclusiveMaximum', () => {
    const check = compileSchema({ type: 'number', exclusiveMaximum: 10 });
    expect(check(9).valid).toBe(true);
    expect(check(10).valid).toBe(false);
  });

  it('multipleOf', () => {
    const check = compileSchema({ type: 'number', multipleOf: 3 });
    expect(check(9).valid).toBe(true);
    expect(check(10).valid).toBe(false);
  });

  it('multipleOf with floating point', () => {
    const check = compileSchema({ type: 'number', multipleOf: 0.01 });
    expect(check(1.23).valid).toBe(true);
  });

  it('skips number checks for non-numbers', () => {
    const check = compileSchema({ minimum: 5 });
    expect(check('hello').valid).toBe(true);
  });

  it('produces readable error', () => {
    const check = compileSchema({ type: 'number', minimum: 5 });
    const result = check(3);
    if (!result.valid) {
      expect(result.errors[0].message).toContain('>= 5');
      expect(result.errors[0].params).toEqual({ minimum: 5, actual: 3 });
    }
  });
});
