# True Codegen Compiler (Hot-Path) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the codegen wrapper with a true string-based code generator that emits inline JS for hot-path keywords, closing the 3-20x gap with ajv.

**Architecture:** Walk the SchemaNode AST and emit JS code strings that inline type checks, property iteration, bounds comparisons, etc. directly — no closure function calls on the hot path. Complex keywords (combinators, unevaluated, dynamic) fall back to pre-compiled closure validators passed in as runtime references. The generated code is assembled into a single function body and evaluated via `new Function()`. The existing `ValidationContext` and `addError` are reused as runtime helpers.

**Tech Stack:** TypeScript, `new Function()`, existing `ValidationContext`/`addError` infrastructure

**Spec:** `docs/superpowers/specs/2026-04-02-scheva-design.md` (Codegen Compiler section)

---

## File Structure

```
src/codegen/
├── index.ts          # Public entry: compile(node, options) → ValidatorFn (REWRITE)
├── emitter.ts        # CodeEmitter: builds JS function body strings (REWRITE)
├── gen-type.ts       # type, enum, const code generation
├── gen-number.ts     # minimum, maximum, exclusiveMin/Max, multipleOf
├── gen-string.ts     # minLength, maxLength, pattern
├── gen-array.ts      # items, prefixItems, minItems, maxItems
├── gen-object.ts     # properties, required, additionalProperties
└── gen-fallback.ts   # Fallback bridge: wraps closure validators for unsupported keywords
```

---

## Phase 1: Core Infrastructure

### Task 1: CodeEmitter Rewrite

**Files:**
- Rewrite: `src/codegen/emitter.ts`

The emitter builds a JS function body string. It needs:
- Line emission with indentation
- Unique variable name generation (to avoid collisions in nested schemas)
- A runtime reference registry (to pass closures, regexes, and helper functions into the generated code)

- [ ] **Step 1: Rewrite emitter.ts**

```ts
// src/codegen/emitter.ts

export class CodeEmitter {
  private lines: string[] = [];
  private indent = 0;
  private varCounter = 0;
  private refs: Map<string, unknown> = new Map();

  /** Emit a line of code at the current indent level */
  emit(line: string): void {
    this.lines.push('  '.repeat(this.indent) + line);
  }

  /** Emit an indented block: header { ... } */
  block(header: string, fn: () => void): void {
    this.emit(header + ' {');
    this.indent++;
    fn();
    this.indent--;
    this.emit('}');
  }

  /** Generate a unique variable name with a descriptive prefix */
  unique(prefix: string): string {
    return `${prefix}_${this.varCounter++}`;
  }

  /**
   * Register a runtime reference (closure, regex, helper function, etc.)
   * that will be passed into the generated function as a parameter.
   * Returns the variable name to use in generated code.
   */
  ref(name: string, value: unknown): string {
    const key = this.unique(name);
    this.refs.set(key, value);
    return key;
  }

  /** Get all registered runtime references */
  getRefs(): Map<string, unknown> {
    return this.refs;
  }

  /** Get the generated function body as a string */
  toString(): string {
    return this.lines.join('\n');
  }
}
```

- [ ] **Step 2: Commit**

```bash
git add src/codegen/emitter.ts
git commit -m "refactor: rewrite CodeEmitter with var generation and runtime refs"
```

---

### Task 2: Codegen Entry Point & Fallback Bridge

**Files:**
- Rewrite: `src/codegen/index.ts`
- Create: `src/codegen/gen-fallback.ts`

The entry point walks the AST, emits code for supported keywords, and falls back to closure validators for unsupported ones. The fallback bridge lets the generated code call pre-compiled closure validators.

- [ ] **Step 1: Create gen-fallback.ts**

```ts
// src/codegen/gen-fallback.ts
import type { CodeEmitter } from './emitter.js';
import type { CompiledValidator } from '../compiler/index.js';

/**
 * Emit code that calls a pre-compiled closure validator.
 * The closure is registered as a runtime ref and called inline.
 */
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
```

- [ ] **Step 2: Rewrite codegen/index.ts**

