import type { CompiledValidator } from './index.js';
import type { CompilationContext } from './context.js';
import type { SchemaNode } from '../core/schema-node.js';
import { addError, createValidationContext } from './context.js';
import { compileNode } from './index.js';
import { createAnnotations, mergeAnnotations } from '../core/trace.js';

export function compileAllOf(schemas: SchemaNode[], schemaPath: string, compilationCtx: CompilationContext): CompiledValidator {
  const validators = schemas.map(s => compileNode(s, compilationCtx));
  return (data, path, ctx) => {
    let valid = true;
    if (ctx.annotations) {
      const parentAnnotations = ctx.annotations;
      for (const v of validators) {
        ctx.annotations = createAnnotations();
        if (!v(data, path, ctx)) {
          valid = false;
          if (ctx.bailed) { ctx.annotations = parentAnnotations; return false; }
        }
        mergeAnnotations(parentAnnotations, ctx.annotations);
      }
      ctx.annotations = parentAnnotations;
    } else {
      for (const v of validators) {
        if (!v(data, path, ctx)) {
          valid = false;
          if (ctx.bailed) return false;
        }
      }
    }
    return valid;
  };
}

export function compileAnyOf(schemas: SchemaNode[], schemaPath: string, compilationCtx: CompilationContext): CompiledValidator {
  const validators = schemas.map(s => compileNode(s, compilationCtx));
  return (data, path, ctx) => {
    let bestErrors: typeof ctx.errors = [];
    let fewestErrors = Infinity;
    for (const v of validators) {
      const tempCtx = createValidationContext({ allErrors: true });
      if (ctx.annotations) {
        tempCtx.annotations = createAnnotations();
      }
      if (v(data, path, tempCtx)) {
        if (ctx.annotations && tempCtx.annotations) {
          mergeAnnotations(ctx.annotations, tempCtx.annotations);
        }
        return true;
      }
      if (tempCtx.errors.length <= fewestErrors) {
        fewestErrors = tempCtx.errors.length;
        bestErrors = tempCtx.errors;
      }
    }
    addError(ctx, path, `${schemaPath}/anyOf`, 'anyOf', 'must match at least one schema', {
      branches: validators.length,
    });
    for (const err of bestErrors) {
      ctx.errors.push(err);
      if (ctx.bailed) return false;
    }
    return false;
  };
}

export function compileOneOf(schemas: SchemaNode[], schemaPath: string, compilationCtx: CompilationContext): CompiledValidator {
  const validators = schemas.map(s => compileNode(s, compilationCtx));
  return (data, path, ctx) => {
    let matchCount = 0;
    let matchedAnnotations: import('../core/trace.js').Annotations | undefined;
    let bestErrors: typeof ctx.errors = [];
    let fewestErrors = Infinity;
    for (const v of validators) {
      const tempCtx = createValidationContext({ allErrors: true });
      if (ctx.annotations) {
        tempCtx.annotations = createAnnotations();
      }
      if (v(data, path, tempCtx)) {
        matchCount++;
        if (matchCount === 1 && tempCtx.annotations) {
          matchedAnnotations = tempCtx.annotations;
        }
        if (matchCount > 1) break;
      } else {
        if (tempCtx.errors.length < fewestErrors) {
          fewestErrors = tempCtx.errors.length;
          bestErrors = tempCtx.errors;
        }
      }
    }
    if (matchCount === 1) {
      if (ctx.annotations && matchedAnnotations) {
        mergeAnnotations(ctx.annotations, matchedAnnotations);
      }
      return true;
    }
    if (matchCount === 0) {
      addError(ctx, path, `${schemaPath}/oneOf`, 'oneOf', 'must match exactly one schema', {
        matchCount: 0, branches: validators.length,
      });
      for (const err of bestErrors) {
        ctx.errors.push(err);
        if (ctx.bailed) return false;
      }
    } else {
      addError(ctx, path, `${schemaPath}/oneOf`, 'oneOf', `must match exactly one schema (matched ${matchCount})`, {
        matchCount, branches: validators.length,
      });
    }
    return false;
  };
}

export function compileNot(schema: SchemaNode, schemaPath: string, compilationCtx: CompilationContext): CompiledValidator {
  const validator = compileNode(schema, compilationCtx);
  return (data, path, ctx) => {
    const tempCtx = createValidationContext();
    if (!validator(data, path, tempCtx)) {
      return true;
    }
    addError(ctx, path, `${schemaPath}/not`, 'not', 'must NOT be valid against the schema', {});
    return false;
  };
}

export function compileIfThenElse(
  ifSchema: SchemaNode,
  thenSchema: SchemaNode | undefined,
  elseSchema: SchemaNode | undefined,
  schemaPath: string,
  compilationCtx: CompilationContext,
): CompiledValidator {
  const ifValidator = compileNode(ifSchema, compilationCtx);
  const thenValidator = thenSchema ? compileNode(thenSchema, compilationCtx) : undefined;
  const elseValidator = elseSchema ? compileNode(elseSchema, compilationCtx) : undefined;
  return (data, path, ctx) => {
    const tempCtx = createValidationContext();
    if (ctx.annotations) {
      tempCtx.annotations = createAnnotations();
    }
    const ifResult = ifValidator(data, path, tempCtx);
    if (ifResult) {
      // if matched — merge if-branch annotations, then run then
      if (ctx.annotations && tempCtx.annotations) {
        mergeAnnotations(ctx.annotations, tempCtx.annotations);
      }
      if (thenValidator) {
        if (ctx.annotations) {
          const childAnnotations = createAnnotations();
          const parentAnnotations = ctx.annotations;
          ctx.annotations = childAnnotations;
          const result = thenValidator(data, path, ctx);
          ctx.annotations = parentAnnotations;
          mergeAnnotations(parentAnnotations, childAnnotations);
          return result;
        }
        return thenValidator(data, path, ctx);
      }
      return true;
    } else {
      if (elseValidator) {
        if (ctx.annotations) {
          const childAnnotations = createAnnotations();
          const parentAnnotations = ctx.annotations;
          ctx.annotations = childAnnotations;
          const result = elseValidator(data, path, ctx);
          ctx.annotations = parentAnnotations;
          mergeAnnotations(parentAnnotations, childAnnotations);
          return result;
        }
        return elseValidator(data, path, ctx);
      }
      return true;
    }
  };
}
