import { describe, it, expect } from 'vitest';
import { prettyErrors, jsonErrors } from '../../src/errors/index.js';
import type { SchemaError } from '../../src/core/types.js';

const errors: SchemaError[] = [
  { path: '/user/age', schemaPath: '/properties/user/properties/age/minimum', keyword: 'minimum', message: 'must be >= 0', params: { minimum: 0, actual: -5 } },
  { path: '/user/email', schemaPath: '/properties/user/properties/email/format', keyword: 'format', message: 'must match format "email"', params: { format: 'email' } },
];

describe('prettyErrors', () => {
  it('formats errors for CLI output', () => {
    const output = prettyErrors(errors);
    expect(output).toContain('/user/age');
    expect(output).toContain('must be >= 0');
    expect(output).toContain('/user/email');
  });

  it('returns empty string for no errors', () => {
    expect(prettyErrors([])).toBe('');
  });

  it('handles root path', () => {
    const output = prettyErrors([
      { path: '', schemaPath: '/type', keyword: 'type', message: 'must be string', params: {} },
    ]);
    expect(output).toContain('(root)');
  });
});

describe('jsonErrors', () => {
  it('formats errors for API responses', () => {
    const output = jsonErrors(errors);
    expect(output).toEqual([
      { field: 'user.age', message: 'must be >= 0' },
      { field: 'user.email', message: 'must match format "email"' },
    ]);
  });

  it('returns empty array for no errors', () => {
    expect(jsonErrors([])).toEqual([]);
  });

  it('handles root path', () => {
    const output = jsonErrors([
      { path: '', schemaPath: '/type', keyword: 'type', message: 'must be string', params: {} },
    ]);
    expect(output).toEqual([{ field: '', message: 'must be string' }]);
  });
});