```ts
// src/codegen/index.ts
import type { SchemaNode, ObjectSchemaNode } from '../core/schema-node.js';
import type { ValidationResult, ValidateCallOptions, CompileOptions } from '../core/types.js';
import { createValidationContext, addError } from '../compiler/context.js';
import type { ValidationContext } from '../compiler/context.js';
import { compile as closureCompile, compileNode as closureCompileNode } from '../compiler/index.js';
import type { CompilationContext } from '../compiler/context.js';
import { createAnnotations } from '../core/trace.js';
import { CodeEmitter } from './emitter.js';
import { emitFallback } from './gen-fallback.js';

function collectDynamicAnchors(node: SchemaNode, anchors: Map<string, SchemaNode>): void {
  if (node.kind === 'boolean') return;
  if (node.$dynamicAnchor) anchors.set(node.$dynamicAnchor, node);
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
  // CSP check — throw, don't silently fall back
  try {
    new Function('return true')();
  } catch {
    throw new Error(
      "scheva/codegen requires 'unsafe-eval' CSP. Use 'scheva' (closure compiler) for CSP-safe environments.",
    );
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
  em.emit('var valid = true;');

  emitNode(em, node, 'data', 'path', compilationCtx);

  em.emit('return valid;');

  const body = em.toString();
  const refs = em.getRefs();

  // Build the function: params are (data, path, ctx, addError, ...refs)
  const refNames = [...refs.keys()];
  const refValues = [...refs.values()];

  const innerFn = new Function(
    'data', 'path', 'ctx', 'addError', ...refNames,
    body,
  );

  // Bind refs into a fast wrapper
  const boundValidator = (data: unknown, path: string, ctx: ValidationContext): boolean => {
    return innerFn(data, path, ctx, addError, ...refValues);
  };

  const needsAnnotations = compilationCtx.needsAnnotations;

  return (data: unknown, callOptions?: ValidateCallOptions): ValidationResult<T> => {
    const ctx = createValidationContext(callOptions);
    if (needsAnnotations) {
      ctx.annotations = createAnnotations();
    }
    const result = boundValidator(data, '', ctx);
    if (result) {
      return { valid: true, data: data as T };
    }
    return { valid: false, data: undefined, errors: ctx.errors };
  };
}

/**
 * Emit validation code for a SchemaNode.
 * For supported keywords, emits inline JS.
 * For unsupported keywords, falls back to closure validators.
 */
export function emitNode(
  em: CodeEmitter,
  node: SchemaNode,
  dataVar: string,
  pathExpr: string,
  compilationCtx: CompilationContext,
): void {
  if (node.kind === 'boolean') {
    if (!node.value) {
      const sp = JSON.stringify(node.schemaPath);
      em.emit(`addError(ctx, ${pathExpr}, ${sp}, 'false', 'schema is false — no value is valid', {});`);
      em.emit('valid = false;');
      em.emit('if (!ctx.allErrors) { ctx.bailed = true; return false; }');
    }
    // true schema: emit nothing (always valid)
    return;
  }

  // For each keyword, either emit inline code or fall back to closure.
  // Inline keywords are added by gen-*.ts tasks below.
  // For now, fall back everything to closure.
  const closureValidator = closureCompileNode(node, compilationCtx);
  emitFallback(em, closureValidator, dataVar, pathExpr, 'node');
}
```

- [ ] **Step 3: Run parity tests**

```bash
npx vitest run tests/codegen/parity.test.ts
```

Expected: PASS — the codegen now falls back to closure for everything, so parity is maintained.

- [ ] **Step 4: Run comparison benchmark to establish baseline**

```bash
npx vitest bench tests/bench/comparison.bench.ts --run 2>&1 | grep -E '(scheva|ajv).*hz'
```

Expected: Similar or slightly worse than before (the new Function + ref binding has overhead). This is the baseline before inlining.

- [ ] **Step 5: Commit**

```bash
git add src/codegen/index.ts src/codegen/gen-fallback.ts
git commit -m "refactor: codegen entry point with fallback bridge to closure compiler"
```

---

## Phase 2: Inline Keyword Code Generation

### Task 3: Type Keyword Codegen

**Files:**
- Create: `src/codegen/gen-type.ts`
- Modify: `src/codegen/index.ts` (call emitType instead of fallback)

The type keyword is the most common check. Instead of calling a closure, emit inline `typeof` checks.

- [ ] **Step 1: Create gen-type.ts**

```ts
// src/codegen/gen-type.ts
import type { CodeEmitter } from './emitter.js';
import type { JsonSchemaType } from '../core/schema-node.js';

/**
 * Emit inline type check for the `type` keyword.
 * Generates: if (typeof data !== 'string') { addError(...); valid = false; ... }
 */
export function emitType(
  em: CodeEmitter,
  types: JsonSchemaType[],
  dataVar: string,
  pathExpr: string,
  schemaPath: string,
): void {
  // Build the condition: a series of || checks
  const conditions: string[] = [];
  for (const t of types) {
    switch (t) {
      case 'string':
        conditions.push(`typeof ${dataVar} === 'string'`);
        break;
      case 'number':
        conditions.push(`typeof ${dataVar} === 'number'`);
        break;
      case 'integer':
        conditions.push(`(typeof ${dataVar} === 'number' && Number.isInteger(${dataVar}))`);
        break;
      case 'boolean':
        conditions.push(`typeof ${dataVar} === 'boolean'`);
        break;
      case 'null':
        conditions.push(`${dataVar} === null`);
        break;
      case 'array':
        conditions.push(`Array.isArray(${dataVar})`);
        break;
      case 'object':
        conditions.push(`(typeof ${dataVar} === 'object' && ${dataVar} !== null && !Array.isArray(${dataVar}))`);
        break;
    }
  }

  const typeStr = types.join(' or ');
  const sp = JSON.stringify(`${schemaPath}/type`);
  const msg = JSON.stringify(`must be ${typeStr}`);
  const params = `{ expected: ${JSON.stringify(types)}, actual: typeof ${dataVar} === 'object' ? (${dataVar} === null ? 'null' : Array.isArray(${dataVar}) ? 'array' : 'object') : typeof ${dataVar} }`;

  em.block(`if (!(${conditions.join(' || ')}))`, () => {
    em.emit(`addError(ctx, ${pathExpr}, ${sp}, 'type', ${msg}, ${params});`);
    em.emit('valid = false;');
    em.emit('if (ctx.bailed) return false;');
  });
}

/**
 * Emit inline enum check.
 * For small primitive-only enums, emit inline === comparisons.
 * For complex enums (objects/arrays), fall back to a deepEqual ref.
 */
export function emitEnum(
  em: CodeEmitter,
  values: unknown[],
  dataVar: string,
  pathExpr: string,
  schemaPath: string,
): boolean {
  // Only inline primitive enums
  const allPrimitive = values.every(v => v === null || typeof v !== 'object');
  if (!allPrimitive) return false; // signal caller to use fallback

  const checks = values.map(v => `${dataVar} === ${JSON.stringify(v)}`);
  const sp = JSON.stringify(`${schemaPath}/enum`);

  em.block(`if (!(${checks.join(' || ')}))`, () => {
    em.emit(`addError(ctx, ${pathExpr}, ${sp}, 'enum', 'must be one of the allowed values', { allowedValues: ${JSON.stringify(values)}, actual: ${dataVar} });`);
    em.emit('valid = false;');
    em.emit('if (ctx.bailed) return false;');
  });
  return true;
}

/**
 * Emit inline const check.
 * For primitives, emit ===. For objects/arrays, fall back.
 */
export function emitConst(
  em: CodeEmitter,
  value: unknown,
  dataVar: string,
  pathExpr: string,
  schemaPath: string,
): boolean {
  if (value !== null && typeof value === 'object') return false; // fallback

  const sp = JSON.stringify(`${schemaPath}/const`);
  em.block(`if (${dataVar} !== ${JSON.stringify(value)})`, () => {
    em.emit(`addError(ctx, ${pathExpr}, ${sp}, 'const', 'must be equal to constant', { expected: ${JSON.stringify(value)}, actual: ${dataVar} });`);
    em.emit('valid = false;');
    em.emit('if (ctx.bailed) return false;');
  });
  return true;
}
```

