import { describe, it, expect } from 'vitest';
import { compile } from '../../src/compiler/index.js';
import { parse } from '../../src/core/parser.js';

function compileSchema(schema: any) {
  return compile(parse(schema));
}

describe('unevaluatedProperties', () => {
  it('rejects properties not covered by properties or allOf', () => {
    const check = compileSchema({
      type: 'object',
      properties: { name: { type: 'string' } },
      unevaluatedProperties: false,
    });
    expect(check({ name: 'Alice' }).valid).toBe(true);
    expect(check({ name: 'Alice', extra: 1 }).valid).toBe(false);
  });

  it('allOf schemas contribute to evaluated set', () => {
    const check = compileSchema({
      type: 'object',
      allOf: [
        { properties: { name: { type: 'string' } } },
        { properties: { age: { type: 'number' } } },
      ],
      unevaluatedProperties: false,
    });
    expect(check({ name: 'Alice', age: 30 }).valid).toBe(true);
    expect(check({ name: 'Alice', age: 30, extra: 1 }).valid).toBe(false);
  });

  it('if/then contributes to evaluated set', () => {
    const check = compileSchema({
      type: 'object',
      properties: { kind: { type: 'string' } },
      if: { properties: { kind: { const: 'a' } } },
      then: { properties: { a_value: { type: 'number' } } },
      else: { properties: { b_value: { type: 'string' } } },
      unevaluatedProperties: false,
    });
    expect(check({ kind: 'a', a_value: 42 }).valid).toBe(true);
    expect(check({ kind: 'b', b_value: 'hello' }).valid).toBe(true);
    expect(check({ kind: 'a', a_value: 42, extra: 1 }).valid).toBe(false);
  });

  it('unevaluatedProperties with schema validates remaining', () => {
    const check = compileSchema({
      type: 'object',
      properties: { name: { type: 'string' } },
      unevaluatedProperties: { type: 'number' },
    });
    expect(check({ name: 'Alice', score: 42 }).valid).toBe(true);
    expect(check({ name: 'Alice', score: 'high' }).valid).toBe(false);
  });
});

describe('unevaluatedItems', () => {
  it('rejects items not covered by prefixItems', () => {
    const check = compileSchema({
      type: 'array',
      prefixItems: [{ type: 'string' }],
      unevaluatedItems: false,
    });
    expect(check(['hello']).valid).toBe(true);
    expect(check(['hello', 42]).valid).toBe(false);
  });

  it('allOf items contribute to evaluated set', () => {
    const check = compileSchema({
      type: 'array',
      allOf: [
        { prefixItems: [{ type: 'string' }] },
      ],
      unevaluatedItems: false,
    });
    expect(check(['hello']).valid).toBe(true);
    expect(check(['hello', 42]).valid).toBe(false);
  });
});
