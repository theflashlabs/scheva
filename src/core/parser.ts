import type { Schema, SchemaObject } from './types.js';
import type { SchemaNode, ObjectSchemaNode, Dialect, JsonSchemaType } from './schema-node.js';
import { resolveUri } from './uri.js';
import { resolveAllRefs } from './ref-resolver.js';

export interface ParseOptions {
  maxDepth?: number;
}

const DIALECT_MAP: Record<string, Dialect> = {
  'https://json-schema.org/draft/2020-12/schema': '2020-12',
  'https://json-schema.org/schema': 'v1',
};

export function parse(schema: Schema, options?: ParseOptions): SchemaNode {
  const maxDepth = options?.maxDepth ?? 128;
  const registry = new Map<string, SchemaNode>();
  const node = parseNode(schema, '', '', 'v1', registry, 0, maxDepth);
  const resolved = resolveAllRefs(node, registry);
  propagateAnnotationFlags(resolved);
  return resolved;
}

function detectDialect(schema: SchemaObject): Dialect {
  const $schema = schema.$schema;
  if (typeof $schema === 'string') {
    return DIALECT_MAP[$schema] ?? 'v1';
  }
  return 'v1';
}

function parseNode(
  schema: Schema,
  schemaPath: string,
  baseUri: string,
  dialect: Dialect,
  registry: Map<string, SchemaNode>,
  depth: number,
  maxDepth: number,
): SchemaNode {
  if (depth > maxDepth) {
    throw new Error(`Schema exceeds maximum nesting depth of ${maxDepth}.`);
  }

  if (typeof schema === 'boolean') {
    return { kind: 'boolean', value: schema, dialect, schemaPath };
  }

  const obj = schema as SchemaObject;
  if (obj.$schema) {
    dialect = detectDialect(obj);
  }

  const $id = typeof obj.$id === 'string' ? obj.$id : undefined;
  const currentBase = $id ? resolveUri(baseUri, $id) : baseUri;

  const node: ObjectSchemaNode = {
    kind: 'schema',
    dialect,
    schemaPath,
    keywords: new Map(),
  };

  if ($id) node.$id = $id;
  if (typeof obj.$anchor === 'string') node.$anchor = obj.$anchor;
  if (typeof obj.$dynamicAnchor === 'string') node.$dynamicAnchor = obj.$dynamicAnchor;
  if (typeof obj.$dynamicRef === 'string') node.$dynamicRef = obj.$dynamicRef;

  // type
  if (obj.type !== undefined) {
    node.type = Array.isArray(obj.type) ? obj.type as JsonSchemaType[] : [obj.type as JsonSchemaType];
  }

  // Scalar keywords
  const scalarKeywords = [
    'minLength', 'maxLength', 'pattern',
    'minimum', 'maximum', 'exclusiveMinimum', 'exclusiveMaximum', 'multipleOf',
    'minItems', 'maxItems', 'uniqueItems',
    'minProperties', 'maxProperties',
    'minContains', 'maxContains',
    'format',
  ];
  for (const kw of scalarKeywords) {
    if (obj[kw] !== undefined) {
      node.keywords.set(kw, obj[kw]);
    }
  }

  // required
  if (Array.isArray(obj.required)) {
    node.required = obj.required as string[];
  }

  // enum / const
  if (Array.isArray(obj.enum)) {
    node.enum = obj.enum as unknown[];
  }
  if ('const' in obj) {
    node.const = obj.const;
    node.hasConst = true;
  }

  const sub = (s: unknown, path: string) =>
    parseNode(s as Schema, path, currentBase, dialect, registry, depth + 1, maxDepth);

  // properties
  if (obj.properties && typeof obj.properties === 'object') {
    node.properties = new Map();
    for (const [key, val] of Object.entries(obj.properties as Record<string, unknown>)) {
      node.properties.set(key, sub(val, `${schemaPath}/properties/${key}`));
    }
  }

  // patternProperties
  if (obj.patternProperties && typeof obj.patternProperties === 'object') {
    node.patternProperties = new Map();
    for (const [key, val] of Object.entries(obj.patternProperties as Record<string, unknown>)) {
      node.patternProperties.set(key, sub(val, `${schemaPath}/patternProperties/${key}`));
    }
  }

  // additionalProperties
  if (obj.additionalProperties !== undefined) {
    node.additionalProperties = sub(obj.additionalProperties, `${schemaPath}/additionalProperties`);
  }

  // items
  if (obj.items !== undefined && !Array.isArray(obj.items)) {
    node.items = sub(obj.items, `${schemaPath}/items`);
  }

  // prefixItems
  if (Array.isArray(obj.prefixItems)) {
    node.prefixItems = (obj.prefixItems as unknown[]).map((s, i) =>
      sub(s, `${schemaPath}/prefixItems/${i}`)
    );
  }

  // contains
  if (obj.contains !== undefined) {
    node.contains = sub(obj.contains, `${schemaPath}/contains`);
  }

  // propertyNames
  if (obj.propertyNames !== undefined) {
    node.propertyNames = sub(obj.propertyNames, `${schemaPath}/propertyNames`);
  }

  // Combinators
  if (Array.isArray(obj.allOf)) {
    node.allOf = (obj.allOf as unknown[]).map((s, i) => sub(s, `${schemaPath}/allOf/${i}`));
  }
  if (Array.isArray(obj.anyOf)) {
    node.anyOf = (obj.anyOf as unknown[]).map((s, i) => sub(s, `${schemaPath}/anyOf/${i}`));
  }
  if (Array.isArray(obj.oneOf)) {
    node.oneOf = (obj.oneOf as unknown[]).map((s, i) => sub(s, `${schemaPath}/oneOf/${i}`));
  }
  if (obj.not !== undefined) {
    node.not = sub(obj.not, `${schemaPath}/not`);
  }
  if (obj.if !== undefined) {
    node.if = sub(obj.if, `${schemaPath}/if`);
  }
  if (obj.then !== undefined) {
    node.then = sub(obj.then, `${schemaPath}/then`);
  }
  if (obj.else !== undefined) {
    node.else = sub(obj.else, `${schemaPath}/else`);
  }

  // dependentSchemas / dependentRequired
  if (obj.dependentSchemas && typeof obj.dependentSchemas === 'object') {
    node.dependentSchemas = new Map();
    for (const [key, val] of Object.entries(obj.dependentSchemas as Record<string, unknown>)) {
      node.dependentSchemas.set(key, sub(val, `${schemaPath}/dependentSchemas/${key}`));
    }
  }
  if (obj.dependentRequired && typeof obj.dependentRequired === 'object') {
    node.dependentRequired = new Map();
    for (const [key, val] of Object.entries(obj.dependentRequired as Record<string, string[]>)) {
      node.dependentRequired.set(key, val);
    }
  }

  // unevaluatedProperties / unevaluatedItems
  if (obj.unevaluatedProperties !== undefined) {
    node.unevaluatedProperties = sub(obj.unevaluatedProperties, `${schemaPath}/unevaluatedProperties`);
  }
  if (obj.unevaluatedItems !== undefined) {
    node.unevaluatedItems = sub(obj.unevaluatedItems, `${schemaPath}/unevaluatedItems`);
  }

  // $defs — parse first so they're in the registry before $ref resolution
  if (obj.$defs && typeof obj.$defs === 'object') {
    node.$defs = new Map();
    for (const [key, val] of Object.entries(obj.$defs as Record<string, unknown>)) {
      const defNode = sub(val, `${schemaPath}/$defs/${key}`);
      node.$defs.set(key, defNode);
      // Register with both the full URI and the fragment-only form
      const defUri = `${currentBase}#/$defs/${key}`;
      registry.set(defUri, defNode);
      // Also register with just the fragment for empty-base case
      registry.set(`#/$defs/${key}`, defNode);
    }
  }

  // $ref — store as keyword, resolved in resolveRefs pass
  if (typeof obj.$ref === 'string') {
    const refUri = obj.$ref;
    if (refUri.startsWith('http://') || refUri.startsWith('https://')) {
      if (!currentBase || !refUri.startsWith(currentBase)) {
        throw new Error(
          `Remote $ref not supported in v1. Pre-bundle your schemas using json-schema-ref-parser or similar. Found: "${refUri}"`,
        );
      }
    }
    node.keywords.set('$ref', refUri);
  }

  // Register node by $id
  if ($id) {
    const resolvedId = resolveUri(currentBase, $id);
    registry.set(resolvedId, node);
  }

  // Register by $anchor
  if (node.$anchor) {
    const anchorUri = `${currentBase}#${node.$anchor}`;
    registry.set(anchorUri, node);
  }

  return node;
}


function propagateAnnotationFlags(node: SchemaNode, visited = new Set<SchemaNode>()): boolean {
  if (node.kind === 'boolean') return false;
  if (visited.has(node)) return node.needsAnnotations ?? false;
  visited.add(node);

  let needs = false;
  if (node.unevaluatedProperties !== undefined || node.unevaluatedItems !== undefined) {
    needs = true;
  }

  const children: (SchemaNode | undefined)[] = [
    node.additionalProperties, node.items, node.contains, node.propertyNames,
    node.not, node.if, node.then, node.else,
    node.unevaluatedProperties, node.unevaluatedItems,
  ];
  for (const child of children) {
    if (child && propagateAnnotationFlags(child, visited)) needs = true;
  }
  for (const arr of [node.allOf, node.anyOf, node.oneOf, node.prefixItems]) {
    if (arr) {
      for (const child of arr) {
        if (propagateAnnotationFlags(child, visited)) needs = true;
      }
    }
  }
  for (const map of [node.properties, node.patternProperties, node.dependentSchemas, node.$defs]) {
    if (map) {
      for (const child of map.values()) {
        if (propagateAnnotationFlags(child, visited)) needs = true;
      }
    }
  }

  node.needsAnnotations = needs;
  return needs;
}
