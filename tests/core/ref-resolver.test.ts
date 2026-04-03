import { describe, it, expect } from 'vitest';
import { parse } from '../../src/core/parser.js';

describe('$ref resolution', () => {
  it('resolves $ref to $defs', () => {
    const node = parse({
      type: 'object',
      properties: {
        addr: { $ref: '#/$defs/address' },
      },
      $defs: {
        address: {
          type: 'object',
          properties: { street: { type: 'string' } },
        },
      },
    });
    const addr = node.kind === 'schema' ? node.properties?.get('addr') : undefined;
    expect(addr).toBeDefined();
    expect(addr!.kind).toBe('schema');
    if (addr!.kind === 'schema') {
      expect(addr!.type).toEqual(['object']);
    }
  });

  it('resolves nested $ref chains', () => {
    const node = parse({
      $ref: '#/$defs/a',
      $defs: {
        a: { $ref: '#/$defs/b' },
        b: { type: 'string' },
      },
    });
    expect(node.kind).toBe('schema');
    if (node.kind === 'schema') {
      expect(node.type).toEqual(['string']);
    }
  });

  it('handles circular $ref with lazy thunk marker', () => {
    const node = parse({
      type: 'object',
      properties: {
        child: { $ref: '#' },
      },
    });
    expect(node.kind).toBe('schema');
    if (node.kind === 'schema') {
      const child = node.properties?.get('child');
      expect(child).toBeDefined();
      if (child!.kind === 'schema') {
        expect(child!.keywords.get('$ref:lazy')).toBe(true);
      }
    }
  });

  it('handles $anchor resolution', () => {
    const node = parse({
      type: 'object',
      properties: {
        x: { $ref: '#myAnchor' },
      },
      $defs: {
        foo: {
          $anchor: 'myAnchor',
          type: 'number',
        },
      },
    });
    if (node.kind === 'schema') {
      const x = node.properties?.get('x');
      expect(x).toBeDefined();
      if (x!.kind === 'schema') {
        expect(x!.type).toEqual(['number']);
      }
    }
  });

  it('throws on unresolvable $ref', () => {
    expect(() => parse({
      properties: { x: { $ref: '#/$defs/nonexistent' } },
    })).toThrow('Cannot resolve $ref');
  });

  it('detects mutual circular refs', () => {
    const node = parse({
      $defs: {
        a: { type: 'object', properties: { b: { $ref: '#/$defs/b' } } },
        b: { type: 'object', properties: { a: { $ref: '#/$defs/a' } } },
      },
      $ref: '#/$defs/a',
    });
    expect(node.kind).toBe('schema');
  });
});
