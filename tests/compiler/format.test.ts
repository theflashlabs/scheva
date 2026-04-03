import { describe, it, expect } from 'vitest';
import { compile } from '../../src/compiler/index.js';
import { parse } from '../../src/core/parser.js';

function compileSchema(schema: any, options?: any) {
  return compile(parse(schema), options);
}

describe('format keyword', () => {
  it('is annotation-only when no formats provided', () => {
    const check = compileSchema({ type: 'string', format: 'email' });
    expect(check('not-an-email').valid).toBe(true);
  });

  it('validates when format map is provided', () => {
    const emailFormat = (v: string) => v.includes('@');
    const check = compileSchema(
      { type: 'string', format: 'email' },
      { formats: { email: emailFormat } },
    );
    expect(check('user@example.com').valid).toBe(true);
    expect(check('not-an-email').valid).toBe(false);
  });

  it('ignores unknown formats', () => {
    const check = compileSchema(
      { type: 'string', format: 'custom-unknown' },
      { formats: { email: (v: string) => v.includes('@') } },
    );
    expect(check('anything').valid).toBe(true);
  });

  it('skips format for non-strings', () => {
    const emailFormat = (v: string) => v.includes('@');
    const check = compileSchema(
      { format: 'email' },
      { formats: { email: emailFormat } },
    );
    expect(check(42).valid).toBe(true);
  });
});
