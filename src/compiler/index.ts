import type { SchemaNode, ObjectSchemaNode } from '../core/schema-node.js';
import type { ValidationResult, ValidateCallOptions, CompileOptions } from '../core/types.js';
import type { KeywordValidator } from './type.js';
import { CompilationContext, ValidationContext, createValidationContext } from './context.js';
import { compileType, compileEnum, compileConst } from './type.js';
import { compileMinimum, compileMaximum, compileExclusiveMinimum, compileExclusiveMaximum, compileMultipleOf } from './number.js';
import { compileMinLength, compileMaxLength, compilePattern } from './string.js';
import { compileItems, compilePrefixItems, compileMinItems, compileMaxItems, compileUniqueItems, compileContains } from './array.js';
import {
  compileProperties, compileRequired, compileAdditionalProperties,
  compilePatternProperties, compilePropertyNames, compileMinProperties,
  compileMaxProperties, compileDependentRequired, compileDependentSchemas,
} from './object.js';
import { compileAllOf, compileAnyOf, compileOneOf, compileNot, compileIfThenElse } from './combinators.js';
import { compileUnevaluatedProperties, compileUnevaluatedItems } from './unevaluated.js';
import { compileDynamicRef } from './dynamic.js';
import { compileFormat } from './format.js';
import { createAnnotations } from '../core/trace.js';

export type CompiledValidator = (
  data: unknown,
  path: string,
  ctx: ValidationContext,
) => boolean;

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

export function compile<T = unknown>(
  node: SchemaNode,
  options?: CompileOptions,
): (data: unknown, callOptions?: ValidateCallOptions) => ValidationResult<T> {
  const dynamicAnchors = new Map<string, SchemaNode>();
  collectDynamicAnchors(node, dynamicAnchors);

  const compilationCtx: CompilationContext = {
    maxDepth: options?.maxDepth ?? 128,
    needsAnnotations: node.kind === 'schema' ? (node.needsAnnotations ?? false) : false,
    formats: options?.formats,
    dynamicAnchors,
  };

  const validator = compileNode(node, compilationCtx);

  return (data: unknown, callOptions?: ValidateCallOptions): ValidationResult<T> => {
    const ctx = createValidationContext(callOptions);
    if (compilationCtx.needsAnnotations) {
      ctx.annotations = createAnnotations();
    }
    const valid = validator(data, '', ctx);
    if (valid) {
      return { valid: true, data: data as T };
    }
    return { valid: false, data: undefined, errors: ctx.errors };
  };
}

