import { describe, it, expect } from 'vitest';
import { compile } from '../../src/compiler/index.js';
import { parse } from '../../src/core/parser.js';

function compileSchema(schema: any) {
  return compile(parse(schema));
}

describe('string keywords', () => {
  it('minLength', () => {
    const check = compileSchema({ type: 'string', minLength: 3 });
    expect(check('abc').valid).toBe(true);
    expect(check('ab').valid).toBe(false);
  });

  it('maxLength', () => {
    const check = compileSchema({ type: 'string', maxLength: 5 });
    expect(check('hello').valid).toBe(true);
    expect(check('helloo').valid).toBe(false);
  });

  it('pattern', () => {
    const check = compileSchema({ type: 'string', pattern: '^[a-z]+$' });
    expect(check('hello').valid).toBe(true);
    expect(check('Hello').valid).toBe(false);
  });

  it('counts Unicode characters correctly', () => {
    const check = compileSchema({ type: 'string', minLength: 1, maxLength: 2 });
    expect(check('👋').valid).toBe(true);
    expect(check('👋🌍').valid).toBe(true);
    expect(check('👋🌍🎉').valid).toBe(false);
  });

  it('skips checks for non-strings', () => {
    const check = compileSchema({ minLength: 3 });
    expect(check(42).valid).toBe(true);
  });
});
