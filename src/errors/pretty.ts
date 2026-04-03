import type { SchemaError } from '../core/types.js';

export function prettyErrors(errors: SchemaError[]): string {
  if (errors.length === 0) return '';
  return errors
    .map(e => {
      const location = e.path || '(root)';
      return `\u2717 ${location} \u2014 ${e.message}`;
    })
    .join('\n');
}
