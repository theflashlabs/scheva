import type { CompiledValidator } from './index.js';
import type { CompilationContext } from './context.js';
import type { SchemaNode } from '../core/schema-node.js';
import { compileNode } from './index.js';

export function compileDynamicRef(
  refName: string,
  anchorNode: SchemaNode,
  schemaPath: string,
  compilationCtx: CompilationContext,
): CompiledValidator {
  let compiled: CompiledValidator | null = null;
  return (data, path, ctx) => {
    if (!compiled) {
      compiled = compileNode(anchorNode, compilationCtx);
    }
    return compiled(data, path, ctx);
  };
}
