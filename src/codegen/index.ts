import type { SchemaNode } from '../core/schema-node.js';
import type { ValidationResult, ValidateCallOptions, CompileOptions } from '../core/types.js';
import type { CompiledValidator } from '../compiler/index.js';
import { CompilationContext, ValidationContext, createValidationContext, addError } from '../compiler/context.js';
import { compileNode as closureCompileNode } from '../compiler/index.js';
import { CodeEmitter } from './emitter.js';
import { emitType, emitEnum, emitConst } from './gen-type.js';
import { emitFallback } from './gen-fallback.js';

// Closure compiler keyword functions (for fallback)
import { compileEnum as closureCompileEnum, compileConst as closureCompileConst } from '../compiler/type.js';
import { compileMinimum, compileMaximum, compileExclusiveMinimum, compileExclusiveMaximum, compileMultipleOf } from '../compiler/number.js';
import { compileMinLength, compileMaxLength, compilePattern } from '../compiler/string.js';
import { compileItems, compilePrefixItems, compileMinItems, compileMaxItems, compileUniqueItems, compileContains } from '../compiler/array.js';
import {
  compileProperties, compileRequired, compileAdditionalProperties,
  compilePatternProperties, compilePropertyNames, compileMinProperties,
  compileMaxProperties, compileDependentRequired, compileDependentSchemas,
} from '../compiler/object.js';
import { compileAllOf, compileAnyOf, compileOneOf, compileNot, compileIfThenElse } from '../compiler/combinators.js';
import { compileUnevaluatedProperties, compileUnevaluatedItems } from '../compiler/unevaluated.js';
import { compileDynamicRef } from '../compiler/dynamic.js';
import { compileFormat } from '../compiler/format.js';
import { createAnnotations } from '../core/trace.js';

function collectDynamicAnchors(node: SchemaNode, anchors: Map<string, SchemaNode>): void {
  if (node.kind === 'boolean') return;
  if (node.$dynamicAnchor) {
    anchors.set(node.$dynamicAnchor, node);
  }
  const children: (SchemaNode | undefined)[] = [
    node.additionalProperties, node.items, node.contains, node.propertyNames,
    node.not, node.if, node.then, node.else,
    node.unevaluatedProperties, node.unevaluatedItems,
  ];
  for (const child of children) {
    if (child) collectDynamicAnchors(child, anchors);
  }
  for (const arr of [node.allOf, node.anyOf, node.oneOf, node.prefixItems]) {
    if (arr) for (const child of arr) collectDynamicAnchors(child, anchors);
  }
  for (const map of [node.properties, node.patternProperties, node.dependentSchemas, node.$defs]) {
    if (map) for (const child of map.values()) collectDynamicAnchors(child, anchors);
  }
}

function canUseCodegen(): boolean {
  try {
    // eslint-disable-next-line no-new-func
    new Function('');
    return true;
  } catch {
    return false;
  }
}

