import type { CodeEmitter } from './emitter.js';
import type { SchemaNode } from '../core/schema-node.js';
import type { CompilationContext } from '../compiler/context.js';
import { emitNode } from './index.js';

export function emitItems(
  em: CodeEmitter,
  itemSchema: SchemaNode,
  dataVar: string,
  pathExpr: string,
  schemaPath: string,
  compilationCtx: CompilationContext,
): void {
  em.block(`if (Array.isArray(${dataVar}))`, () => {
    em.emit(`if (ctx.annotations) ctx.annotations.evaluatedItems = ${dataVar}.length - 1;`);
    const iVar = em.unique('i');
    em.block(`for (var ${iVar} = 0; ${iVar} < ${dataVar}.length; ${iVar}++)`, () => {
      const elemVar = em.unique('elem');
      em.emit(`var ${elemVar} = ${dataVar}[${iVar}];`);
      const elemPath = em.unique('elemPath');
      em.emit(`var ${elemPath} = ${pathExpr} + '/' + ${iVar};`);
      emitNode(em, itemSchema, compilationCtx, elemVar, elemPath);
    });
  });
}

export function emitMinItems(em: CodeEmitter, min: number, dataVar: string, pathExpr: string, schemaPath: string): void {
  em.block(`if (Array.isArray(${dataVar}) && ${dataVar}.length < ${min})`, () => {
    em.emit(`addError(ctx, ${pathExpr}, ${JSON.stringify(schemaPath + '/minItems')}, 'minItems', 'must have at least ${min} items', { minItems: ${min}, actual: ${dataVar}.length });`);
    em.emit('valid = false;');
    em.emit('if (ctx.bailed) return false;');
  });
}

export function emitMaxItems(em: CodeEmitter, max: number, dataVar: string, pathExpr: string, schemaPath: string): void {
  em.block(`if (Array.isArray(${dataVar}) && ${dataVar}.length > ${max})`, () => {
    em.emit(`addError(ctx, ${pathExpr}, ${JSON.stringify(schemaPath + '/maxItems')}, 'maxItems', 'must have at most ${max} items', { maxItems: ${max}, actual: ${dataVar}.length });`);
    em.emit('valid = false;');
    em.emit('if (ctx.bailed) return false;');
  });
}