- [ ] **Step 2: Wire emitType into emitNode**

In `src/codegen/index.ts`, replace the blanket `emitFallback` in `emitNode` with keyword-by-keyword dispatch. Add imports and change `emitNode`:

```ts
// Add import at top of src/codegen/index.ts
import { emitType, emitEnum, emitConst } from './gen-type.js';

// Replace the emitNode function body (after the boolean schema check):
export function emitNode(
  em: CodeEmitter,
  node: SchemaNode,
  dataVar: string,
  pathExpr: string,
  compilationCtx: CompilationContext,
): void {
  if (node.kind === 'boolean') {
    if (!node.value) {
      const sp = JSON.stringify(node.schemaPath);
      em.emit(`addError(ctx, ${pathExpr}, ${sp}, 'false', 'schema is false — no value is valid', {});`);
      em.emit('valid = false;');
      em.emit('if (!ctx.allErrors) { ctx.bailed = true; return false; }');
    }
    return;
  }

  // --- Type ---
  if (node.type) {
    emitType(em, node.type, dataVar, pathExpr, node.schemaPath);
  }

  // --- Enum ---
  if (node.enum) {
    const inlined = emitEnum(em, node.enum, dataVar, pathExpr, node.schemaPath);
    if (!inlined) {
      const cv = closureCompileNode({ ...node, kind: 'schema', dialect: node.dialect, schemaPath: node.schemaPath, keywords: new Map([['__enumOnly', true]]) } as any, compilationCtx);
      // Simpler: just compile enum via closure and fallback
      const { compileEnum } = require('../compiler/type.js');
      const enumV = compileEnum(node.enum, node.schemaPath);
      emitFallback(em, enumV as any, dataVar, pathExpr, 'enum');
    }
  }

  // --- Const ---
  if (node.hasConst) {
    const inlined = emitConst(em, node.const, dataVar, pathExpr, node.schemaPath);
    if (!inlined) {
      const { compileConst } = require('../compiler/type.js');
      const constV = compileConst(node.const, node.schemaPath);
      emitFallback(em, constV as any, dataVar, pathExpr, 'const');
    }
  }

  // --- Everything else: fallback to closure ---
  // Build a "rest" node that has only the non-inlined keywords
  emitRemainingAsFallback(em, node, dataVar, pathExpr, compilationCtx);
}
```

**Actually — this approach with partial nodes is fragile.** Simpler: emit inline code for each keyword we support, and for the rest, emit individual closure fallbacks per keyword. Let me restructure `emitNode` cleanly:

