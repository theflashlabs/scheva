export type JsonSchemaType = 'string' | 'number' | 'integer' | 'boolean' | 'null' | 'array' | 'object';
export type Dialect = 'v1' | '2020-12';

export type SchemaNode = BooleanSchemaNode | ObjectSchemaNode;

export interface BooleanSchemaNode {
  kind: 'boolean';
  value: boolean;
  dialect: Dialect;
  schemaPath: string;
}

export interface ObjectSchemaNode {
  kind: 'schema';
  dialect: Dialect;
  schemaPath: string;

  type?: JsonSchemaType[];
  $id?: string;
  $anchor?: string;
  $dynamicAnchor?: string;

  keywords: Map<string, unknown>;

  properties?: Map<string, SchemaNode>;
  patternProperties?: Map<string, SchemaNode>;
  additionalProperties?: SchemaNode;
  items?: SchemaNode;
  prefixItems?: SchemaNode[];
  contains?: SchemaNode;
  propertyNames?: SchemaNode;

  allOf?: SchemaNode[];
  anyOf?: SchemaNode[];
  oneOf?: SchemaNode[];
  not?: SchemaNode;
  if?: SchemaNode;
  then?: SchemaNode;
  else?: SchemaNode;

  dependentSchemas?: Map<string, SchemaNode>;
  dependentRequired?: Map<string, string[]>;

  unevaluatedProperties?: SchemaNode;
  unevaluatedItems?: SchemaNode;

  $dynamicRef?: string;

  $defs?: Map<string, SchemaNode>;

  required?: string[];

  enum?: unknown[];
  const?: unknown;
  hasConst?: boolean;

  needsAnnotations?: boolean;
}
