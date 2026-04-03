import type { CodeEmitter } from './emitter.js';
import type { JsonSchemaType } from '../core/schema-node.js';

export function emitType(
  em: CodeEmitter,
  types: JsonSchemaType[],
  dataVar: string,
  pathExpr: string,
  schemaPath: string,
): void {
  const conditions: string[] = [];
  for (const t of types) {
    switch (t) {
      case 'string': conditions.push(`typeof ${dataVar} === 'string'`); break;
      case 'number': conditions.push(`typeof ${dataVar} === 'number'`); break;
      case 'integer': conditions.push(`(typeof ${dataVar} === 'number' && Number.isInteger(${dataVar}))`); break;
      case 'boolean': conditions.push(`typeof ${dataVar} === 'boolean'`); break;
      case 'null': conditions.push(`${dataVar} === null`); break;
      case 'array': conditions.push(`Array.isArray(${dataVar})`); break;
      case 'object': conditions.push(`(typeof ${dataVar} === 'object' && ${dataVar} !== null && !Array.isArray(${dataVar}))`); break;
    }
  }
  const typeStr = types.join(' or ');
  const sp = JSON.stringify(`${schemaPath}/type`);
  const msg = JSON.stringify(`must be ${typeStr}`);
  // Compute actual type at runtime for error params
  const params = `{ expected: ${JSON.stringify(types)}, actual: typeof ${dataVar} === 'object' ? (${dataVar} === null ? 'null' : Array.isArray(${dataVar}) ? 'array' : 'object') : typeof ${dataVar} }`;

  em.block(`if (!(${conditions.join(' || ')}))`, () => {
    em.emit(`addError(ctx, ${pathExpr}, ${sp}, 'type', ${msg}, ${params});`);
    em.emit('valid = false;');
    em.emit('if (ctx.bailed) return false;');
  });
}

// Returns true if inlined, false if caller should use fallback
export function emitEnum(
  em: CodeEmitter,
  values: unknown[],
  dataVar: string,
  pathExpr: string,
  schemaPath: string,
): boolean {
  const allPrimitive = values.every(v => v === null || typeof v !== 'object');
  if (!allPrimitive) return false;

  const checks = values.map(v => `${dataVar} === ${JSON.stringify(v)}`);
  const sp = JSON.stringify(`${schemaPath}/enum`);
  em.block(`if (!(${checks.join(' || ')}))`, () => {
    em.emit(`addError(ctx, ${pathExpr}, ${sp}, 'enum', 'must be one of the allowed values', { allowedValues: ${JSON.stringify(values)}, actual: ${dataVar} });`);
    em.emit('valid = false;');
    em.emit('if (ctx.bailed) return false;');
  });
  return true;
}

// Returns true if inlined, false if caller should use fallback
export function emitConst(
  em: CodeEmitter,
  value: unknown,
  dataVar: string,
  pathExpr: string,
  schemaPath: string,
): boolean {
  if (value !== null && typeof value === 'object') return false;

  const sp = JSON.stringify(`${schemaPath}/const`);
  em.block(`if (${dataVar} !== ${JSON.stringify(value)})`, () => {
    em.emit(`addError(ctx, ${pathExpr}, ${sp}, 'const', 'must be equal to constant', { expected: ${JSON.stringify(value)}, actual: ${dataVar} });`);
    em.emit('valid = false;');
    em.emit('if (ctx.bailed) return false;');
  });
  return true;
}
