import type { CodeEmitter } from './emitter.js';

export function emitMinimum(em: CodeEmitter, min: number, dataVar: string, pathExpr: string, schemaPath: string): void {
  em.block(`if (typeof ${dataVar} === 'number' && ${dataVar} < ${min})`, () => {
    em.emit(`addError(ctx, ${pathExpr}, ${JSON.stringify(schemaPath + '/minimum')}, 'minimum', 'must be >= ${min}', { minimum: ${min}, actual: ${dataVar} });`);
    em.emit('valid = false;');
    em.emit('if (ctx.bailed) return false;');
  });
}

export function emitMaximum(em: CodeEmitter, max: number, dataVar: string, pathExpr: string, schemaPath: string): void {
  em.block(`if (typeof ${dataVar} === 'number' && ${dataVar} > ${max})`, () => {
    em.emit(`addError(ctx, ${pathExpr}, ${JSON.stringify(schemaPath + '/maximum')}, 'maximum', 'must be <= ${max}', { maximum: ${max}, actual: ${dataVar} });`);
    em.emit('valid = false;');
    em.emit('if (ctx.bailed) return false;');
  });
}

export function emitExclusiveMinimum(em: CodeEmitter, min: number, dataVar: string, pathExpr: string, schemaPath: string): void {
  em.block(`if (typeof ${dataVar} === 'number' && ${dataVar} <= ${min})`, () => {
    em.emit(`addError(ctx, ${pathExpr}, ${JSON.stringify(schemaPath + '/exclusiveMinimum')}, 'exclusiveMinimum', 'must be > ${min}', { exclusiveMinimum: ${min}, actual: ${dataVar} });`);
    em.emit('valid = false;');
    em.emit('if (ctx.bailed) return false;');
  });
}

export function emitExclusiveMaximum(em: CodeEmitter, max: number, dataVar: string, pathExpr: string, schemaPath: string): void {
  em.block(`if (typeof ${dataVar} === 'number' && ${dataVar} >= ${max})`, () => {
    em.emit(`addError(ctx, ${pathExpr}, ${JSON.stringify(schemaPath + '/exclusiveMaximum')}, 'exclusiveMaximum', 'must be < ${max}', { exclusiveMaximum: ${max}, actual: ${dataVar} });`);
    em.emit('valid = false;');
    em.emit('if (ctx.bailed) return false;');
  });
}

export function emitMultipleOf(em: CodeEmitter, divisor: number, dataVar: string, pathExpr: string, schemaPath: string): void {
  em.block(`if (typeof ${dataVar} === 'number' && Math.abs(${dataVar} / ${divisor} - Math.round(${dataVar} / ${divisor})) >= 1e-10)`, () => {
    em.emit(`addError(ctx, ${pathExpr}, ${JSON.stringify(schemaPath + '/multipleOf')}, 'multipleOf', 'must be a multiple of ${divisor}', { multipleOf: ${divisor}, actual: ${dataVar} });`);
    em.emit('valid = false;');
    em.emit('if (ctx.bailed) return false;');
  });
}