```ts
// Replace emitNode in src/codegen/index.ts with this cleaner version:
import { emitType, emitEnum, emitConst } from './gen-type.js';
import { compileEnum, compileConst } from '../compiler/type.js';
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

export function emitNode(
  em: CodeEmitter,
  node: SchemaNode,
  dataVar: string,
  pathExpr: string,
  compilationCtx: CompilationContext,
): void {
  if (node.kind === 'boolean') {
    if (!node.value) {
      const sp = JSON.stringify(node.schemaPath);
      em.emit(`addError(ctx, ${pathExpr}, ${sp}, 'false', 'schema is false — no value is valid', {});`);
      em.emit('valid = false;');
      em.emit('if (!ctx.allErrors) { ctx.bailed = true; return false; }');
    }
    return;
  }

  // === INLINED KEYWORDS (hot path) ===

  // Type
  if (node.type) {
    emitType(em, node.type, dataVar, pathExpr, node.schemaPath);
  }

  // Enum (inline for primitives, fallback for objects)
  if (node.enum) {
    if (!emitEnum(em, node.enum, dataVar, pathExpr, node.schemaPath)) {
      emitFallback(em, compileEnum(node.enum, node.schemaPath) as any, dataVar, pathExpr, 'enum');
    }
  }

  // Const (inline for primitives, fallback for objects)
  if (node.hasConst) {
    if (!emitConst(em, node.const, dataVar, pathExpr, node.schemaPath)) {
      emitFallback(em, compileConst(node.const, node.schemaPath) as any, dataVar, pathExpr, 'const');
    }
  }

  // Number keywords — Task 4 will inline these
  // String keywords — Task 5 will inline these
  // Array keywords — Task 6 will inline these
  // Object keywords — Task 7 will inline these

  // === FALLBACK KEYWORDS (closure delegates) ===

  // Number
  const minimum = node.keywords.get('minimum');
  if (typeof minimum === 'number') emitFallback(em, compileMinimum(minimum, node.schemaPath), dataVar, pathExpr, 'minimum');
  const maximum = node.keywords.get('maximum');
  if (typeof maximum === 'number') emitFallback(em, compileMaximum(maximum, node.schemaPath), dataVar, pathExpr, 'maximum');
  const exclusiveMinimum = node.keywords.get('exclusiveMinimum');
  if (typeof exclusiveMinimum === 'number') emitFallback(em, compileExclusiveMinimum(exclusiveMinimum, node.schemaPath), dataVar, pathExpr, 'exclusiveMinimum');
  const exclusiveMaximum = node.keywords.get('exclusiveMaximum');
  if (typeof exclusiveMaximum === 'number') emitFallback(em, compileExclusiveMaximum(exclusiveMaximum, node.schemaPath), dataVar, pathExpr, 'exclusiveMaximum');
  const multipleOf = node.keywords.get('multipleOf');
  if (typeof multipleOf === 'number') emitFallback(em, compileMultipleOf(multipleOf, node.schemaPath), dataVar, pathExpr, 'multipleOf');

  // String
  const minLength = node.keywords.get('minLength');
  if (typeof minLength === 'number') emitFallback(em, compileMinLength(minLength, node.schemaPath), dataVar, pathExpr, 'minLength');
  const maxLength = node.keywords.get('maxLength');
  if (typeof maxLength === 'number') emitFallback(em, compileMaxLength(maxLength, node.schemaPath), dataVar, pathExpr, 'maxLength');
  const pattern = node.keywords.get('pattern');
  if (typeof pattern === 'string') emitFallback(em, compilePattern(pattern, node.schemaPath), dataVar, pathExpr, 'pattern');

  // Array
  if (node.prefixItems) {
    emitFallback(em, compilePrefixItems(node.prefixItems, node.items, node.schemaPath, compilationCtx), dataVar, pathExpr, 'prefixItems');
  } else if (node.items) {
    emitFallback(em, compileItems(node.items, node.schemaPath, compilationCtx), dataVar, pathExpr, 'items');
  }
  const minItems = node.keywords.get('minItems');
  if (typeof minItems === 'number') emitFallback(em, compileMinItems(minItems, node.schemaPath), dataVar, pathExpr, 'minItems');
  const maxItems = node.keywords.get('maxItems');
  if (typeof maxItems === 'number') emitFallback(em, compileMaxItems(maxItems, node.schemaPath), dataVar, pathExpr, 'maxItems');
  if (node.keywords.get('uniqueItems') === true) emitFallback(em, compileUniqueItems(node.schemaPath), dataVar, pathExpr, 'uniqueItems');
  if (node.contains) {
    const minContains = node.keywords.get('minContains') as number | undefined;
    const maxContains = node.keywords.get('maxContains') as number | undefined;
    emitFallback(em, compileContains(node.contains, minContains, maxContains, node.schemaPath, compilationCtx), dataVar, pathExpr, 'contains');
  }

  // Object
  if (node.properties) emitFallback(em, compileProperties(node.properties, node.schemaPath, compilationCtx), dataVar, pathExpr, 'properties');
  if (node.required) emitFallback(em, compileRequired(node.required, node.schemaPath), dataVar, pathExpr, 'required');
  if (node.patternProperties) emitFallback(em, compilePatternProperties(node.patternProperties, node.schemaPath, compilationCtx), dataVar, pathExpr, 'patternProperties');
  if (node.additionalProperties !== undefined) {
    const knownProps = new Set(node.properties?.keys() ?? []);
    const patternKeys = node.patternProperties ? [...node.patternProperties.keys()] : [];
    emitFallback(em, compileAdditionalProperties(node.additionalProperties, knownProps, patternKeys, node.schemaPath, compilationCtx), dataVar, pathExpr, 'additionalProperties');
  }
  if (node.propertyNames) emitFallback(em, compilePropertyNames(node.propertyNames, node.schemaPath, compilationCtx), dataVar, pathExpr, 'propertyNames');
  const minProperties = node.keywords.get('minProperties');
  if (typeof minProperties === 'number') emitFallback(em, compileMinProperties(minProperties, node.schemaPath), dataVar, pathExpr, 'minProperties');
  const maxProperties = node.keywords.get('maxProperties');
  if (typeof maxProperties === 'number') emitFallback(em, compileMaxProperties(maxProperties, node.schemaPath), dataVar, pathExpr, 'maxProperties');
  if (node.dependentRequired) emitFallback(em, compileDependentRequired(node.dependentRequired, node.schemaPath), dataVar, pathExpr, 'dependentRequired');
  if (node.dependentSchemas) emitFallback(em, compileDependentSchemas(node.dependentSchemas, node.schemaPath, compilationCtx), dataVar, pathExpr, 'dependentSchemas');

  // Combinators
  if (node.allOf) emitFallback(em, compileAllOf(node.allOf, node.schemaPath, compilationCtx), dataVar, pathExpr, 'allOf');
  if (node.anyOf) emitFallback(em, compileAnyOf(node.anyOf, node.schemaPath, compilationCtx), dataVar, pathExpr, 'anyOf');
  if (node.oneOf) emitFallback(em, compileOneOf(node.oneOf, node.schemaPath, compilationCtx), dataVar, pathExpr, 'oneOf');
  if (node.not) emitFallback(em, compileNot(node.not, node.schemaPath, compilationCtx), dataVar, pathExpr, 'not');
  if (node.if) emitFallback(em, compileIfThenElse(node.if, node.then, node.else, node.schemaPath, compilationCtx), dataVar, pathExpr, 'ifThenElse');

  // Dynamic
  if (node.$dynamicRef) {
    const anchorName = node.$dynamicRef.replace(/^#/, '');
    const anchor = compilationCtx.dynamicAnchors.get(anchorName);
    if (anchor) emitFallback(em, compileDynamicRef(anchorName, anchor, node.schemaPath, compilationCtx), dataVar, pathExpr, 'dynamicRef');
  }

  // Format
  const format = node.keywords.get('format');
  if (typeof format === 'string') {
    const fv = compileFormat(format, compilationCtx.formats, node.schemaPath);
    if (fv) emitFallback(em, fv, dataVar, pathExpr, 'format');
  }

  // Unevaluated (must run last)
  if (node.unevaluatedProperties) emitFallback(em, compileUnevaluatedProperties(node.unevaluatedProperties, node.schemaPath, compilationCtx), dataVar, pathExpr, 'unevaluatedProperties');
  if (node.unevaluatedItems) emitFallback(em, compileUnevaluatedItems(node.unevaluatedItems, node.schemaPath, compilationCtx), dataVar, pathExpr, 'unevaluatedItems');
}
```

