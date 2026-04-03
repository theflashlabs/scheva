import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['tests/**/*.test.ts'],
    typecheck: {
      include: ['tests/**/*.test-d.ts'],
    },
    benchmark: {
      include: ['tests/**/*.bench.ts'],
    },
  },
});
