import { describe, it, expect } from 'vitest';
import { compile as closureCompile } from '../../src/compiler/index.js';
import { compile as codegenCompile } from '../../src/codegen/index.js';
import { parse } from '../../src/core/parser.js';

const schemas = [
  { type: 'string' },
  { type: 'number', minimum: 0, maximum: 100 },
  { type: 'string', minLength: 1, maxLength: 10, pattern: '^[a-z]+$' },
  { type: 'array', items: { type: 'number' }, minItems: 1 },
  { type: 'object', properties: { name: { type: 'string' }, age: { type: 'number' } }, required: ['name'] },
  { enum: ['a', 'b', 1] },
  { const: 42 },
  true,
  false,
  { type: ['string', 'null'] },
  { allOf: [{ type: 'object', properties: { a: { type: 'string' } } }, { required: ['a'] }] },
  { anyOf: [{ type: 'string' }, { type: 'number' }] },
  { oneOf: [{ type: 'string' }, { type: 'number' }] },
  { not: { type: 'string' } },
  { if: { type: 'number' }, then: { minimum: 0 }, else: { type: 'string' } },
];

const testData = [
  'hello', '', 42, 0, -1, 100, 101, 3.14, true, false, null,
  [], [1, 2], ['a', 'b'],
  {}, { name: 'Alice' }, { name: 'Alice', age: 30 }, { age: 30 },
  { name: 42 }, 'abc', 'HELLO', 'abcdefghijk',
];

describe('closure/codegen parity', () => {
  for (const schema of schemas) {
    describe(`schema: ${JSON.stringify(schema).slice(0, 60)}`, () => {
      const node = parse(schema as any);
      const closureValidator = closureCompile(node);
      const codegenValidator = codegenCompile(node);

      for (const data of testData) {
        it(`data: ${JSON.stringify(data)}`, () => {
          const closureResult = closureValidator(data);
          const codegenResult = codegenValidator(data);
          expect(codegenResult.valid).toBe(closureResult.valid);
          if (!closureResult.valid && !codegenResult.valid) {
            const closureKeywords = closureResult.errors.map(e => e.keyword).sort();
            const codegenKeywords = codegenResult.errors.map(e => e.keyword).sort();
            expect(codegenKeywords).toEqual(closureKeywords);
          }
        });
      }
    });
  }
});