- [ ] **Step 3: Run parity tests and all tests**

```bash
npx vitest run tests/codegen/parity.test.ts
npx vitest run
```

Expected: All pass.

- [ ] **Step 4: Commit**

```bash
git add src/codegen/index.ts src/codegen/gen-type.ts src/codegen/gen-fallback.ts
git commit -m "feat: codegen with inline type/enum/const and per-keyword closure fallback"
```

---

### Task 4: Number Keywords Codegen

**Files:**
- Create: `src/codegen/gen-number.ts`
- Modify: `src/codegen/index.ts` (replace number fallbacks with inline)

- [ ] **Step 1: Create gen-number.ts**

```ts
// src/codegen/gen-number.ts
import type { CodeEmitter } from './emitter.js';

export function emitMinimum(em: CodeEmitter, min: number, dataVar: string, pathExpr: string, schemaPath: string): void {
  em.block(`if (typeof ${dataVar} === 'number' && ${dataVar} < ${min})`, () => {
    em.emit(`addError(ctx, ${pathExpr}, ${JSON.stringify(schemaPath + '/minimum')}, 'minimum', 'must be >= ${min}', { minimum: ${min}, actual: ${dataVar} });`);
    em.emit('valid = false;');
    em.emit('if (ctx.bailed) return false;');
  });
}

export function emitMaximum(em: CodeEmitter, max: number, dataVar: string, pathExpr: string, schemaPath: string): void {
  em.block(`if (typeof ${dataVar} === 'number' && ${dataVar} > ${max})`, () => {
    em.emit(`addError(ctx, ${pathExpr}, ${JSON.stringify(schemaPath + '/maximum')}, 'maximum', 'must be <= ${max}', { maximum: ${max}, actual: ${dataVar} });`);
    em.emit('valid = false;');
    em.emit('if (ctx.bailed) return false;');
  });
}

export function emitExclusiveMinimum(em: CodeEmitter, min: number, dataVar: string, pathExpr: string, schemaPath: string): void {
  em.block(`if (typeof ${dataVar} === 'number' && ${dataVar} <= ${min})`, () => {
    em.emit(`addError(ctx, ${pathExpr}, ${JSON.stringify(schemaPath + '/exclusiveMinimum')}, 'exclusiveMinimum', 'must be > ${min}', { exclusiveMinimum: ${min}, actual: ${dataVar} });`);
    em.emit('valid = false;');
    em.emit('if (ctx.bailed) return false;');
  });
}

export function emitExclusiveMaximum(em: CodeEmitter, max: number, dataVar: string, pathExpr: string, schemaPath: string): void {
  em.block(`if (typeof ${dataVar} === 'number' && ${dataVar} >= ${max})`, () => {
    em.emit(`addError(ctx, ${pathExpr}, ${JSON.stringify(schemaPath + '/exclusiveMaximum')}, 'exclusiveMaximum', 'must be < ${max}', { exclusiveMaximum: ${max}, actual: ${dataVar} });`);
    em.emit('valid = false;');
    em.emit('if (ctx.bailed) return false;');
  });
}

export function emitMultipleOf(em: CodeEmitter, divisor: number, dataVar: string, pathExpr: string, schemaPath: string): void {
  em.block(`if (typeof ${dataVar} === 'number' && Math.abs(${dataVar} / ${divisor} - Math.round(${dataVar} / ${divisor})) >= 1e-10)`, () => {
    em.emit(`addError(ctx, ${pathExpr}, ${JSON.stringify(schemaPath + '/multipleOf')}, 'multipleOf', 'must be a multiple of ${divisor}', { multipleOf: ${divisor}, actual: ${dataVar} });`);
    em.emit('valid = false;');
    em.emit('if (ctx.bailed) return false;');
  });
}
```

