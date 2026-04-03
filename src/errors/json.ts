import type { SchemaError } from '../core/types.js';

export interface JsonError {
  field: string;
  message: string;
}

function pointerToFieldPath(pointer: string): string {
  if (!pointer) return '';
  return pointer.slice(1).replace(/\//g, '.');
}

export function jsonErrors(errors: SchemaError[]): JsonError[] {
  return errors.map(e => ({
    field: pointerToFieldPath(e.path),
    message: e.message,
  }));
}
