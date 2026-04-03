import type { CodeEmitter } from './emitter.js';

export function emitMinLength(em: CodeEmitter, min: number, dataVar: string, pathExpr: string, schemaPath: string): void {
  em.block(`if (typeof ${dataVar} === 'string' && [...${dataVar}].length < ${min})`, () => {
    em.emit(`addError(ctx, ${pathExpr}, ${JSON.stringify(schemaPath + '/minLength')}, 'minLength', 'must have at least ${min} characters', { minLength: ${min}, actual: [...${dataVar}].length });`);
    em.emit('valid = false;');
    em.emit('if (ctx.bailed) return false;');
  });
}

export function emitMaxLength(em: CodeEmitter, max: number, dataVar: string, pathExpr: string, schemaPath: string): void {
  em.block(`if (typeof ${dataVar} === 'string' && [...${dataVar}].length > ${max})`, () => {
    em.emit(`addError(ctx, ${pathExpr}, ${JSON.stringify(schemaPath + '/maxLength')}, 'maxLength', 'must have at most ${max} characters', { maxLength: ${max}, actual: [...${dataVar}].length });`);
    em.emit('valid = false;');
    em.emit('if (ctx.bailed) return false;');
  });
}

export function emitPattern(em: CodeEmitter, pattern: string, dataVar: string, pathExpr: string, schemaPath: string): void {
  const regexRef = em.ref('regex', new RegExp(pattern, 'u'));
  em.block(`if (typeof ${dataVar} === 'string' && !${regexRef}.test(${dataVar}))`, () => {
    em.emit(`addError(ctx, ${pathExpr}, ${JSON.stringify(schemaPath + '/pattern')}, 'pattern', ${JSON.stringify(`must match pattern "${pattern}"`)}, { pattern: ${JSON.stringify(pattern)}, actual: ${dataVar} });`);
    em.emit('valid = false;');
    em.emit('if (ctx.bailed) return false;');
  });
}