export function emitNode(
  em: CodeEmitter,
  node: SchemaNode,
  compilationCtx: CompilationContext,
  dataVar: string,
  pathExpr: string,
): void {
  if (node.kind === 'boolean') {
    if (!node.value) {
      const sp = JSON.stringify(node.schemaPath);
      em.emit(`addError(ctx, ${pathExpr}, ${sp}, 'false', 'schema is false — no value is valid', {});`);
      em.emit('valid = false;');
      em.emit('if (ctx.bailed) return false;');
    }
    // true schema: emit nothing
    return;
  }

  // 1. Type (INLINE)
  if (node.type) {
    emitType(em, node.type, dataVar, pathExpr, node.schemaPath);
  }

  // 2. Enum (INLINE for primitives, FALLBACK for objects)
  if (node.enum) {
    const inlined = emitEnum(em, node.enum, dataVar, pathExpr, node.schemaPath);
    if (!inlined) {
      const validator = closureCompileEnum(node.enum, node.schemaPath);
      emitFallback(em, validator, dataVar, pathExpr, 'enum');
    }
  }

  // 3. Const (INLINE for primitives, FALLBACK for objects)
  if (node.hasConst) {
    const inlined = emitConst(em, node.const, dataVar, pathExpr, node.schemaPath);
    if (!inlined) {
      const validator = closureCompileConst(node.const, node.schemaPath);
      emitFallback(em, validator, dataVar, pathExpr, 'const');
    }
  }

  // 4. Number keywords (FALLBACK)
  const minimum = node.keywords.get('minimum');
  if (typeof minimum === 'number') {
    emitFallback(em, compileMinimum(minimum, node.schemaPath), dataVar, pathExpr, 'minimum');
  }

  const maximum = node.keywords.get('maximum');
  if (typeof maximum === 'number') {
    emitFallback(em, compileMaximum(maximum, node.schemaPath), dataVar, pathExpr, 'maximum');
  }

  const exclusiveMinimum = node.keywords.get('exclusiveMinimum');
  if (typeof exclusiveMinimum === 'number') {
    emitFallback(em, compileExclusiveMinimum(exclusiveMinimum, node.schemaPath), dataVar, pathExpr, 'exclusiveMinimum');
  }

  const exclusiveMaximum = node.keywords.get('exclusiveMaximum');
  if (typeof exclusiveMaximum === 'number') {
    emitFallback(em, compileExclusiveMaximum(exclusiveMaximum, node.schemaPath), dataVar, pathExpr, 'exclusiveMaximum');
  }

  const multipleOf = node.keywords.get('multipleOf');
  if (typeof multipleOf === 'number') {
    emitFallback(em, compileMultipleOf(multipleOf, node.schemaPath), dataVar, pathExpr, 'multipleOf');
  }

  // 5. String keywords (FALLBACK)
  const minLength = node.keywords.get('minLength');
  if (typeof minLength === 'number') {
    emitFallback(em, compileMinLength(minLength, node.schemaPath), dataVar, pathExpr, 'minLength');
  }

  const maxLength = node.keywords.get('maxLength');
  if (typeof maxLength === 'number') {
    emitFallback(em, compileMaxLength(maxLength, node.schemaPath), dataVar, pathExpr, 'maxLength');
  }

  const pattern = node.keywords.get('pattern');
  if (typeof pattern === 'string') {
    emitFallback(em, compilePattern(pattern, node.schemaPath), dataVar, pathExpr, 'pattern');
  }

  // 6. Array keywords (FALLBACK)
  if (node.prefixItems) {
    emitFallback(em, compilePrefixItems(node.prefixItems, node.items, node.schemaPath, compilationCtx), dataVar, pathExpr, 'prefixItems');
  } else if (node.items) {
    emitFallback(em, compileItems(node.items, node.schemaPath, compilationCtx), dataVar, pathExpr, 'items');
  }

  const minItems = node.keywords.get('minItems');
  if (typeof minItems === 'number') {
    emitFallback(em, compileMinItems(minItems, node.schemaPath), dataVar, pathExpr, 'minItems');
  }

  const maxItems = node.keywords.get('maxItems');
  if (typeof maxItems === 'number') {
    emitFallback(em, compileMaxItems(maxItems, node.schemaPath), dataVar, pathExpr, 'maxItems');
  }

  if (node.keywords.get('uniqueItems') === true) {
    emitFallback(em, compileUniqueItems(node.schemaPath), dataVar, pathExpr, 'uniqueItems');
  }

  if (node.contains) {
    const minContains = node.keywords.get('minContains') as number | undefined;
    const maxContains = node.keywords.get('maxContains') as number | undefined;
    emitFallback(em, compileContains(node.contains, minContains, maxContains, node.schemaPath, compilationCtx), dataVar, pathExpr, 'contains');
  }

  // 7. Object keywords (FALLBACK)
  if (node.properties) {
    emitFallback(em, compileProperties(node.properties, node.schemaPath, compilationCtx), dataVar, pathExpr, 'properties');
  }
  if (node.required) {
    emitFallback(em, compileRequired(node.required, node.schemaPath), dataVar, pathExpr, 'required');
  }
  if (node.patternProperties) {
    emitFallback(em, compilePatternProperties(node.patternProperties, node.schemaPath, compilationCtx), dataVar, pathExpr, 'patternProperties');
  }
  if (node.additionalProperties !== undefined) {
    const knownProps = new Set(node.properties?.keys() ?? []);
    const patternKeys = node.patternProperties ? [...node.patternProperties.keys()] : [];
    emitFallback(em, compileAdditionalProperties(node.additionalProperties, knownProps, patternKeys, node.schemaPath, compilationCtx), dataVar, pathExpr, 'additionalProperties');
  }
  if (node.propertyNames) {
    emitFallback(em, compilePropertyNames(node.propertyNames, node.schemaPath, compilationCtx), dataVar, pathExpr, 'propertyNames');
  }
  const minProperties = node.keywords.get('minProperties');
  if (typeof minProperties === 'number') {
    emitFallback(em, compileMinProperties(minProperties, node.schemaPath), dataVar, pathExpr, 'minProperties');
  }
  const maxProperties = node.keywords.get('maxProperties');
  if (typeof maxProperties === 'number') {
    emitFallback(em, compileMaxProperties(maxProperties, node.schemaPath), dataVar, pathExpr, 'maxProperties');
  }
  if (node.dependentRequired) {
    emitFallback(em, compileDependentRequired(node.dependentRequired, node.schemaPath), dataVar, pathExpr, 'dependentRequired');
  }
  if (node.dependentSchemas) {
    emitFallback(em, compileDependentSchemas(node.dependentSchemas, node.schemaPath, compilationCtx), dataVar, pathExpr, 'dependentSchemas');
  }

  // 8. Combinators (FALLBACK)
  if (node.allOf) {
    emitFallback(em, compileAllOf(node.allOf, node.schemaPath, compilationCtx), dataVar, pathExpr, 'allOf');
  }
  if (node.anyOf) {
    emitFallback(em, compileAnyOf(node.anyOf, node.schemaPath, compilationCtx), dataVar, pathExpr, 'anyOf');
  }
  if (node.oneOf) {
    emitFallback(em, compileOneOf(node.oneOf, node.schemaPath, compilationCtx), dataVar, pathExpr, 'oneOf');
  }
  if (node.not) {
    emitFallback(em, compileNot(node.not, node.schemaPath, compilationCtx), dataVar, pathExpr, 'not');
  }
  if (node.if) {
    emitFallback(em, compileIfThenElse(node.if, node.then, node.else, node.schemaPath, compilationCtx), dataVar, pathExpr, 'ifThenElse');
  }

  // 9. $dynamicRef (FALLBACK)
  if (node.$dynamicRef) {
    const anchorName = node.$dynamicRef.replace(/^#/, '');
    const anchor = compilationCtx.dynamicAnchors.get(anchorName);
    if (anchor) {
      emitFallback(em, compileDynamicRef(anchorName, anchor, node.schemaPath, compilationCtx), dataVar, pathExpr, 'dynamicRef');
    }
  }

  // 10. Format (FALLBACK)
  const format = node.keywords.get('format');
  if (typeof format === 'string') {
    const formatValidator = compileFormat(format, compilationCtx.formats, node.schemaPath);
    if (formatValidator) {
      emitFallback(em, formatValidator, dataVar, pathExpr, 'format');
    }
  }

  // 11. Unevaluated keywords (FALLBACK, must be last)
  if (node.unevaluatedProperties) {
    emitFallback(em, compileUnevaluatedProperties(node.unevaluatedProperties, node.schemaPath, compilationCtx), dataVar, pathExpr, 'unevaluatedProperties');
  }
  if (node.unevaluatedItems) {
    emitFallback(em, compileUnevaluatedItems(node.unevaluatedItems, node.schemaPath, compilationCtx), dataVar, pathExpr, 'unevaluatedItems');
  }
}

export function compile<T = unknown>(
  node: SchemaNode,
  options?: CompileOptions,
): (data: unknown, callOptions?: ValidateCallOptions) => ValidationResult<T> {
  // CSP check — throw if new Function is blocked
  if (!canUseCodegen()) {
    throw new Error('scheva codegen requires new Function() support. Use the closure compiler in CSP-restricted environments.');
  }

  const dynamicAnchors = new Map<string, SchemaNode>();
  collectDynamicAnchors(node, dynamicAnchors);

  const compilationCtx: CompilationContext = {
    maxDepth: options?.maxDepth ?? 128,
    needsAnnotations: node.kind === 'schema' ? (node.needsAnnotations ?? false) : false,
    formats: options?.formats,
    dynamicAnchors,
  };

  const em = new CodeEmitter();

  em.emit('let valid = true;');
  emitNode(em, node, compilationCtx, 'data', 'path');
  em.emit('return valid;');

  const body = em.toString();
  const refs = em.getRefs();

  // Build the parameter list: data, path, ctx, addError, ...refs
  const refKeys = [...refs.keys()];
  const paramNames = ['data', 'path', 'ctx', 'addError', ...refKeys];
  const paramValues = [addError, ...refKeys.map(k => refs.get(k))];

  // Create the inner validator function via new Function
  // eslint-disable-next-line no-new-func
  const factory = new Function(...paramNames, body);

  // Bind the runtime refs (addError + all ref values) into a validator
  const innerValidator: CompiledValidator = (data, path, ctx) => {
    return factory(data, path, ctx, ...paramValues);
  };

  return (data: unknown, callOptions?: ValidateCallOptions): ValidationResult<T> => {
    const ctx = createValidationContext(callOptions);
    if (compilationCtx.needsAnnotations) {
      ctx.annotations = createAnnotations();
    }
    const valid = innerValidator(data, '', ctx);
    if (valid) {
      return { valid: true, data: data as T };
    }
    return { valid: false, data: undefined, errors: ctx.errors };
  };
}
