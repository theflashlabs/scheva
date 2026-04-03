import type { CompiledValidator } from './index.js';
import type { FormatMap } from '../core/types.js';
import { addError } from './context.js';

export function compileFormat(
  formatName: string,
  formats: FormatMap | undefined,
  schemaPath: string,
): CompiledValidator | null {
  if (!formats || !formats[formatName]) {
    return null;
  }
  const validate = formats[formatName];
  return (data, path, ctx) => {
    if (typeof data !== 'string') return true;
    if (validate(data)) return true;
    addError(ctx, path, `${schemaPath}/format`, 'format', `must match format "${formatName}"`, { format: formatName, actual: data });
    return false;
  };
}
