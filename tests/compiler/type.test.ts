import { describe, it, expect } from 'vitest';
import { compile } from '../../src/compiler/index.js';
import { parse } from '../../src/core/parser.js';

function compileSchema(schema: any) {
  return compile(parse(schema));
}

describe('type keyword', () => {
  it('validates string type', () => {
    const check = compileSchema({ type: 'string' });
    expect(check('hello').valid).toBe(true);
    expect(check(42).valid).toBe(false);
    expect(check(null).valid).toBe(false);
  });

  it('validates number type', () => {
    const check = compileSchema({ type: 'number' });
    expect(check(42).valid).toBe(true);
    expect(check(3.14).valid).toBe(true);
    expect(check('42').valid).toBe(false);
  });

  it('validates integer type', () => {
    const check = compileSchema({ type: 'integer' });
    expect(check(42).valid).toBe(true);
    expect(check(3.14).valid).toBe(false);
  });

  it('validates boolean type', () => {
    const check = compileSchema({ type: 'boolean' });
    expect(check(true).valid).toBe(true);
    expect(check('true').valid).toBe(false);
  });

  it('validates null type', () => {
    const check = compileSchema({ type: 'null' });
    expect(check(null).valid).toBe(true);
    expect(check(undefined).valid).toBe(false);
  });

  it('validates array type', () => {
    const check = compileSchema({ type: 'array' });
    expect(check([1, 2]).valid).toBe(true);
    expect(check({}).valid).toBe(false);
  });

  it('validates object type', () => {
    const check = compileSchema({ type: 'object' });
    expect(check({}).valid).toBe(true);
    expect(check([]).valid).toBe(false);
    expect(check(null).valid).toBe(false);
  });

  it('validates union type', () => {
    const check = compileSchema({ type: ['string', 'null'] });
    expect(check('hello').valid).toBe(true);
    expect(check(null).valid).toBe(true);
    expect(check(42).valid).toBe(false);
  });
});

describe('enum keyword', () => {
  it('validates enum values', () => {
    const check = compileSchema({ enum: ['red', 'green', 'blue'] });
    expect(check('red').valid).toBe(true);
    expect(check('yellow').valid).toBe(false);
  });

  it('supports mixed types in enum', () => {
    const check = compileSchema({ enum: [1, 'one', null, true] });
    expect(check(1).valid).toBe(true);
    expect(check('one').valid).toBe(true);
    expect(check(null).valid).toBe(true);
    expect(check(2).valid).toBe(false);
  });

  it('deep-equals objects in enum', () => {
    const check = compileSchema({ enum: [{ a: 1 }, { b: 2 }] });
    expect(check({ a: 1 }).valid).toBe(true);
    expect(check({ a: 2 }).valid).toBe(false);
  });
});

describe('const keyword', () => {
  it('validates const value', () => {
    const check = compileSchema({ const: 'fixed' });
    expect(check('fixed').valid).toBe(true);
    expect(check('other').valid).toBe(false);
  });

  it('deep-equals objects in const', () => {
    const check = compileSchema({ const: { x: 1, y: [2] } });
    expect(check({ x: 1, y: [2] }).valid).toBe(true);
    expect(check({ x: 1, y: [3] }).valid).toBe(false);
  });
});

describe('boolean schemas', () => {
  it('true accepts everything', () => {
    const check = compileSchema(true);
    expect(check(42).valid).toBe(true);
    expect(check(null).valid).toBe(true);
    expect(check({}).valid).toBe(true);
  });

  it('false rejects everything', () => {
    const check = compileSchema(false);
    expect(check(42).valid).toBe(false);
    expect(check(null).valid).toBe(false);
  });
});

describe('empty schema', () => {
  it('accepts everything', () => {
    const check = compileSchema({});
    expect(check(42).valid).toBe(true);
    expect(check('hello').valid).toBe(true);
    expect(check(null).valid).toBe(true);
  });
});

describe('error messages', () => {
  it('produces human-readable message for type mismatch', () => {
    const check = compileSchema({ type: 'string' });
    const result = check(42);
    expect(result.valid).toBe(false);
    if (!result.valid) {
      expect(result.errors[0].message).toContain('string');
      expect(result.errors[0].keyword).toBe('type');
      expect(result.errors[0].path).toBe('');
    }
  });
});