- [ ] **Step 2: Replace number fallbacks in emitNode**

In `src/codegen/index.ts`, replace the number keyword section:

```ts
import { emitMinimum, emitMaximum, emitExclusiveMinimum, emitExclusiveMaximum, emitMultipleOf } from './gen-number.js';

// Replace the number fallback block with:
const minimum = node.keywords.get('minimum');
if (typeof minimum === 'number') emitMinimum(em, minimum, dataVar, pathExpr, node.schemaPath);
const maximum = node.keywords.get('maximum');
if (typeof maximum === 'number') emitMaximum(em, maximum, dataVar, pathExpr, node.schemaPath);
const exclusiveMinimum = node.keywords.get('exclusiveMinimum');
if (typeof exclusiveMinimum === 'number') emitExclusiveMinimum(em, exclusiveMinimum, dataVar, pathExpr, node.schemaPath);
const exclusiveMaximum = node.keywords.get('exclusiveMaximum');
if (typeof exclusiveMaximum === 'number') emitExclusiveMaximum(em, exclusiveMaximum, dataVar, pathExpr, node.schemaPath);
const multipleOf = node.keywords.get('multipleOf');
if (typeof multipleOf === 'number') emitMultipleOf(em, multipleOf, dataVar, pathExpr, node.schemaPath);
```

Remove the now-unused number imports from `../compiler/number.js`.

- [ ] **Step 3: Run parity tests**

```bash
npx vitest run tests/codegen/parity.test.ts
npx vitest run
```

Expected: All pass.

- [ ] **Step 4: Commit**

```bash
git add src/codegen/gen-number.ts src/codegen/index.ts
git commit -m "feat: inline codegen for number keywords"
```

---

### Task 5: String Keywords Codegen

**Files:**
- Create: `src/codegen/gen-string.ts`
- Modify: `src/codegen/index.ts`

- [ ] **Step 1: Create gen-string.ts**

```ts
// src/codegen/gen-string.ts
import type { CodeEmitter } from './emitter.js';

export function emitMinLength(em: CodeEmitter, min: number, dataVar: string, pathExpr: string, schemaPath: string): void {
  em.block(`if (typeof ${dataVar} === 'string' && [...${dataVar}].length < ${min})`, () => {
    em.emit(`addError(ctx, ${pathExpr}, ${JSON.stringify(schemaPath + '/minLength')}, 'minLength', 'must have at least ${min} characters', { minLength: ${min}, actual: [...${dataVar}].length });`);
    em.emit('valid = false;');
    em.emit('if (ctx.bailed) return false;');
  });
}

export function emitMaxLength(em: CodeEmitter, max: number, dataVar: string, pathExpr: string, schemaPath: string): void {
  em.block(`if (typeof ${dataVar} === 'string' && [...${dataVar}].length > ${max})`, () => {
    em.emit(`addError(ctx, ${pathExpr}, ${JSON.stringify(schemaPath + '/maxLength')}, 'maxLength', 'must have at most ${max} characters', { maxLength: ${max}, actual: [...${dataVar}].length });`);
    em.emit('valid = false;');
    em.emit('if (ctx.bailed) return false;');
  });
}

export function emitPattern(em: CodeEmitter, pattern: string, dataVar: string, pathExpr: string, schemaPath: string): void {
  const regexRef = em.ref('regex', new RegExp(pattern, 'u'));
  em.block(`if (typeof ${dataVar} === 'string' && !${regexRef}.test(${dataVar}))`, () => {
    em.emit(`addError(ctx, ${pathExpr}, ${JSON.stringify(schemaPath + '/pattern')}, 'pattern', 'must match pattern "${pattern.replace(/"/g, '\\"')}"', { pattern: ${JSON.stringify(pattern)}, actual: ${dataVar} });`);
    em.emit('valid = false;');
    em.emit('if (ctx.bailed) return false;');
  });
}
```

- [ ] **Step 2: Replace string fallbacks in emitNode**

```ts
import { emitMinLength, emitMaxLength, emitPattern } from './gen-string.js';

