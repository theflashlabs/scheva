import type { CompiledValidator } from './index.js';
import type { CompilationContext } from './context.js';
import type { SchemaNode } from '../core/schema-node.js';
import { addError } from './context.js';
import { compileNode } from './index.js';

export function compileProperties(
  properties: Map<string, SchemaNode>,
  schemaPath: string,
  compilationCtx: CompilationContext,
): CompiledValidator {
  const compiled = new Map<string, CompiledValidator>();
  for (const [key, schema] of properties) {
    compiled.set(key, compileNode(schema, compilationCtx));
  }
  return (data, path, ctx) => {
    if (typeof data !== 'object' || data === null || Array.isArray(data)) return true;
    const obj = data as Record<string, unknown>;
    let valid = true;
    for (const [key, validator] of compiled) {
      if (key in obj) {
        ctx.annotations?.evaluatedProperties.add(key);
        if (!validator(obj[key], `${path}/${key}`, ctx)) {
          valid = false;
          if (ctx.bailed) return false;
        }
      }
    }
    return valid;
  };
}

export function compileRequired(required: string[], schemaPath: string): CompiledValidator {
  return (data, path, ctx) => {
    if (typeof data !== 'object' || data === null || Array.isArray(data)) return true;
    const obj = data as Record<string, unknown>;
    let valid = true;
    for (const key of required) {
      if (!(key in obj)) {
        addError(ctx, path, `${schemaPath}/required`, 'required', `must have required property "${key}"`, { required: key });
        valid = false;
        if (ctx.bailed) return false;
      }
    }
    return valid;
  };
}

export function compileAdditionalProperties(
  additionalSchema: SchemaNode,
  knownProperties: Set<string>,
  patternPropertyKeys: string[],
  schemaPath: string,
  compilationCtx: CompilationContext,
): CompiledValidator {
  const additionalValidator = compileNode(additionalSchema, compilationCtx);
  const patternRegexes = patternPropertyKeys.map(p => new RegExp(p, 'u'));
  return (data, path, ctx) => {
    if (typeof data !== 'object' || data === null || Array.isArray(data)) return true;
    const obj = data as Record<string, unknown>;
    let valid = true;
    for (const key of Object.keys(obj)) {
      if (knownProperties.has(key)) continue;
      if (patternRegexes.some(re => re.test(key))) continue;
      ctx.annotations?.evaluatedProperties.add(key);
      if (!additionalValidator(obj[key], `${path}/${key}`, ctx)) {
        valid = false;
        if (ctx.bailed) return false;
      }
    }
    return valid;
  };
}

export function compilePatternProperties(
  patternProperties: Map<string, SchemaNode>,
  schemaPath: string,
  compilationCtx: CompilationContext,
): CompiledValidator {
  const compiled: Array<{ regex: RegExp; validator: CompiledValidator }> = [];
  for (const [pattern, schema] of patternProperties) {
    compiled.push({ regex: new RegExp(pattern, 'u'), validator: compileNode(schema, compilationCtx) });
  }
  return (data, path, ctx) => {
    if (typeof data !== 'object' || data === null || Array.isArray(data)) return true;
    const obj = data as Record<string, unknown>;
    let valid = true;
    for (const key of Object.keys(obj)) {
      for (const { regex, validator } of compiled) {
        if (regex.test(key)) {
          ctx.annotations?.evaluatedProperties.add(key);
          if (!validator(obj[key], `${path}/${key}`, ctx)) {
            valid = false;
            if (ctx.bailed) return false;
          }
        }
      }
    }
    return valid;
  };
}

export function compilePropertyNames(
  nameSchema: SchemaNode,
  schemaPath: string,
  compilationCtx: CompilationContext,
): CompiledValidator {
  const nameValidator = compileNode(nameSchema, compilationCtx);
  return (data, path, ctx) => {
    if (typeof data !== 'object' || data === null || Array.isArray(data)) return true;
    let valid = true;
    for (const key of Object.keys(data as Record<string, unknown>)) {
      if (!nameValidator(key, path, ctx)) {
        valid = false;
        if (ctx.bailed) return false;
      }
    }
    return valid;
  };
}

export function compileMinProperties(min: number, schemaPath: string): CompiledValidator {
  return (data, path, ctx) => {
    if (typeof data !== 'object' || data === null || Array.isArray(data)) return true;
    const count = Object.keys(data as Record<string, unknown>).length;
    if (count >= min) return true;
    addError(ctx, path, `${schemaPath}/minProperties`, 'minProperties', `must have at least ${min} properties`, { minProperties: min, actual: count });
    return false;
  };
}

export function compileMaxProperties(max: number, schemaPath: string): CompiledValidator {
  return (data, path, ctx) => {
    if (typeof data !== 'object' || data === null || Array.isArray(data)) return true;
    const count = Object.keys(data as Record<string, unknown>).length;
    if (count <= max) return true;
    addError(ctx, path, `${schemaPath}/maxProperties`, 'maxProperties', `must have at most ${max} properties`, { maxProperties: max, actual: count });
    return false;
  };
}

export function compileDependentRequired(deps: Map<string, string[]>, schemaPath: string): CompiledValidator {
  return (data, path, ctx) => {
    if (typeof data !== 'object' || data === null || Array.isArray(data)) return true;
    const obj = data as Record<string, unknown>;
    let valid = true;
    for (const [prop, required] of deps) {
      if (prop in obj) {
        for (const req of required) {
          if (!(req in obj)) {
            addError(ctx, path, `${schemaPath}/dependentRequired`, 'dependentRequired',
              `property "${prop}" requires "${req}" to be present`, { property: prop, required: req });
            valid = false;
            if (ctx.bailed) return false;
          }
        }
      }
    }
    return valid;
  };
}

export function compileDependentSchemas(
  deps: Map<string, SchemaNode>,
  schemaPath: string,
  compilationCtx: CompilationContext,
): CompiledValidator {
  const compiled = new Map<string, CompiledValidator>();
  for (const [key, schema] of deps) {
    compiled.set(key, compileNode(schema, compilationCtx));
  }
  return (data, path, ctx) => {
    if (typeof data !== 'object' || data === null || Array.isArray(data)) return true;
    const obj = data as Record<string, unknown>;
    let valid = true;
    for (const [prop, validator] of compiled) {
      if (prop in obj) {
        if (!validator(data, path, ctx)) {
          valid = false;
          if (ctx.bailed) return false;
        }
      }
    }
    return valid;
  };
}
