import { describe, it, expect } from 'vitest';
import { compile } from '../../src/compiler/index.js';
import { parse } from '../../src/core/parser.js';

function compileSchema(schema: any) {
  return compile(parse(schema));
}

describe('object keywords', () => {
  it('properties validates known properties', () => {
    const check = compileSchema({
      type: 'object',
      properties: {
        name: { type: 'string' },
        age: { type: 'number' },
      },
    });
    expect(check({ name: 'Alice', age: 30 }).valid).toBe(true);
    expect(check({ name: 'Alice', age: 'thirty' }).valid).toBe(false);
    expect(check({ name: 'Alice' }).valid).toBe(true);
    expect(check({ name: 'Alice', extra: true }).valid).toBe(true);
  });

  it('required', () => {
    const check = compileSchema({
      type: 'object',
      properties: { name: { type: 'string' } },
      required: ['name'],
    });
    expect(check({ name: 'Alice' }).valid).toBe(true);
    expect(check({}).valid).toBe(false);
  });

  it('additionalProperties: false', () => {
    const check = compileSchema({
      type: 'object',
      properties: { name: { type: 'string' } },
      additionalProperties: false,
    });
    expect(check({ name: 'Alice' }).valid).toBe(true);
    expect(check({ name: 'Alice', extra: 1 }).valid).toBe(false);
  });

  it('additionalProperties with schema', () => {
    const check = compileSchema({
      type: 'object',
      properties: { name: { type: 'string' } },
      additionalProperties: { type: 'number' },
    });
    expect(check({ name: 'Alice', score: 100 }).valid).toBe(true);
    expect(check({ name: 'Alice', score: 'high' }).valid).toBe(false);
  });

  it('patternProperties', () => {
    const check = compileSchema({
      type: 'object',
      patternProperties: {
        '^x-': { type: 'string' },
      },
    });
    expect(check({ 'x-custom': 'hello' }).valid).toBe(true);
    expect(check({ 'x-custom': 42 }).valid).toBe(false);
    expect(check({ other: 42 }).valid).toBe(true);
  });

  it('propertyNames', () => {
    const check = compileSchema({
      type: 'object',
      propertyNames: { pattern: '^[a-z]+$' },
    });
    expect(check({ foo: 1, bar: 2 }).valid).toBe(true);
    expect(check({ Foo: 1 }).valid).toBe(false);
  });

  it('minProperties / maxProperties', () => {
    const check = compileSchema({
      type: 'object',
      minProperties: 1,
      maxProperties: 3,
    });
    expect(check({ a: 1, b: 2 }).valid).toBe(true);
    expect(check({}).valid).toBe(false);
    expect(check({ a: 1, b: 2, c: 3, d: 4 }).valid).toBe(false);
  });

  it('dependentRequired', () => {
    const check = compileSchema({
      type: 'object',
      dependentRequired: {
        credit_card: ['billing_address'],
      },
    });
    expect(check({ credit_card: '1234', billing_address: '123 St' }).valid).toBe(true);
    expect(check({ credit_card: '1234' }).valid).toBe(false);
    expect(check({ name: 'Alice' }).valid).toBe(true);
  });

  it('dependentSchemas', () => {
    const check = compileSchema({
      type: 'object',
      properties: { name: { type: 'string' } },
      dependentSchemas: {
        name: {
          required: ['age'],
          properties: { age: { type: 'number' } },
        },
      },
    });
    expect(check({ name: 'Alice', age: 30 }).valid).toBe(true);
    expect(check({ name: 'Alice' }).valid).toBe(false);
    expect(check({}).valid).toBe(true);
  });

  it('error path includes property name', () => {
    const check = compileSchema({
      type: 'object',
      properties: { name: { type: 'string' } },
    });
    const result = check({ name: 42 });
    if (!result.valid) {
      expect(result.errors[0].path).toBe('/name');
    }
  });
});