// Replace string fallback block:
const minLength = node.keywords.get('minLength');
if (typeof minLength === 'number') emitMinLength(em, minLength, dataVar, pathExpr, node.schemaPath);
const maxLength = node.keywords.get('maxLength');
if (typeof maxLength === 'number') emitMaxLength(em, maxLength, dataVar, pathExpr, node.schemaPath);
const pattern = node.keywords.get('pattern');
if (typeof pattern === 'string') emitPattern(em, pattern, dataVar, pathExpr, node.schemaPath);
```

- [ ] **Step 3: Run parity tests**

```bash
npx vitest run tests/codegen/parity.test.ts
npx vitest run
```

- [ ] **Step 4: Commit**

```bash
git add src/codegen/gen-string.ts src/codegen/index.ts
git commit -m "feat: inline codegen for string keywords"
```

---

### Task 6: Object Keywords Codegen (properties, required, additionalProperties)

**Files:**
- Create: `src/codegen/gen-object.ts`
- Modify: `src/codegen/index.ts`

This is the biggest win — object property validation has the most overhead in the closure path due to Map iteration and function calls per property.

- [ ] **Step 1: Create gen-object.ts**

```ts
// src/codegen/gen-object.ts
import type { CodeEmitter } from './emitter.js';
import type { SchemaNode } from '../core/schema-node.js';
import type { CompilationContext } from '../compiler/context.js';
import { emitNode } from './index.js';

const OBJ_GUARD = (dataVar: string) =>
  `typeof ${dataVar} === 'object' && ${dataVar} !== null && !Array.isArray(${dataVar})`;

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
        // Annotation tracking
        em.emit(`if (ctx.annotations) ctx.annotations.evaluatedProperties.add(${escapedKey});`);
        // Validate the property value — recurse into emitNode
        const propVar = em.unique('prop');
        em.emit(`var ${propVar} = ${dataVar}[${escapedKey}];`);
        const propPath = `${pathExpr} + '/' + ${escapedKey}`;
        emitNode(em, schema, propVar, propPath, compilationCtx);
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
  const knownSet = em.ref('knownProps', knownProperties);
  const sp = JSON.stringify(`${schemaPath}/additionalProperties`);

  let hasPatterns = false;
  let patternsRef = '';
  if (patternPropertyKeys.length > 0) {
    hasPatterns = true;
    patternsRef = em.ref('patternRegexes', patternPropertyKeys.map(p => new RegExp(p, 'u')));
  }

  em.block(`if (${OBJ_GUARD(dataVar)})`, () => {
    const keysVar = em.unique('keys');
    em.emit(`var ${keysVar} = Object.keys(${dataVar});`);
    const iVar = em.unique('i');
    em.block(`for (var ${iVar} = 0; ${iVar} < ${keysVar}.length; ${iVar}++)`, () => {
      const kVar = em.unique('k');
      em.emit(`var ${kVar} = ${keysVar}[${iVar}];`);
      em.emit(`if (${knownSet}.has(${kVar})) continue;`);
      if (hasPatterns) {
        em.emit(`if (${patternsRef}.some(function(re) { return re.test(${kVar}); })) continue;`);
      }
      em.emit(`if (ctx.annotations) ctx.annotations.evaluatedProperties.add(${kVar});`);
      em.emit(`addError(ctx, ${pathExpr}, ${sp}, 'additionalProperties', 'must NOT have additional property "' + ${kVar} + '"', { additionalProperty: ${kVar} });`);
      em.emit('valid = false;');
      em.emit('if (ctx.bailed) return false;');
    });
  });
}
```

- [ ] **Step 2: Replace object fallbacks in emitNode for properties, required, additionalProperties: false**

In `src/codegen/index.ts`, replace the properties/required/additionalProperties sections:

```ts
import { emitProperties, emitRequired, emitAdditionalPropertiesFalse } from './gen-object.js';

// Object keywords — inline for hot-path cases
if (node.properties) {
  emitProperties(em, node.properties, dataVar, pathExpr, node.schemaPath, compilationCtx);
}
if (node.required) {
  emitRequired(em, node.required, dataVar, pathExpr, node.schemaPath);
}

// additionalProperties: inline when false (the common case), fallback otherwise
if (node.additionalProperties !== undefined) {
  if (node.additionalProperties.kind === 'boolean' && !node.additionalProperties.value) {
    const knownProps = new Set(node.properties?.keys() ?? []);
    const patternKeys = node.patternProperties ? [...node.patternProperties.keys()] : [];
    emitAdditionalPropertiesFalse(em, knownProps, patternKeys, dataVar, pathExpr, node.schemaPath);
  } else {
    const knownProps = new Set(node.properties?.keys() ?? []);
    const patternKeys = node.patternProperties ? [...node.patternProperties.keys()] : [];
    emitFallback(em, compileAdditionalProperties(node.additionalProperties, knownProps, patternKeys, node.schemaPath, compilationCtx), dataVar, pathExpr, 'additionalProperties');
  }
}
```

Keep patternProperties, propertyNames, minProperties, maxProperties, dependentRequired, dependentSchemas as fallback.

- [ ] **Step 3: Run parity tests**

```bash
npx vitest run tests/codegen/parity.test.ts
npx vitest run
```

- [ ] **Step 4: Commit**

```bash
git add src/codegen/gen-object.ts src/codegen/index.ts
git commit -m "feat: inline codegen for object properties, required, additionalProperties:false"
```

---

### Task 7: Array Keywords Codegen (items, minItems, maxItems)

**Files:**
- Create: `src/codegen/gen-array.ts`
- Modify: `src/codegen/index.ts`

- [ ] **Step 1: Create gen-array.ts**

```ts
// src/codegen/gen-array.ts
import type { CodeEmitter } from './emitter.js';
import type { SchemaNode } from '../core/schema-node.js';
import type { CompilationContext } from '../compiler/context.js';
import { emitNode } from './index.js';

