import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    include: ['src/**/*.spec.ts', 'scripts/**/*.spec.ts'],
    server: {
      deps: {
        // The contract's dist uses extensionless relative imports, which Node's ESM loader rejects; let Vite resolve it.
        inline: ['@gohighlevel/highrise-remote-contract'],
      },
    },
    coverage: {
      include: ['src/**/*.ts'],
      exclude: ['src/**/*.spec.ts', 'src/**/__fixtures__/**', 'src/**/*.test-utils.ts', 'src/**/*.generated.ts'],
      thresholds: { lines: 90, functions: 90, branches: 85, statements: 90 },
    },
  },
})
