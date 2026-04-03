import { describe, it, expect } from 'vitest';
import { resolveUri, parseUri, serializeUri } from '../../src/core/uri.js';

describe('parseUri', () => {
  it('parses absolute URI', () => {
    const parsed = parseUri('https://example.com/schemas/user.json');
    expect(parsed.scheme).toBe('https');
    expect(parsed.host).toBe('example.com');
    expect(parsed.path).toBe('/schemas/user.json');
  });

  it('parses fragment-only URI', () => {
    const parsed = parseUri('#/$defs/address');
    expect(parsed.scheme).toBeUndefined();
    expect(parsed.fragment).toBe('/$defs/address');
  });

  it('parses relative path', () => {
    const parsed = parseUri('other.json');
    expect(parsed.scheme).toBeUndefined();
    expect(parsed.path).toBe('other.json');
  });
});

describe('resolveUri', () => {
  it('resolves relative path against base', () => {
    const result = resolveUri('https://example.com/schemas/user.json', 'address.json');
    expect(result).toBe('https://example.com/schemas/address.json');
  });

  it('resolves fragment against base', () => {
    const result = resolveUri('https://example.com/schemas/user.json', '#/$defs/name');
    expect(result).toBe('https://example.com/schemas/user.json#/$defs/name');
  });

  it('absolute ref overrides base', () => {
    const result = resolveUri(
      'https://example.com/schemas/user.json',
      'https://other.com/types.json',
    );
    expect(result).toBe('https://other.com/types.json');
  });

  it('resolves .. in relative path', () => {
    const result = resolveUri('https://example.com/a/b/c.json', '../d.json');
    expect(result).toBe('https://example.com/a/d.json');
  });

  it('handles empty base', () => {
    const result = resolveUri('', '#/$defs/foo');
    expect(result).toBe('#/$defs/foo');
  });
});

describe('serializeUri', () => {
  it('round-trips a parsed URI', () => {
    const uri = 'https://example.com/schemas/user.json#/$defs/name';
    expect(serializeUri(parseUri(uri))).toBe(uri);
  });
});
