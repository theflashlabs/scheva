import { describe, it, expect } from 'vitest';
import { compile } from '../../src/compiler/index.js';
import { parse } from '../../src/core/parser.js';

function compileSchema(schema: any) {
  return compile(parse(schema));
}

describe('array keywords', () => {
  it('items validates all elements', () => {
    const check = compileSchema({ type: 'array', items: { type: 'number' } });
    expect(check([1, 2, 3]).valid).toBe(true);
    expect(check([1, 'two', 3]).valid).toBe(false);
  });

  it('prefixItems validates positional elements', () => {
    const check = compileSchema({
      type: 'array',
      prefixItems: [{ type: 'string' }, { type: 'number' }],
    });
    expect(check(['hello', 42]).valid).toBe(true);
    expect(check(['hello', 42, true]).valid).toBe(true);
    expect(check([42, 'hello']).valid).toBe(false);
  });

  it('prefixItems + items validates both', () => {
    const check = compileSchema({
      type: 'array',
      prefixItems: [{ type: 'string' }],
      items: { type: 'number' },
    });
    expect(check(['hello', 1, 2]).valid).toBe(true);
    expect(check(['hello', 'world']).valid).toBe(false);
  });

  it('minItems', () => {
    const check = compileSchema({ type: 'array', minItems: 2 });
    expect(check([1, 2]).valid).toBe(true);
    expect(check([1]).valid).toBe(false);
  });

  it('maxItems', () => {
    const check = compileSchema({ type: 'array', maxItems: 3 });
    expect(check([1, 2, 3]).valid).toBe(true);
    expect(check([1, 2, 3, 4]).valid).toBe(false);
  });

  it('uniqueItems', () => {
    const check = compileSchema({ type: 'array', uniqueItems: true });
    expect(check([1, 2, 3]).valid).toBe(true);
    expect(check([1, 2, 1]).valid).toBe(false);
    expect(check([{ a: 1 }, { a: 2 }]).valid).toBe(true);
    expect(check([{ a: 1 }, { a: 1 }]).valid).toBe(false);
  });

  it('contains', () => {
    const check = compileSchema({
      type: 'array',
      contains: { type: 'number', minimum: 5 },
    });
    expect(check([1, 2, 5]).valid).toBe(true);
    expect(check([1, 2, 3]).valid).toBe(false);
  });

  it('minContains / maxContains', () => {
    const check = compileSchema({
      type: 'array',
      contains: { type: 'number' },
      minContains: 2,
      maxContains: 3,
    });
    expect(check([1, 'a', 2]).valid).toBe(true);
    expect(check([1, 'a']).valid).toBe(false);
    expect(check([1, 2, 3, 4]).valid).toBe(false);
  });

  it('error path includes array index', () => {
    const check = compileSchema({ type: 'array', items: { type: 'string' } });
    const result = check(['hello', 42]);
    if (!result.valid) {
      expect(result.errors[0].path).toBe('/1');
    }
  });
});
