import { defineConfig } from 'vitest/config';

// Tests run on plain Vitest, without the app's build plugins.
export default defineConfig({
  test: {
    include: ['src/**/*.test.{ts,tsx}'],
  },
});