export function compileNode(node: SchemaNode, compilationCtx: CompilationContext): CompiledValidator {
  if (node.kind === 'boolean') {
    return node.value
      ? () => true
      : (data, path, ctx) => {
          ctx.errors.push({
            path,
            schemaPath: node.schemaPath,
            keyword: 'false',
            message: 'schema is false — no value is valid',
            params: {},
          });
          if (!ctx.allErrors) ctx.bailed = true;
          return false;
        };
  }

  const validators: CompiledValidator[] = [];

  // Type
  if (node.type) {
    const typeValidator = compileType(node.type, node.schemaPath);
    validators.push((data, path, ctx) => typeValidator(data, path, ctx));
  }

  // Enum
  if (node.enum) {
    const enumValidator = compileEnum(node.enum, node.schemaPath);
    validators.push((data, path, ctx) => enumValidator(data, path, ctx));
  }

  // Const
  if (node.hasConst) {
    const constValidator = compileConst(node.const, node.schemaPath);
    validators.push((data, path, ctx) => constValidator(data, path, ctx));
  }

  // Number keywords
  const minimum = node.keywords.get('minimum');
  if (typeof minimum === 'number') validators.push(compileMinimum(minimum, node.schemaPath));

  const maximum = node.keywords.get('maximum');
  if (typeof maximum === 'number') validators.push(compileMaximum(maximum, node.schemaPath));

  const exclusiveMinimum = node.keywords.get('exclusiveMinimum');
  if (typeof exclusiveMinimum === 'number') validators.push(compileExclusiveMinimum(exclusiveMinimum, node.schemaPath));

  const exclusiveMaximum = node.keywords.get('exclusiveMaximum');
  if (typeof exclusiveMaximum === 'number') validators.push(compileExclusiveMaximum(exclusiveMaximum, node.schemaPath));

  const multipleOf = node.keywords.get('multipleOf');
  if (typeof multipleOf === 'number') validators.push(compileMultipleOf(multipleOf, node.schemaPath));

  // String keywords
  const minLength = node.keywords.get('minLength');
  if (typeof minLength === 'number') validators.push(compileMinLength(minLength, node.schemaPath));

  const maxLength = node.keywords.get('maxLength');
  if (typeof maxLength === 'number') validators.push(compileMaxLength(maxLength, node.schemaPath));

  const pattern = node.keywords.get('pattern');
  if (typeof pattern === 'string') validators.push(compilePattern(pattern, node.schemaPath));

  // Array keywords
  if (node.prefixItems) {
    validators.push(compilePrefixItems(node.prefixItems, node.items, node.schemaPath, compilationCtx));
  } else if (node.items) {
    validators.push(compileItems(node.items, node.schemaPath, compilationCtx));
  }

  const minItems = node.keywords.get('minItems');
  if (typeof minItems === 'number') validators.push(compileMinItems(minItems, node.schemaPath));

  const maxItems = node.keywords.get('maxItems');
  if (typeof maxItems === 'number') validators.push(compileMaxItems(maxItems, node.schemaPath));

  if (node.keywords.get('uniqueItems') === true) validators.push(compileUniqueItems(node.schemaPath));

  if (node.contains) {
    const minContains = node.keywords.get('minContains') as number | undefined;
    const maxContains = node.keywords.get('maxContains') as number | undefined;
    validators.push(compileContains(node.contains, minContains, maxContains, node.schemaPath, compilationCtx));
  }

  // Object keywords
  if (node.properties) {
    validators.push(compileProperties(node.properties, node.schemaPath, compilationCtx));
  }
  if (node.required) {
    validators.push(compileRequired(node.required, node.schemaPath));
  }
  if (node.patternProperties) {
    validators.push(compilePatternProperties(node.patternProperties, node.schemaPath, compilationCtx));
  }
  if (node.additionalProperties !== undefined) {
    const knownProps = new Set(node.properties?.keys() ?? []);
    const patternKeys = node.patternProperties ? [...node.patternProperties.keys()] : [];
    validators.push(compileAdditionalProperties(node.additionalProperties, knownProps, patternKeys, node.schemaPath, compilationCtx));
  }
  if (node.propertyNames) {
    validators.push(compilePropertyNames(node.propertyNames, node.schemaPath, compilationCtx));
  }
  const minProperties = node.keywords.get('minProperties');
  if (typeof minProperties === 'number') validators.push(compileMinProperties(minProperties, node.schemaPath));
  const maxProperties = node.keywords.get('maxProperties');
  if (typeof maxProperties === 'number') validators.push(compileMaxProperties(maxProperties, node.schemaPath));
  if (node.dependentRequired) {
    validators.push(compileDependentRequired(node.dependentRequired, node.schemaPath));
  }
  if (node.dependentSchemas) {
    validators.push(compileDependentSchemas(node.dependentSchemas, node.schemaPath, compilationCtx));
  }

  // Combinators
  if (node.allOf) validators.push(compileAllOf(node.allOf, node.schemaPath, compilationCtx));
  if (node.anyOf) validators.push(compileAnyOf(node.anyOf, node.schemaPath, compilationCtx));
  if (node.oneOf) validators.push(compileOneOf(node.oneOf, node.schemaPath, compilationCtx));
  if (node.not) validators.push(compileNot(node.not, node.schemaPath, compilationCtx));
  if (node.if) {
    validators.push(compileIfThenElse(node.if, node.then, node.else, node.schemaPath, compilationCtx));
  }

  // $dynamicRef
  if (node.$dynamicRef) {
    const anchorName = node.$dynamicRef.replace(/^#/, '');
    const anchor = compilationCtx.dynamicAnchors.get(anchorName);
    if (anchor) {
      validators.push(compileDynamicRef(anchorName, anchor, node.schemaPath, compilationCtx));
    }
  }

  // Format keyword
  const format = node.keywords.get('format');
  if (typeof format === 'string') {
    const formatValidator = compileFormat(format, compilationCtx.formats, node.schemaPath);
    if (formatValidator) validators.push(formatValidator);
  }

  // Unevaluated keywords (must run LAST)
  if (node.unevaluatedProperties) {
    validators.push(compileUnevaluatedProperties(node.unevaluatedProperties, node.schemaPath, compilationCtx));
  }
  if (node.unevaluatedItems) {
    validators.push(compileUnevaluatedItems(node.unevaluatedItems, node.schemaPath, compilationCtx));
  }

  if (validators.length === 0) {
    return () => true; // empty schema accepts everything
  }

  return (data, path, ctx) => {
    let valid = true;
    for (const v of validators) {
      if (!v(data, path, ctx)) {
        valid = false;
        if (ctx.bailed) return false;
      }
    }
    return valid;
  };
}
