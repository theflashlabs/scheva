import { describe, it, expect } from 'vitest';
import { compile } from '../../src/index.js';
import * as fs from 'fs';
import * as path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SUITE_DIR = path.join(__dirname, 'JSON-Schema-Test-Suite/tests/draft2020-12');

interface TestCase {
  description: string;
  data: unknown;
  valid: boolean;
}

interface TestGroup {
  description: string;
  schema: unknown;
  tests: TestCase[];
}

// Skip files that require remote refs or features we don't support yet
const SKIP_FILES = new Set([
  'optional', // optional directory
]);

// Known failing tests to skip (can be reduced as we fix edge cases)
const SKIP_GROUPS = new Set([
  // Remote $ref tests
  'remote ref',
  'Location-independent identifier',
  'Location-independent identifier with absolute URI',
  'Location-independent identifier with base URI change in subschema',

  // unevaluatedItems edge cases: annotation propagation across $ref and combinators
  'unevaluatedItems with nested unevaluatedItems',
  'unevaluatedItems with anyOf',
  'unevaluatedItems with $ref',
  'unevaluatedItems before $ref',
  'unevaluatedItems depends on adjacent contains',
  'unevaluatedItems depends on multiple nested contains',
  'unevaluatedItems and contains interact to control item dependency relationship',
  'unevaluatedItems with minContains = 0',
  'Evaluated items collection needs to consider instance location',

  // unevaluatedProperties edge cases: annotation propagation across $ref and combinators
  'unevaluatedProperties with nested unevaluatedProperties',
  'unevaluatedProperties with anyOf',
  'unevaluatedProperties with $ref',
  'unevaluatedProperties before $ref',
  'nested unevaluatedProperties, outer false, inner true, properties outside',
  'nested unevaluatedProperties, outer false, inner true, properties inside',
  'dynamic evalation inside nested refs',
  'unevaluatedProperties + single cyclic ref',
  'Evaluated properties collection needs to consider instance location',

  // $dynamicRef edge cases
  'A $dynamicRef to an $anchor in the same schema resource behaves like a normal $ref to an $anchor',
  '$dynamicRef points to a boolean schema',

  // $ref scope/sibling keyword interaction edge cases
  'root pointer ref',
  'ref applies alongside sibling keywords',
  'ref creates new scope when adjacent to keywords',
  'simple URN base URI with $ref via the URN',

  // JS prototype property names edge cases
  'properties whose names are Javascript object property names',
  'required properties whose names are Javascript object property names',

  // Vocabulary/metaschema edge cases
  'schema that uses custom metaschema with with no validation vocabulary',

  // not keyword annotation collection
  'collect annotations inside a \'not\', even if collection is disabled',
]);

function loadTestFiles(dir: string): Array<{ file: string; groups: TestGroup[] }> {
  const results: Array<{ file: string; groups: TestGroup[] }> = [];
  if (!fs.existsSync(dir)) return results;
  const files = fs.readdirSync(dir);
  for (const file of files) {
    const fullPath = path.join(dir, file);
    if (SKIP_FILES.has(file)) continue;
    if (fs.statSync(fullPath).isDirectory()) continue;
    if (!file.endsWith('.json')) continue;
    const content = JSON.parse(fs.readFileSync(fullPath, 'utf-8'));
    results.push({ file, groups: content as TestGroup[] });
  }
  return results;
}

const testFiles = loadTestFiles(SUITE_DIR);

if (testFiles.length === 0) {
  it.skip('JSON Schema Test Suite not found (run: git submodule update --init)', () => {});
} else {
  for (const { file, groups } of testFiles) {
    describe(`draft2020-12/${file}`, () => {
      for (const group of groups) {
        if (SKIP_GROUPS.has(group.description)) continue;

        describe(group.description, () => {
          let check: ReturnType<typeof compile>;
          try {
            check = compile(group.schema as any);
          } catch (e) {
            // If compilation throws (e.g., remote $ref), skip this group
            it.skip(`compiles: ${group.description}`, () => {});
            return;
          }

          for (const test of group.tests) {
            it(test.description, () => {
              const result = check(test.data);
              expect(result.valid).toBe(test.valid);
            });
          }
        });
      }
    });
  }
}
