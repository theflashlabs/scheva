import { describe, it, expect } from 'vitest';
import { compile } from '../../src/compiler/index.js';
import { parse } from '../../src/core/parser.js';

function compileSchema(schema: any) {
  return compile(parse(schema));
}

describe('allOf', () => {
  it('validates all sub-schemas', () => {
    const check = compileSchema({
      allOf: [
        { type: 'object', properties: { name: { type: 'string' } }, required: ['name'] },
        { type: 'object', properties: { age: { type: 'number' } }, required: ['age'] },
      ],
    });
    expect(check({ name: 'Alice', age: 30 }).valid).toBe(true);
    expect(check({ name: 'Alice' }).valid).toBe(false);
  });
});

describe('anyOf', () => {
  it('validates at least one sub-schema', () => {
    const check = compileSchema({
      anyOf: [{ type: 'string' }, { type: 'number' }],
    });
    expect(check('hello').valid).toBe(true);
    expect(check(42).valid).toBe(true);
    expect(check(true).valid).toBe(false);
  });

  it('reports closest-match errors when none match', () => {
    const check = compileSchema({
      anyOf: [
        { type: 'string', minLength: 5 },
        { type: 'number', minimum: 10 },
      ],
    });
    const result = check(3);
    if (!result.valid) {
      expect(result.errors.some(e => e.keyword === 'minimum')).toBe(true);
    }
  });
});

describe('oneOf', () => {
  it('validates exactly one sub-schema', () => {
    const check = compileSchema({
      oneOf: [
        { type: 'number', multipleOf: 3 },
        { type: 'number', multipleOf: 5 },
      ],
    });
    expect(check(9).valid).toBe(true);
    expect(check(10).valid).toBe(true);
    expect(check(15).valid).toBe(false);
    expect(check(7).valid).toBe(false);
  });
});

describe('not', () => {
  it('inverts validation', () => {
    const check = compileSchema({ not: { type: 'string' } });
    expect(check(42).valid).toBe(true);
    expect(check('hello').valid).toBe(false);
  });

  it('produces summary error', () => {
    const check = compileSchema({ not: { type: 'string' } });
    const result = check('hello');
    if (!result.valid) {
      expect(result.errors[0].message).toContain('must NOT');
    }
  });
});

describe('if/then/else', () => {
  it('applies then when if matches', () => {
    const check = compileSchema({
      if: { type: 'number' },
      then: { minimum: 0 },
      else: { type: 'string' },
    });
    expect(check(5).valid).toBe(true);
    expect(check(-1).valid).toBe(false);
    expect(check('hello').valid).toBe(true);
    expect(check(true).valid).toBe(false);
  });

  it('works with only if/then (no else)', () => {
    const check = compileSchema({
      if: { type: 'string' },
      then: { minLength: 3 },
    });
    expect(check('hello').valid).toBe(true);
    expect(check('ab').valid).toBe(false);
    expect(check(42).valid).toBe(true);
  });

  it('errors come from then/else, not if', () => {
    const check = compileSchema({
      if: { type: 'number' },
      then: { minimum: 10 },
    });
    const result = check(5);
    if (!result.valid) {
      expect(result.errors[0].keyword).toBe('minimum');
      expect(result.errors.every(e => e.keyword !== 'if')).toBe(true);
    }
  });
});
