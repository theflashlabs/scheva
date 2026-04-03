import type { CodeEmitter } from './emitter.js';
import type { SchemaNode } from '../core/schema-node.js';
import type { CompilationContext } from '../compiler/context.js';
import { emitNode } from './index.js';

const OBJ_GUARD = (dv: string) => `typeof ${dv} === 'object' && ${dv} !== null && !Array.isArray(${dv})`;

export function emitProperties(
  em: CodeEmitter,
  properties: Map<string, SchemaNode>,
  dataVar: string,
  pathExpr: string,
  schemaPath: string,
  compilationCtx: CompilationContext,
): void {
  em.block(`if (${OBJ_GUARD(dataVar)})`, () => {
    for (const [key, schema] of properties) {
      const escapedKey = JSON.stringify(key);
      em.block(`if (${escapedKey} in ${dataVar})`, () => {
        em.emit(`if (ctx.annotations) ctx.annotations.evaluatedProperties.add(${escapedKey});`);
        const propVar = em.unique('prop');
        em.emit(`var ${propVar} = ${dataVar}[${escapedKey}];`);
        const propPath = em.unique('propPath');
        em.emit(`var ${propPath} = ${pathExpr} + '/' + ${escapedKey};`);
        emitNode(em, schema, compilationCtx, propVar, propPath);
      });
    }
  });
}

export function emitRequired(
  em: CodeEmitter,
  required: string[],
  dataVar: string,
  pathExpr: string,
  schemaPath: string,
): void {
  em.block(`if (${OBJ_GUARD(dataVar)})`, () => {
    for (const key of required) {
      const escapedKey = JSON.stringify(key);
      const sp = JSON.stringify(`${schemaPath}/required`);
      em.block(`if (!(${escapedKey} in ${dataVar}))`, () => {
        em.emit(`addError(ctx, ${pathExpr}, ${sp}, 'required', 'must have required property "${key}"', { required: ${escapedKey} });`);
        em.emit('valid = false;');
        em.emit('if (ctx.bailed) return false;');
      });
    }
  });
}

export function emitAdditionalPropertiesFalse(
  em: CodeEmitter,
  knownProperties: Set<string>,
  patternPropertyKeys: string[],
  dataVar: string,
  pathExpr: string,
  schemaPath: string,
): void {
  const knownRef = em.ref('knownProps', knownProperties);
  const sp = JSON.stringify(`${schemaPath}/additionalProperties`);

  let patternsRef = '';
  if (patternPropertyKeys.length > 0) {
    patternsRef = em.ref('patternRegexes', patternPropertyKeys.map(p => new RegExp(p, 'u')));
  }

  em.block(`if (${OBJ_GUARD(dataVar)})`, () => {
    const keysVar = em.unique('keys');
    em.emit(`var ${keysVar} = Object.keys(${dataVar});`);
    const iVar = em.unique('i');
    em.block(`for (var ${iVar} = 0; ${iVar} < ${keysVar}.length; ${iVar}++)`, () => {
      const kVar = em.unique('k');
      em.emit(`var ${kVar} = ${keysVar}[${iVar}];`);
      em.emit(`if (${knownRef}.has(${kVar})) continue;`);
      if (patternsRef) {
        em.emit(`if (${patternsRef}.some(function(re) { return re.test(${kVar}); })) continue;`);
      }
      em.emit(`if (ctx.annotations) ctx.annotations.evaluatedProperties.add(${kVar});`);
      em.emit(`addError(ctx, ${pathExpr}, ${sp}, 'additionalProperties', 'must NOT have additional property "' + ${kVar} + '"', { additionalProperty: ${kVar} });`);
      em.emit('valid = false;');
      em.emit('if (ctx.bailed) return false;');
    });
  });
}
