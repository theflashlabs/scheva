import { describe, it, expect } from 'vitest';
import { parse } from '../../src/core/parser.js';

describe('parse', () => {
  it('parses boolean schema true', () => {
    const node = parse(true);
    expect(node.kind).toBe('boolean');
    expect(node.value).toBe(true);
  });

  it('parses boolean schema false', () => {
    const node = parse(false);
    expect(node.kind).toBe('boolean');
    expect(node.value).toBe(false);
  });

  it('parses simple type schema', () => {
    const node = parse({ type: 'string', minLength: 1 });
    expect(node.kind).toBe('schema');
    expect(node.type).toEqual(['string']);
    expect(node.keywords.get('minLength')).toBe(1);
  });

  it('normalizes type to array', () => {
    const node = parse({ type: ['string', 'null'] });
    expect(node.type).toEqual(['string', 'null']);
  });

  it('parses nested object schema', () => {
    const node = parse({
      type: 'object',
      properties: {
        name: { type: 'string' },
      },
      required: ['name'],
    });
    expect(node.properties?.has('name')).toBe(true);
    expect(node.required).toEqual(['name']);
  });

  it('parses $defs and resolves local $ref', () => {
    const node = parse({
      type: 'object',
      properties: {
        addr: { $ref: '#/$defs/address' },
      },
      $defs: {
        address: { type: 'object', properties: { street: { type: 'string' } } },
      },
    });
    const addrProp = node.properties?.get('addr');
    expect(addrProp).toBeDefined();
    expect(addrProp!.kind).toBe('schema');
    expect(addrProp!.type).toEqual(['object']);
  });

  it('detects dialect from $schema', () => {
    const node = parse({
      $schema: 'https://json-schema.org/draft/2020-12/schema',
      type: 'string',
    });
    expect(node.dialect).toBe('2020-12');
  });

  it('defaults dialect to v1 when $schema is missing', () => {
    const node = parse({ type: 'string' });
    expect(node.dialect).toBe('v1');
  });

  it('throws on remote $ref', () => {
    expect(() => parse({
      properties: {
        x: { $ref: 'https://example.com/remote.json' },
      },
    })).toThrow('Remote $ref not supported');
  });

  it('enforces max depth', () => {
    let schema: any = { type: 'string' };
    for (let i = 0; i < 5; i++) {
      schema = { type: 'object', properties: { x: schema } };
    }
    expect(() => parse(schema)).not.toThrow();

    let deep: any = { type: 'string' };
    for (let i = 0; i < 200; i++) {
      deep = { type: 'object', properties: { x: deep } };
    }
    expect(() => parse(deep, { maxDepth: 128 })).toThrow('maximum nesting depth');
  });
});
