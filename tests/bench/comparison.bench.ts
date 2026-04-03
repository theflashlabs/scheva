import { bench, describe } from 'vitest';
import { compile as schevaCompile } from '../../src/index.js';
import { compile as schevaCodegenCompile } from '../../src/codegen/index.js';
import { parse } from '../../src/core/parser.js';
import Ajv from 'ajv';

const ajv = new Ajv();

// --- Schemas ---

const simpleString = { type: 'string', minLength: 1, maxLength: 100 } as const;

const objectSchema = {
  type: 'object',
  properties: {
    name: { type: 'string', minLength: 1 },
    age: { type: 'integer', minimum: 0, maximum: 150 },
    email: { type: 'string' },
    tags: { type: 'array', items: { type: 'string' }, maxItems: 10 },
  },
  required: ['name', 'age'],
  additionalProperties: false,
} as const;

const nestedSchema = {
  type: 'object',
  properties: {
    user: {
      type: 'object',
      properties: {
        name: { type: 'string' },
        address: {
          type: 'object',
          properties: {
            street: { type: 'string' },
            city: { type: 'string' },
            zip: { type: 'string', pattern: '^\\d{5}$' },
          },
          required: ['street', 'city'],
        },
      },
      required: ['name'],
    },
    orders: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          id: { type: 'integer' },
          total: { type: 'number', minimum: 0 },
          items: {
            type: 'array',
            items: { type: 'string' },
            minItems: 1,
          },
        },
        required: ['id', 'total', 'items'],
      },
    },
  },
  required: ['user'],
};

const combinatorSchema = {
  oneOf: [
    { type: 'object', properties: { kind: { const: 'a' }, value: { type: 'string' } }, required: ['kind', 'value'] },
    { type: 'object', properties: { kind: { const: 'b' }, value: { type: 'number' } }, required: ['kind', 'value'] },
    { type: 'object', properties: { kind: { const: 'c' }, value: { type: 'boolean' } }, required: ['kind', 'value'] },
  ],
};

// --- Test Data ---

const validSimple = 'hello world';
const invalidSimple = '';

const validObject = { name: 'Alice', age: 30, email: 'alice@example.com', tags: ['admin'] };
const invalidObject = { name: '', age: -1, email: 42 };

const validNested = {
  user: {
    name: 'Alice',
    address: { street: '123 Main St', city: 'Springfield', zip: '62701' },
  },
  orders: [
    { id: 1, total: 29.99, items: ['Widget'] },
    { id: 2, total: 149.50, items: ['Gadget', 'Doohickey'] },
  ],
};

const invalidNested = {
  user: {
    name: 42,
    address: { street: '123 Main St' },
  },
  orders: [
    { id: 'not-a-number', total: -5, items: [] },
  ],
};

const validCombinator = { kind: 'b', value: 42 };
const invalidCombinator = { kind: 'b', value: 'wrong type' };

// --- Pre-compile validators ---

const schevaSimple = schevaCompile(simpleString);
const schevaObject = schevaCompile(objectSchema);
const schevaNested = schevaCompile(nestedSchema);
const schevaCombinator = schevaCompile(combinatorSchema);

const codegenSimple = schevaCodegenCompile(parse(simpleString as any));
const codegenObject = schevaCodegenCompile(parse(objectSchema as any));
const codegenNested = schevaCodegenCompile(parse(nestedSchema as any));
const codegenCombinator = schevaCodegenCompile(parse(combinatorSchema as any));

const ajvSimple = ajv.compile(simpleString);
const ajvObject = ajv.compile(objectSchema);
const ajvNested = ajv.compile(nestedSchema);
const ajvCombinator = ajv.compile(combinatorSchema);

// --- Benchmarks ---

describe('Simple string validation', () => {
  bench('scheva-closure - valid', () => { schevaSimple(validSimple); });
  bench('scheva-codegen - valid', () => { codegenSimple(validSimple); });
  bench('ajv - valid', () => { ajvSimple(validSimple); });
  bench('scheva-closure - invalid', () => { schevaSimple(invalidSimple); });
  bench('scheva-codegen - invalid', () => { codegenSimple(invalidSimple); });
  bench('ajv - invalid', () => { ajvSimple(invalidSimple); });
});

describe('Object validation', () => {
  bench('scheva-closure - valid', () => { schevaObject(validObject); });
  bench('scheva-codegen - valid', () => { codegenObject(validObject); });
  bench('ajv - valid', () => { ajvObject(validObject); });
  bench('scheva-closure - invalid', () => { schevaObject(invalidObject); });
  bench('scheva-codegen - invalid', () => { codegenObject(invalidObject); });
  bench('ajv - invalid', () => { ajvObject(invalidObject); });
});

describe('Nested object validation', () => {
  bench('scheva-closure - valid', () => { schevaNested(validNested); });
  bench('scheva-codegen - valid', () => { codegenNested(validNested); });
  bench('ajv - valid', () => { ajvNested(validNested); });
  bench('scheva-closure - invalid', () => { schevaNested(invalidNested); });
  bench('scheva-codegen - invalid', () => { codegenNested(invalidNested); });
  bench('ajv - invalid', () => { ajvNested(invalidNested); });
});

describe('Combinator (oneOf) validation', () => {
  bench('scheva-closure - valid', () => { schevaCombinator(validCombinator); });
  bench('scheva-codegen - valid', () => { codegenCombinator(validCombinator); });
  bench('ajv - valid', () => { ajvCombinator(validCombinator); });
  bench('scheva-closure - invalid', () => { schevaCombinator(invalidCombinator); });
  bench('scheva-codegen - invalid', () => { codegenCombinator(invalidCombinator); });
  bench('ajv - invalid', () => { ajvCombinator(invalidCombinator); });
});

describe('Schema compilation', () => {
  bench('scheva - simple', () => { schevaCompile(simpleString); });
  bench('ajv - simple', () => { new Ajv().compile(simpleString); });
  bench('scheva - object', () => { schevaCompile(objectSchema); });
  bench('ajv - object', () => { new Ajv().compile(objectSchema); });
});
