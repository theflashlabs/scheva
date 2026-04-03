import { describe, it, expect } from 'vitest';
import { compile } from '../../src/compiler/index.js';
import { parse } from '../../src/core/parser.js';

function compileSchema(schema: any) {
  return compile(parse(schema));
}

describe('$dynamicRef / $dynamicAnchor', () => {
  it('resolves $dynamicRef to $dynamicAnchor in outer scope', () => {
    const check = compileSchema({
      $id: 'https://example.com/tree',
      $dynamicAnchor: 'node',
      type: 'object',
      properties: {
        value: { type: 'number' },
        children: {
          type: 'array',
          items: { $dynamicRef: '#node' },
        },
      },
    });

    expect(check({
      value: 1,
      children: [
        { value: 2, children: [] },
        { value: 3, children: [{ value: 4, children: [] }] },
      ],
    }).valid).toBe(true);

    expect(check({
      value: 1,
      children: [{ value: 'not a number', children: [] }],
    }).valid).toBe(false);
  });
});
