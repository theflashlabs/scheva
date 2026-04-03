import { bench, describe } from 'vitest';
import { compile } from '../../src/index.js';

const simpleSchema = { type: 'string', minLength: 1, maxLength: 100 } as const;
const objectSchema = {
  type: 'object',
  properties: {
    name: { type: 'string', minLength: 1 },
    age: { type: 'integer', minimum: 0, maximum: 150 },
    email: { type: 'string' },
    tags: { type: 'array', items: { type: 'string' }, maxItems: 10 },
  },
  required: ['name', 'age'],
} as const;

const validSimple = 'hello world';
const invalidSimple = '';
const validObject = { name: 'Alice', age: 30, email: 'alice@example.com', tags: ['admin'] };
const invalidObject = { name: '', age: -1, email: 42 };

describe('closure compiler', () => {
  const simpleCheck = compile(simpleSchema);
  const objectCheck = compile(objectSchema);

  bench('simple string - valid', () => { simpleCheck(validSimple); });
  bench('simple string - invalid', () => { simpleCheck(invalidSimple); });
  bench('object - valid', () => { objectCheck(validObject); });
  bench('object - invalid', () => { objectCheck(invalidObject); });
  bench('compile simple schema', () => { compile(simpleSchema); });
  bench('compile object schema', () => { compile(objectSchema); });
});