export function emitItems(
  em: CodeEmitter,
  itemSchema: SchemaNode,
  dataVar: string,
  pathExpr: string,
  schemaPath: string,
  compilationCtx: CompilationContext,
): void {
  em.block(`if (Array.isArray(${dataVar}))`, () => {
    em.emit(`if (ctx.annotations) ctx.annotations.evaluatedItems = ${dataVar}.length - 1;`);
    const iVar = em.unique('i');
    em.block(`for (var ${iVar} = 0; ${iVar} < ${dataVar}.length; ${iVar}++)`, () => {
      const elemVar = em.unique('elem');
      em.emit(`var ${elemVar} = ${dataVar}[${iVar}];`);
      const elemPath = `${pathExpr} + '/' + ${iVar}`;
      emitNode(em, itemSchema, elemVar, elemPath, compilationCtx);
    });
  });
}

export function emitMinItems(em: CodeEmitter, min: number, dataVar: string, pathExpr: string, schemaPath: string): void {
  em.block(`if (Array.isArray(${dataVar}) && ${dataVar}.length < ${min})`, () => {
    em.emit(`addError(ctx, ${pathExpr}, ${JSON.stringify(schemaPath + '/minItems')}, 'minItems', 'must have at least ${min} items', { minItems: ${min}, actual: ${dataVar}.length });`);
    em.emit('valid = false;');
    em.emit('if (ctx.bailed) return false;');
  });
}

export function emitMaxItems(em: CodeEmitter, max: number, dataVar: string, pathExpr: string, schemaPath: string): void {
  em.block(`if (Array.isArray(${dataVar}) && ${dataVar}.length > ${max})`, () => {
    em.emit(`addError(ctx, ${pathExpr}, ${JSON.stringify(schemaPath + '/maxItems')}, 'maxItems', 'must have at most ${max} items', { maxItems: ${max}, actual: ${dataVar}.length });`);
    em.emit('valid = false;');
    em.emit('if (ctx.bailed) return false;');
  });
}
```

- [ ] **Step 2: Replace array fallbacks in emitNode for items, minItems, maxItems**

```ts
import { emitItems, emitMinItems, emitMaxItems } from './gen-array.js';

// Array: inline items (no prefixItems), minItems, maxItems
if (node.prefixItems) {
  emitFallback(em, compilePrefixItems(node.prefixItems, node.items, node.schemaPath, compilationCtx), dataVar, pathExpr, 'prefixItems');
} else if (node.items) {
  emitItems(em, node.items, dataVar, pathExpr, node.schemaPath, compilationCtx);
}

const minItems = node.keywords.get('minItems');
if (typeof minItems === 'number') emitMinItems(em, minItems, dataVar, pathExpr, node.schemaPath);
const maxItems = node.keywords.get('maxItems');
if (typeof maxItems === 'number') emitMaxItems(em, maxItems, dataVar, pathExpr, node.schemaPath);
```

Keep uniqueItems, contains, prefixItems as fallback.

- [ ] **Step 3: Run parity tests**

```bash
npx vitest run tests/codegen/parity.test.ts
npx vitest run
```

- [ ] **Step 4: Commit**

```bash
git add src/codegen/gen-array.ts src/codegen/index.ts
git commit -m "feat: inline codegen for array items, minItems, maxItems"
```

---

## Phase 3: Benchmark & Verify

### Task 8: Run Full Benchmark Comparison

**Files:**
- No new files

- [ ] **Step 1: Run parity tests to confirm correctness**

```bash
npx vitest run tests/codegen/parity.test.ts
```

Expected: All pass.

- [ ] **Step 2: Run all tests**

```bash
npx vitest run
```

Expected: All pass.

- [ ] **Step 3: Run comparison benchmark**

```bash
npx vitest bench tests/bench/comparison.bench.ts --run
```

Record the results. Expected improvement: scheva codegen should be within 2-3x of ajv for simple/object schemas (down from 3-20x).

- [ ] **Step 4: Update the comparison benchmark to use codegen**

In `tests/bench/comparison.bench.ts`, add a third column: scheva codegen.

Add these imports and validators at the top:

```ts
import { compile as schevaCodegenCompile } from '../../src/codegen/index.js';
import { parse } from '../../src/core/parser.js';

const schevaCodegenSimple = schevaCodegenCompile(parse(simpleString as any));
const schevaCodegenObject = schevaCodegenCompile(parse(objectSchema as any));
const schevaCodegenNested = schevaCodegenCompile(parse(nestedSchema as any));
const schevaCodegenCombinator = schevaCodegenCompile(parse(combinatorSchema as any));
```

Add `bench('scheva-codegen - valid', ...)` and `bench('scheva-codegen - invalid', ...)` entries alongside the existing scheva (closure) and ajv entries in each describe block.

- [ ] **Step 5: Run final benchmark**

```bash
npx vitest bench tests/bench/comparison.bench.ts --run
```

- [ ] **Step 6: Commit**

```bash
git add tests/bench/comparison.bench.ts
git commit -m "perf: add codegen to comparison benchmark, measure hot-path improvement"
```
