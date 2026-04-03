/**
 * Internal callback invoked during validation.
 * Only called on FAILURE — happy path has zero invocations.
 */
export type TraceCallback = (
  path: string,
  schemaPath: string,
  keyword: string,
  valid: boolean,
  annotation?: unknown,
) => void;

/**
 * Annotation set for unevaluatedProperties/Items tracking.
 * Only allocated when the schema uses these keywords.
 */
export interface Annotations {
  evaluatedProperties: Set<string>;
  evaluatedItems: number;
}

export function createAnnotations(): Annotations {
  return {
    evaluatedProperties: new Set(),
    evaluatedItems: -1,
  };
}

export function mergeAnnotations(target: Annotations, source: Annotations): void {
  for (const prop of source.evaluatedProperties) {
    target.evaluatedProperties.add(prop);
  }
  if (source.evaluatedItems > target.evaluatedItems) {
    target.evaluatedItems = source.evaluatedItems;
  }
}
