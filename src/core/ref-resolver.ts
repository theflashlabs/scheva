import type { SchemaNode, ObjectSchemaNode } from './schema-node.js';

export function resolveAllRefs(
  root: SchemaNode,
  registry: Map<string, SchemaNode>,
): SchemaNode {
  const resolving = new Set<string>();
  return resolveNode(root, root, registry, resolving);
}

function resolveNode(
  node: SchemaNode,
  root: SchemaNode,
  registry: Map<string, SchemaNode>,
  resolving: Set<string>,
): SchemaNode {
  if (node.kind === 'boolean') return node;

  const refUri = node.keywords.get('$ref') as string | undefined;
  if (refUri !== undefined) {
    if (resolving.has(refUri)) {
      node.keywords.set('$ref:lazy', true);
      node.keywords.set('$ref:target', refUri);
      return node;
    }

    const target = resolveRef(refUri, root, registry);
    if (!target) {
      throw new Error(`Cannot resolve $ref: "${refUri}"`);
    }

    resolving.add(refUri);
    const resolved = resolveNode(target, root, registry, resolving);
    resolving.delete(refUri);

    // If the node was marked lazy during resolution (circular back-ref found in nested pass),
    // keep it as-is rather than replacing with the resolved target.
    if (node.keywords.get('$ref:lazy') === true) {
      return node;
    }

    if (hasOnlyRef(node)) {
      return resolved;
    }

    node.keywords.delete('$ref');
    node.keywords.set('$ref:resolved', resolved);
  }

  resolveChildren(node, root, registry, resolving);
  return node;
}

function hasOnlyRef(node: ObjectSchemaNode): boolean {
  const meaningfulKeys = new Set(node.keywords.keys());
  meaningfulKeys.delete('$ref');
  meaningfulKeys.delete('$ref:lazy');
  meaningfulKeys.delete('$ref:target');
  return (
    meaningfulKeys.size === 0 &&
    !node.type &&
    !node.properties &&
    !node.patternProperties &&
    !node.additionalProperties &&
    !node.items &&
    !node.prefixItems &&
    !node.allOf &&
    !node.anyOf &&
    !node.oneOf &&
    !node.not &&
    !node.if &&
    !node.required?.length &&
    !node.enum &&
    !node.hasConst
  );
}

function resolveRef(
  refUri: string,
  root: SchemaNode,
  registry: Map<string, SchemaNode>,
): SchemaNode | undefined {
  if (registry.has(refUri)) {
    return registry.get(refUri);
  }

  if (refUri.startsWith('#/') || refUri === '#') {
    return resolveJsonPointer(refUri, root);
  }

  if (refUri.startsWith('#')) {
    const anchorName = refUri.slice(1);
    for (const [uri, node] of registry) {
      if (uri.endsWith(`#${anchorName}`)) return node;
    }
    return undefined;
  }

  return undefined;
}

function resolveJsonPointer(pointer: string, root: SchemaNode): SchemaNode | undefined {
  if (pointer === '#') return root;

  const path = pointer.slice(2).split('/').map(decodeJsonPointerSegment);
  let current: SchemaNode = root;

  for (const segment of path) {
    if (current.kind === 'boolean') return undefined;
    const found = getChild(current, segment);
    if (!found) return undefined;
    current = found;
  }

  return current;
}

function getChild(node: ObjectSchemaNode, key: string): SchemaNode | undefined {
  if (node.$defs?.has(key)) return node.$defs.get(key);
  if (node.properties?.has(key)) return node.properties.get(key);
  if (node.patternProperties?.has(key)) return node.patternProperties.get(key);
  if (node.dependentSchemas?.has(key)) return node.dependentSchemas.get(key);

  const idx = parseInt(key, 10);
  if (!isNaN(idx)) {
    if (node.allOf?.[idx]) return node.allOf[idx];
    if (node.anyOf?.[idx]) return node.anyOf[idx];
    if (node.oneOf?.[idx]) return node.oneOf[idx];
    if (node.prefixItems?.[idx]) return node.prefixItems[idx];
  }

  if (key === 'items' && node.items) return node.items;
  if (key === 'contains' && node.contains) return node.contains;
  if (key === 'additionalProperties' && node.additionalProperties) return node.additionalProperties;
  if (key === 'propertyNames' && node.propertyNames) return node.propertyNames;
  if (key === 'not' && node.not) return node.not;
  if (key === 'if' && node.if) return node.if;
  if (key === 'then' && node.then) return node.then;
  if (key === 'else' && node.else) return node.else;
  if (key === 'unevaluatedProperties' && node.unevaluatedProperties) return node.unevaluatedProperties;
  if (key === 'unevaluatedItems' && node.unevaluatedItems) return node.unevaluatedItems;

  return undefined;
}

function resolveChildren(
  node: ObjectSchemaNode,
  root: SchemaNode,
  registry: Map<string, SchemaNode>,
  resolving: Set<string>,
): void {
  const resolve = (child: SchemaNode) => resolveNode(child, root, registry, resolving);

  if (node.properties) {
    for (const [key, val] of node.properties) {
      node.properties.set(key, resolve(val));
    }
  }
  if (node.patternProperties) {
    for (const [key, val] of node.patternProperties) {
      node.patternProperties.set(key, resolve(val));
    }
  }
  if (node.additionalProperties) node.additionalProperties = resolve(node.additionalProperties);
  if (node.items) node.items = resolve(node.items);
  if (node.prefixItems) node.prefixItems = node.prefixItems.map(resolve);
  if (node.contains) node.contains = resolve(node.contains);
  if (node.propertyNames) node.propertyNames = resolve(node.propertyNames);
  if (node.allOf) node.allOf = node.allOf.map(resolve);
  if (node.anyOf) node.anyOf = node.anyOf.map(resolve);
  if (node.oneOf) node.oneOf = node.oneOf.map(resolve);
  if (node.not) node.not = resolve(node.not);
  if (node.if) node.if = resolve(node.if);
  if (node.then) node.then = resolve(node.then);
  if (node.else) node.else = resolve(node.else);
  if (node.dependentSchemas) {
    for (const [key, val] of node.dependentSchemas) {
      node.dependentSchemas.set(key, resolve(val));
    }
  }
  if (node.unevaluatedProperties) node.unevaluatedProperties = resolve(node.unevaluatedProperties);
  if (node.unevaluatedItems) node.unevaluatedItems = resolve(node.unevaluatedItems);
  if (node.$defs) {
    for (const [key, val] of node.$defs) {
      node.$defs.set(key, resolve(val));
    }
  }
}

function decodeJsonPointerSegment(segment: string): string {
  return segment.replace(/~1/g, '/').replace(/~0/g, '~');
}
