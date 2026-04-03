export const MESSAGES = {
  type: (expected: string) => `must be ${expected}`,
  minimum: (min: number) => `must be >= ${min}`,
  maximum: (max: number) => `must be <= ${max}`,
  required: (prop: string) => `must have required property "${prop}"`,
  enum: () => `must be one of the allowed values`,
  const: () => `must be equal to constant`,
  format: (name: string) => `must match format "${name}"`,
  not: () => `must NOT be valid against the schema`,
} as const;
