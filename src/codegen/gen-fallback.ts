import type { CodeEmitter } from './emitter.js';
import type { CompiledValidator } from '../compiler/index.js';

export function emitFallback(
  em: CodeEmitter,
  validator: CompiledValidator,
  dataVar: string,
  pathExpr: string,
  label: string,
): void {
  const fnRef = em.ref(`fallback_${label}`, validator);
  em.block(`if (!${fnRef}(${dataVar}, ${pathExpr}, ctx))`, () => {
    em.emit('valid = false;');
    em.emit('if (ctx.bailed) return false;');
  });
}
